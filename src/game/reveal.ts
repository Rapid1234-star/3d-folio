import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { inputGate } from './input'

export const REVEAL_CENTER = { x: 4.8, z: 18.8 }
export const REVEAL_START_RADIUS = 11.95
export const REVEAL_DURATION = 1.65

/** Synchronized 2-layer edge palette shared by reveal.ts & StartSpotlight3D.tsx. */
export const REVEAL_CORE_COLOR = new THREE.Color('#fff8ff').multiplyScalar(1.9)
export const REVEAL_HALO_COLOR = new THREE.Color('#b87dff').multiplyScalar(1.7)
export const REVEAL_CYAN_COLOR = new THREE.Color('#72f2ff').multiplyScalar(1.45)

/**
 * Shared world-space radial reveal uniforms (clean-room equivalent of folio-2025's revealDiscard).
 * Every standard/instanced material outside uRevealRadius is discarded on the GPU,
 * with a crisp 2-layer white/violet-cyan rim where the world materializes!
 */
export const revealUniforms = {
  uRevealCenter: { value: new THREE.Vector2(REVEAL_CENTER.x, REVEAL_CENTER.z) },
  uRevealRadius: { value: REVEAL_START_RADIUS },
  uRevealThickness: { value: 0.45 },
  uRevealCore: { value: REVEAL_CORE_COLOR.clone() },
  uRevealHalo: { value: REVEAL_HALO_COLOR.clone() },
  uRevealCyan: { value: REVEAL_CYAN_COLOR.clone() },
  uRevealActive: { value: 1.0 },
}

/** Shared single-source-of-truth reveal state read by StartSpotlight3D, Sky, and CameraRig. */
export const revealState = {
  progress: 0, // 0 = closed on start screen, 1 = fully open
  veilMix: 1,  // 1 = twilight fog/grid, 0 = normal 22:00 night valley
}

let skipRequested = false
let skipCoolUntil = 0
let finishRevealNow: (() => void) | null = null

export function isRevealExpanding() {
  const s = useStore.getState()
  return s.started && !s.revealDone
}

export function isRevealSkipCooling() {
  return performance.now() < skipCoolUntil
}

export function skipReveal() {
  const s = useStore.getState()
  if (!s.started || s.revealDone) return false
  skipCoolUntil = performance.now() + 260
  if (finishRevealNow) finishRevealNow()
  else skipRequested = true
  return true
}

export function patchRevealMaterial(mat: THREE.Material) {
  if (mat.userData.__revealPatched) return
  if (mat instanceof THREE.ShaderMaterial || mat instanceof THREE.RawShaderMaterial) return
  const std = mat as THREE.MeshStandardMaterial
  if (!std.isMeshStandardMaterial && !(mat as THREE.MeshBasicMaterial).isMeshBasicMaterial &&
    !(mat as THREE.MeshLambertMaterial).isMeshLambertMaterial && !(mat as THREE.MeshPhongMaterial).isMeshPhongMaterial) {
    return
  }

  mat.userData.__revealPatched = true
  const prevCompile = mat.onBeforeCompile
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey.bind(mat) : null

  mat.customProgramCacheKey = () => `${prevKey ? prevKey() + '|' : ''}sc-reveal-v3`
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer)
    Object.assign(shader.uniforms, revealUniforms)

    if (!shader.vertexShader.includes('vRevealWorld')) {
      shader.vertexShader = 'varying vec3 vRevealWorld;\n' + shader.vertexShader.replace(
        '#include <project_vertex>',
        `#ifdef USE_INSTANCING
          vRevealWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vRevealWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif
        #include <project_vertex>`,
      )
    }

    if (!shader.fragmentShader.includes('uRevealCenter')) {
      shader.fragmentShader =
        `uniform vec2 uRevealCenter;\nuniform float uRevealRadius;\nuniform float uRevealThickness;\nuniform vec3 uRevealCore;\nuniform vec3 uRevealHalo;\nuniform vec3 uRevealCyan;\nuniform float uRevealActive;\nvarying vec3 vRevealWorld;\n` +
        shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `if (uRevealActive > 0.5) {
            float _rDist = length(vRevealWorld.xz - uRevealCenter);
            if (_rDist > uRevealRadius) discard;
            float _band = clamp((_rDist - (uRevealRadius - uRevealThickness * 1.65)) / max(uRevealThickness * 1.65, 0.001), 0.0, 1.0);
            vec3 _edgeCol = mix(uRevealCyan, uRevealHalo, smoothstep(0.0, 0.55, _band));
            _edgeCol = mix(_edgeCol, uRevealCore, smoothstep(0.68, 1.0, _band));
            float _edgeAmt = smoothstep(0.0, 0.92, _band);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, _edgeCol, _edgeAmt * 0.92);
          }
          #include <dithering_fragment>`,
        )
    }
  }
  mat.needsUpdate = true
}

function shouldSkipReveal(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj
  while (cur) {
    if (cur.userData?.noReveal || cur.name === 'start-spotlight-3d') return true
    cur = cur.parent
  }
  return false
}

/**
 * Single owner of the start-screen world reveal clock.
 * Patches standard/instanced materials once, drives ONE shared radius/progress value,
 * and sets reactive store.revealDone when complete (with a hard safety timeout).
 */
export function RevealController() {
  const { scene } = useThree()
  const started = useStore((s) => s.started)
  const doneRef = useRef(false)
  const scanTimer = useRef(0)
  const expandT = useRef(0)

  const finishNow = () => {
    if (doneRef.current) return
    doneRef.current = true
    skipRequested = false
    inputGate.frozen = false
    revealUniforms.uRevealRadius.value = 99999
    revealUniforms.uRevealActive.value = 0.0
    revealState.progress = 1
    revealState.veilMix = 0
    if (!useStore.getState().revealDone) {
      useStore.getState().setRevealDone(true)
    }
  }

  useEffect(() => {
    finishRevealNow = finishNow
    return () => {
      if (finishRevealNow === finishNow) finishRevealNow = null
    }
  }, [])

  useEffect(() => {
    const patchAll = () => {
      scene.traverse((obj) => {
        if (shouldSkipReveal(obj)) return
        const m = (obj as THREE.Mesh).material
        if (!m) return
        if (Array.isArray(m)) m.forEach(patchRevealMaterial)
        else patchRevealMaterial(m)
      })
    }
    patchAll()
    const id = window.setInterval(() => {
      if (revealUniforms.uRevealActive.value > 0.5) patchAll()
    }, 200)
    return () => window.clearInterval(id)
  }, [scene])

  // Hard safety timeout so revealDone can never stay stuck even if a tab is throttled.
  useEffect(() => {
    if (!started || doneRef.current) return
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = window.setTimeout(finishNow, reduced ? 500 : 2400)
    return () => window.clearTimeout(t)
  }, [started])

  useFrame(({ clock }, rawDt) => {
    if (doneRef.current) {
      revealState.progress = 1
      revealState.veilMix = 0
      return
    }
    const dt = Math.min(rawDt, 0.05)

    if (!started) {
      inputGate.frozen = true
      scanTimer.current += dt
      if (scanTimer.current > 0.35) {
        scanTimer.current = 0
        scene.traverse((obj) => {
          if (shouldSkipReveal(obj)) return
          const m = (obj as THREE.Mesh).material
          if (!m) return
          if (Array.isArray(m)) m.forEach(patchRevealMaterial)
          else patchRevealMaterial(m)
        })
      }
      revealUniforms.uRevealActive.value = 1.0
      revealUniforms.uRevealRadius.value = REVEAL_START_RADIUS + Math.sin(clock.elapsedTime * 1.2) * 0.04
      revealUniforms.uRevealThickness.value = 0.42
      revealState.progress = 0
      revealState.veilMix = 1
      return
    }

    if (skipRequested) {
      finishNow()
      return
    }
    inputGate.frozen = true

    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = reduced ? 0.32 : REVEAL_DURATION
    expandT.current += dt / duration
    const u = Math.min(1, expandT.current)
    revealState.progress = u
    revealState.veilMix = Math.max(0, 1 - Math.max(0, (u - 0.1) / 0.85))

    if (reduced) {
      revealUniforms.uRevealRadius.value = REVEAL_START_RADIUS + u * 260
    } else {
      // Subtle ~0.4m inhale anticipation (never clips a letter!), then accelerating blast across the valley!
      const c1 = 0.72
      const c3 = c1 + 1
      const backIn = c3 * u * u * u - c1 * u * u
      const r = REVEAL_START_RADIUS + (backIn < 0 ? Math.max(-0.4, backIn * 8) : backIn * 245)
      revealUniforms.uRevealRadius.value = r
      revealUniforms.uRevealThickness.value = 0.45 + u * 1.6
    }

    if (u >= 1) finishNow()
  })

  return null
}
