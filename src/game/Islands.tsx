import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import { ISLANDS, SECTION_ORDER, type IslandDef } from './config'
import type { ReactElement } from 'react'
import { G, flat, glow, toon } from './materials'
import { Block, Collide, Flowers, House, IslandCtx, Label, Lamp, Light, pol, scatter, Spin, Trees, entryAngle } from './props'
import { Npc } from './Npc'
import { JUMP, OUT } from './worldData'
import { HUB_LINES, SECTIONS } from '../content'
import { useStore } from '../store'

const TAU = Math.PI * 2

/** Disc of grass, stone rim and hanging rock. */
function IslandBase({ isl }: { isl: IslandDef }) {
  const rock = useMemo(() => {
    const g = new THREE.ConeGeometry(isl.r * 0.96, isl.r * 1.5, 9, 1)
    g.rotateX(Math.PI)
    // jitter vertices a little for a chunky look
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const j = Math.sin(x * 1.7 + z * 2.3) * 1.4
      p.setXYZ(i, x + j * 0.2, y, z + j * 0.2)
    }
    return flat(g)
  }, [isl.r])
  const bits = useMemo(() => scatter(isl.r * 3, 7, isl.r * 0.55, isl.r * 0.85), [isl.r])
  return (
    <group>
      <mesh geometry={G.cyl12} material={toon(isl.grass)} position={[0, -1.1, 0]} scale={[isl.r, 2.2, isl.r]} />
      <mesh geometry={G.cyl12} material={toon('#fff1de')} position={[0, -1.6, 0]} scale={[isl.r + 0.7, 1.0, isl.r + 0.7]} />
      <mesh geometry={rock} material={toon(isl.rock)} position={[0, -2.1 - isl.r * 0.75, 0]} />
      {bits.map((b, i) => (
        <mesh key={i} geometry={G.oct} material={toon(i % 2 ? isl.rock : '#d9a08a')} position={[b.x, -isl.r * (0.7 + (i % 3) * 0.25) - 4, b.z]} scale={[2 + b.s * 1.5, 3 + b.s * 2, 2 + b.s * 1.5]} rotation={[i, i * 2, 0]} />
      ))}
      <mesh geometry={G.oct} material={glow(isl.accent, 1.8)} position={[0, -isl.r * 1.5 - 6, 0]} scale={[1.6, 3, 1.6]} />
    </group>
  )
}

/** Delivered-spark lamp posts and shared dressing. */
function Common({ isl, extraAvoid = [] as { x: number; z: number; r: number }[], trees = 14, flowers = 26 }: { isl: IslandDef; extraAvoid?: { x: number; z: number; r: number }[]; trees?: number; flowers?: number }) {
  const e = entryAngle(isl)
  const avoid = [{ x: pol(e, isl.r - 4)[0], z: pol(e, isl.r - 4)[1], r: 11 }, ...extraAvoid]
  const t = useMemo(() => scatter(isl.r * 11, trees, isl.r - 8, isl.r - 2.5, avoid), [isl.r]) // eslint-disable-line react-hooks/exhaustive-deps
  const f = useMemo(() => scatter(isl.r * 13, flowers, 6, isl.r - 3, avoid), [isl.r]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Trees trees={t} />
      <Flowers items={f} />
    </>
  )
}

// ───────────────────────── HUB ─────────────────────────
function Beacon() {
  const crystal = useRef<THREE.Group>(null)
  const ring1 = useRef<THREE.Mesh>(null)
  const ring2 = useRef<THREE.Mesh>(null)
  const lit = useStore((s) => SECTION_ORDER.every((k) => s.visited.includes(k)))
  const count = useStore((s) => SECTION_ORDER.filter((k) => s.visited.includes(k)).length)
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    if (crystal.current) {
      crystal.current.rotation.y += dt * (0.6 + count * 0.25)
      crystal.current.position.y = 17 + Math.sin(t * 1.3) * 0.5
    }
    if (ring1.current) ring1.current.rotation.z += dt * (0.8 + count * 0.3)
    if (ring2.current) ring2.current.rotation.x += dt * (0.5 + count * 0.2)
  })
  const c = lit ? '#fff0a0' : '#ffb347'
  return (
    <group>
      <mesh geometry={G.cyl6} material={toon('#fff1de')} position={[0, 1, 0]} scale={[6.2, 2, 6.2]} />
      <mesh geometry={G.cyl6} material={toon('#ff8a70')} position={[0, 5.5, 0]} scale={[3.6, 7, 3.6]} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} geometry={G.cyl6} material={toon('#fff1de')} position={[0, 3.2 + i * 2.6, 0]} scale={[3.8, 0.4, 3.8]} />
      ))}
      <mesh geometry={G.cyl6} material={toon('#2bb7b3')} position={[0, 10.2, 0]} scale={[4.6, 0.8, 4.6]} />
      <mesh geometry={G.cone6} material={toon('#5a3d73')} position={[0, 12.1, 0]} scale={[3.2, 3.2, 3.2]} />
      <group ref={crystal} position={[0, 17, 0]}>
        <mesh geometry={G.oct} material={glow(c, lit ? 3.2 : 1.8)} scale={[1.8, 2.8, 1.8]} />
        <mesh ref={ring1} geometry={G.torus} material={glow('#2bb7b3', 2)} scale={4.2} />
        <mesh ref={ring2} geometry={G.torus} material={glow('#ff6f61', 2)} scale={3.4} rotation={[0, 1, 0]} />
      </group>
      {/* five sockets that light up as sparks are delivered */}
      <Sockets />
      <Collide x={0} z={0} r={6.8} />
    </group>
  )
}

function Sockets() {
  const visited = useStore((s) => s.visited)
  return (
    <>
      {SECTION_ORDER.map((id, i) => {
        const a = (i / 5) * TAU - Math.PI / 2
        const on = visited.includes(id)
        return <mesh key={id} geometry={G.oct} material={on ? glow(ISLANDS[id].accent, 2.6) : toon('#8a7aa0')} position={[Math.cos(a) * 4.6, 2.6, Math.sin(a) * 4.6]} scale={on ? [0.55, 0.85, 0.55] : [0.4, 0.6, 0.4]} />
      })}
    </>
  )
}

function SignPost({ x, z, id }: { x: number; z: number; id: (typeof SECTION_ORDER)[number] }) {
  const isl = ISLANDS[id]
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={G.cyl6} material={toon('#8a5a44')} position={[0, 1.6, 0]} scale={[0.18, 3.2, 0.18]} />
      <Block p={[0, 3.1, 0]} s={[3.4, 0.9, 0.2]} c="#fff1de" r={[0, Math.atan2(isl.x, isl.z) + Math.PI, 0]} />
      <Light p={[0, 3.9, 0]} s={0.22} c={isl.accent} />
      <Label p={[0, 3.1, 0]} text={isl.tag} sub={isl.name} c={isl.accent} />
      <Collide x={x} z={z} r={0.5} />
    </group>
  )
}

function HubDecor({ isl }: { isl: IslandDef }) {
  const angles = SECTION_ORDER.map((id) => Math.atan2(ISLANDS[id].z, ISLANDS[id].x))
  const garage = pol(0.1, 30)
  const gate = pol(Math.PI * 0.97, 31)
  return (
    <>
      <mesh geometry={G.cyl12} material={toon('#ffe3c8')} position={[0, 0.06, 0]} scale={[15, 0.14, 15]} />
      <mesh geometry={G.cyl12} material={toon('#ffb199')} position={[0, 0.12, 0]} scale={[8.6, 0.12, 8.6]} />
      {angles.map((a, i) => {
        const [x, z] = pol(a, 27)
        return <mesh key={i} geometry={G.box} material={toon('#ffe3c8')} position={[x, 0.07, z]} scale={[7, 0.14, 22]} rotation={[0, Math.PI / 2 - a, 0]} />
      })}
      <Beacon />
      {Array.from({ length: 8 }).map((_, i) => {
        const [x, z] = pol((i / 8) * TAU + 0.2, 16.5)
        return <Lamp key={i} x={x} z={z} />
      })}
      {SECTION_ORDER.map((id, i) => {
        const [x, z] = pol(angles[i] + 0.2, 25)
        return <SignPost key={id} x={x} z={z} id={id} />
      })}
      <Npc x={11} z={17} name="Juno" lines={HUB_LINES} color="#ff8a70" trim="#2bb7b3" hat="crown" />
      {/* spark depot */}
      <group position={[-10, 0, 19]}>
        <Block p={[0, 1.2, 0]} s={[4, 2.4, 2.6]} c="#fff1de" />
        <Block p={[0, 2.6, 0]} s={[4.6, 0.4, 3.2]} c="#2bb7b3" />
        <Spin p={[0, 3.6, 0]} speed={1.5} bob={0.2}><mesh geometry={G.oct} material={glow('#ffd166', 2.4)} scale={[0.5, 0.8, 0.5]} /></Spin>
        <Label p={[0, 5.2, 0]} text="Spark Depot" c="#ffd166" />
        <Collide x={-10} z={19} r={2.6} />
      </group>
      {/* garage */}
      <House x={garage[0]} z={garage[1]} w={12} d={9} h={5} rot={Math.atan2(-garage[0], -garage[1])} wall="#fff1de" roof="#ff6f61" flatRoof door="#2b2140" />
      <Label p={[garage[0], 8.5, garage[1]]} text="Garage" sub="customize your buggy" c="#ff6f61" />
      {/* time trial gate */}
      <group position={[gate[0], 0, gate[1]]} rotation={[0, Math.atan2(-gate[0], -gate[1]), 0]}>
        {[-6, 6].map((x) => (
          <group key={x}>
            <mesh geometry={G.cyl8} material={toon('#5a3d73')} position={[x, 4, 0]} scale={[0.9, 8, 0.9]} />
            <mesh geometry={G.cyl8} material={toon('#fff1de')} position={[x, 0.4, 0]} scale={[1.5, 0.8, 1.5]} />
          </group>
        ))}
        <Block p={[0, 8.3, 0]} s={[13.4, 1.1, 1.1]} c="#2bb7b3" />
        <Spin p={[0, 4.3, 0]} speed={0.6} axis="z"><mesh geometry={G.torus} material={glow('#2bb7b3', 2.2)} scale={5.4} /></Spin>
        <mesh geometry={G.cyl12} material={glow('#2bb7b3', 0.7, 0.28)} position={[0, 4.3, 0]} scale={[5, 0.05, 5]} rotation={[Math.PI / 2, 0, 0]} />
        <Label p={[0, 10.6, 0]} text="Time Trial" sub="2 laps · ghost replay" c="#2bb7b3" />
        <Collide x={gate[0] + 0} z={gate[1] + 0} r={0.01} />
      </group>
      <Common isl={isl} trees={16} flowers={34} extraAvoid={[{ x: garage[0], z: garage[1], r: 10 }, { x: gate[0], z: gate[1], r: 10 }, { x: 0, z: 20, r: 12 }]} />
    </>
  )
}

// ───────────────────────── PROJECTS ─────────────────────────
function ProjectsDecor({ isl }: { isl: IslandDef }) {
  const far = entryAngle(isl) + Math.PI
  const pods = Array.from({ length: 5 }).map((_, i) => {
    const a = far + (i - 2) * 0.5
    const [x, z] = pol(a, 21)
    return { x, z, a, c: ['#ff8a70', '#2bb7b3', '#ffd166', '#b69cff', '#ff8fb1'][i], n: i + 1 }
  })
  const sec = SECTIONS.projects
  return (
    <>
      {pods.map((p) => (
        <group key={p.n} position={[p.x, 0, p.z]} rotation={[0, Math.atan2(-p.x, -p.z), 0]}>
          <mesh geometry={G.cyl12} material={toon('#fff1de')} position={[0, 0.6, 0]} scale={[5.6, 1.2, 5.6]} />
          <mesh geometry={G.dome} material={toon(p.c)} position={[0, 1.2, 0]} scale={[5.2, 5.2, 5.2]} />
          <mesh geometry={G.cyl8} material={glow('#fff3b0', 1.5)} position={[0, 3.0, 4.7]} scale={[0.9, 0.12, 0.9]} rotation={[Math.PI / 2, 0, 0]} />
          <Block p={[0, 1.7, 5.1]} s={[1.8, 2.2, 0.3]} c="#5a3d73" />
          <Spin p={[0, 7.8, 0]} speed={1.2} bob={0.3}><mesh geometry={G.oct} material={glow(p.c, 2)} scale={[0.5, 0.8, 0.5]} /></Spin>
          <Label p={[0, 6.4, 0]} text={String(p.n).padStart(2, '0')} sub={sec.blocks[p.n - 1].title.replace(/^\d+ · /, '')} c={p.c} />
          <Collide x={p.x} z={p.z} r={5.2} />
        </group>
      ))}
      {/* workshop with crane */}
      <House x={pol(far + 1.9, 12)[0]} z={pol(far + 1.9, 12)[1]} w={9} d={7} h={4} rot={Math.atan2(-pol(far + 1.9, 12)[0], -pol(far + 1.9, 12)[1])} wall="#c7e7e4" roof="#2bb7b3" flatRoof />
      <group position={pol(far - 1.9, 11).length ? [pol(far - 1.9, 11)[0], 0, pol(far - 1.9, 11)[1]] : [0, 0, 0]}>
        <mesh geometry={G.cyl6} material={toon('#ffd166')} position={[0, 4, 0]} scale={[0.35, 8, 0.35]} />
        <Block p={[2.6, 7.8, 0]} s={[6, 0.4, 0.4]} c="#ffd166" />
        <mesh geometry={G.cyl6} material={toon('#5a3d73')} position={[5, 5.8, 0]} scale={[0.05, 3.8, 0.05]} />
        <Block p={[5, 3.7, 0]} s={[1.4, 1.2, 1.4]} c="#ff8a70" />
        <Collide x={pol(far - 1.9, 11)[0]} z={pol(far - 1.9, 11)[1]} r={1} />
      </group>
      {Array.from({ length: 5 }).map((_, i) => {
        const [x, z] = pol(entryAngle(isl) + (i - 2) * 0.4, 28)
        return <Lamp key={i} x={x} z={z} />
      })}
      <Npc x={pol(entryAngle(isl) + 0.55, 12)[0]} z={pol(entryAngle(isl) + 0.55, 12)[1]} name={sec.keeper.name} lines={sec.keeper.lines} color="#2bb7b3" trim="#ffd166" hat="cap" />
      <Common isl={isl} extraAvoid={pods.map((p) => ({ x: p.x, z: p.z, r: 8 }))} />
    </>
  )
}

// ───────────────────────── ABOUT ─────────────────────────
function Lighthouse() {
  const beam = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (beam.current) beam.current.rotation.y += dt * 0.9 })
  return (
    <group>
      <mesh geometry={G.cyl12} material={toon('#fff1de')} position={[0, 1, 0]} scale={[4.6, 2, 4.6]} />
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} geometry={G.cyl12} material={toon(i % 2 ? '#fff1de' : '#ff6f61')} position={[0, 3.5 + i * 3.1, 0]} scale={[3.5 - i * 0.28, 3.1, 3.5 - i * 0.28]} />
      ))}
      <mesh geometry={G.cyl12} material={toon('#5a3d73')} position={[0, 16.2, 0]} scale={[3.3, 0.5, 3.3]} />
      <mesh geometry={G.cyl8} material={glow('#ffd166', 2.4)} position={[0, 17.6, 0]} scale={[1.9, 2.3, 1.9]} />
      <mesh geometry={G.cone8} material={toon('#5a3d73')} position={[0, 20.6, 0]} scale={[2.8, 3.4, 2.8]} />
      <group ref={beam} position={[0, 17.6, 0]}>
        <mesh geometry={G.cone8} material={glow('#ffe9a8', 1.4, 0.22)} position={[0, 0, 14]} scale={[4.5, 28, 4.5]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={G.cone8} material={glow('#ffe9a8', 1.4, 0.22)} position={[0, 0, -14]} scale={[4.5, 28, 4.5]} rotation={[-Math.PI / 2, 0, 0]} />
      </group>
      <Collide x={0} z={0} r={5} />
    </group>
  )
}

function AboutDecor({ isl }: { isl: IslandDef }) {
  const far = entryAngle(isl) + Math.PI
  const cot = pol(far + 0.7, 17)
  const sec = SECTIONS.about
  return (
    <>
      <mesh geometry={G.cyl12} material={toon('#ffe9b8')} position={[0, 0.06, 0]} scale={[9, 0.14, 9]} />
      <Lighthouse />
      <House x={cot[0]} z={cot[1]} w={9} d={7} h={4.2} rot={Math.atan2(-cot[0], -cot[1])} wall="#fff1de" roof="#ff8a70" rh={3.6} />
      <Block p={[cot[0] + 2.5, 6.6, cot[1] - 1]} s={[1, 3, 1]} c="#c98f7a" />
      {Array.from({ length: 6 }).map((_, i) => {
        const [x, z] = pol(far - 0.5 + i * 0.26, 14)
        return <Lamp key={i} x={x} z={z} h={3.4} c="#ffe9a8" />
      })}
      {/* stone bench */}
      <group position={pol(far - 1.3, 12).length ? [pol(far - 1.3, 12)[0], 0, pol(far - 1.3, 12)[1]] : [0, 0, 0]}>
        <Block p={[0, 0.6, 0]} s={[3.2, 0.3, 1]} c="#d9c7b8" />
        <Block p={[-1.2, 0.3, 0]} s={[0.4, 0.6, 0.9]} c="#b9a898" />
        <Block p={[1.2, 0.3, 0]} s={[0.4, 0.6, 0.9]} c="#b9a898" />
      </group>
      <Npc x={pol(entryAngle(isl) + 0.5, 10)[0]} z={pol(entryAngle(isl) + 0.5, 10)[1]} name={sec.keeper.name} lines={sec.keeper.lines} color="#ffd166" trim="#ff6f61" hat="top" />
      <Common isl={isl} trees={18} extraAvoid={[{ x: cot[0], z: cot[1], r: 8 }]} />
    </>
  )
}

// ───────────────────────── SKILLS ─────────────────────────
function Pylon({ x, z, c, label, i }: { x: number; z: number; c: string; label: string; i: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={G.cyl6} material={toon('#fff1de')} position={[0, 0.6, 0]} scale={[2.6, 1.2, 2.6]} />
      <mesh geometry={G.cyl6} material={toon('#5a3d73')} position={[0, 4.2, 0]} scale={[1.5, 6, 1.5]} />
      {[0, 1, 2].map((k) => (
        <mesh key={k} geometry={G.cyl6} material={glow(c, 1.8)} position={[0, 2.4 + k * 1.9, 0]} scale={[1.62, 0.16, 1.62]} />
      ))}
      <Spin p={[0, 9.5, 0]} speed={1 + i * 0.2} bob={0.4}>
        <mesh geometry={G.oct} material={glow(c, 2.2)} scale={[1.2, 1.8, 1.2]} />
      </Spin>
      <Label p={[0, 12.4, 0]} text={label} c={c} />
      <Collide x={x} z={z} r={1.9} />
    </group>
  )
}

function SkillsDecor({ isl }: { isl: IslandDef }) {
  const e = entryAngle(isl)
  const far = e + Math.PI
  const sec = SECTIONS.skills
  const pylons = [
    { l: 'Languages', c: '#ffd166' },
    { l: 'Frameworks', c: '#2bb7b3' },
    { l: 'QA & Automation', c: '#ff7a66' },
    { l: 'Systems & Security', c: '#b69cff' },
  ].map((p, i) => ({ ...p, pos: pol(e + Math.PI / 2 + (i - 1.5) * 0.55 + (i > 1 ? 0 : 0), 16) , i }))
  const forge = pol(far - 1.1, 17)
  const jx = OUT.x * (JUMP.rampDist + JUMP.rampLen / 2)
  const jz = OUT.z * (JUMP.rampDist + JUMP.rampLen / 2)
  return (
    <>
      {pylons.map((p) => <Pylon key={p.l} x={p.pos[0]} z={p.pos[1]} c={p.c} label={p.l} i={p.i} />)}
      {/* forge */}
      <group position={[forge[0], 0, forge[1]]} rotation={[0, Math.atan2(-forge[0], -forge[1]), 0]}>
        <Block p={[0, 2.2, 0]} s={[9, 4.4, 6]} c="#c8b3b8" />
        <Block p={[0, 4.6, 0]} s={[9.6, 0.5, 6.6]} c="#5a3d73" />
        <mesh geometry={G.cyl6} material={toon('#8a6a7a')} position={[2.6, 7, -1]} scale={[0.9, 5, 0.9]} />
        <mesh geometry={G.box} material={glow('#ff7a44', 2.4)} position={[-1.5, 1.7, 3.05]} scale={[2.4, 1.8, 0.2]} />
        <Block p={[3, 0.8, 4.4]} s={[1.6, 1.6, 1.2]} c="#2b2140" />
        <Collide x={forge[0]} z={forge[1]} r={5} />
      </group>
      <Label p={[forge[0], 11, forge[1]]} text="The Forge" c="#ff7a66" />
      {/* jump ramp signage */}
      <Light p={[jx + OUT.z * 6, 2.4, jz - OUT.x * 6]} s={0.5} c="#ffd166" />
      <Light p={[jx - OUT.z * 6, 2.4, jz + OUT.x * 6]} s={0.5} c="#ffd166" />
      <Label p={[jx, 7, jz]} text="Ring Jump" sub="hit it fast" c="#ffd166" />
      <Npc x={pol(e + 0.6, 12)[0]} z={pol(e + 0.6, 12)[1]} name={sec.keeper.name} lines={sec.keeper.lines} color="#ff7a66" trim="#fff1de" hat="beanie" />
      <Common isl={isl} extraAvoid={[{ x: forge[0], z: forge[1], r: 8 }, { x: jx, z: jz, r: 14 }, ...pylons.map((p) => ({ x: p.pos[0], z: p.pos[1], r: 5 }))]} />
    </>
  )
}

// ───────────────────────── CONTACT ─────────────────────────
function Mast() {
  const dishes = useRef<THREE.Group>(null)
  const waves = useRef<THREE.Mesh[]>([])
  useFrame(({ clock }, dt) => {
    if (dishes.current) dishes.current.rotation.y += dt * 0.7
    waves.current.forEach((w, i) => {
      if (!w) return
      const t = (clock.elapsedTime * 0.5 + i / 3) % 1
      w.scale.setScalar(2 + t * 12)
      ;(w.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.5
    })
  })
  return (
    <group>
      <mesh geometry={G.cyl8} material={toon('#fff1de')} position={[0, 0.8, 0]} scale={[3, 1.6, 3]} />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} geometry={G.cyl6} material={toon(i % 2 ? '#fff1de' : '#ff6f61')} position={[0, 3 + i * 2.6, 0]} scale={[0.5 - i * 0.05, 2.6, 0.5 - i * 0.05]} />
      ))}
      <group ref={dishes} position={[0, 14, 0]}>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, (i / 3) * TAU, 0]}>
            <mesh geometry={G.dome} material={toon('#fff1de')} position={[1.6, 0, 0]} scale={[1.4, 1.4, 1.4]} rotation={[0, 0, -Math.PI / 2]} />
          </group>
        ))}
      </group>
      <Light p={[0, 16.4, 0]} s={0.5} c="#ff8fb1" boost={3} />
      <group position={[0, 16.4, 0]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} ref={(m) => { if (m) waves.current[i] = m }} geometry={G.torus} rotation={[Math.PI / 2, 0, 0]}>
            <meshBasicMaterial color="#ff8fb1" transparent opacity={0.4} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <Collide x={0} z={0} r={2.2} />
    </group>
  )
}

function ContactDecor({ isl }: { isl: IslandDef }) {
  const far = entryAngle(isl) + Math.PI
  const sec = SECTIONS.contact
  const hut = pol(far + 0.9, 17)
  const box = pol(entryAngle(isl) + 0.9, 18)
  return (
    <>
      <mesh geometry={G.cyl12} material={toon('#ffe3ec')} position={[0, 0.06, 0]} scale={[7, 0.14, 7]} />
      <Mast />
      <House x={hut[0]} z={hut[1]} w={10} d={6} h={3.6} rot={Math.atan2(-hut[0], -hut[1])} wall="#ffb0c4" roof="#5a3d73" flatRoof />
      {/* mailbox */}
      <group position={[box[0], 0, box[1]]}>
        <mesh geometry={G.cyl6} material={toon('#8a5a44')} position={[0, 1, 0]} scale={[0.2, 2, 0.2]} />
        <Block p={[0, 2.3, 0]} s={[1.6, 1.1, 1]} c="#ff6f61" />
        <Light p={[0, 3.1, 0]} s={0.2} c="#ffd166" />
        <Collide x={box[0]} z={box[1]} r={0.9} />
      </group>
      {Array.from({ length: 3 }).map((_, i) => {
        const [x, z] = pol(far - 0.9 - i * 0.35, 16)
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh geometry={G.cyl6} material={toon('#8a5a44')} position={[0, 2.2, 0]} scale={[0.1, 4.4, 0.1]} />
            <Block p={[0.6, 3.9, 0]} s={[1.2, 0.8, 0.05]} c={['#ff8fb1', '#ffd166', '#2bb7b3'][i]} />
          </group>
        )
      })}
      <Npc x={pol(entryAngle(isl) - 0.5, 11)[0]} z={pol(entryAngle(isl) - 0.5, 11)[1]} name={sec.keeper.name} lines={sec.keeper.lines} color="#ff8fb1" trim="#fff1de" hat="cone" />
      <Common isl={isl} extraAvoid={[{ x: hut[0], z: hut[1], r: 8 }]} />
    </>
  )
}

// ───────────────────────── RESUME ─────────────────────────
function Sails() {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.z += dt * 0.7 })
  return (
    <group ref={ref} position={[0, 13, 4.4]}>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} rotation={[0, 0, (i * Math.PI) / 2]}>
          <Block p={[0, 4.2, 0]} s={[0.3, 8.4, 0.2]} c="#8a5a44" />
          <Block p={[0.9, 5.4, 0.05]} s={[1.8, 5, 0.1]} c={['#fff1de', '#d6caff', '#fff1de', '#d6caff'][i]} />
        </group>
      ))}
      <mesh geometry={G.cyl8} material={toon('#5a3d73')} scale={[0.7, 1.2, 0.7]} rotation={[Math.PI / 2, 0, 0]} />
    </group>
  )
}

function ResumeDecor({ isl }: { isl: IslandDef }) {
  const far = entryAngle(isl) + Math.PI
  const sec = SECTIONS.resume
  const mill = pol(far, 13)
  const rot = Math.atan2(-mill[0], -mill[1])
  return (
    <>
      <group position={[mill[0], 0, mill[1]]} rotation={[0, rot, 0]}>
        <mesh geometry={G.cyl8} material={toon('#fff1de')} position={[0, 5.5, 0]} scale={[5, 11, 5]} />
        <mesh geometry={G.cone8} material={toon('#b69cff')} position={[0, 13, 0]} scale={[5.8, 4.4, 5.8]} />
        <Block p={[0, 1.6, 4.9]} s={[2.2, 3.2, 0.3]} c="#5a3d73" />
        <mesh geometry={G.box} material={glow('#ffd98a', 1.5)} position={[0, 7.8, 4.9]} scale={[1.4, 1.8, 0.2]} />
        <Sails />
        <Collide x={mill[0]} z={mill[1]} r={5.4} />
      </group>
      {/* paper stacks + scrolls */}
      {[0, 1, 2, 3].map((i) => {
        const [x, z] = pol(far + 0.9 + i * 0.28, 14)
        return (
          <group key={i} position={[x, 0, z]}>
            {[0, 1, 2].slice(0, 1 + (i % 3)).map((k) => <Block key={k} p={[0, 0.35 + k * 0.7, 0]} s={[2, 0.65, 1.5]} c="#ffffff" r={[0, k * 0.2, 0]} />)}
            <Collide x={x} z={z} r={1.4} />
          </group>
        )
      })}
      {[0, 1, 2].map((i) => {
        const [x, z] = pol(far - 0.9 - i * 0.3, 15)
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh geometry={G.cyl12} material={toon('#fff1de')} position={[0, 1.2, 0]} scale={[0.8, 2.4, 0.8]} rotation={[0, 0, 0]} />
            <mesh geometry={G.cyl12} material={toon('#b69cff')} position={[0, 2.5, 0]} scale={[0.9, 0.25, 0.9]} />
            <Collide x={x} z={z} r={1} />
          </group>
        )
      })}
      {Array.from({ length: 5 }).map((_, i) => {
        const [x, z] = pol(entryAngle(isl) + (i - 2) * 0.45, 23)
        return <Lamp key={i} x={x} z={z} c="#d6caff" />
      })}
      <Npc x={pol(entryAngle(isl) + 0.55, 10)[0]} z={pol(entryAngle(isl) + 0.55, 10)[1]} name={sec.keeper.name} lines={sec.keeper.lines} color="#b69cff" trim="#fff1de" hat="beanie" />
      <Common isl={isl} extraAvoid={[{ x: mill[0], z: mill[1], r: 9 }]} />
    </>
  )
}

// ───────────────────────── SECRET ─────────────────────────
function SecretDecor({ isl }: { isl: IslandDef }) {
  const sec = SECTIONS.secret
  const telescope = useRef<THREE.Group>(null)
  useFrame(({ clock }) => { if (telescope.current) telescope.current.rotation.y = Math.sin(clock.elapsedTime * 0.3) * 0.6 })
  return (
    <>
      <mesh geometry={G.cyl12} material={glow('#9ff3ff', 0.55)} position={[0, 0.07, 0]} scale={[20, 0.06, 20]} />
      <mesh geometry={G.cyl12} material={toon('#2b2140')} position={[0, 0.1, 0]} scale={[19, 0.1, 19]} />
      <group position={[0, 0, 8]}>
        <mesh geometry={G.cyl12} material={toon('#fff1de')} position={[0, 3, 0]} scale={[6, 6, 6]} />
        <mesh geometry={G.dome} material={toon('#5a3d73')} position={[0, 6, 0]} scale={[6.2, 6.2, 6.2]} />
        <mesh geometry={G.box} material={glow('#9ff3ff', 1.6)} position={[0, 8.6, -2.8]} scale={[1.4, 3.4, 0.6]} rotation={[0.55, 0, 0]} />
        <Block p={[0, 1.4, -6.1]} s={[2.2, 2.8, 0.3]} c="#2b2140" />
        <Collide x={0} z={8} r={6.4} />
      </group>
      <group ref={telescope} position={[-9, 0, -4]}>
        <mesh geometry={G.cyl6} material={toon('#5a3d73')} position={[0, 1, 0]} scale={[0.25, 2, 0.25]} />
        <mesh geometry={G.cyl8} material={toon('#fff1de')} position={[0, 2.4, 0.9]} scale={[0.6, 2.6, 0.6]} rotation={[1.1, 0, 0]} />
      </group>
      <Collide x={-9} z={-4} r={1} />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const [x, z] = pol((i / 6) * TAU, 16)
        return (
          <Spin key={i} p={[x, 3 + (i % 2), z]} speed={0.8} bob={0.5}>
            <mesh geometry={G.oct} material={glow('#9ff3ff', 2.2)} scale={[0.6, 1.4, 0.6]} />
          </Spin>
        )
      })}
      <Label p={[0, 14, 8]} text="Starlit Observatory" sub="you lit the whole grid" c="#9ff3ff" />
      <Npc x={0} z={-4} name={sec.keeper.name} lines={sec.keeper.lines} color="#7e6fd6" trim="#9ff3ff" hat="cone" />
      <Common isl={isl} trees={8} flowers={10} />
    </>
  )
}

const DECOR: Record<string, (p: { isl: IslandDef }) => ReactElement> = {
  hub: HubDecor, projects: ProjectsDecor, about: AboutDecor, skills: SkillsDecor,
  contact: ContactDecor, resume: ResumeDecor, secret: SecretDecor,
}

export function Island({ isl }: { isl: IslandDef }) {
  const D = DECOR[isl.id]
  const group = useRef<THREE.Group>(null)
  const unlocked = useStore((s) => SECTION_ORDER.every((k) => s.visited.includes(k)))
  const secret = isl.id === 'secret'
  useEffect(() => {
    const g = group.current
    if (!g || !secret) return
    gsap.to(g.scale, { x: unlocked ? 1 : 0.001, y: unlocked ? 1 : 0.001, z: unlocked ? 1 : 0.001, duration: unlocked ? 2.6 : 0, ease: 'elastic.out(1, 0.6)', delay: unlocked ? 2.5 : 0 })
  }, [unlocked, secret])
  return (
    <IslandCtx.Provider value={isl}>
      <group ref={group} position={[isl.x, isl.y, isl.z]} scale={secret ? 0.001 : 1}>
        <IslandBase isl={isl} />
        {(!secret || unlocked) && <D isl={isl} />}
      </group>
    </IslandCtx.Provider>
  )
}
