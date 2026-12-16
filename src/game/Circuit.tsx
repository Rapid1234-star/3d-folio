import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CIRCUIT_N, BOOST_PADS, CHECKPOINTS, GAP, JUMP_RAMP, TRACK_W, circuitPts, circuitTangents, ptAt, registerCircuit } from './circuitData'
import { G, glow, toon, toonVertex, wedge } from './materials'
import { car } from './carPhysics'
import { CarModel } from './Car'
import { ghost, updateRace } from './raceControl'
import { live, useStore } from '../store'
import { sfx } from '../audio'
import { Label } from './props'
import { CIRCUIT_ORIGIN } from './config'

function buildRibbon() {
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  const n = CIRCUIT_N
  const quad = (a: THREE.Vector3, b: THREE.Vector3, cc: THREE.Vector3, d: THREE.Vector3, color: string, shade = 1) => {
    c.set(color).multiplyScalar(shade)
    for (const v of [a, b, cc, b, d, cc]) {
      pos.push(v.x, v.y, v.z)
      col.push(c.r, c.g, c.b)
    }
  }
  const nrm = (i: number) => new THREE.Vector3(circuitTangents[i].z, 0, -circuitTangents[i].x)
  for (let i = 0; i < n; i++) {
    if (GAP.has(i)) continue
    const j = (i + 1) % n
    const na = nrm(i), nb = nrm(j)
    const A = circuitPts[i], B = circuitPts[j]
    const pt = (p: { x: number; z: number }, nn: THREE.Vector3, off: number, y: number) => new THREE.Vector3(p.x + nn.x * off, y, p.z + nn.z * off)
    const hw = TRACK_W / 2
    // asphalt (slightly alternating shade so speed reads)
    quad(pt(A, na, hw, 0), pt(A, na, -hw, 0), pt(B, nb, hw, 0), pt(B, nb, -hw, 0), '#6a5792', i % 2 ? 1 : 1.1)
    // curbs
    const cc = i % 2 ? '#ff6f61' : '#fff1de'
    quad(pt(A, na, hw, 0.03), pt(A, na, hw - 1.2, 0.03), pt(B, nb, hw, 0.03), pt(B, nb, hw - 1.2, 0.03), cc)
    quad(pt(A, na, -hw + 1.2, 0.03), pt(A, na, -hw, 0.03), pt(B, nb, -hw + 1.2, 0.03), pt(B, nb, -hw, 0.03), cc)
    // dashed centre line
    if (i % 3 === 0) quad(pt(A, na, 0.25, 0.03), pt(A, na, -0.25, 0.03), pt(B, nb, 0.25, 0.03), pt(B, nb, -0.25, 0.03), '#fff1de')
    // side skirts
    quad(pt(A, na, hw, 0), pt(A, na, hw, -1.6), pt(B, nb, hw, 0), pt(B, nb, hw, -1.6), '#2b2140')
    quad(pt(A, na, -hw, 0), pt(A, na, -hw, -1.6), pt(B, nb, -hw, 0), pt(B, nb, -hw, -1.6), '#2b2140')
    // underside plate
    quad(pt(A, na, hw, -1.6), pt(A, na, -hw, -1.6), pt(B, nb, hw, -1.6), pt(B, nb, -hw, -1.6), '#241a38')
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

function Gate({ i, color, label }: { i: number; color: string; label?: string }) {
  const p = ptAt(i)
  const hw = TRACK_W / 2 + 1.2
  return (
    <group position={[p.x, 0, p.z]} rotation={[0, p.h, 0]}>
      {[-hw, hw].map((x) => <mesh key={x} geometry={G.cyl6} material={toon('#5a3d73')} position={[x, 4, 0]} scale={[0.6, 8, 0.6]} />)}
      <mesh geometry={G.box} material={glow(color, 1.8)} position={[0, 8.2, 0]} scale={[hw * 2 + 1, 0.7, 0.7]} />
      {label && <Label p={[0, 11, 0]} text={label} c={color} />}
    </group>
  )
}

function StartGate() {
  const p = ptAt(0)
  const hw = TRACK_W / 2 + 1.4
  return (
    <group position={[p.x, 0, p.z]} rotation={[0, p.h, 0]}>
      {[-hw, hw].map((x) => <mesh key={x} geometry={G.cyl8} material={toon('#fff1de')} position={[x, 5, 0]} scale={[0.9, 10, 0.9]} />)}
      {Array.from({ length: 12 }).map((_, k) => (
        <mesh key={k} geometry={G.box} material={toon(k % 2 ? '#2b2140' : '#fff1de')} position={[-hw + 0.5 + k * ((hw * 2 - 1) / 11), 10.2, 0]} scale={[(hw * 2) / 12, 1.1, 0.8]} />
      ))}
      <Label p={[0, 13, 0]} text="START / FINISH" sub="2 laps" c="#ffd166" />
      <mesh geometry={G.box} material={toon('#fff1de')} position={[0, 0.06, 0]} scale={[TRACK_W - 2.4, 0.04, 1.6]} />
    </group>
  )
}

function BoostPadMesh({ x, z, h }: { x: number; z: number; h: number }) {
  return (
    <group position={[x, 0.07, z]} rotation={[0, h, 0]}>
      <mesh geometry={G.box} material={glow('#ffb347', 0.8, 0.45)} scale={[9, 0.04, 9]} />
      {[-2.2, 0, 2.2].map((dz) => (
        <mesh key={dz} geometry={G.cone6} material={glow('#fff0a0', 2.2)} position={[0, 0.05, dz]} scale={[2.2, 1.6, 0.07]} rotation={[Math.PI / 2, 0, 0]} />
      ))}
    </group>
  )
}

function Lamps() {
  const post = useRef<THREE.InstancedMesh>(null)
  const bulb = useRef<THREE.InstancedMesh>(null)
  const sup = useRef<THREE.InstancedMesh>(null)
  const list = useMemo(() => {
    const out: { x: number; z: number }[] = []
    for (let i = 3; i < CIRCUIT_N; i += 6) {
      if (GAP.has(i) || GAP.has(i - 1)) continue
      const side = (i / 6) % 2 === 0 ? 1 : -1
      const t = circuitTangents[i]
      const hw = TRACK_W / 2 + 0.9
      out.push({ x: circuitPts[i].x + t.z * hw * side, z: circuitPts[i].z - t.x * hw * side })
    }
    return out
  }, [])
  const supports = useMemo(() => {
    const out: { x: number; z: number }[] = []
    for (let i = 0; i < CIRCUIT_N; i += 7) if (!GAP.has(i)) out.push({ x: circuitPts[i].x, z: circuitPts[i].z })
    return out
  }, [])
  useEffect(() => {
    const d = new THREE.Object3D()
    list.forEach((l, i) => {
      d.position.set(l.x, 2.2, l.z); d.scale.set(0.14, 4.4, 0.14); d.updateMatrix(); post.current!.setMatrixAt(i, d.matrix)
      d.position.set(l.x, 4.7, l.z); d.scale.setScalar(0.5); d.updateMatrix(); bulb.current!.setMatrixAt(i, d.matrix)
    })
    supports.forEach((s, i) => {
      d.position.set(s.x, -12, s.z); d.scale.set(3.2, 24, 3.2); d.rotation.set(Math.PI, 0, 0); d.updateMatrix(); sup.current!.setMatrixAt(i, d.matrix)
      d.rotation.set(0, 0, 0)
    })
    ;[post, bulb, sup].forEach((r) => (r.current!.instanceMatrix.needsUpdate = true))
  }, [list, supports])
  return (
    <>
      <instancedMesh ref={post} args={[G.cyl6, toon('#5a3d73'), list.length]} />
      <instancedMesh ref={bulb} args={[G.ico, glow('#ffd98a', 2.4), list.length]} />
      <instancedMesh ref={sup} args={[G.cone6, toon('#b9806f'), supports.length]} />
    </>
  )
}

function Islets() {
  const items = useMemo(() => {
    let s = 99
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    const out: { x: number; y: number; z: number; r: number }[] = []
    let guard = 0
    while (out.length < 22 && guard++ < 600) {
      const x = CIRCUIT_ORIGIN.x + 140 + (rnd() - 0.5) * 900
      const z = (rnd() - 0.5) * 800
      let min = Infinity
      for (let i = 0; i < CIRCUIT_N; i += 3) min = Math.min(min, Math.hypot(circuitPts[i].x - x, circuitPts[i].z - z))
      if (min < 46) continue
      out.push({ x, z, y: -14 + rnd() * 34, r: 8 + rnd() * 14 })
    }
    return out
  }, [])
  return (
    <>
      {items.map((it, i) => (
        <group key={i} position={[it.x, it.y, it.z]}>
          <mesh geometry={G.cyl8} material={toon(['#9fd88a', '#8fd3a6', '#c7dc8a'][i % 3])} position={[0, -0.7, 0]} scale={[it.r, 1.4, it.r]} />
          <mesh geometry={G.cone8} material={toon('#c28a6b')} position={[0, -it.r * 0.75 - 1.4, 0]} scale={[it.r * 0.95, it.r * 1.5, it.r * 0.95]} rotation={[Math.PI, 0, 0]} />
          <mesh geometry={G.cone6} material={toon(['#5fbf7a', '#4aa9a0', '#ffa07a'][i % 3])} position={[it.r * 0.2, 2.2, 0]} scale={[it.r * 0.25, it.r * 0.5, it.r * 0.25]} />
        </group>
      ))}
    </>
  )
}

function GhostCar() {
  const ref = useRef<THREE.Group>(null)
  const custom = useMemo(() => ({ body: '#9ff3ff', accent: '#ffffff', wheels: 'classic' as const, decal: 'none' as const }), [])
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const st = useStore.getState()
    const d = ghost.data
    const show = st.mode === 'circuit' && st.race.phase === 'running' && d.length > 6
    g.visible = show
    if (!show) return
    const f = Math.max(0, ghost.t * 20)
    const i = Math.floor(f)
    const k = f - i
    const last = d.length / 3 - 1
    if (i >= last) { g.visible = false; return }
    const a = i * 3
    const b = Math.min(i + 1, last) * 3
    g.position.set(d[a] + (d[b] - d[a]) * k, 0.1, d[a + 1] + (d[b + 1] - d[a + 1]) * k)
    let dh = d[b + 2] - d[a + 2]
    dh = Math.atan2(Math.sin(dh), Math.cos(dh))
    g.rotation.y = d[a + 2] + dh * k
  })
  return <group ref={ref} visible={false}><CarModel custom={custom} ghost /></group>
}

export function RaceController() {
  const padState = useRef<boolean[]>(BOOST_PADS.map(() => false))
  useFrame((_, dt) => {
    const st = useStore.getState()
    if (st.mode !== 'circuit') return
    updateRace(Math.min(dt, 0.05))
    BOOST_PADS.forEach((p, i) => {
      const inside = Math.hypot(car.x - p.x, car.z - p.z) < p.r && car.grounded
      if (inside && !padState.current[i]) { car.boostT = Math.max(car.boostT, 1.15); sfx.turbo() }
      padState.current[i] = inside
    })
    // fell off? the physics respawn handles it; nudge the flash
    void live
  })
  return null
}

export function Circuit() {
  registerCircuit()
  const geo = useMemo(buildRibbon, [])
  const mode = useStore((s) => s.mode)
  const wedgeGeo = useMemo(() => wedge(JUMP_RAMP.w, JUMP_RAMP.len, JUMP_RAMP.h), [])
  const landing = ptAt(Math.floor(CIRCUIT_N * 0.012))
  void landing
  return (
    <group>
      <mesh geometry={geo} material={toonVertex} />
      <StartGate />
      {CHECKPOINTS.map((c, i) => <Gate key={c} i={c} color={['#2bb7b3', '#ff8fb1', '#b69cff'][i]} label={`Checkpoint ${i + 1}`} />)}
      {BOOST_PADS.map((p, i) => <BoostPadMesh key={i} x={p.x} z={p.z} h={p.h} />)}
      <mesh geometry={wedgeGeo} material={toon('#ff6f61')} position={[JUMP_RAMP.x, 0, JUMP_RAMP.z]} rotation={[0, JUMP_RAMP.heading, 0]} />
      <Label p={[JUMP_RAMP.x, 7, JUMP_RAMP.z - 4]} text="Gap jump" sub="boost pad first" c="#ff6f61" />
      <Lamps />
      <Islets />
      <GhostCar />
      <RaceController />
      {mode === 'circuit' && null}
    </group>
  )
}
