import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { REVEAL_CENTER, REVEAL_START_RADIUS, revealState, revealUniforms } from './reveal'

/** Backwards-compatible alias read by Sky.tsx. */
export const startVeil = {
  get mix() { return revealState.veilMix },
}

const spotVert = /* glsl */ `
varying vec2 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

const spotFrag = /* glsl */ `
uniform vec2 uCenter;
uniform float uRadius;
uniform float uFade;
uniform float uTime;
varying vec2 vWorld;

float sdCross(vec2 p, float arm, float thick) {
  const float s = 0.70710678;
  vec2 r = vec2(p.x * s - p.y * s, p.x * s + p.y * s);
  vec2 q = abs(r);
  float d1 = length(vec2(max(q.x - arm, 0.0), q.y)) - thick;
  float d2 = length(vec2(q.x, max(q.y - arm, 0.0))) - thick;
  return min(d1, d2);
}

void main() {
  vec2 d = vWorld - uCenter;
  float dist = length(d);

  // Strict inverse of reveal discard: completely clear inside uRadius, deep plum grid outside!
  float outside = smoothstep(uRadius - 0.14, uRadius + 0.35, dist);

  // Deep plum-indigo twilight floor matching Sky.tsx fog/dome (#1b1124) — seamless horizon
  float rimGlow = exp(-max(0.0, dist - uRadius) / 9.0);
  float farVignette = smoothstep(uRadius, uRadius + 58.0, dist);
  vec3 baseCol = mix(vec3(0.118, 0.074, 0.172), vec3(0.106, 0.067, 0.141), farVignette);
  baseCol += vec3(0.13, 0.07, 0.32) * rimGlow * 0.78;

  // Repeating crisp violet 'x' shapes laid out on a true 3D perspective ground grid
  float cell = 3.0;
  vec2 g = mod(vWorld + cell * 0.5, cell) - cell * 0.5;
  float dx = sdCross(g, 0.22, 0.032);
  float xCore = 1.0 - smoothstep(-0.02, 0.045, dx);
  float xHalo = exp(-max(0.0, dx) / 0.18) * 0.38;
  float xFade = 1.0 - smoothstep(uRadius + 16.0, uRadius + 66.0, dist);
  vec3 xCol = mix(vec3(0.58, 0.32, 0.90), vec3(0.80, 0.54, 1.0), xCore);
  baseCol += xCol * (xCore * 0.78 + xHalo) * xFade;

  // Delicate warm dusty-rose/mauve diagonal grid lines crossing through the 'x' field
  float diagCell = 15.0;
  const float rs = 0.70710678;
  vec2 rd = vec2(vWorld.x * rs - vWorld.y * rs, vWorld.x * rs + vWorld.y * rs);
  vec2 dg = abs(mod(rd + diagCell * 0.5, diagCell) - diagCell * 0.5);
  float dLine = min(dg.x, dg.y);
  float lineCore = 1.0 - smoothstep(0.025, 0.085, dLine);
  float lineHalo = exp(-dLine / 0.24) * 0.24;
  vec3 lineCol = vec3(0.66, 0.41, 0.52);
  baseCol += lineCol * (lineCore * 0.56 + lineHalo) * xFade;

  // Crisp luminous neon white-to-violet ground ring lying FLAT in 3D perspective
  float pulse = 0.95 + 0.05 * sin(uTime * 1.45);
  float ringCore = exp(-pow((dist - uRadius) / 0.17, 2.0)) * pulse;
  float ringHalo = exp(-pow((dist - uRadius) / 1.15, 2.0)) * 0.72 * pulse;
  float ringWide = exp(-pow((dist - uRadius) / 3.8, 2.0)) * 0.30 * pulse;
  vec3 ringCol = mix(vec3(0.66, 0.44, 1.0), vec3(1.0, 0.97, 1.0), ringCore);

  float outerA = outside * 0.985;
  float ringA = clamp(ringCore + ringHalo + ringWide, 0.0, 1.0);
  float a = clamp(max(outerA, ringA) * uFade, 0.0, 1.0);
  if (a < 0.005) discard;

  vec3 col = baseCol * outerA + ringCol * (ringCore * 1.55 + ringHalo * 0.95 + ringWide * 0.5);
  col /= max(a / max(uFade, 0.001), 0.001);
  gl_FragColor = vec4(col, a);
}`

/** Builds a high-craft showroom stone-paver texture with subtle concentric compass ring & warm bevels. */
function makePaverTexture() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#d3c4e2'
  ctx.fillRect(0, 0, size, size)

  const tiles = 8
  const step = size / tiles
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const h = ((x * 37 + y * 91) % 17) / 17
      const r = Math.round(208 + h * 20)
      const g = Math.round(192 + h * 18)
      const b = Math.round(220 + h * 18)
      ctx.fillStyle = `rgb(${r},${g},${b})`
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4)

      ctx.strokeStyle = 'rgba(255,248,255,0.48)'
      ctx.lineWidth = 1.5
      ctx.strokeRect(x * step + 3, y * step + 3, step - 6, step - 6)
    }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(2.8, 2.8)
  tex.anisotropy = 4
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/**
 * True 3D world-space start spotlight locked strictly to reveal.ts:
 * - Writes DIRECTLY to matRef.current.uniforms (fixes Three.js UniformsUtils.clone bug!)
 * - 3-point warm/cool hero lighting + drifting ambient motes + crisp showroom pavers
 * - Single glowing neon rim that expands in 1:1 lockstep with the materializing world!
 */
export function StartSpotlight3D() {
  const group = useRef<T.Group>(null)
  const matRef = useRef<T.ShaderMaterial>(null)
  const keyRef = useRef<T.PointLight>(null)
  const rimRef = useRef<T.PointLight>(null)
  const paverRef = useRef<T.Mesh>(null)
  const compassRef = useRef<T.Mesh>(null)
  const motesRef = useRef<T.Points>(null)

  const initialUniforms = useMemo(() => ({
    uCenter: { value: new T.Vector2(REVEAL_CENTER.x, REVEAL_CENTER.z) },
    uRadius: { value: REVEAL_START_RADIUS },
    uFade: { value: 1.0 },
    uTime: { value: 0 },
  }), [])

  const paverTex = useMemo(makePaverTexture, [])
  const paverMat = useMemo(() => new T.MeshStandardMaterial({
    map: paverTex,
    roughness: 0.78,
    metalness: 0.04,
    transparent: true,
    opacity: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }), [paverTex])

  const moteGeo = useMemo(() => {
    const count = 28
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 * 2.3
      const rad = 2.6 + ((i * 37) % 100) / 100 * 7.8
      pos[i * 3] = REVEAL_CENTER.x + Math.cos(a) * rad
      pos[i * 3 + 1] = 0.6 + ((i * 53) % 100) / 100 * 3.8
      pos[i * 3 + 2] = REVEAL_CENTER.z + Math.sin(a) * rad
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    return g
  }, [])
  const moteBaseY = useMemo(() => Float32Array.from({ length: 28 }, (_, i) => 0.6 + ((i * 53) % 100) / 100 * 3.8), [])
  const reduced = useMemo(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, [])

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const u = revealState.progress
    if (u >= 1 || revealUniforms.uRevealActive.value < 0.5) {
      g.visible = false
      return
    }
    g.visible = true

    const r = revealUniforms.uRevealRadius.value
    const fade = u < 0.72 ? 1.0 : Math.max(0, 1 - (u - 0.72) / 0.28)
    // CRITICAL: mutate matRef.current.uniforms (NOT the pre-clone initialUniforms object!)
    const mat = matRef.current
    if (mat) {
      mat.uniforms.uCenter.value.set(REVEAL_CENTER.x, REVEAL_CENTER.z)
      mat.uniforms.uRadius.value = r
      mat.uniforms.uFade.value = fade
      mat.uniforms.uTime.value = clock.elapsedTime
    }

    // Fade crisp showroom pavers smoothly into the real plaza floor once the ring expands past ~18m
    const pFade = u < 0.22 ? 1.0 : Math.max(0, 1 - (u - 0.22) / 0.36)
    paverMat.opacity = 0.96 * pFade
    if (paverRef.current) paverRef.current.visible = pFade > 0.01
    if (compassRef.current) {
      compassRef.current.visible = pFade > 0.01
      ;(compassRef.current.material as T.MeshBasicMaterial).opacity = 0.28 * pFade
    }

    // 3-point hero light fade
    const lFade = Math.max(0, 1 - u * 1.15)
    if (keyRef.current) keyRef.current.intensity = 90 * lFade
    if (rimRef.current) rimRef.current.intensity = 60 * lFade

    // Drifting ambient twilight motes inside the circle
    const motes = motesRef.current
    if (motes) {
      motes.visible = !reduced && pFade > 0.05
      ;(motes.material as T.PointsMaterial).opacity = 0.78 * pFade
      if (motes.visible) {
        const attr = motes.geometry.attributes.position as T.BufferAttribute
        const t = clock.elapsedTime
        for (let i = 0; i < 28; i++) {
          attr.setY(i, moteBaseY[i] + Math.sin(t * 0.8 + i * 1.3) * 0.38)
        }
        attr.needsUpdate = true
      }
    }
  })

  return (
    <group ref={group} name="start-spotlight-3d" userData={{ noReveal: true }}>
      {/* Warm amber hero key light + cool violet rim light sculpt the 4x4 bevels */}
      <pointLight ref={keyRef} position={[9.5, 6.8, 25.5]} color="#ffdcb8" intensity={90} distance={26} decay={1.5} />
      <pointLight ref={rimRef} position={[-1.0, 5.2, 13.5]} color="#a39eff" intensity={60} distance={24} decay={1.5} />

      {/* Crisp shadow-receiving showroom stone paver disc */}
      <mesh
        ref={paverRef}
        position={[REVEAL_CENTER.x, 0.055, REVEAL_CENTER.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        renderOrder={2}
        material={paverMat}
      >
        <circleGeometry args={[REVEAL_START_RADIUS + 0.04, 96]} />
      </mesh>
      {/* Subtle inner showroom compass arc */}
      <mesh
        ref={compassRef}
        position={[REVEAL_CENTER.x, 0.068, REVEAL_CENTER.z]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={3}
      >
        <ringGeometry args={[8.15, 8.26, 96]} />
        <meshBasicMaterial color="#6e5494" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      {/* Slow drifting lavender-gold ambient motes */}
      <points ref={motesRef} geometry={moteGeo} renderOrder={9}>
        <pointsMaterial color="#f5d4ff" size={0.22} sizeAttenuation transparent opacity={0.78} depthWrite={false} toneMapped={false} />
      </points>
      {/* Outer deep-plum neon 'x' / diagonal-grid floor + crisp glowing ring rim */}
      <mesh position={[REVEAL_CENTER.x, 0.09, REVEAL_CENTER.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8} frustumCulled={false}>
        <planeGeometry args={[1200, 1200]} />
        <shaderMaterial
          ref={matRef}
          vertexShader={spotVert}
          fragmentShader={spotFrag}
          uniforms={initialUniforms}
          transparent
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </mesh>
    </group>
  )
}
