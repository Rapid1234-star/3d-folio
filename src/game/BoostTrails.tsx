import { useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { currentUi } from '../store'
import { car } from './carPhysics'

export const exhaust = { turbo: '#ffab24', pad: '#27edff', stack: '#ff3899' }
const lanes = [-1.08, -.64, .64, 1.08]
const steps = 24

// One strip per rear light and exhaust, sharing a single dynamic vertex buffer.
function pool() {
  const vertices = lanes.length * steps * 2
  const position = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage)
  const color = new T.BufferAttribute(new Float32Array(vertices * 4), 4)
  const indices = []
  for (let i = 0; i < vertices; i += 2) {
    const j = (i / 2) % steps
    const alpha = (1 - j / (steps - 1)) ** 1.3
    color.setXYZW(i, 1, 1, 1, alpha)
    color.setXYZW(i + 1, 1, 1, 1, alpha)
    if (j) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  geometry.setIndex(indices)
  return { geometry, position, poses: Array.from({ length: steps }, () => new T.Matrix4()),
    point: new T.Vector3(), last: new T.Vector3(), count: 0, head: 0 }
}

export function BoostTrails({ vehicle }: { vehicle: RefObject<T.Group | null> }) {
  const mesh = useRef<T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>>(null)
  const p = useMemo(pool, [])
  useFrame(() => {
    const g = vehicle.current, m = mesh.current
    if (!g || !m || currentUi().simFrozen) return
    const kind = car.boostKind
    if (!kind || car.speed < 2) {
      p.count = 0
      m.visible = false
      return
    }
    const distance = p.last.distanceTo(g.position)
    if (distance > 4) p.count = 0
    if (!p.count || distance >= .36) {
      p.last.copy(g.position)
      p.head = (p.head + 1) % steps
      p.count = Math.min(steps, p.count + 1)
    }
    g.updateMatrix()
    p.poses[p.head].copy(g.matrix)
    m.visible = p.count > 1
    m.material.color.set(exhaust[kind])
    for (let lane = 0; lane < lanes.length; lane++) {
      const x = lanes[lane], y = Math.abs(x) > 1 ? .93 : .46
      for (let j = 0; j < steps; j++) {
        const pose = p.poses[(p.head + steps - Math.min(j, p.count - 1)) % steps]
        const w = (kind === 'stack' ? .17 : .125) * (1 - j / (steps - 1))
        const i = (lane * steps + j) * 2
        p.point.set(x - w, y - w * .5, -2.16).applyMatrix4(pose)
        p.position.setXYZ(i, p.point.x, p.point.y, p.point.z)
        p.point.set(x + w, y + w * .5, -2.16).applyMatrix4(pose)
        p.position.setXYZ(i + 1, p.point.x, p.point.y, p.point.z)
      }
    }
    p.position.needsUpdate = true
  })
  return <mesh name="Four rear ribbons" ref={mesh} geometry={p.geometry} visible={false} frustumCulled={false}>
    <meshBasicMaterial transparent vertexColors depthWrite={false} toneMapped={false} side={T.DoubleSide} forceSinglePass />
  </mesh>
}
