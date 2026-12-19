import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { placeBeside, roadClearance } from './roads'
import { terrainHeight } from './terrainData'
import { car } from './carPhysics'
import { SECTION_ORDER } from './config'
import { currentUi, useStore } from '../store'
import { sfx } from '../audio'
import { Explosions, triggerExplosion } from './Explosions'

const QUIPS = [
  'That crate was minding the verge.',
  'The valley felt that one.',
  'Mail for nobody, now slightly airborne.',
  'The cones will stand back up. They always do.',
  'Special delivery: gravity.',
  'Roadside safety: temporarily optional.',
  'Mind the barrels!',
  'Express lane cleared.',
]

type PropKind = 'cone' | 'crate' | 'barrel' | 'mailbox' | 'hazard'
interface PropDef {
  kind: PropKind
  x: number
  y: number
  z: number
  quip: string
}

const RAW_SPECS: { road: string; t: number; side: number; kind: PropKind }[] = [
  { road: 'spoke-about', t: 0.28, side: -10.5, kind: 'crate' },
  { road: 'spoke-about', t: 0.30, side: -10.5, kind: 'hazard' },
  { road: 'spoke-about', t: 0.32, side: -10.5, kind: 'cone' },
  { road: 'spoke-skills', t: 0.34, side: 10.5, kind: 'hazard' },
  { road: 'spoke-skills', t: 0.36, side: 10.5, kind: 'barrel' },
  { road: 'ring-about-skills', t: 0.42, side: -9.5, kind: 'cone' },
  { road: 'spoke-projects', t: 0.36, side: -10.5, kind: 'hazard' },
  { road: 'spoke-projects', t: 0.38, side: -10.5, kind: 'crate' },
  { road: 'spoke-education', t: 0.40, side: 10.5, kind: 'barrel' },
  { road: 'spoke-contact', t: 0.45, side: -10.5, kind: 'mailbox' },
  { road: 'spoke-resume', t: 0.48, side: 10.5, kind: 'hazard' },
  { road: 'spoke-resume', t: 0.50, side: 10.5, kind: 'cone' },
]

const SPOTS: PropDef[] = RAW_SPECS.map((spec, i) => {
  const p = placeBeside(spec.road, spec.t, spec.side)
  return { kind: spec.kind, x: p.x, z: p.z, y: terrainHeight(p.x, p.z), quip: QUIPS[i % QUIPS.length] }
}).filter((p) => roadClearance(p.x, p.z) >= 2.0)

interface BodyState {
  active: boolean
  age: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  rx: number; rz: number
  vrx: number; vrz: number
}

function PropModel({ kind }: { kind: PropKind }) {
  if (kind === 'cone') {
    return (
      <>
        <mesh position={[0, 0.06, 0]} castShadow><boxGeometry args={[0.72, 0.12, 0.72]} /><meshStandardMaterial color="#2a243d" roughness={0.85} /></mesh>
        <mesh position={[0, 0.56, 0]} castShadow><coneGeometry args={[0.28, 0.92, 8]} /><meshStandardMaterial color="#ff6f48" roughness={0.55} /></mesh>
        <mesh position={[0, 0.52, 0]}><cylinderGeometry args={[0.17, 0.21, 0.16, 8]} /><meshStandardMaterial color="#fff6e0" roughness={0.5} /></mesh>
      </>
    )
  }
  if (kind === 'barrel') {
    return (
      <>
        <mesh position={[0, 0.56, 0]} castShadow><cylinderGeometry args={[0.38, 0.38, 1.12, 10]} /><meshStandardMaterial color="#2b8fa3" roughness={0.6} /></mesh>
        <mesh position={[0, 0.56, 0]}><cylinderGeometry args={[0.40, 0.40, 0.16, 10]} /><meshStandardMaterial color="#ffd166" roughness={0.5} /></mesh>
      </>
    )
  }
  if (kind === 'hazard') {
    return (
      <>
        <mesh position={[0, 0.58, 0]} castShadow><cylinderGeometry args={[0.42, 0.42, 1.16, 10]} /><meshStandardMaterial color="#e84a45" roughness={0.48} /></mesh>
        <mesh position={[0, 0.72, 0]}><cylinderGeometry args={[0.44, 0.44, 0.16, 10]} /><meshStandardMaterial color="#ffd166" emissive="#ff9f40" emissiveIntensity={0.45} roughness={0.4} /></mesh>
        <mesh position={[0, 0.42, 0]}><cylinderGeometry args={[0.44, 0.44, 0.14, 10]} /><meshStandardMaterial color="#2b2140" roughness={0.8} /></mesh>
      </>
    )
  }
  if (kind === 'mailbox') {
    return (
      <>
        <mesh position={[0, 0.55, 0]} castShadow><cylinderGeometry args={[0.09, 0.11, 1.1, 8]} /><meshStandardMaterial color="#6b4436" roughness={0.9} /></mesh>
        <mesh position={[0, 1.18, 0]} castShadow><boxGeometry args={[0.46, 0.36, 0.68]} /><meshStandardMaterial color="#e85b49" roughness={0.55} /></mesh>
        <mesh position={[0.26, 1.24, 0]}><boxGeometry args={[0.06, 0.24, 0.12]} /><meshStandardMaterial color="#ffd166" /></mesh>
      </>
    )
  }
  return (
    <>
      <mesh position={[0, 0.48, 0]} castShadow><boxGeometry args={[0.96, 0.96, 0.96]} /><meshStandardMaterial color="#c48a52" roughness={0.85} /></mesh>
      <mesh position={[0, 0.48, 0]}><boxGeometry args={[1.02, 0.16, 1.02]} /><meshStandardMaterial color="#7d4f2d" roughness={0.9} /></mesh>
    </>
  )
}

export function Knockables() {
  const refs = useRef<(Group | null)[]>([])
  const bodies = useMemo<BodyState[]>(() => SPOTS.map((s) => ({
    active: false, age: 0, x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, vrx: 0, vrz: 0,
  })), [])
  const monumentTimer = useRef(0)
  const monumentLatched = useRef(false)

  useFrame((_, delta) => {
    const st = useStore.getState()
    if (st.mode !== 'hub' || currentUi(st).simFrozen) return
    const dt = Math.min(0.05, delta)

    for (let i = 0; i < SPOTS.length; i++) {
      const spot = SPOTS[i]
      const b = bodies[i]
      const g = refs.current[i]
      if (!g) continue
      if (!b.active) {
        if (Math.abs(car.speed) > 6 && Math.hypot(car.x - spot.x, car.z - spot.z) < 2.35 && car.y < spot.y + 2.5) {
          b.active = true
          b.age = 0
          b.x = spot.x; b.y = spot.y; b.z = spot.z
          const dx = spot.x - car.x, dz = spot.z - car.z
          const len = Math.hypot(dx, dz) || 1
          b.vx = car.vx * 0.45 + (dx / len) * 6.5
          b.vz = car.vz * 0.45 + (dz / len) * 6.5
          b.vy = 7.5 + Math.min(6, Math.abs(car.speed) * 0.14)
          b.vrx = 4 + (i % 3) * 1.5
          b.vrz = (i % 2 ? 1 : -1) * 5
          if (spot.kind === 'hazard') {
            triggerExplosion(spot.x, spot.y, spot.z, '#ff6854')
            st.toast('BOOM! Hazard barrel cleared.')
            g.visible = false
          } else {
            triggerExplosion(spot.x, spot.y, spot.z, spot.kind === 'barrel' ? '#45b8cc' : '#e0a56b')
            st.toast(spot.quip)
          }
          sfx.bump()
        }
        g.position.set(spot.x, spot.y, spot.z)
        g.rotation.set(0, i * 0.5, 0)
        continue
      }
      b.age += dt
      if (b.age < 4.5) {
        b.vy -= 26 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.z += b.vz * dt
        const floor = terrainHeight(b.x, b.z)
        if (b.y < floor) {
          b.y = floor
          b.vy = Math.abs(b.vy) * 0.36
          b.vx *= 0.72
          b.vz *= 0.72
          b.vrx *= 0.72
          b.vrz *= 0.72
        }
        b.rx += b.vrx * dt
        b.rz += b.vrz * dt
        g.position.set(b.x, b.y, b.z)
        g.rotation.set(b.rx, i * 0.5, b.rz)
      } else if (Math.hypot(car.x - spot.x, car.z - spot.z) > 4.5) {
        b.active = false
        b.age = 0
        g.visible = true
        g.position.set(spot.x, spot.y, spot.z)
        g.rotation.set(0, i * 0.5, 0)
      }
    }

    // Dawn Beacon Monument Kiosk trigger — sits cleanly OUTSIDE the 8.1m collider barrier (8.0..13.5m).
    const done = SECTION_ORDER.every((id) => st.visited.includes(id))
    const dist = Math.hypot(car.x, car.z)
    if (dist > 15) monumentLatched.current = false
    const inRing = done && car.grounded && dist >= 7.8 && dist <= 13.5 && !monumentLatched.current
    monumentTimer.current = inRing ? monumentTimer.current + dt : 0
    if (monumentTimer.current >= 1.5) {
      monumentTimer.current = 0
      monumentLatched.current = true
      useStore.setState({ monumentOpen: true, paused: false })
      st.toast('Dawn Monument opened!')
    }
  })

  return <>
    <Explosions />
    {SPOTS.map((spot, i) => (
      <group key={i} ref={(el) => { refs.current[i] = el }} position={[spot.x, spot.y, spot.z]}>
        <PropModel kind={spot.kind} />
      </group>
    ))}
  </>
}
