import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { useStore } from '../store'
import { SPAWN } from './worldData'
import { bake, brass, cedar, cream, half, ink, iron, light, ModelMesh, oak } from './district/Model'
import { barrel, bench, crate, lamp } from './district/Kit'

const gridVert = /* glsl */ `
varying vec2 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

const gridFrag = /* glsl */ `
uniform vec2 uCenter;
varying vec2 vWorld;
void main() {
  vec2 p = (vWorld - uCenter) * 0.28;
  vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
  float line = 1.0 - min(min(g.x, g.y), 1.0);

  // Subtle '+' cross ticks at cell centers
  vec2 c = fract(p) - 0.5;
  float crossX = (1.0 - smoothstep(0.015, 0.045, abs(c.y))) * (1.0 - smoothstep(0.07, 0.11, abs(c.x)));
  float crossY = (1.0 - smoothstep(0.015, 0.045, abs(c.x))) * (1.0 - smoothstep(0.07, 0.11, abs(c.y)));
  float mark = max(crossX, crossY) * 0.55;

  float dist = length(vWorld - uCenter);
  float fade = 1.0 - smoothstep(14.0, 56.0, dist);
  vec3 base = mix(vec3(0.08, 0.045, 0.14), vec3(0.22, 0.085, 0.26), smoothstep(8.0, 48.0, dist));
  vec3 wire = vec3(0.68, 0.42, 0.96) * (line * 0.42 + mark * 0.55) * fade;
  gl_FragColor = vec4(base + wire, 1.0);
}`

const domeVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const domeFrag = /* glsl */ `
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y * 1.15 + 0.08, 0.0, 1.0);
  vec3 horizon = vec3(0.28, 0.10, 0.30);
  vec3 mid = vec3(0.10, 0.055, 0.18);
  vec3 zenith = vec3(0.04, 0.028, 0.09);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.32, h));
  col = mix(col, zenith, smoothstep(0.28, 0.9, h));
  gl_FragColor = vec4(col, 1.0);
}`

function buildDioramaProps() {
  return bake((m) => {
    // Low-poly twisting cherry-blossom tree (local -X / -Z relative to car front 3/4 view)
    m.at([-3.8, 0, -2.1], 0.35, () => {
      m.rod('#462c35', [0, 0, 0], [0.25, 1.7, 0.1], 0.36, 0.25)
      m.rod('#462c35', [0.22, 1.55, 0.08], [0.85, 3.0, 0.35], 0.23, 0.14)
      m.rod('#462c35', [0.18, 1.65, 0.04], [-0.8, 3.1, -0.3], 0.21, 0.13)
      m.rod('#52333e', [0.15, 2.1, 0.06], [0.1, 3.7, -0.55], 0.18, 0.11)
      const blossoms: [number, number, number, number, string][] = [
        [0.05, 4.1, -0.1, 1.45, '#f295ae'],
        [1.15, 3.55, 0.55, 1.2, '#f9b2c4'],
        [-0.95, 3.55, -0.4, 1.15, '#e87f9f'],
        [-0.25, 4.55, 0.35, 1.05, '#ffc5d2'],
        [0.65, 4.35, -0.55, 1.0, '#f5a1b7'],
        [-1.35, 2.9, 0.35, 0.85, '#e07294'],
        [1.55, 3.15, -0.15, 0.82, '#ffaec2'],
      ]
      for (const [x, y, z, r, col] of blossoms) {
        m.jewel(col, [x, y, z], [r * 1.15, r * 0.72, r * 1.08])
      }
    })

    // Warm lantern post beside the Jeep (full teal roof cap & brass finial clear of top viewport edge)
    m.at([3.2, 0, 1.5], -0.4, () => {
      lamp(m, 2.35, light)
    })

    // Half-timbered low slat bench & sign backdrop behind the Jeep
    m.at([0.2, 0, -4.1], 0.12, () => {
      bench(m)
      m.box(cedar, [-2.2, 1.2, -0.5], [0.18, 2.4, 0.18])
      m.box(cedar, [2.2, 1.2, -0.5], [0.18, 2.4, 0.18])
      m.box(oak, [0, 2.0, -0.5], [4.7, 0.45, 0.12])
      m.box(brass, [0, 2.0, -0.42], [2.2, 0.18, 0.05])
    })

    // Cozy stacked crates, barrel & edge stones
    crate(m, 3.8, -1.6, 0)
    crate(m, 3.7, -1.6, 1.52)
    barrel(m, 4.8, -0.5)
    for (const [x, z, sx, sy, sz, c] of [
      [-4.9, 0.8, 0.85, 0.45, 0.75, '#4b385a'],
      [-4.4, 1.8, 0.55, 0.32, 0.52, '#624870'],
      [4.1, 2.8, 0.65, 0.34, 0.58, '#4e395c'],
      [-2.6, 3.7, 0.5, 0.28, 0.46, '#5c446e'],
    ] as const) {
      m.jewel(c, [x, sy * 0.45, z], [sx, sy, sz])
    }
    // Small sculpted tufts around the lantern & tree base
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const r = 4.5 + (i % 3) * 0.5
      if (Math.sin(a) > 0.35 && Math.cos(a) > -0.25) continue
      m.jewel(i % 2 ? '#4d3a68' : '#7b486e', [Math.cos(a) * r, 0.18, Math.sin(a) * r], [0.42, 0.36, 0.42])
    }
    // Extra brass rivet details on pad edge frame
    m.radial(12, 5.75, () => {
      m.box(iron, [0, 0.05, 0], [0.45, 0.12, 0.18])
      m.box(cream, [0, 0.11, 0], [0.18, 0.04, 0.1])
    })
  })
}

const PETALS = 42
const petalGeo = new T.PlaneGeometry(0.18, 0.11)
const petalDummy = new T.Object3D()

function FallingPetals() {
  const quality = useStore((s) => s.quality)
  const ref = useRef<T.InstancedMesh>(null)
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])
  const seeds = useMemo(() => Array.from({ length: PETALS }, (_, i) => ({
    x: -5.5 + ((i * 37) % 100) / 100 * 11,
    y: 0.4 + ((i * 53) % 100) / 100 * 5.2,
    z: -4.5 + ((i * 71) % 100) / 100 * 9,
    speed: 0.35 + ((i * 19) % 10) * 0.05,
    phase: i * 1.13,
  })), [])

  useFrame(({ clock }) => {
    const m = ref.current
    if (!m || quality === 'low') return
    const t = reduced.matches ? 0 : clock.elapsedTime
    for (let i = 0; i < PETALS; i++) {
      const s = seeds[i]
      const y = ((s.y - t * s.speed) % 5.6 + 5.6) % 5.6 + 0.15
      const x = s.x + Math.sin(t * 0.9 + s.phase) * 0.65
      const z = s.z + Math.cos(t * 0.7 + s.phase) * 0.45
      petalDummy.position.set(x, y, z)
      petalDummy.rotation.set(t * 1.2 + s.phase, t * 0.9 + s.phase, s.phase)
      petalDummy.scale.setScalar(0.8 + (i % 3) * 0.25)
      petalDummy.updateMatrix()
      m.setMatrixAt(i, petalDummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })

  if (quality === 'low') return null
  return (
    <instancedMesh ref={ref} args={[petalGeo, undefined, PETALS]}>
      <meshBasicMaterial color="#ffb3c6" side={T.DoubleSide} transparent opacity={0.88} />
    </instancedMesh>
  )
}

export function StartStage() {
  const started = useStore((s) => s.started)
  const quality = useStore((s) => s.quality)
  const model = useMemo(buildDioramaProps, [])
  const gridUniforms = useMemo(() => ({ uCenter: { value: new T.Vector2(SPAWN.x, SPAWN.z) } }), [])
  const starGeo = useMemo(() => {
    const g = new T.BufferGeometry()
    const n = 260
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = ((i * 73) % 360) * (Math.PI / 180)
      const v = 0.08 + (((i * 29) % 85) / 100)
      const r = 52
      pos[i * 3] = Math.cos(u) * Math.sqrt(1 - v * v) * r
      pos[i * 3 + 1] = v * r
      pos[i * 3 + 2] = Math.sin(u) * Math.sqrt(1 - v * v) * r
    }
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    return g
  }, [])
  useEffect(() => () => starGeo.dispose(), [starGeo])

  if (started) return null

  return (
    <group position={[SPAWN.x, SPAWN.y, SPAWN.z]} rotation={[0, SPAWN.h, 0]}>
      {/* Enclosed midnight-cherry sky dome hiding Dawn Plaza until start */}
      <color attach="background" args={['#10091e']} />
      <mesh renderOrder={-2}>
        <sphereGeometry args={[86, 24, 16]} />
        <shaderMaterial vertexShader={domeVert} fragmentShader={domeFrag} side={T.BackSide} depthWrite={false} fog={false} />
      </mesh>
      <points geometry={starGeo}>
        <pointsMaterial color="#f9e6ff" size={1.8} sizeAttenuation={false} transparent opacity={0.78} depthWrite={false} fog={false} />
      </points>

      {/* Opaque violet neon wireframe floor */}
      <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[140, 140]} />
        <shaderMaterial vertexShader={gridVert} fragmentShader={gridFrag} uniforms={gridUniforms} fog={false} />
      </mesh>

      {/* Round midnight-violet stone pad with glowing coral-lavender rim */}
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <cylinderGeometry args={[5.9, 6.2, 0.09, 48]} />
        <meshStandardMaterial color="#342347" roughness={0.68} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0.055, 0]} rotation={[half, 0, 0]}>
        <torusGeometry args={[5.92, 0.075, 8, 64]} />
        <meshBasicMaterial color="#ff8577" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.048, 0]} rotation={[half, 0, 0]}>
        <torusGeometry args={[6.08, 0.14, 6, 64]} />
        <meshBasicMaterial color="#a675ff" transparent opacity={0.42} depthWrite={false} toneMapped={false} />
      </mesh>

      {/* Diorama props (cherry tree, lantern, slat sign, crates, barrel, stones) */}
      <ModelMesh model={model} />
      <FallingPetals />

      {/* Warm amber lantern key & cool magenta-violet rim */}
      <pointLight position={[3.1, 3.3, 1.5]} color="#ffbe76" intensity={quality === 'low' ? 14 : 26} distance={15} decay={2} />
      <pointLight position={[-4.5, 4.8, -4.5]} color="#d46dff" intensity={quality === 'low' ? 12 : 24} distance={18} decay={2} />
      <pointLight position={[0.4, 2.2, 4.8]} color="#ffdfd4" intensity={quality === 'low' ? 6 : 10} distance={10} decay={2} />
    </group>
  )
}
