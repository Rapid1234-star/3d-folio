import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'

export const REVEAL_CENTER = { x: 4.8, z: 18.8 }
export const REVEAL_START_RADIUS = 11.95

/**
 * Shared world-space radial reveal uniforms (clean-room equivalent of folio-2025's revealDiscard).
 * Every standard/instanced material outside uRevealRadius is discarded on the GPU,
 * with a crisp glowing neon rim where the world materializes!
 */
export const revealUniforms = {
  uRevealCenter: { value: new THREE.Vector2(REVEAL_CENTER.x, REVEAL_CENTER.z) },
  uRevealRadius: { value: REVEAL_START_RADIUS },
  uRevealThickness: { value: 0.48 },
  uRevealColor: { value: new THREE.Color('#eba6ff').multiplyScalar(1.85) },
  uRevealActive: { value: 1.0 },
}

/** Shared single-source-of-truth reveal progress read by StartSpotlight3D, Sky, Npc, and HUD. */
export const revealState = {
  progress: 0, // 0 = closed on start screen, 1 = fully open
  veilMix: 1,  // 1 = twilight fog/grid, 0 = normal 22:00 night valley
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

  mat.customProgramCacheKey = () => `${prevKey ? prevKey() + '|' : ''}sc-reveal-v2`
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
        `uniform vec2 uRevealCenter;\nuniform float uRevealRadius;\nuniform float uRevealThickness;\nuniform vec3 uRevealColor;\nuniform float uRevealActive;\nvarying vec3 vRevealWorld;\n` +
        shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `if (uRevealActive > 0.5) {
            float _rDist = length(vRevealWorld.xz - uRevealCenter);
            if (_rDist > uRevealRadius) discard;
            float _rEdge = smoothstep(uRevealRadius - uRevealThickness, uRevealRadius, _rDist);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uRevealColor, _rEdge * 0.92);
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
 * Patches standard/instanced materials once and drives ONE shared radius/progress value.
 */
export function RevealController() {
  const { scene } = useThree()
  const started = useStore((s) => s.started)
  const doneRef = useRef(false)
  const scanTimer = useRef(0)
  const expandT = useRef(0)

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

  useFrame(({ clock }, rawDt) => {
    if (doneRef.current) {
      revealState.progress = 1
      revealState.veilMix = 0
      return
    }
    const dt = Math.min(rawDt, 0.05)

    if (!started) {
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
      revealUniforms.uRevealRadius.value = REVEAL_START_RADIUS + Math.sin(clock.elapsedTime * 1.2) * 0.06
      revealUniforms.uRevealThickness.value = 0.42
      revealState.progress = 0
      revealState.veilMix = 1
      return
    }

    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = reduced ? 0.32 : 1.7
    expandT.current += dt / duration
    const u = Math.min(1, expandT.current)
    revealState.progress = u
    revealState.veilMix = Math.max(0, 1 - Math.max(0, (u - 0.1) / 0.85))

    if (reduced) {
      revealUniforms.uRevealRadius.value = REVEAL_START_RADIUS + u * 260
    } else {
      // Subtle ~0.45m inhale anticipation (never clips a letter!), then accelerating blast across the valley!
      const c1 = 0.72
      const c3 = c1 + 1
      const backIn = c3 * u * u * u - c1 * u * u
      const r = REVEAL_START_RADIUS + (backIn < 0 ? Math.max(-0.45, backIn * 8) : backIn * 245)
      revealUniforms.uRevealRadius.value = r
      revealUniforms.uRevealThickness.value = 0.48 + u * 1.9
    }

    if (u >= 1) {
      doneRef.current = true
      revealUniforms.uRevealRadius.value = 99999
      revealUniforms.uRevealActive.value = 0.0
      revealState.progress = 1
      revealState.veilMix = 0
    }
  })

  return null
}
