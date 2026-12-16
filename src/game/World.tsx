import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import { ALL_ISLANDS, ISLANDS, SECTION_ORDER } from './config'
import { Island } from './Islands'
import { G, glow, toon } from './materials'
import { car } from './carPhysics'
import { Label } from './props'
import { BRIDGES, JUMP, OUT, PADS, RAMPS, allDelivered, jumpRings, registerWorld, secretOpen, type BridgeDef, type Pad } from './worldData'
import { cine } from './CameraRig'
import { live, useStore } from '../store'
import { sfx } from '../audio'
import { startRace } from './raceControl'
import { surfaces } from './surfaces'

let registered = false
function ensureRegistered() {
  if (registered) return
  registered = true
  registerWorld()
}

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
  gl_FragColor = vec4(uColor * (1.4 + stripes * 1.2), a);
}`

function BeamMat({ color, alpha = 0.8, boot }: { color: string; alpha?: number; boot: { value: number } }) {
  const u = useMemo(() => ({ uTime: { value: 0 }, uBoot: { value: boot.value }, uAlpha: { value: alpha }, uColor: { value: new THREE.Color(color) } }), [color, alpha]) // eslint-disable-line react-hooks/exhaustive-deps
  const ref = useRef<THREE.ShaderMaterial>(null)
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    m.uniforms.uTime.value = clock.elapsedTime
    m.uniforms.uBoot.value = boot.value
  })
  return <shaderMaterial ref={ref} vertexShader={beamVert} fragmentShader={beamFrag} uniforms={u} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} toneMapped={false} fog={false} />
}

function IslandBeam({ pad }: { pad: Pad }) {
  const visited = useStore((s) => s.visited.includes(pad.id as never))
  const boot = useMemo(() => ({ value: 0 }), [])
  useEffect(() => { gsap.to(boot, { value: visited ? 1 : 0, duration: 1.6, ease: 'power2.out' }) }, [visited, boot])
  const col = ISLANDS[pad.island].accent
  return (
    <group position={[pad.x, pad.y, pad.z]}>
      <mesh position={[0, 70, 0]}>
        <cylinderGeometry args={[2.6, 4.2, 140, 20, 1, true]} />
        <BeamMat color={col} alpha={0.85} boot={boot} />
      </mesh>
    </group>
  )
}

function BigBeam() {
  const lit = useStore((s) => SECTION_ORDER.every((k) => s.visited.includes(k)))
  const boot = useMemo(() => ({ value: allDelivered() ? 1 : 0 }), [])
  const rings = useRef<THREE.Mesh[]>([])
  const first = useRef(true)
  useEffect(() => {
    gsap.to(boot, { value: lit ? 1 : 0, duration: first.current ? 0 : 3.2, delay: first.current ? 0 : 1.2, ease: 'power2.inOut' })
    first.current = false
  }, [lit, boot])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    rings.current.forEach((r, i) => {
      if (!r) return
      const k = (t * 0.22 + i / 7) % 1
      r.position.y = 20 + k * 260
      r.scale.setScalar((9 + k * 6) * boot.value)
      r.rotation.z = t * 0.4 + i
      ;(r.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9 * boot.value
    })
  })
  return (
    <group position={[0, 0, 0]}>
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
          <meshBasicMaterial color={new THREE.Color('#ffd0a0').multiplyScalar(2)} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Plays the beacon cinematic once the last overlay closes. */
function Celebration() {
  const pending = useStore((s) => s.celebrate)
  const overlay = useStore((s) => s.overlay)
  useEffect(() => {
    if (!pending || overlay !== null) return
    const st = useStore.getState()
    st.setCelebrate(false)
    sfx.beacon()
    st.toast('The grid is lit! The Dawn Beacon is awake.')
    setTimeout(() => st.toast('A secret island rises to the south...'), 2600)
    cine.active = true
    cine.pos.set(-70, 26, 90)
    cine.look.set(0, 60, 0)
    cine.k = 1.4
    const tl = gsap.timeline()
    tl.to({}, { duration: 2.2 })
      .call(() => { cine.pos.set(60, 36, 70); cine.look.set(0, 120, 0) })
      .to({}, { duration: 3.2 })
      .call(() => { cine.pos.set(5, 40, 250); cine.look.set(5, 20, 285); cine.k = 1.1 })
      .to({}, { duration: 3.6 })
      .call(() => { cine.active = false })
    return () => { /* timeline intentionally runs to completion */ }
  }, [pending, overlay])
  return null
}

// ───────── bridges ─────────
function BridgeMesh({ def }: { def: BridgeDef }) {
  const { b, energy } = def
  const group = useRef<THREE.Group>(null)
  const k = useRef(energy ? 0 : 1)
  const dx = b.bx - b.ax
  const dz = b.bz - b.az
  const L = Math.hypot(dx, dz)
  const pitch = -Math.atan2(b.by - b.ay, L)
  const mid: [number, number, number] = [(b.ax + b.bx) / 2, (b.ay + b.by) / 2, (b.az + b.bz) / 2]
  const heading = Math.atan2(dx, dz)
  const len = Math.hypot(L, b.by - b.ay)
  const hue = energy ? '#ff8fb1' : '#e8b89a'

  useFrame((_, dt) => {
    const g = group.current
    if (!g || !energy) return
    const on = b.enabled ? b.enabled() : true
    k.current += ((on ? 1 : 0) - k.current) * Math.min(1, dt * 0.8)
    g.visible = k.current > 0.01
    g.scale.set(1, 1, Math.max(0.001, k.current))
  })

  return (
    <group ref={group} position={mid} rotation={[0, heading, 0]}>
      <group rotation={[pitch, 0, 0]}>
        {energy ? (
          <>
            <mesh geometry={G.box} material={glow(hue, 1.1, 0.55)} position={[0, -0.25, 0]} scale={[b.w, 0.3, len]} />
            <mesh geometry={G.box} material={toon('#5a3d73')} position={[0, -0.7, 0]} scale={[b.w - 1, 0.5, len]} />
            {[-1, 1].map((s) => <mesh key={s} geometry={G.box} material={glow('#fff0a0', 2.4)} position={[s * (b.w / 2 - 0.2), 0.3, 0]} scale={[0.25, 0.25, len]} />)}
          </>
        ) : (
          <>
            <mesh geometry={G.box} material={toon(hue)} position={[0, -0.4, 0]} scale={[b.w, 0.8, len]} />
            <mesh geometry={G.box} material={toon('#fff1de')} position={[0, 0.02, 0]} scale={[0.35, 0.06, len]} />
            {[-1, 1].map((s) => (
              <group key={s}>
                <mesh geometry={G.box} material={toon('#5a3d73')} position={[s * (b.w / 2 - 0.2), 0.35, 0]} scale={[0.4, 0.7, len]} />
                <mesh geometry={G.box} material={glow('#ffd98a', 1.6)} position={[s * (b.w / 2 - 0.2), 0.78, 0]} scale={[0.16, 0.1, len]} />
              </group>
            ))}
          </>
        )}
      </group>
    </group>
  )
}

// ───────── ramps ─────────
function wedge(w: number, len: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-len / 2, 0)
  s.lineTo(len / 2, 0)
  s.lineTo(len / 2, h)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
  g.translate(0, 0, -w / 2)
  g.rotateY(-Math.PI / 2)
  return g
}

function RampMesh({ r }: { r: (typeof RAMPS)[number] }) {
  const geo = useMemo(() => wedge(r.w, r.len, r.h), [r])
  const big = r.id === 'skills-jump'
  return (
    <group position={[r.x, r.base, r.z]} rotation={[0, r.heading, 0]}>
      <mesh geometry={geo} material={toon(big ? '#ff6f61' : '#ffb347')} />
      <mesh geometry={G.box} material={glow('#fff0a0', 2)} position={[-r.w / 2, r.h + 0.15, r.len / 2]} scale={[0.3, 0.3, 0.3]} />
      <mesh geometry={G.box} material={glow('#fff0a0', 2)} position={[r.w / 2, r.h + 0.15, r.len / 2]} scale={[0.3, 0.3, 0.3]} />
      {[-0.25, 0.1, 0.45].map((t) => (
        <mesh key={t} geometry={G.box} material={toon('#fff1de')} position={[0, r.h * (0.5 + t) + 0.05, r.len * t]} scale={[r.w * 0.6, 0.06, 0.6]} rotation={[-Math.atan2(r.h, r.len), 0, 0]} />
      ))}
    </group>
  )
}

function RingPlatform() {
  const sk = ISLANDS.skills
  const x = sk.x + OUT.x * JUMP.platformDist
  const z = sk.z + OUT.z * JUMP.platformDist
  return (
    <group position={[x, sk.y, z]}>
      <mesh geometry={G.cyl12} material={toon('#a4d6b0')} position={[0, -0.6, 0]} scale={[JUMP.platformR, 1.2, JUMP.platformR]} />
      <mesh geometry={G.cyl12} material={toon('#fff1de')} position={[0, -1.4, 0]} scale={[JUMP.platformR + 0.5, 0.6, JUMP.platformR + 0.5]} />
      <mesh geometry={G.cone8} material={toon('#b57b72')} position={[0, -9.5, 0]} scale={[JUMP.platformR * 0.9, 14, JUMP.platformR * 0.9]} rotation={[Math.PI, 0, 0]} />
      <mesh geometry={G.torus} material={glow('#ffd166', 1.8)} position={[0, 0.2, 0]} scale={[JUMP.platformR * 0.8, JUMP.platformR * 0.8, 1]} rotation={[Math.PI / 2, 0, 0]} />
      <Label p={[0, 4, 0]} text="Ring Platform" sub="5 rings · stick the landing" c="#ffd166" />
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
      if (dx * dx + dy * dy + dz * dz < 4.6 * 4.6) {
        got.current[i] = true
        count.current++
        sfx.ring()
        if (count.current === defs.length) {
          const st = useStore.getState()
          st.unlock('rings')
          st.toast('All 5 rings!')
        }
      }
    }
  })
  return (
    <>
      {defs.map((d, i) => (
        <group key={d.id} position={[d.x, d.y, d.z]} rotation={[0, JUMP.heading, 0]} ref={(g) => { if (g) refs.current[i] = g }}>
          <mesh geometry={G.torus} material={glow('#ffd166', 2.4)} scale={[4, 4, 4]} />
          <mesh geometry={G.torus} material={glow('#ff6f61', 1.6)} scale={[3.3, 3.3, 3.3]} />
        </group>
      ))}
    </>
  )
}

// ───────── delivery pads ─────────
function PadMesh({ pad }: { pad: Pad }) {
  const ring = useRef<THREE.Mesh>(null)
  const done = useStore((s) => (pad.section ? s.visited.includes(pad.section) : false))
  const color = pad.kind === 'garage' ? '#ff6f61' : pad.kind === 'race' ? '#2bb7b3' : done ? '#ffd166' : ISLANDS[pad.island].accent
  useFrame(({ clock }) => {
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.04)
  })
  return (
    <group position={[pad.x, pad.y + 0.12, pad.z]}>
      <mesh geometry={G.cyl12} material={glow(color, 0.55, 0.35)} scale={[pad.r, 0.05, pad.r]} />
      <mesh ref={ring} geometry={G.torus} material={glow(color, 2)} scale={[pad.r, pad.r, 1]} rotation={[Math.PI / 2, 0, 0]} />
      {pad.kind === 'section' && !done && <Label p={[0, 6, 0]} width={6} text="Deliver spark" sub={pad.label} c={color} />}
      {pad.kind === 'section' && done && <Label p={[0, 6, 0]} width={6} text={pad.label} sub="open again" c={color} />}
    </group>
  )
}

function PadSystem() {
  const inside = useRef<Record<string, boolean>>({})
  useFrame(() => {
    const st = useStore.getState()
    if (!st.started || st.mode !== 'hub') return
    for (const pad of PADS) {
      if (pad.id === 'secret' && !secretOpen()) continue
      const d = Math.hypot(car.x - pad.x, car.z - pad.z)
      const on = d < pad.r && car.grounded && Math.abs(car.y - pad.y) < 2.5
      if (on && !inside.current[pad.id]) {
        inside.current[pad.id] = true
        trigger(pad)
      } else if (d > pad.r + 4) {
        inside.current[pad.id] = false
      }
    }
  })
  return null
}

function trigger(pad: Pad) {
  const st = useStore.getState()
  if (pad.kind === 'garage') { st.setGarage(true); return }
  if (pad.kind === 'race') { startRace(); return }
  if (!pad.section) return
  const first = st.deliver(pad.section)
  st.openOverlay(pad.section)
  if (pad.section === 'secret') {
    if (first || !st.achievements.includes('secret')) st.unlock('secret')
    return
  }
  if (first) {
    sfx.deliver()
    const n = SECTION_ORDER.filter((k) => useStore.getState().visited.includes(k)).length
    st.toast(`Spark delivered! ${n}/5 islands lit`)
    if (live.hour < 5.5 || live.hour > 20) st.unlock('night')
    if (n === SECTION_ORDER.length) st.setCelebrate(true)
  }
}

// ───────── collectible sparks ─────────
function buildSparks() {
  const out: { id: string; x: number; y: number; z: number }[] = []
  let n = 0
  const push = (x: number, y: number, z: number) => out.push({ id: `sp${n++}`, x, y, z })
  for (const d of BRIDGES) {
    const { b } = d
    const ts = d.energy ? [0.4, 0.6] : [0.3, 0.5, 0.7]
    for (const t of ts) push(b.ax + (b.bx - b.ax) * t, b.ay + (b.by - b.ay) * t + 1.6, b.az + (b.bz - b.az) * t)
  }
  for (const isl of ALL_ISLANDS) {
    const e = Math.atan2(ISLANDS.hub.z - isl.z, ISLANDS.hub.x - isl.x)
    const k = isl.id === 'hub' ? 4 : 2
    for (let i = 0; i < k; i++) {
      const a = isl.id === 'hub' ? (i / k) * Math.PI * 2 + 0.7 : e + Math.PI + (i - 0.5) * 1.2
      push(isl.x + Math.cos(a) * (isl.r - 7), isl.y + 1.6, isl.z + Math.sin(a) * (isl.r - 7))
    }
  }
  return out
}

function Sparks() {
  const list = useMemo(buildSparks, [])
  const ref = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const collected = useRef(new Set<string>(useStore.getState().collected))
  useEffect(() => useStore.subscribe((s) => { collected.current = new Set(s.collected) }), [])
  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
    const t = clock.elapsedTime
    const st = useStore.getState()
    const open = allDelivered()
    const sOpen = secretOpen()
    for (let i = 0; i < list.length; i++) {
      const s = list[i]
      const hidden = collected.current.has(s.id) || (isHiddenSpark(s, open, sOpen))
      if (hidden) {
        dummy.scale.setScalar(0.0001)
        dummy.position.set(0, -999, 0)
      } else {
        dummy.position.set(s.x, s.y + Math.sin(t * 2 + i) * 0.3, s.z)
        dummy.rotation.set(0, t * 1.6 + i, 0)
        dummy.scale.set(0.55, 0.9, 0.55)
        if (st.started && Math.abs(car.x - s.x) < 3.4 && Math.abs(car.z - s.z) < 3.4 && Math.abs(car.y - (s.y - 1.6)) < 4) {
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

/** Sparks on energy bridges / secret island only exist after unlock. */
function isHiddenSpark(s: { x: number; y: number; z: number }, open: boolean, sOpen: boolean) {
  if (open && sOpen) return false
  // are we on a locked surface? check against disabled surfaces
  for (const sf of surfaces) {
    if (sf.enabled && !sf.enabled()) {
      if (sf.kind === 'bridge') {
        const dx = sf.bx - sf.ax, dz = sf.bz - sf.az
        const l2 = dx * dx + dz * dz
        const t = Math.max(0, Math.min(1, ((s.x - sf.ax) * dx + (s.z - sf.az) * dz) / l2))
        if (Math.hypot(s.x - (sf.ax + dx * t), s.z - (sf.az + dz * t)) < 1) return true
      } else if (sf.kind === 'disc' && Math.hypot(s.x - sf.x, s.z - sf.z) < sf.r) return true
    }
  }
  return false
}

export function World() {
  ensureRegistered()
  const started = useStore((s) => s.started)
  void started
  return (
    <>
      {ALL_ISLANDS.map((isl) => <Island key={isl.id} isl={isl} />)}
      {BRIDGES.map((b) => <BridgeMesh key={b.id} def={b} />)}
      {RAMPS.map((r) => <RampMesh key={r.id} r={r} />)}
      <RingPlatform />
      <Rings />
      {PADS.map((p) => <PadMesh key={p.id} pad={p} />)}
      {PADS.filter((p) => p.kind === 'section' && p.id !== 'secret').map((p) => <IslandBeam key={p.id} pad={p} />)}
      <BigBeam />
      <Sparks />
      <PadSystem />
      <Celebration />
    </>
  )
}
