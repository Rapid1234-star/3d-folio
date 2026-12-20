import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { useStore } from '../store'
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
uniform float uEchoR;
uniform float uEchoA;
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

  // Deep plum-indigo twilight floor matching Sky.tsx gradient (#1d1229)
  float rimGlow = exp(-max(0.0, dist - uRadius) / 8.5);
  float farVignette = smoothstep(uRadius, uRadius + 56.0, dist);
  vec3 baseCol = mix(vec3(0.118, 0.074, 0.172), vec3(0.114, 0.071, 0.161), farVignette);
  baseCol += vec3(0.12, 0.07, 0.30) * rimGlow * 0.65;

  // Calmer violet 'x' crosses (~20% dialed back far out so the turntable owns focus)
  float cell = 3.0;
  vec2 g = mod(vWorld + cell * 0.5, cell) - cell * 0.5;
  float dx = sdCross(g, 0.21, 0.030);
  float xCore = 1.0 - smoothstep(-0.02, 0.045, dx);
  float xHalo = exp(-max(0.0, dx) / 0.18) * 0.28;
  float xFade = (1.0 - smoothstep(uRadius + 14.0, uRadius + 58.0, dist)) * 0.78;
  vec3 xCol = mix(vec3(0.56, 0.30, 0.88), vec3(0.76, 0.50, 1.0), xCore);
  baseCol += xCol * (xCore * 0.64 + xHalo) * xFade;

  // Delicate warm dusty-rose/mauve diagonal grid lines
  float diagCell = 15.0;
  const float rs = 0.70710678;
  vec2 rd = vec2(vWorld.x * rs - vWorld.y * rs, vWorld.x * rs + vWorld.y * rs);
  vec2 dg = abs(mod(rd + diagCell * 0.5, diagCell) - diagCell * 0.5);
  float dLine = min(dg.x, dg.y);
  float lineCore = 1.0 - smoothstep(0.025, 0.085, dLine);
  float lineHalo = exp(-dLine / 0.24) * 0.18;
  vec3 lineCol = vec3(0.62, 0.39, 0.50);
  baseCol += lineCol * (lineCore * 0.44 + lineHalo) * xFade;

  // 2-layer synchronized neon ring edge: white-hot core + violet-to-cyan halo (no wobble!)
  float pulse = 0.96 + 0.04 * sin(uTime * 1.4);
  float ringCore = exp(-pow((dist - uRadius) / 0.15, 2.0)) * pulse;
  float ringViolet = exp(-pow((dist - uRadius) / 1.05, 2.0)) * 0.68 * pulse;
  float ringCyan = exp(-pow((dist - (uRadius - 0.55)) / 0.85, 2.0)) * 0.34 * pulse;
  vec3 ringCol = vec3(1.0, 0.97, 1.0) * ringCore * 1.5
    + vec3(0.72, 0.49, 1.0) * ringViolet * 0.92
    + vec3(0.45, 0.95, 1.0) * ringCyan * 0.78;

  // One subtle trailing echo shockwave ring chasing at 0.80x radius during expansion
  float echoCore = exp(-pow((dist - uEchoR) / 0.28, 2.0)) * uEchoA;
  float echoHalo = exp(-pow((dist - uEchoR) / 1.4, 2.0)) * uEchoA * 0.42;
  vec3 echoCol = mix(vec3(0.45, 0.95, 1.0), vec3(0.84, 0.62, 1.0), echoCore);

  float outerA = outside * 0.985;
  float ringA = clamp(ringCore + ringViolet + ringCyan + echoCore + echoHalo, 0.0, 1.0);
  float a = clamp(max(outerA, ringA) * uFade, 0.0, 1.0);
  if (a < 0.005) discard;

  vec3 col = baseCol * outerA + ringCol + echoCol * (echoCore + echoHalo);
  col /= max(a / max(uFade, 0.001), 0.001);
  gl_FragColor = vec4(col, a);
}`

/** Dark velvet slate-plum showroom turntable shader with compass rings, ticks, chevrons, underglow & amber lantern pools. */
const turntableVert = /* glsl */ `
varying vec2 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

const turntableFrag = /* glsl */ `
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uCar;
uniform vec3 uAccent;
uniform float uFade;
varying vec2 vWorld;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 d = vWorld - uCenter;
  float dist = length(d);
  if (dist > uRadius + 0.05) discard;

  // Satin beveled dark velvet slate-plum stone tiles (#241932 -> #312242)
  float tileSize = 1.85;
  vec2 tid = floor(vWorld / tileSize);
  vec2 tf = fract(vWorld / tileSize);
  float edge = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
  float bevel = smoothstep(0.0, 0.075, edge);
  float grout = 1.0 - smoothstep(0.015, 0.042, edge);
  float tv = hash21(tid);
  vec3 tileCol = mix(vec3(0.141, 0.098, 0.196), vec3(0.196, 0.137, 0.263), tv * 0.72 + 0.28 * bevel);
  tileCol = mix(tileCol, vec3(0.086, 0.055, 0.125), grout * 0.85);

  // Subtle rim vignette grounding the showroom turntable
  float vig = smoothstep(uRadius * 0.35, uRadius, dist);
  tileCol *= mix(1.08, 0.76, vig);

  // Dual crisp concentric compass rings + fine degree ticks (drawn cleanly in shader — zero z-fighting!)
  float ring1 = exp(-pow((dist - 8.15) / 0.045, 2.0)) * 0.34;
  float ring2 = exp(-pow((dist - 10.65) / 0.035, 2.0)) * 0.22;
  float ang = atan(d.y, d.x);
  float tickBand = smoothstep(10.30, 10.34, dist) * (1.0 - smoothstep(10.62, 10.66, dist));
  float tickPattern = smoothstep(0.92, 0.985, cos(ang * 36.0));
  float ticks = tickBand * tickPattern * 0.24;
  tileCol += vec3(0.72, 0.60, 0.94) * (ring1 + ring2 + ticks);

  // Subtle starting-grid chevrons pointing forward along car heading toward AAYAN DESAI
  vec2 cp = vWorld - uCar;
  float chevBand = step(abs(cp.x + 0.3), 1.35) * step(-9.2, cp.y) * step(cp.y, -2.5);
  float chZ = mod(cp.y + abs(cp.x + 0.3) * 0.62, 2.1);
  float chev = (1.0 - smoothstep(0.08, 0.20, abs(chZ - 1.05))) * chevBand * smoothstep(-9.2, -5.5, cp.y) * 0.16;
  tileCol += uAccent * chev;

  // Soft accent-tinted ground underglow directly beneath the 4x4 tires
  float carDist = length((vWorld - uCar) * vec2(1.0, 0.78));
  float underglow = exp(-carDist * carDist / 5.4) * 0.30;
  tileCol += uAccent * underglow;

  // Warm amber floor light pools beneath the two permanent hub lanterns (-3.2, 11.2) & (8.2, 8.6)
  float l1 = exp(-dot(vWorld - vec2(-3.2, 11.2), vWorld - vec2(-3.2, 11.2)) / 15.0);
  float l2 = exp(-dot(vWorld - vec2(8.2, 8.6), vWorld - vec2(8.2, 8.6)) / 15.0);
  tileCol += vec3(1.0, 0.68, 0.28) * (l1 + l2) * 0.36;

  // Subtle cyan/violet bounce right inside the glowing rim
  float innerRim = exp(-(uRadius - dist) / 2.2) * 0.26;
  tileCol += mix(vec3(0.45, 0.95, 1.0), vec3(0.76, 0.56, 1.0), 0.55) * innerRim;

  gl_FragColor = vec4(tileCol, 0.94 * uFade);
}`

/**
 * True 3D world-space Midnight Showroom Turntable locked strictly to reveal.ts:
 * - Writes DIRECTLY to matRef.current.uniforms (avoids Three.js UniformsUtils.clone bug!)
 * - Dark velvet slate-plum shader floor (compass rings, ticks, chevrons, accent underglow, lantern pools)
 * - 2-layer white/violet-cyan rim + 1 subtle trailing echo ring (zero wobble)
 */
export function StartSpotlight3D() {
  const accent = useStore((s) => s.custom.accent)
  const group = useRef<T.Group>(null)
  const outerMatRef = useRef<T.ShaderMaterial>(null)
  const floorMatRef = useRef<T.ShaderMaterial>(null)
  const keyRef = useRef<T.PointLight>(null)
  const rimRef = useRef<T.PointLight>(null)
  const motesRef = useRef<T.Points>(null)

  const outerInitial = useMemo(() => ({
    uCenter: { value: new T.Vector2(REVEAL_CENTER.x, REVEAL_CENTER.z) },
    uRadius: { value: REVEAL_START_RADIUS },
    uEchoR: { value: REVEAL_START_RADIUS },
    uEchoA: { value: 0 },
    uFade: { value: 1.0 },
    uTime: { value: 0 },
  }), [])

  const floorInitial = useMemo(() => ({
    uCenter: { value: new T.Vector2(REVEAL_CENTER.x, REVEAL_CENTER.z) },
    uRadius: { value: REVEAL_START_RADIUS },
    uCar: { value: new T.Vector2(6, 23) },
    uAccent: { value: new T.Color('#26d4d6') },
    uFade: { value: 1.0 },
  }), [])

  const moteGeo = useMemo(() => {
    const count = 28
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 * 2.3
      const rad = 2.6 + ((i * 37) % 100) / 100 * 7.8
      pos[i * 3] = REVEAL_CENTER.x + Math.cos(a) * rad
      pos[i * 3 + 1] = 0.6 + ((i * 53) % 100) / 100 * 3.6
      pos[i * 3 + 2] = REVEAL_CENTER.z + Math.sin(a) * rad
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    return g
  }, [])
  const moteBaseY = useMemo(() => Float32Array.from({ length: 28 }, (_, i) => 0.6 + ((i * 53) % 100) / 100 * 3.6), [])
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
    // One subtle trailing echo ring (0.80x radius, alpha <= 0.28, fades fully to 0 before u = 0.85)
    const echoActive = u > 0.08 && u < 0.85 && !reduced
    const echoA = echoActive ? Math.sin(((u - 0.08) / 0.77) * Math.PI) * 0.28 : 0

    const om = outerMatRef.current
    if (om) {
      om.uniforms.uCenter.value.set(REVEAL_CENTER.x, REVEAL_CENTER.z)
      om.uniforms.uRadius.value = r
      om.uniforms.uEchoR.value = REVEAL_START_RADIUS + (r - REVEAL_START_RADIUS) * 0.8
      om.uniforms.uEchoA.value = echoA
      om.uniforms.uFade.value = fade
      om.uniforms.uTime.value = clock.elapsedTime
    }

    const pFade = u < 0.20 ? 1.0 : Math.max(0, 1 - (u - 0.20) / 0.34)
    const fm = floorMatRef.current
    if (fm) {
      fm.uniforms.uCenter.value.set(REVEAL_CENTER.x, REVEAL_CENTER.z)
      fm.uniforms.uRadius.value = r
      fm.uniforms.uAccent.value.set(accent)
      fm.uniforms.uFade.value = pFade
    }

    // Balanced warm/cool hero key + rim (lower intensity so velvet turntable stays moody!)
    const lFade = Math.max(0, 1 - u * 1.15)
    if (keyRef.current) keyRef.current.intensity = 42 * lFade
    if (rimRef.current) rimRef.current.intensity = 34 * lFade

    const motes = motesRef.current
    if (motes) {
      motes.visible = !reduced && pFade > 0.05
      ;(motes.material as T.PointsMaterial).opacity = 0.65 * pFade
      if (motes.visible) {
        const attr = motes.geometry.attributes.position as T.BufferAttribute
        const t = clock.elapsedTime
        for (let i = 0; i < 28; i++) {
          attr.setY(i, moteBaseY[i] + Math.sin(t * 0.8 + i * 1.3) * 0.34)
        }
        attr.needsUpdate = true
      }
    }
  })

  return (
    <group ref={group} name="start-spotlight-3d" userData={{ noReveal: true }}>
      <pointLight ref={keyRef} position={[9.2, 6.2, 26.2]} color="#ffd5aa" intensity={42} distance={24} decay={1.6} />
      <pointLight ref={rimRef} position={[-1.5, 4.8, 13.5]} color="#9d96ff" intensity={34} distance={22} decay={1.6} />

      {/* Dark velvet slate-plum showroom turntable (single shader, zero z-fighting, zero extra draw calls!) */}
      <mesh position={[REVEAL_CENTER.x, 0.04, REVEAL_CENTER.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <circleGeometry args={[REVEAL_START_RADIUS + 0.08, 96]} />
        <shaderMaterial
          ref={floorMatRef}
          vertexShader={turntableVert}
          fragmentShader={turntableFrag}
          uniforms={floorInitial}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>
      {/* Slow drifting lavender ambient motes */}
      <points ref={motesRef} geometry={moteGeo} renderOrder={9}>
        <pointsMaterial color="#f5d4ff" size={0.20} sizeAttenuation transparent opacity={0.65} depthWrite={false} toneMapped={false} />
      </points>
      {/* Outer deep-plum neon 'x' / diagonal-grid floor + 2-layer white/violet-cyan rim + trailing echo */}
      <mesh position={[REVEAL_CENTER.x, 0.09, REVEAL_CENTER.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8} frustumCulled={false}>
        <planeGeometry args={[1200, 1200]} />
        <shaderMaterial
          ref={outerMatRef}
          vertexShader={spotVert}
          fragmentShader={spotFrag}
          uniforms={outerInitial}
          transparent
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </mesh>
    </group>
  )
}
