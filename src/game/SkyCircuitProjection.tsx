import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { circuitPts } from './circuitData'
import { CIRCUIT_ORIGIN, SECTION_ORDER } from './config'
import { useStore } from '../store'

/**
 * Distant intact aerial projection of the real Skyline Circuit loop suspended above Dawn Plaza.
 * Offline/dormant (< 7/7) awaiting power -> energized/online (>= 7/7).
 * Zero physics in hub mode; exactly 3 draw calls (deck, glowing rail halo, 6 pylon beacons).
 */
export function SkyCircuitProjection() {
  const powered = useStore((s) => SECTION_ORDER.every((k) => s.visited.includes(k)))
  const deckMat = useRef<T.MeshBasicMaterial>(null)
  const railMat = useRef<T.MeshBasicMaterial>(null)
  const pylonRef = useRef<T.InstancedMesh>(null)
  const pylonMat = useRef<T.MeshBasicMaterial>(null)
  const root = useRef<T.Group>(null)

  const { deckGeo, railGeo, pylonGeo, pylonMatrices } = useMemo(() => {
    const scale = 0.48
    const pts: T.Vector3[] = []
    for (let i = 0; i < circuitPts.length; i += 3) {
      const p = circuitPts[i]
      pts.push(new T.Vector3(
        (p.x - CIRCUIT_ORIGIN.x) * scale,
        0,
        (p.z - CIRCUIT_ORIGIN.z) * scale,
      ))
    }
    const curve = new T.CatmullRomCurve3(pts, true)
    const dGeo = new T.TubeGeometry(curve, 96, 1.35, 5, true)
    dGeo.scale(1, 0.25, 1)
    const rGeo = new T.TubeGeometry(curve, 96, 0.28, 4, true)
    const pGeo = new T.CylinderGeometry(0.45, 0.9, 5.5, 6)

    const matrices: T.Matrix4[] = []
    const dummy = new T.Object3D()
    for (let i = 0; i < 6; i++) {
      const v = curve.getPointAt(i / 6)
      dummy.position.set(v.x, v.y + 2.8, v.z)
      dummy.updateMatrix()
      matrices.push(dummy.matrix.clone())
    }
    return { deckGeo: dGeo, railGeo: rGeo, pylonGeo: pGeo, pylonMatrices: matrices }
  }, [])

  useEffect(() => {
    const m = pylonRef.current
    if (m) {
      pylonMatrices.forEach((mat, i) => m.setMatrixAt(i, mat))
      m.instanceMatrix.needsUpdate = true
    }
  }, [pylonMatrices])

  useEffect(() => () => {
    deckGeo.dispose()
    railGeo.dispose()
    pylonGeo.dispose()
  }, [deckGeo, railGeo, pylonGeo])

  const cDeck = useMemo(() => new T.Color(), [])
  const cRail = useMemo(() => new T.Color(), [])
  const cOffDeck = useMemo(() => new T.Color('#342e52'), [])
  const cOnDeck = useMemo(() => new T.Color('#fff1de'), [])
  const cOffRail = useMemo(() => new T.Color('#5a517d'), [])
  const cOnRail = useMemo(() => new T.Color('#2ef2e6'), [])
  const cOffPylon = useMemo(() => new T.Color('#776d96'), [])
  const cOnPylon = useMemo(() => new T.Color('#ffd166'), [])
  const charge = useRef(powered ? 1 : 0)

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const target = powered ? 1 : 0
    charge.current += (target - charge.current) * Math.min(1, dt * 1.4)
    const k = charge.current
    const pulse = 0.85 + 0.15 * Math.sin(clock.elapsedTime * 2.2)
    if (root.current) root.current.rotation.y = clock.elapsedTime * 0.025
    if (deckMat.current) {
      cDeck.copy(cOffDeck).lerp(cOnDeck, k)
      deckMat.current.color.copy(cDeck)
      deckMat.current.opacity = 0.42 + 0.42 * k
    }
    if (railMat.current) {
      cRail.copy(cOffRail).lerp(cOnRail, k)
      railMat.current.color.copy(cRail).multiplyScalar(1 + 0.25 * k * pulse)
      railMat.current.opacity = 0.38 + 0.56 * k
    }
    if (pylonMat.current) {
      cDeck.copy(cOffPylon).lerp(cOnPylon, k)
      pylonMat.current.color.copy(cDeck)
      pylonMat.current.opacity = 0.45 + 0.5 * k
    }
  })

  return (
    <group ref={root} position={[0, 88, -6]} name="sky-circuit-projection">
      <mesh geometry={deckGeo} frustumCulled={false}>
        <meshBasicMaterial ref={deckMat} color="#342e52" transparent opacity={0.42} depthWrite={false} fog={false} />
      </mesh>
      <mesh geometry={railGeo} position={[0, 0.8, 0]} frustumCulled={false}>
        <meshBasicMaterial ref={railMat} color="#5a517d" transparent opacity={0.38} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
      <instancedMesh ref={pylonRef} args={[pylonGeo, undefined, 6]} frustumCulled={false}>
        <meshBasicMaterial ref={pylonMat} color="#776d96" transparent opacity={0.45} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
    </group>
  )
}
