import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { BOOST_PADS, CHECKPOINTS, CIRCUIT_N, GAP, TRACK_W, TRACK_Y, bank, ptAt, registerCircuit, roadPoint } from './circuitData'
import { G, glow, toon } from './materials'
import { car, PAD_SECONDS } from './carPhysics'
import { CarModel } from './Car'
import { GHOST_STRIDE, ghost, openGhost, updateLift, updateRace } from './raceControl'
import { currentUi, live, useStore } from '../store'
import { sfx } from '../audio'
import { Label } from './props'
import { Skyline } from './Skyline'
import { LAPS } from './config'

const cream = '#fff2d4', coral = '#ff7059', ink = '#393752', honey = '#ffbf4b'
const half = TRACK_W / 2

/** One vertex-coloured mesh for deck, paint, crash barriers and edge trim. */
function buildRibbon() {
  const pos: number[] = [], col: number[] = []
  const tint = new THREE.Color()
  function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: string) {
    tint.set(color)
    for (const p of [a, b, c, b, d, c]) {
      pos.push(p.x, p.y, p.z)
      col.push(tint.r, tint.g, tint.b)
    }
  }
  for (let i = 0; i < CIRCUIT_N; i++) {
    if (GAP.has(i)) continue
    const j = (i + 1) % CIRCUIT_N
    const strip = (a: number, b: number, y: number, color: string, y2 = y) =>
      quad(roadPoint(i, a, y), roadPoint(i, b, y2), roadPoint(j, a, y), roadPoint(j, b, y2), color)
    const ramp = GAP.has(i + 1) || GAP.has(i + 2) || GAP.has(i + 3)
    // Narrower strips keep the change in crossfall smooth on the twisted deck.
    for (let lane = -3; lane < 3; lane++) {
      strip((lane + 1) * half / 3, lane * half / 3, 0,
        ramp ? coral : ['#575877', '#61617d', '#666681', '#666681', '#61617d', '#575877'][lane + 3])
    }
    strip(-half, half, -1.7, ink)
    if (GAP.has(j) || GAP.has(i - 1)) {
      const k = GAP.has(j) ? j : i
      quad(roadPoint(k, half), roadPoint(k, -half), roadPoint(k, half, -1.7), roadPoint(k, -half, -1.7), honey)
    }
    for (const s of [-1, 1]) {
      const edge = half * s
      strip(edge, edge, -1.7, ink, 0)
      strip(edge, edge, -1.35, honey, -1.1)
      strip(edge, edge - 1.55 * s, 0.025, i % 2 ? coral : cream)
      strip(edge - 1.8 * s, edge - 2 * s, 0.03, cream)
      if (i % 3 === 0 && !ramp) strip(s * 5.55, s * 5.8, 0.035, '#efe4d0')
      const inner = edge - 0.35 * s
      strip(inner, inner, 0, ink, 1.18)
      strip(inner, inner, 0.45, i % 6 ? '#65cfc4' : honey, 0.9)
      strip(edge, edge, 0, '#51728a', 1.18)
      strip(edge, inner, 1.18, cream)
      if (ramp) {
        const mid = (off: number) => roadPoint(i, off, 0.06).lerp(roadPoint(j, off, 0.06), 0.5)
        quad(roadPoint(i, s * 14, 0.06), mid(s * 14), mid(0), roadPoint(j, 0, 0.06), honey)
      }
    }
  }
  // Conform painted boost chevrons to the road, including the bank transitions.
  for (const pad of BOOST_PADS) {
    const p = (x: number, z: number, y: number) => roadPoint(pad.i, x, y)
      .lerp(roadPoint(pad.i + Math.sign(z), x, y), Math.abs(z) / 5)
    const w = pad.width / 2
    for (const side of [-1, 1]) {
      for (const end of [-5, 5]) quad(p(0, 0, 0.06), p(w * side, 0, 0.06), p(0, end, 0.06), p(w * side, end, 0.06), '#00bddb')
      for (const z of [-4.5, -1.4, 1.7]) {
        const x = side * (w - 0.5)
        quad(p(x, z, 0.1), p(x, z + 1.3, 0.1), p(0, z + 1.6, 0.1), p(0, z + 2.9, 0.1), cream)
      }
    }
  }
  for (let x = -15; x < 15; x++) {
    for (let z = -1; z < 1; z++) {
      const p = (u: number, v: number) => roadPoint(0, u, 0.05).add(new THREE.Vector3(0, 0, v))
      quad(p(x, z), p(x + 1, z), p(x, z + 1), p(x + 1, z + 1), (x + z) % 2 ? ink : cream)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.computeVertexNormals()
  return geo
}

function GhostCar() {
  const ref = useRef<THREE.Group>(null)
  const custom = useMemo(() => ({ body: '#9ff3ff', accent: '#ffffff', wheels: 'classic' as const, decal: 'none' as const }), [])
  useFrame(() => {
    const g = ref.current!
    const active = live.activeRaceSpec === 'open' ? openGhost : ghost
    const d = active.data
    const f = active.t * 20
    const a = Math.floor(f) * GHOST_STRIDE, b = a + GHOST_STRIDE
    g.visible = active.active && useStore.getState().race.phase === 'running' && b < d.length
    if (!g.visible) return
    const k = f % 1
    const mix = (n: number) => THREE.MathUtils.lerp(d[a + n], d[b + n], k)
    const dh = d[b + 3] - d[a + 3]
    g.position.set(mix(0), mix(1) + 0.04, mix(2))
    g.rotation.set(mix(4), d[a + 3] + Math.atan2(Math.sin(dh), Math.cos(dh)) * k, mix(5), 'YXZ')
  })
  return <group ref={ref} visible={false}><CarModel custom={custom} ghost /></group>
}

function RaceController() {
  const deck = useRef<THREE.Group>(null)
  const padState = useRef(BOOST_PADS.map(() => false))
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (currentUi().simFrozen) return
    const lift = deck.current!
    lift.visible = updateLift(dt)
    if (lift.visible) {
      lift.position.set(car.x, car.y, car.z)
      lift.rotation.y = clock.elapsedTime
    }
    const st = useStore.getState()
    if (st.mode !== 'circuit') return
    updateRace(dt)
    if (st.race.phase !== 'running') { padState.current.fill(false); return }
    BOOST_PADS.forEach((p, i) => {
      const dx = car.x - p.x, dz = car.z - p.z
      const inside = car.grounded && Math.abs(dx * Math.cos(p.h) - dz * Math.sin(p.h)) <= p.width / 2 &&
        Math.abs(dx * Math.sin(p.h) + dz * Math.cos(p.h)) <= 5
      if (inside && !padState.current[i]) { car.boostT = PAD_SECONDS; sfx.turbo() }
      padState.current[i] = inside
    })
  })
  return (
    <group ref={deck} visible={false}>
      <mesh geometry={G.cyl12} material={toon('#337b86')} position-y={-0.35} scale={[5.5, 0.7, 5.5]} />
      {[4.3, 5.35].map(r => <mesh key={r} rotation-x={Math.PI / 2} material={glow('#7affeb', 1.6)}>
        <torusGeometry args={[r, 0.13, 6, 36]} />
      </mesh>)}
      <mesh position-y={-6} material={glow('#7affeb', 0.6, 0.22)}><cylinderGeometry args={[5, 3, 12, 24, 1, true]} /></mesh>
    </group>
  )
}

function Track() {
  const geo = useMemo(buildRibbon, [])
  return <>
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.87} />
    </mesh>
    <Skyline />
    {[0, ...CHECKPOINTS].map((i, k) => {
      const p = ptAt(i)
      return <group key={i} position={[p.x, TRACK_Y, p.z]} rotation={[0, p.h, Math.atan(bank[i]), 'YXZ']}>
        <Label p={[0, 10.5, 0]} width={10} text={k ? `Checkpoint ${k}` : 'Skyline Circuit'}
          sub={k ? undefined : `Start / Finish · ${LAPS} laps`} c={k ? '#8fffea' : honey} />
      </group>
    })}
    <GhostCar />
  </>
}

export function Circuit() {
  registerCircuit()
  const racing = useStore(s => s.mode === 'circuit')
  return <><RaceController />{racing && <Track />}</>
}
