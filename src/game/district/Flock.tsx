import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { currentUi, live, useStore } from '../../store'
import type { IslandDef } from '../config'
import { brass, cream, ink, pi, red, tau } from './Model'

/** Gulls glide over the water; paired, independently hinged wings share one draw. */
export function Flock({ isl }: { isl: IslandDef }) {
  const gulls = isl.id === 'contact' || isl.id === 'about'
  const ref = useRef<T.InstancedMesh>(null)
  const count = gulls ? 6 : 12
  const wing = useMemo(() => {
    const points = gulls
      ? [0, 0, -0.37, 0.43, 0.23, -0.28, 1.55, 0.11, -0.54, 0.7, 0.32, 0.12, 0.16, 0.08, 0.19, 0, 0, 0.46]
      : [
          0, 0, -0.19, 0.14, 0, -0.29, 0.23, 0, -0.21, 0.14, 0, -0.03, 0.31, 0, 0.16, 0.26, 0, 0.31, 0.05, 0, 0.14, 0,
          0, 0.04,
        ]
    const g = new T.BufferGeometry()
    const colors: number[] = []
    for (let i = 0; i < points.length / 3; i++) {
      const c = new T.Color(gulls ? (i === 2 ? ink : cream) : i % 3 ? brass : red)
      colors.push(c.r, c.g, c.b)
    }
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(gulls ? [0, 1, 3, 1, 2, 3, 0, 3, 4, 0, 4, 5] : [0, 1, 3, 1, 2, 3, 3, 4, 6, 4, 5, 6, 0, 3, 6, 0, 6, 7])
    g.computeVertexNormals()
    return g
  }, [gulls])
  const pose = useMemo(() => new T.Object3D(), [])
  useFrame(({ clock, camera }) => {
    const mesh = ref.current
    const st = useStore.getState()
    if (!mesh || st.mode !== 'hub' || currentUi(st).simFrozen) return
    mesh.visible =
      Math.abs(live.hour - 12) < 6.8 &&
      Math.hypot(camera.position.x - isl.x, camera.position.z - isl.z) < (gulls ? 154 : 52)
    if (!mesh.visible) return
    for (let i = 0; i < count; i++) {
      const t = clock.elapsedTime + i * 3.56
      const a = gulls ? t * 0.19 + i * 0.31 : t * 0.65 + (i * tau) / count
      const r = gulls ? 24 + i * 1.45 : 15 + Math.sin(i * 14 + t) * 4
      const y = gulls ? 22 + Math.cos(t * 0.53) * 2 + i : 1.44 + Math.sin(1.7 * t) * 0.68
      const flap = gulls
        ? 0.09 + 0.41 * Math.sin(t * 5) * Math.max(0, Math.cos(t * 0.79))
        : 0.65 + 0.67 * Math.sin(t * 21)
      pose.position.set(r * Math.sin(a), y, r * Math.cos(a))
      for (let side = 0; side < 2; side++) {
        pose.rotation.set(0, a + pi / 2, side ? pi - flap : flap, 'YXZ')
        pose.updateMatrix()
        mesh.setMatrixAt(i * 2 + side, pose.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[wing, undefined, count * 2]} frustumCulled={false} castShadow={gulls}>
      <meshStandardMaterial vertexColors flatShading side={T.DoubleSide} />
    </instancedMesh>
  )
}
