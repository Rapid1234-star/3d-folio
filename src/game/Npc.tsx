import { useContext, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { car } from './carPhysics'
import { currentUi, useStore } from '../store'
import { Bubble, Collide, IslandCtx } from './props'
import { bake, brass, cedar, cream, half, ink, iron, ModelMesh, type Model } from './district/Model'

export type Hat = 'cap' | 'cone' | 'top' | 'beanie' | 'crown'
interface Props {
  x: number
  z: number
  name: string
  lines: string[]
  color: string
  trim?: string
  hat?: Hat
}

function headwear(m: Model, hat: Hat, coat: string, trim: string) {
  switch (hat) {
    case 'cap':
      m.egg(coat, [0, 0.36, -0.05], [0.72, 0.42, 0.69])
      m.egg(trim, [0, 0.34, 0.58], [0.66, 0.066, 0.48], [0.12, 0, 0])
      m.tube(brass, [0, 0.53, 0.584], 0.14, 0.09, 0.14, 10, [half, 0, 0])
      m.egg(trim, [0, 0.78, -0.06], [0.087, 0.063, 0.087])
      break
    case 'crown':
      m.tube(brass, [0, 0.46, 0], 0.62, 0.2, 0.66, 12)
      m.radial(6, 0.57, () => {
        m.jewel(brass, [0, 0.6, 0], [0.32, 0.39, 0.14])
        m.jewel(trim, [0, 0.61, 0.14], [0.11, 0.17, 0.065])
        m.egg(cream, [0, 0.97, 0], [0.08, 0.08, 0.08])
      })
      break
    case 'beanie':
      m.egg(coat, [0, 0.41, -0.05], [0.7, 0.49, 0.72])
      m.tube(trim, [0, 0.38, -0.04], 0.746, 0.21, 0.7, 16)
      m.egg(coat, [0.08, 0.92, -0.15], [0.19, 0.22, 0.21])
      m.radial(14, 0.715, () => m.box(coat, [0, 0.38, -0.018], [0.052, 0.19, 0.063]))
      break
    case 'top':
      m.tube(ink, [0, 0.37, 0], 0.87, 0.094, 0.85, 16)
      m.tube(ink, [0, 0.76, 0], 0.55, 0.77, 0.65, 12)
      m.tube(coat, [0, 0.57, 0], 0.613, 0.19, 0.622, 12)
      m.box(brass, [0, 0.57, 0.621], [0.24, 0.2, 0.046])
      break
    case 'cone':
      m.tube(coat, [0, 0.37, 0], 0.92, 0.15, 0.72, 14)
      m.tube(coat, [0, 0.73, 0], 0.67, 0.65, 0.28, 12)
      m.tube(trim, [0, 0.52, 0], 0.66, 0.14, 0.58, 12)
      m.rod(coat, [0, 1, 0], [0.52, 1.38, -0.06], 0.3, 0.037)
      m.jewel(brass, [0.52, 1.33, -0.06], [0.13, 0.22, 0.12])
  }
}

function tailor(name: string, hat: Hat, coat: string, trim: string) {
  const seed = Array.from(name).reduce((s, c) => s + c.charCodeAt(0), 0)
  const skin = ['#b66544', '#f3bd91', '#dd9060', '#844637', '#ffd6b2'][seed % 5]
  const hair = [cedar, ink, '#462c39', '#a4492e'][seed % 4]
  const body = bake((m) => {
    for (const s of [-1, 1]) {
      m.at([s * 0.246, 0, 0], s * 0.14, () => {
        m.rod(iron, [0, 0.29, 0], [0, 1.18, 0], 0.174, 0.226)
        m.tube(cedar, [0, 0.34, 0], 0.217, 0.35, 0.234)
        m.tube(brass, [0, 0.49, 0], 0.247, 0.074)
        m.egg(cedar, [0, 0.19, 0.1], [0.238, 0.166, 0.353])
        m.egg(ink, [0, 0.083, 0.1], [0.245, 0.086, 0.37])
      })
    }
    m.tube(coat, [0, 1.29, 0], 0.54, 0.92, 0.463, 12)
    m.egg(coat, [0, 1.68, 0], [0.516, 0.27, 0.454])
    m.tube(cedar, [0, 1.087, 0], 0.539, 0.147, 0.538, 12)
    m.box(brass, [0, 1.088, 0.55], [0.23, 0.163, 0.059])
    m.box(ink, [0, 1.088, 0.59], [0.135, 0.081, 0.029])
    for (let i = 0; i < 3; i++) m.egg(brass, [0, 1.26 + i * 0.178, 0.502 - i * 0.016], [0.047, 0.047, 0.04])
    m.rod(cedar, [-0.355, 1.77, 0.341], [0.419, 1.094, 0.396], 0.064)
    m.box(cedar, [0.477, 1.069, 0.276], [0.36, 0.398, 0.266], [0, 0.55, 0.08])
    m.box(brass, [0.575, 1.079, 0.406], [0.091, 0.11, 0.081])
    m.tube(skin, [0, 1.94, 0], 0.252, 0.4)
    m.tube(trim, [0, 1.86, 0], 0.539, 0.204, 0.481, 12)
    m.rod(trim, [-0.23, 1.86, 0.41], [-0.39, 1.38, 0.38], 0.128, 0.101)
    m.egg(cedar, [0, 1.44, -0.496], [0.437, 0.49, 0.233])
    m.box(trim, [0, 1.43, -0.682], [0.32, 0.25, 0.11])
  })
  const arm = bake((m) => {
    m.egg(coat, [0, 0, 0], [0.218, 0.225, 0.221])
    m.rod(coat, [0, 0, 0], [0.094, -0.49, 0.04], 0.21, 0.175)
    m.rod(coat, [0.094, -0.42, 0.04], [0.098, -0.692, 0.15], 0.18, 0.15)
    m.rod(trim, [0.1, -0.588, 0.117], [0.103, -0.719, 0.163], 0.183, 0.179)
    m.egg(skin, [0.104, -0.809, 0.204], [0.161, 0.193, 0.164])
    m.egg(skin, [-0.022, -0.79, 0.276], [0.085, 0.107, 0.082])
  })
  const head = bake((m) => {
    m.egg(hair, [0, 0.105, -0.128], [0.705, 0.69, 0.663])
    m.egg(skin, [0, 0, 0.062], [0.643, 0.58, 0.595])
    for (const s of [-1, 1]) {
      m.egg(skin, [s * 0.626, -0.055, 0], [0.128, 0.167, 0.122])
      m.egg(hair, [s * 0.563, 0.155, 0.246], [0.125, 0.313, 0.154], [0, 0, s * 0.21])
      m.egg(ink, [s * 0.247, 0.017, 0.607], [0.064, 0.1, 0.051])
      m.egg(cream, [s * 0.229, 0.053, 0.653], [0.02, 0.026, 0.016])
      m.egg('#df7761', [s * 0.37, -0.121, 0.519], [0.097, 0.046, 0.032], [0, s * 0.48, 0])
      m.rod(hair, [s * 0.163, 0.176, 0.608], [s * 0.323, 0.199, 0.547], 0.024, 0.032)
      if (seed % 2 === 0) m.egg(hair, [s * 0.47, -0.08, -0.452], [0.272, 0.433, 0.288])
    }
    for (let i = -2; i <= 2; i++)
      m.egg(
        hair,
        [i * 0.192, 0.353, 0.503 - Math.abs(i) * 0.047],
        [0.165, 0.127 + (i + 2) * 0.012, 0.117],
        [0, 0, 0.46],
      )
    m.egg(skin, [0, -0.078, 0.647], [0.071, 0.061, 0.062])
    headwear(m, hat, coat, trim)
  })
  return { body, head, arm, seed }
}

const mouth = new T.SphereGeometry(1, 8, 5)
const lip = new T.MeshStandardMaterial({ color: '#5b2931', flatShading: true })
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Separate rigid joints keep feet planted while the character greets the car. */
export function Npc({ x, z, name, lines, color, trim = '#ffd166', hat = 'cap' }: Props) {
  const island = useContext(IslandCtx)
  const { body, head, arm, seed } = useMemo(() => tailor(name, hat, color, trim), [name, hat, color, trim])
  const root = useRef<T.Group>(null),
    skull = useRef<T.Group>(null),
    hand = useRef<T.Group>(null)
  const jaw = useRef<T.Mesh>(null),
    greeting = useRef(false),
    entered = useRef(0)
  const [line, setLine] = useState(-1)
  const [talking, setTalking] = useState(false)
  const revealDone = useStore((s) => s.revealDone)
  const wx = island.x + x,
    wz = island.z + z
  const ambient = lines.length === 0
  useFrame(({ clock, camera }, dt) => {
    const g = root.current
    const st = useStore.getState()
    if (!g || !skull.current || !hand.current || !jaw.current || st.mode !== 'hub') return
    // Keep NPCs visible inside the reveal circle (GPU revealDiscard clips NPCs outside the ring seamlessly!).
    const frozen = !st.revealDone || currentUi(st).simFrozen
    const t = clock.elapsedTime
    const idle = Math.sin(2.25 * t + seed)
    g.visible =
      (camera.position.x - wx) ** 2 + (camera.position.z - wz) ** 2 + (camera.position.y - island.y) ** 2 <
      (ambient ? 48 : 68) ** 2
    if (!g.visible) return
    if (frozen) {
      // Gentle living idle inside the start circle before gameplay begins (no greeting bubble/wave yet).
      g.rotation.y = Math.atan2(car.x - wx, car.z - wz) * 0.4 + Math.atan2(-x, -z) * 0.6
      skull.current.rotation.z = idle * 0.04
      skull.current.position.y = 2.448 + idle * 0.025
      hand.current.rotation.z = 0.11 + 0.05 * idle
      hand.current.rotation.x = -0.22 + 0.07 * idle
      jaw.current.scale.y = 0.021
      return
    }
    const dx = car.x - wx,
      dz = car.z - wz,
      d = Math.hypot(dx, dz, car.y - island.y)
    const near = d < (greeting.current ? 16 : 13)
    const compact = window.innerHeight <= 520
    if (near !== greeting.current) {
      greeting.current = near
      if (!ambient) setTalking(near)
      if (near) {
        entered.current = t
        if (!ambient) setLine((n) => (n + 1) % lines.length)
      }
    }
    // Auto-fade NPC speech bubble on compact landscape mobile after 4.25s so the sky stays open.
    if (near && !ambient && compact && talking) {
      const age = t - entered.current
      if (age >= 4.25) setTalking(false)
    }
    const angle = d < 29 ? Math.atan2(dx, dz) : Math.atan2(-x, -z) + idle * 0.27
    const delta = wrapAngle(angle - g.rotation.y)
    g.rotation.y += delta * (1 - Math.exp(-dt * 3.25))
    skull.current.rotation.y = T.MathUtils.damp(skull.current.rotation.y, T.MathUtils.clamp(delta, -0.84, 0.84), 9, dt)
    skull.current.rotation.z = idle * 0.051
    skull.current.position.y = 2.448 + idle * 0.028
    const speaking = near && !ambient
    jaw.current.scale.y = speaking ? 0.045 + Math.sin(t * 17) * 0.027 : 0.021
    const wave = near && t - entered.current < 2.74
    hand.current.rotation.z = T.MathUtils.damp(
      hand.current.rotation.z,
      wave ? 2.14 + 0.35 * Math.sin(t * 11) : 0.11 + 0.06 * idle,
      8,
      dt,
    )
    hand.current.rotation.x = -0.22 + 0.09 * idle
  })
  return (
    <>
      <group position={[x, 0, z]}>
        <group ref={root} scale={ambient ? 0.88 : 1}>
          <ModelMesh model={body} />
          <group position={[-0.493, 1.658, 0]} scale={[-1, 1, 1]} rotation={[-0.22, 0, -0.11]}>
            <ModelMesh model={arm} />
          </group>
          <group ref={hand} position={[0.493, 1.658, 0]}>
            <ModelMesh model={arm} />
          </group>
          <group ref={skull} position={[0, 2.448, 0]}>
            <ModelMesh model={head} />
            <mesh
              ref={jaw}
              geometry={mouth}
              material={lip}
              position={[0, -0.204, 0.613]}
              scale={[0.098, 0.027, 0.036]}
            />
          </group>
        </group>
        {line >= 0 && talking && revealDone && <Bubble p={[0, 4.15, 0]} name={name} text={lines[line]} />}
      </group>
      <Collide x={x} z={z} r={0.79} />
    </>
  )
}
