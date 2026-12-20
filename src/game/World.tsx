import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import { ALL_ISLANDS, CIRCUIT_ORIGIN, ISLANDS, SECTION_ORDER } from './config'
import { revealUniforms } from './reveal'
import { Island } from './Islands'
import { G, glow, toon, wedge } from './materials'
import { car, placeCar, respawnCar } from './carPhysics'
import { Label } from './props'
import { JUMP, PADS, RAMPS, allDelivered, jumpRings, registerWorld, secretOpen, type Pad } from './worldData'
import { cine } from './CameraRig'
import { stepDwell } from './dwell'
import { currentUi, live, useStore } from '../store'
import { sfx } from '../audio'
import { startRace } from './raceControl'
import { Terrain } from './Terrain'
import { ROADS, placeBeside, pointAt, tangentAt } from './roads'
import { PAD_SECONDS } from './carPhysics'
import { PlazaLetters } from './PlazaLetters'
import { Knockables } from './Knockables'
import { LogoPlaques } from './LogoPlaques'
import { SkyCircuitProjection } from './SkyCircuitProjection'
import { LAKE, smooth, terrainHeight } from './terrainData'

const lift = PADS.find(p => p.kind === 'race')!
const publicPads = PADS.filter(p => p.id !== 'secret')

// ───────── beams (Dynamax-style light pillars) ─────────
const beamVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const beamFrag = /* glsl */ `
varying vec2 vUv;
uniform float uTime; uniform float uBoot; uniform float uAlpha; uniform vec3 uColor;
void main(){
  float h = vUv.y;
  float stripes = 0.5 + 0.5 * sin(vUv.x * 62.8 * 2.0 + uTime * 1.6 - h * 18.0);
  float fine = 0.5 + 0.5 * sin(h * 90.0 - uTime * 7.0 + vUv.x * 30.0);
  float fade = (1.0 - smoothstep(0.35, 1.0, h)) * smoothstep(0.0, 0.03, h);
  float a = (0.25 + 0.5 * stripes + 0.25 * fine) * fade * uAlpha * uBoot;
  gl_FragColor = vec4(min(uColor + vec3(.08 * stripes), vec3(1.)), a);
  #include <colorspace_fragment>
}`

function BeamMat({ color, alpha = .45, boot, pad }: { color: string; alpha?: number; boot: { value: number }; pad?: Pad }) {
  const u = useMemo(() => ({ uTime: { value: 0 }, uBoot: { value: boot.value }, uAlpha: { value: alpha }, uColor: { value: new THREE.Color(color) } }), [color, alpha]) // eslint-disable-line react-hooks/exhaustive-deps
  const ref = useRef<THREE.ShaderMaterial>(null)
  useFrame(({ clock, camera }) => {
    const m = ref.current
    if (!m || useStore.getState().mode !== 'hub') return
    m.uniforms.uTime.value = clock.elapsedTime
    const d = Math.hypot(car.x - (pad?.x ?? 0), car.z - (pad?.z ?? 0))
    const radius = pad?.r ?? 9
    const range = Math.hypot(camera.position.x - (pad?.x ?? 0), camera.position.z - (pad?.z ?? 0))
    m.uniforms.uBoot.value = boot.value * smooth(radius, radius + 8, d) * smooth(6, 25, range)
    m.visible = m.uniforms.uBoot.value > .001
  })
  return <shaderMaterial ref={ref} vertexShader={beamVert} fragmentShader={beamFrag} uniforms={u} transparent depthWrite={false} toneMapped={false} fog={false} />
}

function IslandBeam({ pad }: { pad: Pad }) {
  const visited = useStore((s) => !!pad.section && s.visited.includes(pad.section))
  const boot = useRef({ value: visited ? 0 : 1 }).current
  const gRef = useRef<THREE.Group>(null)
  useEffect(() => {
    const tween = gsap.to(boot, { value: visited ? 0 : 1, duration: .8 })
    return () => { tween.kill() }
  }, [visited, boot])
  useFrame(() => {
    if (!gRef.current) return
    const dist = Math.hypot(pad.x - revealUniforms.uRevealCenter.value.x, pad.z - revealUniforms.uRevealCenter.value.y)
    gRef.current.visible = revealUniforms.uRevealActive.value < 0.5 || dist <= revealUniforms.uRevealRadius.value
  })
  const col = ISLANDS[pad.island].accent
  return (
    <group ref={gRef} position={[pad.x, pad.y, pad.z]} userData={{ noReveal: true }}>
      <mesh name={`beam:${pad.id}`} position={[0, 70, 0]}>
        <cylinderGeometry args={[1.2, 1.7, 140, 20, 1, true]} />
        <BeamMat color={col} boot={boot} pad={pad} />
      </mesh>
    </group>
  )
}

function BigBeam() {
  const lit = useStore((s) => SECTION_ORDER.every((k) => s.visited.includes(k)))
  const boot = useMemo(() => ({ value: allDelivered() ? 1 : 0 }), [])
  const rings = useRef<THREE.Mesh[]>([])
  const gRef = useRef<THREE.Group>(null)
  const first = useRef(true)
  useEffect(() => {
    gsap.to(boot, { value: lit ? 1 : 0, duration: first.current ? 0 : 3.2, delay: first.current ? 0 : 1.2, ease: 'power2.inOut' })
    first.current = false
  }, [lit, boot])
  useFrame(({ clock, camera }) => {
    if (useStore.getState().mode !== 'hub') return
    if (gRef.current) {
      const dist = Math.hypot(revealUniforms.uRevealCenter.value.x, revealUniforms.uRevealCenter.value.y)
      gRef.current.visible = revealUniforms.uRevealActive.value < 0.5 || dist <= revealUniforms.uRevealRadius.value
    }
    const t = clock.elapsedTime
    const fade = boot.value * smooth(9, 17, Math.hypot(car.x, car.z)) * smooth(6, 25, Math.hypot(camera.position.x, camera.position.z))
    rings.current.forEach((r, i) => {
      if (!r) return
      r.visible = fade > .001
      const k = (t * 0.22 + i / 7) % 1
      r.position.y = 20 + k * 260
      r.scale.setScalar((9 + k * 6) * boot.value)
      r.rotation.z = t * 0.4 + i
      ;(r.material as THREE.MeshBasicMaterial).opacity = (1 - k) * .9 * fade
    })
  })
  return (
    <group ref={gRef} position={[0, 0, 0]} userData={{ noReveal: true }}>
      <mesh position={[0, 300, 0]}>
        <cylinderGeometry args={[5, 9, 600, 28, 1, true]} />
        <BeamMat color="#ff6f61" alpha={0.9} boot={boot} />
      </mesh>
      <mesh position={[0, 300, 0]}>
        <cylinderGeometry args={[2.2, 3.4, 600, 20, 1, true]} />
        <BeamMat color="#fff0a0" alpha={1} boot={boot} />
      </mesh>
      {Array.from({ length: 7 }).map((_, i) => (
        <mesh key={i} ref={(m) => { if (m) rings.current[i] = m }} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1, 0.05, 6, 40]} />
          <meshBasicMaterial color="#ffd0a0" transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

let skipPowerUpRequested = false
export function skipPowerUpCutscene() {
  if (!live.powerUpActive) return false
  skipPowerUpRequested = true
  return true
}

/** First-time-only Dawn Tower -> Sky Circuit power-up cinematic (replayable from Dawn Monument). */
function Celebration() {
  const pending = useStore((s) => s.celebrate)
  const replay = useStore((s) => s.replayPowerUp)
  const elapsed = useRef(0)
  const isReplay = useRef(false)
  const announced = useRef(false)
  const pillar = useRef<THREE.Mesh>(null)
  const shock = useRef<THREE.Mesh>(null)
  const arc = useRef<THREE.Mesh>(null)
  const confetti = useRef<THREE.InstancedMesh>(null)
  const obj = useMemo(() => new THREE.Object3D(), [])
  const arcGeo = useMemo(() => {
    const start = new THREE.Vector3(0, 13.5, 0)
    const end = new THREE.Vector3(lift.x, 10.8, lift.z)
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 11.5, 0))
    return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(start, mid, end), 28, 0.36, 8, false)
  }, [])
  useEffect(() => () => arcGeo.dispose(), [arcGeo])

  const endCutscene = () => {
    const st = useStore.getState()
    elapsed.current = 0
    skipPowerUpRequested = false
    live.powerUpActive = false
    if (st.mode === 'hub') live.countdown = 0
    cine.active = false
    if (pillar.current) pillar.current.visible = false
    if (shock.current) shock.current.visible = false
    if (arc.current) arc.current.visible = false
    if (confetti.current) confetti.current.visible = false
    if (!isReplay.current && !st.seenPowerUp) st.setSeenPowerUp(true)
    if (!announced.current) {
      announced.current = true
      st.showBanner('SKYLINE CIRCUIT ONLINE', 'Sky Lift powered on Dawn Plaza')
    }
  }

  useFrame((_, dt) => {
    const mesh = confetti.current!
    const st = useStore.getState()
    const ui = currentUi(st)
    if (ui.simFrozen) return
    const wantStart = (pending && !st.seenPowerUp) || replay
    if (pending && st.seenPowerUp && !replay) st.setCelebrate(false)
    if (wantStart && ui.mode === 'playing' && st.mode === 'hub') {
      isReplay.current = replay
      if (pending) st.setCelebrate(false)
      if (replay) st.setReplayPowerUp(false)
      announced.current = false
      skipPowerUpRequested = false
      sfx.beacon()
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (!isReplay.current) st.setSeenPowerUp(true)
        st.showBanner('SKYLINE CIRCUIT ONLINE', 'Sky Lift powered on Dawn Plaza')
        return
      }
      cine.active = true
      live.powerUpActive = true
      live.countdown = 4.8
      cine.k = 2.6
      elapsed.current = 0.001
      mesh.visible = true
      const palette = ALL_ISLANDS.map(t => new THREE.Color(t.accent))
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, palette[i % palette.length])
      mesh.instanceColor!.needsUpdate = true
    }
    if (!elapsed.current) return
    if (skipPowerUpRequested || !allDelivered() || st.mode !== 'hub') {
      endCutscene()
      return
    }
    elapsed.current += Math.min(dt, 0.06)
    const t = elapsed.current
    if (t >= 4.8) {
      endCutscene()
      return
    }
    if (t < 1.7) {
      const k = smooth(0, 1.7, t)
      cine.pos.set(Math.sin(t * 0.45 - 0.5) * (58 + k * 24), 22 + k * 54, Math.cos(t * 0.45 - 0.5) * (58 + k * 24))
      cine.look.set(0, 16 + k * 70, -k * 6)
    } else if (t < 3.4) {
      const k = smooth(1.7, 3.4, t)
      cine.pos.set(Math.sin(0.28 + k * 0.4) * 96, 86 + k * 14, Math.cos(0.28 + k * 0.4) * 96)
      cine.look.set(0, 86 - k * 22, -6)
      if (!announced.current && t >= 2.2) {
        announced.current = true
        st.showBanner('SKYLINE CIRCUIT ONLINE', 'Sky Lift powered on Dawn Plaza')
        sfx.ring()
      }
    } else {
      const k = smooth(3.4, 4.8, t)
      cine.pos.set(THREE.MathUtils.lerp(28, lift.x + 14, k), THREE.MathUtils.lerp(42, 14, k), THREE.MathUtils.lerp(42, lift.z + 24, k))
      cine.look.set(THREE.MathUtils.lerp(0, lift.x, k), THREE.MathUtils.lerp(18, 7, k), THREE.MathUtils.lerp(0, lift.z, k))
    }
    if (pillar.current) {
      pillar.current.visible = t < 3.8
      const rise = smooth(0, 1.2, t)
      const fade = 1 - smooth(2.8, 3.8, t)
      pillar.current.scale.set(1 + (1 - fade) * 0.6, rise, 1 + (1 - fade) * 0.6)
      ;(pillar.current.material as THREE.MeshBasicMaterial).opacity = 0.72 * fade
    }
    if (shock.current) {
      shock.current.visible = t >= 1.25 && t <= 3.5
      const k = smooth(1.25, 3.2, t)
      shock.current.scale.setScalar(8 + k * 78)
      ;(shock.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85
    }
    if (arc.current) {
      arc.current.visible = t >= 2.6 && t <= 4.7
      const fade = smooth(2.6, 3.1, t) * (1 - smooth(4.1, 4.7, t))
      ;(arc.current.material as THREE.MeshBasicMaterial).opacity = fade * 0.9
    }
    for (let i = 0; i < mesh.count; i++) {
      const u = Math.max(0, t - 0.5 - (i % 7) * 0.1)
      const a = i * 2.39996, r = (10 + i % 29) * (1 - Math.exp(-2 * u))
      obj.position.set(Math.sin(a) * r, 22 + u * (12 + i % 13 - 7 * u), Math.cos(a) * r)
      obj.rotation.set(u * 8 + i, a, i + u * 5)
      obj.scale.set(0.56, 0.98, 0.08).multiplyScalar(Math.min(u * 7, 1))
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return <>
    <mesh ref={pillar} position={[0, 48, 0]} visible={false}>
      <cylinderGeometry args={[2.2, 4.2, 92, 16, 1, true]} />
      <meshBasicMaterial color="#6fffe9" transparent opacity={0.72} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
    <mesh ref={shock} position={[0, 88, -6]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
      <torusGeometry args={[1, 0.06, 6, 48]} />
      <meshBasicMaterial color="#ffd86e" transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </mesh>
    <mesh ref={arc} geometry={arcGeo} visible={false}>
      <meshBasicMaterial color="#72fff2" transparent opacity={0.9} depthWrite={false} toneMapped={false} />
    </mesh>
    <instancedMesh ref={confetti} args={[G.box, undefined, 240]} visible={false} frustumCulled={false}>
      <meshBasicMaterial />
    </instancedMesh>
  </>
}

function RampMesh({ r }: { r: (typeof RAMPS)[number] }) {
  const geo = useMemo(() => wedge(r.w, r.len, r.h), [r])
  const big = r.id === 'skills-jump'
  return (
    <group position={[r.x, r.base, r.z]} rotation={[0, r.heading, 0]}>
      <mesh geometry={geo} material={toon(big ? '#ff6f61' : '#ffb347')} castShadow receiveShadow />
      <mesh geometry={G.box} material={glow('#fff0a0', 2)} position={[-r.w / 2, r.h + 0.15, r.len / 2]} scale={[0.3, 0.3, 0.3]} />
      <mesh geometry={G.box} material={glow('#fff0a0', 2)} position={[r.w / 2, r.h + 0.15, r.len / 2]} scale={[0.3, 0.3, 0.3]} />
      {[-0.25, 0.1, 0.45].map((t) => (
        <mesh key={t} geometry={G.box} material={toon('#fff1de')} position={[0, r.h * (0.5 + t) + 0.05, r.len * t]} scale={[r.w * 0.6, 0.06, 0.6]} rotation={[-Math.atan2(r.h, r.len), 0, 0]} />
      ))}
    </group>
  )
}

function Rings() {
  const defs = useMemo(jumpRings, [])
  const refs = useRef<THREE.Group[]>([])
  const got = useRef<boolean[]>(defs.map(() => false))
  const count = useRef(0)
  const wasGrounded = useRef(true)
  useFrame(({ clock }) => {
    if (useStore.getState().mode !== 'hub' || currentUi().simFrozen) return
    if (car.grounded && !wasGrounded.current) {
      got.current = defs.map(() => false)
      count.current = 0
    }
    wasGrounded.current = car.grounded
    live.ringCount = count.current
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i]
      const g = refs.current[i]
      if (g) {
        g.scale.setScalar(got.current[i] ? 0.0001 : 1 + Math.sin(clock.elapsedTime * 3 + i) * 0.04)
      }
      if (got.current[i] || car.grounded) continue
      const dx = car.x - d.x
      const dy = car.y + 1 - d.y
      const dz = car.z - d.z
      if (dx * dx + dy * dy + dz * dz < 2.85 * 2.85) {
        got.current[i] = true
        count.current++
        sfx.ring()
        if (count.current === defs.length) {
          const st = useStore.getState()
          st.unlock('rings')
          sfx.beacon()
          st.showBanner('RING MASTER · 5/5!', 'Every stunt ring cleared in one jump')
        }
      }
    }
  })
  return (
    <>
      {defs.map((d, i) => (
        <group key={d.id} position={[d.x, d.y, d.z]} rotation={[0, JUMP.heading, 0]} ref={(g) => { if (g) refs.current[i] = g }}>
          <mesh material={glow('#ffcd61', 1.27)}>
            <torusGeometry args={[2.65, .12, 6, 36]} />
          </mesh>
        </group>
      ))}
    </>
  )
}

function ProjectRings() {
  const defs = useMemo(() => {
    const r = RAMPS.find((item) => item.id === 'projects-kick')
    if (!r) return []
    const v = 31
    const vy = (v * r.h) / r.len
    const dx = Math.sin(r.heading), dz = Math.cos(r.heading)
    return [0.14, 0.28, 0.42].map((t, i) => ({
      id: `pring${i}`,
      x: r.x + dx * (r.len * 0.5 + v * t),
      y: r.base + r.h + 1.0 + vy * t - 0.5 * 38 * t * t,
      z: r.z + dz * (r.len * 0.5 + v * t),
      heading: r.heading,
    }))
  }, [])
  const refs = useRef<THREE.Group[]>([])
  const got = useRef<boolean[]>(defs.map(() => false))
  const count = useRef(0)
  const wasGrounded = useRef(true)
  useFrame(({ clock }) => {
    if (!defs.length || useStore.getState().mode !== 'hub' || currentUi().simFrozen) return
    if (car.grounded && !wasGrounded.current) {
      got.current = defs.map(() => false)
      count.current = 0
    }
    wasGrounded.current = car.grounded
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i], g = refs.current[i]
      if (g) g.scale.setScalar(got.current[i] ? 0.0001 : 1 + Math.sin(clock.elapsedTime * 3.2 + i) * 0.04)
      if (got.current[i] || car.grounded) continue
      const dx = car.x - d.x, dy = car.y + 1 - d.y, dz = car.z - d.z
      if (dx * dx + dy * dy + dz * dz < 2.9 * 2.9) {
        got.current[i] = true
        count.current++
        sfx.ring()
        if (count.current === defs.length) {
          const st = useStore.getState()
          sfx.beacon()
          st.showBanner('PROJECT HOPPER · 3/3!', 'Bonus jump cleared at Workshop Reef')
          st.collect('proj-hop-bonus')
        }
      }
    }
  })
  return <>
    {defs.map((d, i) => (
      <group key={d.id} position={[d.x, d.y, d.z]} rotation={[0, d.heading, 0]} ref={(g) => { if (g) refs.current[i] = g }}>
        <mesh material={glow('#3fd0c9', 1.25)}>
          <torusGeometry args={[2.45, 0.12, 6, 32]} />
        </mesh>
      </group>
    ))}
  </>
}

// ───────── delivery pads ─────────
const check = new THREE.Shape()
check.moveTo(-.69, .02)
check.lineTo(-.48, .29)
check.lineTo(-.17, -.02)
check.lineTo(.48, .61)
check.lineTo(.72, .35)
check.lineTo(-.17, -.54)
check.closePath()

function PadMesh({ pad }: { pad: Pad }) {
  const ring = useRef<THREE.Mesh>(null)
  const stamp = useRef<THREE.Group>(null)
  const arc = useRef<THREE.Mesh>(null)
  const done = useStore((s) => (pad.section ? s.visited.includes(pad.section) : false))
  const reading = useStore(s => s.kiosk === pad.section)
  const ready = useStore(s => pad.kind === 'race' && SECTION_ORDER.every(k => s.visited.includes(k)))
  const color = pad.kind === 'garage' ? '#ff6f61' : pad.kind === 'race' ? (ready ? '#2bb7b3' : '#ffba55') : done ? '#ffd166' : ISLANDS[pad.island].accent
  useFrame(({ clock, camera }) => {
    if (useStore.getState().mode !== 'hub') return
    const progress = live.pad.id === pad.id && !live.pad.latched ? live.pad.charge : 0
    if (stamp.current) {
      stamp.current.visible = !progress
      stamp.current.rotation.y = Math.atan2(camera.position.x - pad.x, camera.position.z - pad.z)
    }
    if (arc.current) {
      arc.current.visible = progress > 0
      arc.current.geometry.setDrawRange(0, Math.ceil(progress * 96) * 6)
    }
    if (ring.current) {
      const r = pad.r * (done && !progress ? .66 : 1 + Math.sin(clock.elapsedTime * 3) * .025)
      ring.current.scale.set(r, r, 1)
    }
  })
  const revealDone = useStore(s => s.revealDone)
  return (
    <group position={[pad.x, pad.y + 0.12, pad.z]} visible={revealDone || (pad.kind !== 'garage' && pad.kind !== 'race')}>
      {!done && <mesh geometry={G.cyl12} material={glow(color, 0.55, 0.35)} scale={[pad.r, 0.05, pad.r]} />}
      {done && <group ref={stamp}>
        <group rotation-x={-Math.PI / 2} position={[pad.r * .63, .16, pad.r * .2]}>
          <mesh material={glow(color, 1.24)}><circleGeometry args={[.88, 28]} /></mesh>
          <mesh position-z={.012} material={glow('#392744', 1)}><shapeGeometry args={[check]} /></mesh>
        </group>
      </group>}
      <mesh ref={arc} rotation-x={-Math.PI / 2} position-y={.09}>
        <ringGeometry args={[pad.r - .72, pad.r - .22, 96, 1, Math.PI / 2]} />
        <meshBasicMaterial color="#fff9cd" toneMapped={false} />
      </mesh>
      <mesh ref={ring} material={glow(color, 1.24)} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1, .037, 6, 44]} />
      </mesh>
      {revealDone && pad.kind === 'section' && !reading && <Label p={[0, 5, 0]} text={done ? `✓ ${pad.label}` : pad.label} sub={done ? 'Open again' : 'Stay 2s to deliver'} c={color} />}
      {revealDone && pad.kind === 'race' && <Label p={[0, 20, 0]} width={8} text={pad.label} sub={ready ? 'Skyline Circuit' : 'Light all districts'} c={color} />}
      {revealDone && pad.kind === 'garage' && <Label p={[0, 5, 0]} text={pad.label} sub="Customise car" c={color} />}
    </group>
  )
}

function PadSystem() {
  const ride = useRef<{ t: number; h: number; x: number; z: number } | null>(null)
  const deck = useRef<THREE.Group>(null)
  const unlocked = useStore(s => SECTION_ORDER.every(id => s.visited.includes(id)))
  useFrame((_, dt) => {
    const st = useStore.getState()
    const ui = currentUi(st)
    if (ui.simFrozen || st.mode !== 'hub') return
    const ascent = ride.current
    if (ascent && !allDelivered()) {
      ride.current = null
      deck.current!.position.y = 0
      return
    }
    if (ascent) {
      ascent.t += Math.min(.06, dt)
      const t = ascent.t
      live.countdown = Math.max(0, 3.9 - t)
      const center = smooth(0, .55, t)
      const y = CIRCUIT_ORIGIN.y * smooth(.45, 3.9, t)
      const angle = ascent.h + .75 * t
      const x = THREE.MathUtils.lerp(ascent.x, lift.x, center)
      const z = THREE.MathUtils.lerp(ascent.z, lift.z, center)
      placeCar(x, y, z, ascent.h)
      deck.current!.position.y = y
      cine.pos.set(x - Math.sin(angle) * 16, y + 8, z - Math.cos(angle) * 16)
      cine.look.set(x, y + 1, z)
      if (t >= 3.9 || !allDelivered()) {
        ride.current = null
        deck.current!.position.y = 0
        cine.active = false
        if (allDelivered()) startRace()
        else {
          live.countdown = 0
          placeCar(lift.x, lift.y, lift.z, ascent.h)
        }
      }
      return
    }
    if (ui.inputLocked) return
    if (Math.hypot(car.x - LAKE.x, car.z - LAKE.z) < 82 && car.y < LAKE.y - .7) {
      respawnCar()
      return
    }
    const before = Math.floor(live.pad.charge * 8)
    const event = stepDwell(live.pad, unlocked ? PADS : publicPads, car, Math.min(dt, .1), ui.simFrozen, st.kiosk)
    const tick = Math.floor(live.pad.charge * 8)
    if (tick > before && tick < 8) sfx.charge(tick)
    if (!event) return
    if (event === 'close') st.openKiosk(null)
    else if (event.kind !== 'race') trigger(event)
    else if (!allDelivered()) st.toast(`Light all ${SECTION_ORDER.length} districts to unlock the Sky Lift.`)
    else if (matchMedia('(prefers-reduced-motion: reduce)').matches) startRace()
    else {
      ride.current = { t: 0, h: car.h, x: car.x, z: car.z }
      live.countdown = 3.9
      cine.active = true
      cine.k = 9
      cine.pos.set(car.x - Math.sin(car.h) * 12, 6, car.z - Math.cos(car.h) * 12)
      cine.look.set(car.x, 1, car.z)
      sfx.beacon()
    }
  })
  return <group position={[lift.x, lift.y, lift.z]}>
    <group ref={deck}>
      <mesh geometry={G.cyl12} material={toon('#4d506e')} position={[0, -.42, 0]} scale={[5.9, .96, 5.9]} />
      <mesh geometry={G.cyl12} material={glow(unlocked ? '#83fff1' : '#ffd598', 1.3)} position={[0, -.54, 0]} scale={[6.04, .24, 6.04]} />
      {Array.from({ length: 8 }, (_, i) => (
        <group key={i} rotation={[0, i * Math.PI / 4, 0]}>
          <mesh geometry={G.box} material={glow(unlocked ? '#a4ffed' : '#ffc28a', 1.18)} position={[0, .086, 4.5]} scale={[.33, .04, .93]} />
        </group>
      ))}
    </group>
  </group>
}

function trigger(pad: Pad) {
  const st = useStore.getState()
  if (pad.kind === 'garage') { st.setGarage(true); return }
  if (!pad.section) return
  const first = st.deliver(pad.section)
  st.openKiosk(pad.section)
  if (pad.section === 'secret') {
    if (first || !st.achievements.includes('secret')) st.unlock('secret')
    return
  }
  if (first) {
    sfx.deliver()
    const n = SECTION_ORDER.filter((k) => useStore.getState().visited.includes(k)).length
    st.toast(`Spark delivered! ${n}/${SECTION_ORDER.length} districts lit`)
    if (live.hour < 5.5 || live.hour > 20) st.unlock('night')
    if (n === SECTION_ORDER.length) st.setCelebrate(true)
  }
}

// ───────── collectible sparks ─────────
function buildSparks() {
  const out: { id: string; x: number; y: number; z: number; secret: boolean }[] = []
  let n = 0
  const push = (x: number, z: number, secret: boolean) => out.push({ id: `sp${n++}`, x, y: terrainHeight(x, z) + 1.6, z, secret })
  for (const road of ROADS) {
    if (road.kind !== 'spoke' && road.kind !== 'ring') continue
    const secret = road.id === 'spoke-secret'
    const ts = secret ? [0.55, 0.78] : [0.3, 0.55, 0.75]
    for (const t of ts) {
      const p = pointAt(road, t)
      push(p.x, p.z, secret)
    }
  }
  for (const isl of ALL_ISLANDS) {
    const e = Math.atan2(ISLANDS.hub.z - isl.z, ISLANDS.hub.x - isl.x)
    const k = isl.id === 'hub' ? 4 : 2
    for (let i = 0; i < k; i++) {
      const a = isl.id === 'hub' ? (i / k) * Math.PI * 2 + 0.7 : e + Math.PI + (i - 0.5) * 1.2
      push(isl.x + Math.cos(a) * (isl.r - 7), isl.z + Math.sin(a) * (isl.r - 7), isl.id === 'secret')
    }
  }
  return out
}

function Sparks() {
  const list = useMemo(buildSparks, [])
  const ref = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const collected = useRef(new Set<string>(useStore.getState().collected))
  const initialized = useRef(false)
  useEffect(() => useStore.subscribe((s) => { collected.current = new Set(s.collected) }), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const st = useStore.getState()
    if (st.mode !== 'hub') return
    if (initialized.current && currentUi(st).simFrozen) return
    initialized.current = true
    const t = clock.elapsedTime
    const open = secretOpen()
    const collectable = !currentUi(st).inputLocked
    for (let i = 0; i < list.length; i++) {
      const s = list[i]
      const hidden = collected.current.has(s.id) || (s.secret && !open)
      if (hidden) {
        dummy.scale.setScalar(0.0001)
        dummy.position.set(0, -999, 0)
      } else {
        dummy.position.set(s.x, s.y + Math.sin(t * 2 + i) * 0.3, s.z)
        dummy.rotation.set(0, t * 1.6 + i, 0)
        dummy.scale.set(0.55, 0.9, 0.55)
        if (collectable && Math.abs(car.x - s.x) < 3.4 && Math.abs(car.z - s.z) < 3.4 && Math.abs(car.y - (s.y - 1.6)) < 4) {
          st.collect(s.id)
          sfx.collect()
        }
      }
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[G.oct, glow('#ffd166', 2.6), list.length]} frustumCulled={false} />
  )
}

export const BOOST_SPOTS = [
  { roadId: 'spoke-about', t: 0.45 },
  { roadId: 'spoke-education', t: 0.56 },
  { roadId: 'ring-contact-resume', t: 0.28 },
].map(({ roadId, t }) => {
  const road = ROADS.find((r) => r.id === roadId)!
  const p = pointAt(road, t)
  const tan = tangentAt(road, t)
  return { ...p, y: terrainHeight(p.x, p.z), yaw: Math.atan2(tan.x, tan.z), roadId, t }
})
void placeBeside

const boostBaseGeo = new THREE.PlaneGeometry(5.2, 5.2).rotateX(-Math.PI / 2)
const boostChevGeo = new THREE.RingGeometry(0.9, 1.3, 3, 1, Math.PI / 6).rotateX(-Math.PI / 2)
const boostBaseMat = glow('#1de8ff', 1.15, 0.72)
const boostChevMat = glow('#e8ffff', 1.25, 0.9)

function BoostPads() {
  const armed = useRef<boolean[]>(BOOST_SPOTS.map(() => true))
  const baseRef = useRef<THREE.InstancedMesh>(null)
  const chevRef = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const o = new THREE.Object3D()
    BOOST_SPOTS.forEach((pad, i) => {
      o.position.set(pad.x, pad.y + 0.08, pad.z)
      o.rotation.set(0, pad.yaw, 0)
      o.updateMatrix()
      baseRef.current?.setMatrixAt(i, o.matrix)
      const sx = Math.sin(pad.yaw), cz = Math.cos(pad.yaw)
      ;[-1.2, 0, 1.2].forEach((off, j) => {
        o.position.set(pad.x + sx * off, pad.y + 0.1, pad.z + cz * off)
        o.rotation.set(0, pad.yaw, 0)
        o.updateMatrix()
        chevRef.current?.setMatrixAt(i * 3 + j, o.matrix)
      })
    })
    if (baseRef.current) baseRef.current.instanceMatrix.needsUpdate = true
    if (chevRef.current) chevRef.current.instanceMatrix.needsUpdate = true
  }, [])
  useFrame(() => {
    const st = useStore.getState()
    if (st.mode !== 'hub' || currentUi(st).simFrozen) return
    BOOST_SPOTS.forEach((pad, i) => {
      const near = Math.hypot(car.x - pad.x, car.z - pad.z) < 3.4 && car.grounded
      if (near && armed.current[i]) { car.boostT = Math.max(car.boostT, PAD_SECONDS); sfx.turbo(); armed.current[i] = false }
      else if (!near) armed.current[i] = true
    })
  })
  return <>
    <instancedMesh ref={baseRef} args={[boostBaseGeo, boostBaseMat, BOOST_SPOTS.length]} frustumCulled={false} />
    <instancedMesh ref={chevRef} args={[boostChevGeo, boostChevMat, BOOST_SPOTS.length * 3]} frustumCulled={false} />
  </>
}

export function World() {
  registerWorld()
  const open = useStore(s => SECTION_ORDER.every(id => s.visited.includes(id)))
  const hub = useStore(s => s.mode === 'hub')
  const secret = ISLANDS.secret
  return (
    <group visible={hub}>
      <Terrain />
      <BoostPads />
      <PlazaLetters />
      <Knockables />
      <LogoPlaques />
      <SkyCircuitProjection />
      {ALL_ISLANDS.map((isl) => <Island key={isl.id} isl={isl} />)}
      {!open && <group position={[secret.x, secret.y, secret.z]}>
        <mesh position={[0, 2, 0]} material={glow('#afadff', 1.05, .27)}>
          <cylinderGeometry args={[secret.r, secret.r, 4, 64, 1, true]} />
        </mesh>
        <Label p={[0, 7, -secret.r]} text="Observatory" sub="Light every district" c="#cbbaff" />
      </group>}
      {RAMPS.map((r) => <RampMesh key={r.id} r={r} />)}
      <Rings />
      <ProjectRings />
      {PADS.filter(p => open || p.id !== 'secret').map((p) => <PadMesh key={p.id} pad={p} />)}
      {PADS.filter(p => p.kind === 'section' && (open || p.id !== 'secret')).map(p => <IslandBeam key={p.id} pad={p} />)}
      <BigBeam />
      <Sparks />
      <PadSystem />
      <Celebration />
    </group>
  )
}
