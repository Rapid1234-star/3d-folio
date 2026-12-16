import { useContext, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { car } from './carPhysics'
import { G, toon } from './materials'
import { Bubble, Collide, IslandCtx } from './props'

export type Hat = 'cap' | 'cone' | 'top' | 'beanie' | 'crown'

interface Props {
  x: number // island-local
  z: number
  name: string
  lines: string[]
  color: string
  trim?: string
  hat?: Hat
}

/** Chunky low-poly keeper that turns to face the courier and speaks when near. */
export function Npc({ x, z, name, lines, color, trim = '#ffd166', hat = 'cap' }: Props) {
  const isl = useContext(IslandCtx)
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const [near, setNear] = useState(false)
  const [line, setLine] = useState(0)
  const wasNear = useRef(false)
  const phase = useMemo(() => Math.random() * 6, [])
  const wx = isl.x + x
  const wz = isl.z + z

  useFrame(({ clock }, dt) => {
    const g = root.current
    if (!g) return
    const dx = car.x - wx
    const dz = car.z - wz
    const d = Math.hypot(dx, dz)
    const isNear = d < 16 && Math.abs(car.y - isl.y) < 12
    if (isNear !== wasNear.current) {
      wasNear.current = isNear
      setNear(isNear)
      if (isNear) setLine((l) => (l + 1) % lines.length)
    }
    if (d < 30) {
      let t = Math.atan2(dx, dz) - g.rotation.y
      t = Math.atan2(Math.sin(t), Math.cos(t))
      g.rotation.y += t * Math.min(1, dt * 4)
    }
    const b = Math.sin(clock.elapsedTime * 2.2 + phase)
    g.position.y = Math.abs(b) * 0.12
    if (head.current) head.current.rotation.z = b * 0.05
  })

  const hatEl = (() => {
    switch (hat) {
      case 'cone': return <mesh geometry={G.cone8} material={toon(trim)} position={[0, 0.7, 0]} scale={[0.6, 1.1, 0.6]} />
      case 'top': return (<group><mesh geometry={G.cyl8} material={toon('#2b2140')} position={[0, 0.62, 0]} scale={[0.4, 0.7, 0.4]} /><mesh geometry={G.cyl8} material={toon('#2b2140')} position={[0, 0.3, 0]} scale={[0.7, 0.08, 0.7]} /></group>)
      case 'beanie': return <mesh geometry={G.dome} material={toon(trim)} position={[0, 0.2, 0]} scale={[0.62, 0.62, 0.62]} />
      case 'crown': return <mesh geometry={G.cone6} material={toon('#ffd166')} position={[0, 0.55, 0]} scale={[0.5, 0.5, 0.5]} />
      default: return (<group><mesh geometry={G.dome} material={toon(trim)} position={[0, 0.18, 0]} scale={[0.6, 0.55, 0.6]} /><mesh geometry={G.box} material={toon(trim)} position={[0, 0.2, 0.55]} scale={[0.6, 0.08, 0.5]} /></group>)
    }
  })()

  return (
    <>
      <group position={[x, 0, z]}>
        <group ref={root}>
          <mesh geometry={G.cone8} material={toon(color)} position={[0, 0.95, 0]} scale={[0.95, 1.9, 0.95]} />
          <mesh geometry={G.cyl8} material={toon(trim)} position={[0, 0.75, 0]} scale={[0.82, 0.18, 0.82]} />
          <group ref={head} position={[0, 2.35, 0]}>
            <mesh geometry={G.sphere} material={toon('#ffe3c8', { flat: false })} scale={0.58} />
            <mesh geometry={G.sphere} material={toon('#2b2140')} position={[-0.2, 0.05, 0.5]} scale={0.07} />
            <mesh geometry={G.sphere} material={toon('#2b2140')} position={[0.2, 0.05, 0.5]} scale={0.07} />
            <mesh geometry={G.sphere} material={toon('#ff9fa8')} position={[0, -0.12, 0.54]} scale={[0.1, 0.05, 0.05]} />
            <group position={[0, 0.45, 0]}>{hatEl}</group>
          </group>
          <mesh geometry={G.sphere} material={toon(color)} position={[-0.9, 1.2, 0.1]} scale={0.26} />
          <mesh geometry={G.sphere} material={toon(color)} position={[0.9, 1.2, 0.1]} scale={0.26} />
          {near && (
            <Bubble p={[0, 4.4, 0]} name={name} text={lines[line]} />
          )}
        </group>
      </group>
      <Collide x={x} z={z} r={1.1} />
    </>
  )
}
