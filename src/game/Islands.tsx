import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { HUB_LINES, SECTIONS } from '../content'
import { live, useStore } from '../store'
import { ISLANDS, SECTION_ORDER, type IslandDef, type IslandId } from './config'
import { Npc, type Hat } from './Npc'
import { Collide, IslandCtx, Spin } from './props'
import { LAKE } from './terrainData'
import { settle } from './roads'
import { PADS } from './worldData'
import {
  bake,
  brass,
  cedar,
  cream,
  half,
  ink,
  iron,
  ModelMesh,
  oak,
  pi,
  red,
  teal,
  type Model,
  type Pt,
} from './district/Model'
import { Flock } from './district/Flock'
import { barrel, bench, crate, lamp, lodge, stall } from './district/Kit'
import {
  beacon,
  blades,
  boat,
  clockTower,
  crane,
  foundry,
  lift,
  liftRotor,
  lighthouse,
  mill,
  observatory,
} from './district/Landmarks'

const race = PADS.find((p) => p.kind === 'race')!
const garage = PADS.find((p) => p.kind === 'garage')!
const rx = race.x - ISLANDS.hub.x,
  rz = race.z - ISLANDS.hub.z
const liftYaw = Math.atan2(-rx, -rz)
const hats: Record<IslandId, Hat> = {
  hub: 'crown',
  about: 'top',
  skills: 'beanie',
  projects: 'cap',
  experience: 'top',
  education: 'cap',
  contact: 'cone',
  secret: 'cone',
  resume: 'beanie',
}
const millPosition: Pt = [0, 13.24, -6.2]
const rotate = (x: number, z: number, a: number) => ({
  x: x * Math.cos(a) + z * Math.sin(a),
  z: z * Math.cos(a) - x * Math.sin(a),
})

function plaza(m: Model, open: boolean, obstacle: (x: number, z: number, r: number) => void) {
  beacon(m)
  obstacle(0, 0, 6.4)
  m.at([rx, 0, rz], liftYaw, () => lift(m, open))
  for (const sign of [-1, 1]) {
    const { x, z } = rotate(sign * 7.63, 0, liftYaw)
    obstacle(rx + x, rz + z, 1.88)
  }
  const a = Math.atan2(ISLANDS.hub.x - garage.x, ISLANDS.hub.z - garage.z)
  const garageLocal = rotate(0, -31, a)
  const garageSpot = settle('hub', garageLocal.x, garageLocal.z, 11)
  const { x, z } = garageSpot
  m.at([x, 0, z], a, () => {
    lodge(m, 13, 9, 5.95, cream, red, true)
    // A crossed-spanner badge, wheel rack and air station.
    for (const s of [-1, 1]) {
      m.rod(cream, [-s * 1.1, 6, 4.99], [s * 1.1, 8.2, 4.99], 0.16)
      m.tube(iron, [s * 1.1, 8.2, 4.99], 0.39, 0.22, 0.39, 8, [half, 0, 0])
      m.tube(brass, [s * 1.1, 8.2, 5.12], 0.2, 0.08, 0.2, 6, [half, 0, 0])
    }
    for (let i = 0; i < 3; i++) {
      m.tube(ink, [-5.8, 0.34 + i * 0.66, 5.71], 0.9, 0.61, 0.9, 12)
      m.tube(iron, [-5.8, 0.65 + i * 0.66, 5.71], 0.55, 0.07, 0.55, 12)
    }
    m.box(red, [5, 1.42, 5.6], [1.63, 2.84, 1.2])
    m.box(cream, [5, 2.19, 6.23], [1.35, 0.83, 0.12])
    m.box(ink, [5, 2.19, 6.32], [1.04, 0.44, 0.1])
    m.egg(red, [5, 2.84, 5.6], [0.82, 0.44, 0.61])
  })
  for (const i of [-1, 0, 1]) {
    const p = rotate(i * 4.35, 0, a)
    obstacle(x + p.x, z + p.z, 4.84)
  }
  for (const spot of [
    [-13, 17, 1.25],
    [16, -32, -0.45],
    [-16, -32, 0.45],
  ]) {
    const parked = settle('hub', spot[0], spot[1], 4.85)
    const [x, z, a] = [parked.x, parked.z, spot[2]]
    m.at([x, 0, z], a, () => {
      stall(m, x > 0 ? teal : red)
      crate(m, -3.64, 0.47)
      crate(m, -3.61, 0.48, 1.56)
      barrel(m, 3.62, 0.31)
      m.at([2.49, 0, -0.95], 0, () => lamp(m, 5.2))
    })
    for (const offset of [-3, 0, 3]) {
      const q = rotate(offset, 0, a)
      obstacle(x + q.x, z + q.z, 1.72)
    }
  }
  SECTION_ORDER.forEach((id, i) => {
    const target = ISLANDS[id]
    const angle = Math.atan2(target.x, target.z) + 0.26
    const raw = rotate(0, 33, angle)
    const parked = settle('hub', raw.x, raw.z, 0.8)
    const { x, z } = parked
    if (Math.abs(z) < 12 || Math.abs(x) < 9) return
    m.at([x, 0, z], angle + pi, () => {
      lamp(m, 4.7, target.accent)
      m.box(cedar, [1.14, 3.9, 0], [2.63, 0.15, 0.18])
      m.box(target.accent, [1.4, 2.49, 0], [1.63, 2.69, 0.12])
      m.jewel('!' + cream, [1.4, 2.66, 0.12], [0.52, 0.74, 0.12])
      for (let j = 0; j <= i; j++) m.box(cream, [0.84 + j * 0.18, 1.51, 0.07], [0.09, 0.26, 0.08])
    })
    obstacle(x, z, 0.52)
  })
  // Permanent warm-amber hub lanterns flanking AAYAN DESAI (verified clear of hub-loop & inside r=11.95 start circle, emissive only).
  for (const [lx, lz] of [[-3.2, 11.2], [8.2, 8.6]] as const) {
    m.at([lx, 0, lz], 0, () => lamp(m, 3.6, '#ffbb5c'))
    obstacle(lx, lz, 0.55)
  }
}

/** Positions are authored facing the approach road (+Z). Keep both stunt runways open. */
export function buildDistrict(id: IslandId, open: boolean) {
  const obstacles: { x: number; z: number; r: number }[] = []
  const obstacle = (x: number, z: number, r: number) => obstacles.push({ x, z, r })
  const model = bake((m) => {
    if (id === 'hub') return plaza(m, open, obstacle)
    function placeFixed(x: number, z: number, r: number, draw: (m: Model) => void, a = 0) {
      m.at([x, 0, z], a, () => draw(m))
      obstacle(x, z, r)
      return { x, z }
    }
    function place(x: number, z: number, r: number, draw: (m: Model) => void, a = 0) {
      const p = settle(id, x, z, r)
      m.at([p.x, 0, p.z], a, () => draw(m))
      obstacle(p.x, p.z, r)
      return p
    }
    for (const s of [-1, 1]) {
      const lp = place(s * 10.4, 18, 0.48, lamp)
      place(s * 12.8, 4.6, 1.7, bench, -s * 1.25)
      m.at([lp.x, 0, lp.z], 0, () => {
        m.box(cedar, [s * 1.38, 4.1, 0], [3, 0.17, 0.17])
        m.box(ISLANDS[id].accent, [s * 1.65, 2.77, 0], [1.91, 2.61, 0.14])
        m.jewel(cream, [s * 1.65, 2.88, 0.08], [0.66, 0.86, 0.12])
      })
    }
    switch (id) {
      case 'about':
        placeFixed(0, -6, 5.15, lighthouse)
        placeFixed(-15, -13, 5.59, (m) => lodge(m, 10, 8, 5.4, cream, red), 0.65)
        // Original courier compass arch monument flanking the lighthouse
        place(-9.5, -3.5, 1.4, (m) => {
          m.tube(iron, [0, 0.35, 0], 1.5, 0.7, 1.25, 8)
          for (const s of [-1, 1]) m.box(brass, [s * 0.95, 2.2, 0], [0.28, 3.6, 0.28])
          m.box(cream, [0, 4.1, 0], [2.4, 0.42, 0.34])
          m.jewel('!' + teal, [0, 4.9, 0], [0.65, 0.95, 0.32])
        })
        place(14, -9, 3.1, (m) => stall(m, teal), -0.64)
        break
      case 'projects':
        placeFixed(-16.4, -14.2, 6.5, (m) => lodge(m, 13, 9, 6.2, '#a7dfcb', teal, true), 0.53)
        placeFixed(18, -13, 2.52, crane, pi)
        for (let j = 0; j < 5; j++) {
          const x = j < 3 ? 8.2 + j * 2.7 : 9.5 + (j - 3) * 2.7
          const z = j < 3 ? -15.6 : -18.6
          place(x, z, 1, (m) => {
            crate(m, 0, 0)
            m.tube(ink, [0, 1.71, 0], 0.81, 0.32, 0.67, 8)
            m.jewel('!' + [red, brass, teal, '#bc9aff', '#ff99bd'][j], [0, 2.6, 0], [0.65, 0.92, 0.65])
          })
        }
        break
      case 'skills':
        placeFixed(-16, -10, 6.68, foundry)
        placeFixed(20.7, -14.8, 5.8, (m) => lodge(m, 10, 8, 5.25, '#ebaf81', red), -0.44)
        for (let i = 0; i < 4; i++) {
          const h = 3.6 + i * 1.32
          place(-4.6 + 3.1 * i, -14.5, 1.33, (m) => {
            m.tube(iron, [0, h / 2, 0], 1.32, h, 0.85, 8)
            for (const y of [0.43, h - 0.66, h]) m.tube(brass, [0, y, 0], y < 1 ? 1.44 : 1.06, 0.3)
            m.jewel('!' + [teal, brass, red, '#ca9afa'][i], [0, h + 1, 0], [0.82, 1.37, 0.82])
          })
        }
        break
      case 'contact':
        placeFixed(
          -5,
          -11,
          6.5,
          (m) => {
            lodge(m, 12, 8, 5.45, '#ffaab4', teal)
            m.box(cream, [0, 6.82, 4.75], [3.53, 2.17, 0.22])
            for (const s of [-1, 1]) m.rod(red, [0, 6.51, 4.91], [s * 1.71, 7.79, 4.91], 0.09)
          },
          0.28,
        )
        place(9, -8, 1.92, (m) => {
          m.tube(iron, [0, 0.4, 0], 2, 1, 1.73)
          for (let i = 0; i < 6; i++)
            m.tube(i % 2 ? cream : red, [0, 2.15 + i * 2.45, 0], 0.81 - i * 0.1, 2.45, 0.71 - i * 0.1)
          m.jewel('!#ffc39a', [0, 16.42, 0], [0.54, 0.93, 0.54])
          for (let i = 0; i < 5; i++) {
            m.box(cedar, [1.42, 13.6 - i * 1.72, 0], [3.3, 0.16, 0.16])
            m.box(i % 2 ? teal : brass, [1.81, 12.89 - i * 1.72, 0], [2.4, 1.27, 0.1])
          }
        })
        // Sturdy signposts grounding the official GitHub & LinkedIn logo plaques
        m.box(cedar, [-12.0, 2.25, -1.05], [0.22, 4.5, 0.22])
        m.box(cedar, [-9.5, 2.25, -1.05], [0.22, 4.5, 0.22])
        m.box(iron, [-10.75, 4.5, -1.05], [4.2, 0.18, 0.18])
        // Original origami paper-plane mail statue beside the mailbox
        place(-12, -2, 1.16, (m) => {
          m.tube(cedar, [0, 1, 0], 0.22, 2.2)
          m.box(red, [0, 2.23, 0], [1.87, 1.15, 1.4])
          m.egg(red, [0, 2.76, 0], [0.95, 0.52, 0.71])
          m.box(ink, [0, 2.51, 0.73], [1.34, 0.23, 0.08])
          m.box(cream, [0, 2.05, 0.74], [0.75, 0.35, 0.08])
          m.box(cream, [0, 3.25, 0], [1.05, 0.06, 0.72], [0.18, 0.3, 0])
          m.jewel('!' + teal, [0.55, 3.45, 0.1], [0.22, 0.22, 0.55])
        })
        break
      case 'resume':
        placeFixed(0, -13, 5.78, mill)
        placeFixed(-15, -7, 5.32, (m) => lodge(m, 9, 7, 5.12, '#ffe7b2', '#9065ae'), 0.61)
        // Original scroll plinth sculpture flanking the mill
        place(8.8, -5.2, 1.35, (m) => {
          m.tube(iron, [0, 0.45, 0], 1.35, 0.9, 1.15, 8)
          m.tube(cream, [0, 2.0, 0], 0.58, 2.4, 0.58, 12)
          for (const y of [0.85, 3.15]) m.tube(brass, [0, y, 0], 0.72, 0.22, 0.72, 12)
          m.box(red, [0, 2.0, 0.56], [0.72, 0.32, 0.12])
        })
        place(
          13,
          -9,
          3,
          (m) => {
            stall(m, '#9b77c6')
            for (let i = 0; i < 5; i++) {
              const x = 3.52 + (i % 2),
                y = 1 + Math.floor(i / 2) * 0.92
              m.tube(cream, [x, y, 0], 0.49, 2.16, 0.49, 10, [half, 0, 0])
              m.tube(red, [x, y, 0], 0.52, 0.32, 0.52, 10, [half, 0, 0])
              m.tube(cedar, [x, y, 1.09], 0.24, 0.06, 0.24, 10, [half, 0, 0])
            }
          },
          -0.5,
        )
        break
      case 'education': {
        const main = placeFixed(0, -12, 6.55, (m) => lodge(m, 13, 10, 8.82, '#e7ac79', teal))
        m.at([main.x, 0, main.z], 0, () => clockTower(m))
        const pillarZ = main.z + 7.51
        for (const s of [-1, 1]) {
          placeFixed(s * 11.45, -13, 5.07, (m) => lodge(m, 9.8, 8, 5.5, cream, teal))
          for (let i = 0; i < 2; i++) {
            const x = main.x + s * (1.98 + i * 3.61)
            m.tube(cream, [x, 3.5, pillarZ], 0.46, 7, 0.34)
            m.tube(iron, [x, 0.38, pillarZ], 0.64, 0.83)
            m.tube(brass, [x, 6.88, pillarZ], 0.58, 0.34)
            obstacle(x, pillarZ, 0.6)
          }
        }
        m.box(cedar, [main.x, 7.23, main.z + 6.21], [13.6, 0.53, 4.62])
        m.box(cream, [main.x, 7.61, main.z + 6.21], [13.86, 0.33, 4.93])
        break
      }
      case 'experience':
        for (let i = -1; i <= 1; i++) {
          placeFixed(
            i * 10.72,
            -13 + Math.abs(i) * 1.25,
            5.41,
            (m) => {
              lodge(m, 10, 8, i ? 7.94 : 10.16, [cream, '#ffc67d', '#eca497'][i + 1], [red, iron, teal][i + 1])
              m.box(cedar, [0, 5.27, 4.75], [9.6, 0.36, 1.67])
              m.box(ink, [0, 6.35, 5.5], [9.58, 0.16, 0.13])
              for (let j = -7; j <= 7; j++) m.box(iron, [j * 0.64, 5.79, 5.5], [0.08, 1.12, 0.08])
            },
            -i * 0.15,
          )
        }
        place(19.5, -4.5, 2.85, (m) => stall(m, brass), -0.9)
        break
      case 'secret':
        placeFixed(0, -10, 7.52, observatory)
        for (const s of [-1, 1])
          place(s * 14, -5, 1.62, (m) => {
            m.tube(iron, [0, 2, 0], 1.78, 4, 0.79, 8)
            m.tube(brass, [0, 4, 0], 1.27, 0.34)
            m.jewel('!#92eeff', [0, 5.62, 0], [1.34, 2, 1.34])
          })
        break
    }
    // Service yards tucked cleanly at the plaza edges outside through lanes.
    for (const s of [-1, 1])
      place(
        s * 19.0,
        0.2,
        2.02,
        (m) => {
          crate(m, 0, 0)
          barrel(m, 1.78, 0.41)
          if (s === 1) crate(m, 0, 0, 1.57)
          for (let i = -1; i <= 1; i++) m.box(cedar, [2.62 * i, 0.84, -1.67], [0.28, 1.94, 0.28])
          for (const y of [0.62, 1.44]) m.box(oak, [0, y, -1.61], [5.85, 0.26, 0.19])
        },
        s * 0.52,
      )
  })
  return { model, obstacles }
}

function PlazaMotion() {
  const visited = useStore((s) => s.visited)
  const sockets = useMemo(
    () =>
      bake((m) =>
        m.radial(SECTION_ORDER.length, 4.77, (i) => {
          const id = SECTION_ORDER[i]
          m.tube(ink, [0, 1.67, 0], 0.7, 0.4, 0.62)
          m.jewel(visited.includes(id) ? '!' + ISLANDS[id].accent : iron, [0, 2.55, 0], [0.53, 0.93, 0.53])
        }),
      ),
    [visited],
  )
  const rotor = useMemo(() => bake(liftRotor), [])
  const corona = useMemo(
    () =>
      bake((m) => {
        m.jewel('!#ffdb70', [0, 0, 0], [2.12, 3.11, 2.12])
        for (const s of [-1, 1])
          m.shape(
            new T.TorusGeometry(3.25, 0.13, 6, 36),
            s < 0 ? '!#6cfad8' : brass,
            [0, 0, 0],
            [1, 1, 1],
            [half + s * 0.56, 0, 0],
          )
      }),
    [],
  )
  return (
    <>
      <ModelMesh model={sockets} />
      <Spin p={[0, 17.58, 0]} speed={0.76} bob={0.34}>
        <ModelMesh model={corona} />
      </Spin>
      <Spin p={[rx, 14.82, rz]} speed={0.3} bob={0.54}>
        <ModelMesh model={rotor} />
      </Spin>
    </>
  )
}

function Motion({ id }: { id: IslandId }) {
  const model = useMemo(
    () =>
      bake((m) => {
        if (id === 'resume') blades(m)
        if (id === 'contact') boat(m)
        if (id === 'skills')
          for (let i = -3; i <= 3; i++)
            m.jewel(i % 2 ? '!#ffd559' : '!#ff9c24', [i * 0.48, 1, 0], [0.54, 1.4 + 0.53 * Math.cos(i * 4), 0.36])
        if (id === 'about') m.tube('!#fff5b7', [0, 0, 2.05], 1.07, 0.58, 1.38, 12, [half, 0, 0])
      }),
    [id],
  )
  const ref = useRef<T.Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.elapsedTime
    if (id === 'contact') ref.current.rotation.z = Math.sin(t * 1.58) * 0.047
    if (id === 'skills') ref.current.scale.y = 0.92 + 0.17 * Math.sin(t * 13) + 0.08 * Math.cos(t * 22)
  })
  if (id === 'hub') return <PlazaMotion />
  if (id === 'resume')
    return (
      <Spin axis="z" p={millPosition} speed={0.47}>
        <ModelMesh model={model} />
      </Spin>
    )
  if (id === 'contact')
    return (
      <Spin
        p={[LAKE.x - ISLANDS.contact.x - 9, LAKE.y - ISLANDS.contact.y, LAKE.z - ISLANDS.contact.z - 20]}
        speed={0}
        bob={0.12}
      >
        <group ref={ref} rotation={[0, 0.49, 0]}>
          <ModelMesh model={model} />
        </group>
      </Spin>
    )
  if (id === 'skills')
    return (
      <group ref={ref} position={[-16, 0.73, -4.51]}>
        <ModelMesh model={model} />
      </group>
    )
  if (id === 'about')
    return (
      <Spin p={[0, 19.83, -6]} speed={0.79}>
        <ModelMesh model={model} />
        <mesh position={[0, 0, 12]} rotation={[-half, 0, 0]}>
          <cylinderGeometry args={[0.77, 4.76, 20, 12, 1, true]} />
          <meshBasicMaterial transparent depthWrite={false} opacity={0.11} color="#ffe5a4" />
        </mesh>
      </Spin>
    )
  return null
}

function Air({ id }: { id: IslandId }) {
  const smoke = id === 'skills' || id === 'projects'
  const ref = useRef<T.InstancedMesh>(null)
  const dummy = useMemo(() => new T.Object3D(), [])
  useFrame(({ clock, camera }) => {
    const cloud = ref.current
    if (!cloud) return
    const isl = ISLANDS[id]
    const night = Math.abs(live.hour - 12) > 6
    cloud.visible = (night || smoke) && Math.hypot(camera.position.x - isl.x, camera.position.z - isl.z) < 100
    if (!cloud.visible) return
    for (let i = 0; i < cloud.count; i++) {
      const t = clock.elapsedTime,
        phase = t * 0.24 + i * 0.173
      if (smoke) {
        const f = phase % 1
        if (id === 'skills')
          dummy.position.set(-16 + (i % 2 ? 4.4 : -4.4) + 3 * f * f, 12.6 + 9 * f, -13 + Math.sin(phase * 6) * f)
        else dummy.position.set(-21.96 + 3 * f * f, 10.1 + 9 * f, -8.56 + Math.sin(phase * 6) * f)
        dummy.scale.setScalar((0.48 + 1.06 * f) * Math.min(1, (1 - f) * 4))
      } else {
        dummy.position.set(
          21 * Math.cos(i * 29 + phase * 0.27),
          2 + 1.63 * Math.sin(t + i * 32),
          18 * Math.sin(i * 71 + phase * 0.25),
        )
        dummy.scale.setScalar(0.07 + 0.054 * Math.cos(t * 3 + i))
      }
      dummy.updateMatrix()
      cloud.setMatrixAt(i, dummy.matrix)
    }
    cloud.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, smoke ? 12 : 24]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} />
      <meshBasicMaterial
        color={smoke ? '#ffd8bc' : '#fff39a'}
        transparent
        opacity={smoke ? 0.35 : 0.93}
        depthWrite={false}
        toneMapped={false}
      />
    </instancedMesh>
  )
}

export function Island({ isl }: { isl: IslandDef }) {
  const id = isl.id
  const unlocked = useStore(
    (s) => (id === 'secret' || id === 'hub') && SECTION_ORDER.every((k) => s.visited.includes(k)),
  )
  const yaw = id === 'hub' ? 0 : Math.atan2(ISLANDS.hub.x - isl.x, ISLANDS.hub.z - isl.z)
  const { model, obstacles } = useMemo(() => buildDistrict(id, unlocked), [id, unlocked])
  const keeper = id === 'hub' ? { name: 'Juno', lines: HUB_LINES } : SECTIONS[id].keeper
  const pos = id === 'hub' ? { x: 15.8, z: 16.5 } : rotate(8.7, 8, yaw)
  const root = useRef<T.Group>(null)
  useEffect(() => {
    if (root.current && id === 'secret') root.current.scale.setScalar(0.01)
  }, [id, unlocked])
  useFrame((_, dt) => {
    if (id === 'secret' && root.current && root.current.scale.x < 1)
      root.current.scale.setScalar(Math.min(1, root.current.scale.x + dt * 0.62))
  })
  if (id === 'secret' && !unlocked) return null
  return (
    <IslandCtx.Provider value={isl}>
      <group ref={root} position={[isl.x, isl.y, isl.z]}>
        <group rotation={[0, yaw, 0]}>
          <ModelMesh model={model} />
          {id !== 'contact' && <Motion id={id} />}
          <Air id={id} />
          <Flock isl={isl} />
        </group>
        {id === 'contact' && <Motion id={id} />}
        {obstacles.map(({ x, z, r }, i) => (
          <Collide key={i} {...rotate(x, z, yaw)} r={r} />
        ))}
        <Npc
          {...pos}
          name={keeper.name}
          lines={keeper.lines}
          color={isl.accent}
          trim={id === 'hub' ? teal : cream}
          hat={hats[id]}
        />
        {id === 'hub' &&
          [
            [-9.7, 18],
            [-10, -14],
            [11, -14],
            [16, -15],
          ].map(([x, z], i) => (
            <Npc
              key={i}
              x={x}
              z={z}
              name={['Bram', 'Mina', 'Ren', 'Lio'][i]}
              lines={[]}
              color={[teal, red, brass, '#ad88ee'][i]}
              hat={i % 2 ? 'cap' : 'beanie'}
            />
          ))}
      </group>
    </IslandCtx.Provider>
  )
}
