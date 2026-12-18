import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Mesh } from 'three'
import { placeBeside } from './roads'
import { car } from './carPhysics'
import { SECTION_ORDER } from './config'
import { useStore } from '../store'
import { sfx } from '../audio'

const QUIPS = [
  'That crate was minding the verge.',
  'The valley felt that one.',
  'Mail for nobody, now slightly airborne.',
  'The cones will stand back up. They always do.',
]

const spots = ['spoke-about', 'spoke-skills', 'ring-about-skills', 'spoke-projects'].map((id, i) => ({
  ...placeBeside(id, 0.32 + i * 0.05, (i % 2 ? 1 : -1) * 11),
  quip: QUIPS[i],
}))

export function Knockables() {
  const fallen = useRef(spots.map(() => 0))
  const monument = useRef(0)
  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta)
    spots.forEach((spot, i) => {
      if (fallen.current[i] > 0) {
        fallen.current[i] = Math.max(0, fallen.current[i] - dt)
        return
      }
      if (Math.abs(car.speed) > 8 && Math.hypot(car.x - spot.x, car.z - spot.z) < 2.2) {
        fallen.current[i] = 4
        sfx.bump()
        useStore.getState().toast(spot.quip)
      }
    })
    const done = SECTION_ORDER.every((id) => useStore.getState().visited.includes(id))
    const home = Math.hypot(car.x, car.z) < 8 && car.grounded && done
    monument.current = home ? monument.current + dt : 0
    if (monument.current > 1.4 && !useStore.getState().fastNav) {
      monument.current = 0
      useStore.getState().toast('The tower remembers every district.')
      useStore.setState({ fastNav: true })
    }
  })
  const meshes = useMemo(() => spots, [])
  return <>
    {meshes.map((spot, i) => <Knock key={spot.x} spot={spot} fallen={fallen} index={i} />)}
  </>
}

function Knock({ spot, fallen, index }: { spot: { x: number; y: number; z: number }; fallen: { current: number[] }; index: number }) {
  const ref = useRef<Mesh>(null)
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    const t = fallen.current[index]
    mesh.position.set(spot.x, spot.y + 0.45, spot.z)
    mesh.rotation.z = t > 0 ? Math.min(1.2, (4 - t) * 2) : 0
  })
  return <mesh ref={ref} castShadow>
    <boxGeometry args={[0.9, 0.9, 0.9]} />
    <meshStandardMaterial color={index % 2 ? '#e36b4a' : '#f0c14a'} />
  </mesh>
}
