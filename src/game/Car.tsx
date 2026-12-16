import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { G, glow, toon } from './materials'
import { car, carEvents, respawnCar, stepCar } from './carPhysics'
import { controls, installInput, pressed, readInput } from './input'
import { groundAt } from './surfaces'
import { live, useStore, type Customization } from '../store'
import { setMusic, sfx, updateEngine } from '../audio'

function Wheel({ style, front, radius }: { style: Customization['wheels']; front?: boolean; radius: number }) {
  const r = style === 'chunky' ? radius * 1.12 : radius
  const w = style === 'chunky' ? 0.62 : 0.48
  return (
    <group>
      <mesh geometry={G.cyl12} material={toon('#2b2140')} scale={[r, w, r]} rotation={[0, 0, Math.PI / 2]} />
      {style === 'chunky' && <mesh geometry={G.torus} material={toon('#3a2d52')} scale={[r * 1.0, r * 1.0, 3]} rotation={[0, Math.PI / 2, 0]} />}
      <mesh geometry={G.cyl8} material={toon('#fff1de')} scale={[r * 0.5, w + 0.06, r * 0.5]} rotation={[0, 0, Math.PI / 2]} />
      {style === 'spoked' &&
        [0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} geometry={G.box} material={toon('#ffd166')} scale={[w + 0.08, 0.09, r * 1.5]} rotation={[(i * Math.PI) / 5, 0, 0]} />
        ))}
      {front && null}
    </group>
  )
}

export function CarModel({ custom, ghost = false }: { custom: Customization; ghost?: boolean }) {
  const mats = useMemo(() => {
    const m = (c: string) => {
      if (!ghost) return toon(c)
      return new THREE.MeshBasicMaterial({ color: '#9ff3ff', transparent: true, opacity: 0.32, depthWrite: false })
    }
    return { body: m(custom.body), accent: m(custom.accent), dark: m('#2b2140'), cream: m('#fff1de') }
  }, [custom.body, custom.accent, ghost])

  const decal = custom.decal
  return (
    <group>
      {/* chassis */}
      <mesh geometry={G.box} material={mats.body} position={[0, 0.7, 0]} scale={[2.0, 0.62, 3.4]} />
      <mesh geometry={G.box} material={mats.body} position={[0, 0.62, 2.0]} scale={[1.6, 0.44, 1.1]} />
      <mesh geometry={G.box} material={mats.accent} position={[0, 0.5, 2.62]} scale={[2.2, 0.28, 0.26]} />
      <mesh geometry={G.box} material={mats.dark} position={[0, 0.3, 0]} scale={[1.7, 0.2, 3.9]} />
      {/* seat + driver */}
      <mesh geometry={G.box} material={mats.dark} position={[0, 1.15, -0.55]} scale={[0.95, 0.75, 0.3]} />
      <mesh geometry={G.box} material={mats.cream} position={[0, 1.25, -0.2]} scale={[0.6, 0.6, 0.35]} />
      <mesh geometry={G.sphere} material={mats.cream} position={[0, 1.78, -0.2]} scale={0.32} />
      <mesh geometry={G.dome} material={mats.accent} position={[0, 1.8, -0.2]} scale={[0.4, 0.4, 0.4]} />
      {/* roll cage */}
      {[[-0.88, 0.35], [0.88, 0.35], [-0.88, -1.0], [0.88, -1.0]].map(([x, z], i) => (
        <mesh key={i} geometry={G.cyl6} material={mats.accent} position={[x, 1.45, z]} scale={[0.07, 1.4, 0.07]} />
      ))}
      <mesh geometry={G.box} material={mats.accent} position={[0, 2.12, -0.32]} scale={[1.85, 0.1, 1.5]} />
      {/* spoiler */}
      <mesh geometry={G.box} material={mats.accent} position={[0, 1.55, -1.95]} scale={[2.3, 0.1, 0.55]} />
      {[-0.7, 0.7].map((x) => (
        <mesh key={x} geometry={G.box} material={mats.dark} position={[x, 1.2, -1.9]} scale={[0.1, 0.7, 0.12]} />
      ))}
      {/* lights */}
      {!ghost && (
        <>
          <mesh geometry={G.box} material={glow('#fff3b0', 2)} position={[-0.6, 0.66, 2.56]} scale={[0.36, 0.2, 0.08]} />
          <mesh geometry={G.box} material={glow('#fff3b0', 2)} position={[0.6, 0.66, 2.56]} scale={[0.36, 0.2, 0.08]} />
          <mesh geometry={G.box} material={glow('#ff4d5e', 1.8)} position={[-0.7, 0.8, -1.72]} scale={[0.4, 0.16, 0.06]} />
          <mesh geometry={G.box} material={glow('#ff4d5e', 1.8)} position={[0.7, 0.8, -1.72]} scale={[0.4, 0.16, 0.06]} />
        </>
      )}
      {/* decals */}
      {decal === 'stripe' && <mesh geometry={G.box} material={mats.accent} position={[0, 1.02, 0]} scale={[0.4, 0.02, 3.35]} />}
      {decal === 'dots' &&
        [-1, 0, 1].map((i) => <mesh key={i} geometry={G.cyl8} material={mats.cream} position={[0, 1.02, i * 1.0]} scale={[0.28, 0.02, 0.28]} />)}
      {decal === 'star' && <mesh geometry={G.oct} material={mats.accent} position={[0, 1.04, 0.2]} scale={[0.5, 0.03, 0.5]} />}
      {/* wheels */}
      <group name="wFL" position={[-1.2, 0.62, 1.35]}>
        <group name="steerFL"><group name="spinFL"><Wheel style={custom.wheels} front radius={0.62} /></group></group>
      </group>
      <group name="wFR" position={[1.2, 0.62, 1.35]}>
        <group name="steerFR"><group name="spinFR"><Wheel style={custom.wheels} front radius={0.62} /></group></group>
      </group>
      <group position={[-1.22, 0.7, -1.3]}><group name="spinRL"><Wheel style={custom.wheels} radius={0.7} /></group></group>
      <group position={[1.22, 0.7, -1.3]}><group name="spinRR"><Wheel style={custom.wheels} radius={0.7} /></group></group>
      {/* exhaust flames */}
      {!ghost &&
        [-0.5, 0.5].map((x) => (
          <mesh key={x} name="flame" geometry={G.cone6} material={glow('#ffb347', 2.2)} position={[x, 0.85, -2.2]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.18, 0.01, 0.18]} />
        ))}
    </group>
  )
}

const NP = 56
function Particles() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const pool = useMemo(
    () => Array.from({ length: NP }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0.2 })),
    [],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const color = useMemo(() => new THREE.Color(), [])
  const head = useRef(0)
  const acc = useRef(0)

  useFrame((_, dt) => {
    const m = ref.current
    if (!m) return
    dt = Math.min(dt, 0.05)
    acc.current += dt
    const emit = (pos: THREE.Vector3, vel: THREE.Vector3, life: number, size: number, hex: string) => {
      const p = pool[head.current]
      head.current = (head.current + 1) % NP
      p.life = life; p.max = life; p.s = size
      p.p.copy(pos); p.v.copy(vel)
      color.set(hex)
      m.setColorAt(pool.indexOf(p), color)
    }
    if (acc.current > 0.03 && car.grounded) {
      acc.current = 0
      const hs = Math.sin(car.h), hc = Math.cos(car.h)
      if (car.drifting) {
        for (const side of [-1, 1]) {
          emit(
            new THREE.Vector3(car.x - hs * 1.6 + -hc * 1.2 * side, car.y + 0.2, car.z - hc * 1.6 + hs * 1.2 * side),
            new THREE.Vector3((Math.random() - 0.5) * 4 - hs * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 4 - hc * 3),
            0.45, 0.16, car.meter > 0.6 ? '#ff9ff3' : '#ffd166',
          )
        }
      }
      if (car.boosting) {
        emit(
          new THREE.Vector3(car.x - hs * 2.4, car.y + 0.8, car.z - hc * 2.4),
          new THREE.Vector3(-hs * 8, 0.5, -hc * 8),
          0.35, 0.28, '#ffb347',
        )
      }
    }
    for (let i = 0; i < NP; i++) {
      const p = pool[i]
      if (p.life > 0) {
        p.life -= dt
        p.v.y -= 9 * dt
        p.p.addScaledVector(p.v, dt)
        const k = Math.max(p.life / p.max, 0)
        dummy.position.copy(p.p)
        dummy.scale.setScalar(p.s * k + 0.001)
        dummy.rotation.set(i, i * 2, 0)
      } else {
        dummy.position.set(0, -999, 0)
        dummy.scale.setScalar(0.0001)
      }
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })

  return <instancedMesh ref={ref} args={[G.oct, undefined, NP]} frustumCulled={false}>
    <meshBasicMaterial toneMapped={false} />
  </instancedMesh>
}

export function Car() {
  const { scene } = useThree()
  const group = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const blob = useRef<THREE.Mesh>(null)
  const custom = useStore((s) => s.custom)
  const wheels = useRef<Record<string, THREE.Object3D | null>>({})
  const flames = useRef<THREE.Object3D[]>([])
  const lastSpeedAch = useRef(0)

  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__sc = { car, live, store: useStore, respawnCar, scene }
    installInput()
    carEvents.onBump = () => sfx.bump()
    carEvents.onLand = (t) => {
      const st = useStore.getState()
      st.setBestAir(t)
      if (t > 1.5) st.unlock('air')
      if (t > 0.8) st.toast(`Airtime ${t.toFixed(1)}s`)
      sfx.bump()
    }
    carEvents.onRespawn = () => { sfx.respawn(); live.respawnFlash = 1 }
    carEvents.onBoost = () => sfx.turbo()
    carEvents.onDrift = (dt) => useStore.getState().addDrift(dt)
  }, [])

  useEffect(() => {
    const g = group.current
    if (!g) return
    const names = ['spinFL', 'spinFR', 'spinRL', 'spinRR', 'steerFL', 'steerFR']
    names.forEach((n) => { wheels.current[n] = g.getObjectByName(n) ?? null })
    flames.current = []
    g.traverse((o) => { if (o.name === 'flame') flames.current.push(o) })
  }, [custom.wheels, custom.body, custom.accent, custom.decal])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const st = useStore.getState()
    const c = readInput()
    if (pressed.reset) { pressed.reset = false; if (st.started) respawnCar() }
    const locked = !st.started || st.overlay !== null || st.garage || live.countdown > 0 || st.fastNav || st.achievementsOpen
    const sub = 2
    for (let i = 0; i < sub; i++) stepCar(dt / sub, c, locked)

    // live telemetry
    live.speed = Math.abs(car.speed)
    live.meter = car.meter
    live.boosting = car.boosting
    live.drifting = car.drifting
    live.grounded = car.grounded
    live.airTime = car.grounded ? 0 : car.airTime
    live.car.x = car.x; live.car.z = car.z; live.car.h = car.h
    live.respawnFlash = Math.max(0, live.respawnFlash - dt * 1.6)
    if (car.speed * 3.6 > 150 && lastSpeedAch.current === 0) { lastSpeedAch.current = 1; st.unlock('speed') }

    updateEngine(car.speed, c.throttle, car.boosting, st.started)
    setMusic(Math.min(1, Math.abs(car.speed) / 45 + (car.boosting ? 0.3 : 0)), live.hour < 6 || live.hour > 19.5 ? 1 : 0)

    const g = group.current
    if (g) {
      g.position.set(car.x, car.y, car.z)
      g.rotation.y = car.h
    }
    const b = body.current
    if (b) {
      b.rotation.z = car.roll
      b.rotation.x = car.pitch + car.landKick * 0.08
      b.position.y = -car.landKick * 0.15
    }
    const w = wheels.current
    const spin = car.wheelSpin
    for (const n of ['spinFL', 'spinFR', 'spinRL', 'spinRR']) if (w[n]) w[n]!.rotation.x = spin
    for (const n of ['steerFL', 'steerFR']) if (w[n]) w[n]!.rotation.y = -car.steerVis * 0.45
    const fl = car.boosting ? 1 : 0
    for (const f of flames.current) {
      const s = fl * (0.8 + Math.random() * 0.5)
      f.scale.set(0.2 * fl + 0.001, 1.4 * s + 0.001, 0.2 * fl + 0.001)
      f.position.z = -2.2 - 0.7 * s
    }
    const bl = blob.current
    if (bl) {
      const gy = groundAt(car.x, car.z, car.y)
      if (gy === null) bl.visible = false
      else {
        bl.visible = true
        bl.position.set(car.x, gy + 0.06, car.z)
        const k = Math.max(0.5, 1 - (car.y - gy) * 0.05)
        bl.scale.setScalar(2.1 * k)
      }
    }
    void controls
  })

  return (
    <>
      <group ref={group}>
        <group ref={body}>
          <CarModel custom={custom} />
        </group>
      </group>
      <mesh ref={blob} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1, 20]} />
        <meshBasicMaterial color="#2b2140" transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <Particles />
    </>
  )
}
