import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { currentUi, useStore } from '../store'
import { car } from './carPhysics'

export const exhaust = { turbo: '#ff9d24', pad: '#1be6ff', stack: '#ff2b92', star: '#ffd86b' }
const exhaustCore = { turbo: '#fff5cc', pad: '#e8ffff', stack: '#ffc6ec', star: '#e8fbff' }

// EXACTLY 2 bold neon hero ribbons aligned straight to the wide rear LED taillight bars.
const lanes = [
  { x: -0.76, y: 0.90, z: -2.09 },
  { x: 0.76, y: 0.90, z: -2.09 },
]
const steps = 36

// Two perpendicular crossed strips per lane in one pooled dynamic buffer (1 draw call).
function pool() {
  const strips = lanes.length * 2
  const vertices = strips * steps * 2
  const position = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(vertices * 2), 2)
  const indices: number[] = []
  for (let s = 0; s < strips; s++) {
    for (let j = 0; j < steps; j++) {
      const i = (s * steps + j) * 2
      const u = j / (steps - 1)
      uv.setXY(i, u, 0)
      uv.setXY(i + 1, u, 1)
      if (j) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(indices)
  return {
    geometry,
    position,
    poses: Array.from({ length: steps }, () => new T.Matrix4()),
    point: new T.Vector3(),
    last: new T.Vector3(),
    count: 0,
    head: 0,
  }
}

const ribbonVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const ribbonFrag = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;

void main() {
  // Thick, silky neon beam profile with lush outer glow & crisp luminous core.
  float across = abs(vUv.y * 2.0 - 1.0);
  float glow = exp(-across * across * 2.6);
  float core = exp(-across * across * 11.5);

  // Smooth rounded head behind the taillight lens + gradual vapor tail fade.
  float headSoft = smoothstep(0.0, 0.045, vUv.x);
  float tailFade = pow(1.0 - vUv.x, 1.25);

  // Gentle high-speed energy shimmer traveling down the ribbon.
  float pulse = 0.88 + 0.12 * sin(vUv.x * 20.0 - uTime * 20.0);

  vec3 col = mix(uColor, uCore, clamp(core * 0.78, 0.0, 1.0));
  float alpha = (glow * 0.86 + core * 0.62) * headSoft * tailFade * pulse;
  if (alpha < 0.008) discard;
  gl_FragColor = vec4(col * uStrength * (1.05 + 0.25 * core), alpha);
}
`

export function BoostTrails({ vehicle }: { vehicle: RefObject<T.Group | null> }) {
  const mesh = useRef<T.Mesh<T.BufferGeometry, T.ShaderMaterial>>(null)
  const p = useMemo(pool, [])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])
  const uniforms = useMemo(
    () => ({
      uColor: { value: new T.Color(exhaust.stack) },
      uCore: { value: new T.Color(exhaustCore.stack) },
      uTime: { value: 0 },
      uStrength: { value: 1.25 },
    }),
    [],
  )
  useEffect(() => () => p.geometry.dispose(), [p])

  useFrame(({ clock }) => {
    const g = vehicle.current
    const m = mesh.current
    if (!g || !m || currentUi().simFrozen) return
    const kind = car.boostKind
    if (!kind || car.speed < 2) {
      p.count = 0
      m.visible = false
      return
    }
    const distance = p.last.distanceTo(g.position)
    if (distance > 4) p.count = 0
    if (!p.count || distance >= 0.22) {
      p.last.copy(g.position)
      p.head = (p.head + 1) % steps
      p.count = Math.min(steps, p.count + 1)
    }
    g.updateMatrix()
    p.poses[p.head].copy(g.matrix)
    m.visible = p.count > 1
    const starMode = useStore.getState().custom.trail === 'star' && useStore.getState().achievements.includes('starCourier')
    uniforms.uColor.value.set(starMode ? exhaust.star : exhaust[kind])
    uniforms.uCore.value.set(starMode ? exhaustCore.star : exhaustCore[kind])
    uniforms.uTime.value = reduced.matches ? 0 : clock.elapsedTime
    uniforms.uStrength.value = starMode ? 1.44 : kind === 'stack' ? 1.38 : kind === 'pad' ? 1.22 : 1.12

    const baseW = (kind === 'stack' ? 0.36 : kind === 'pad' ? 0.32 : 0.29)
    for (let l = 0; l < lanes.length; l++) {
      const lane = lanes[l]
      for (let orient = 0; orient < 2; orient++) {
        const strip = l * 2 + orient
        for (let j = 0; j < steps; j++) {
          const pose = p.poses[(p.head + steps - Math.min(j, p.count - 1)) % steps]
          const u = j / (steps - 1)
          const w = baseW * (1.0 - 0.58 * u)
          const ox = orient === 0 ? w : 0
          const oy = orient === 1 ? w * 0.72 : 0
          const i = (strip * steps + j) * 2
          p.point.set(lane.x - ox, lane.y - oy, lane.z).applyMatrix4(pose)
          p.position.setXYZ(i, p.point.x, p.point.y, p.point.z)
          p.point.set(lane.x + ox, lane.y + oy, lane.z).applyMatrix4(pose)
          p.position.setXYZ(i + 1, p.point.x, p.point.y, p.point.z)
        }
      }
    }
    p.position.needsUpdate = true
  })

  return (
    <mesh name="Dual neon taillight ribbons" ref={mesh} geometry={p.geometry} visible={false} frustumCulled={false}>
      <shaderMaterial
        vertexShader={ribbonVert}
        fragmentShader={ribbonFrag}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={T.AdditiveBlending}
        toneMapped={false}
        side={T.DoubleSide}
      />
    </mesh>
  )
}
