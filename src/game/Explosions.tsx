import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { currentUi } from '../store'
import { terrainHeight } from './terrainData'

const MAX_SHARDS = 60
const MAX_SMOKE = 24
const MAX_SPARKS = 32
const MAX_RINGS = 4

interface Particle {
  active: boolean
  age: number
  life: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  rx: number; ry: number; rz: number
  scale: number
  color: T.Color
}

const mkPool = (n: number): Particle[] => Array.from({ length: n }, () => ({
  active: false, age: 0, life: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, scale: 0, color: new T.Color('#ffd166'),
}))

const shards = mkPool(MAX_SHARDS)
const smoke = mkPool(MAX_SMOKE)
const sparks = mkPool(MAX_SPARKS)
const rings = Array.from({ length: MAX_RINGS }, () => ({ active: false, age: 0, x: 0, y: -999, z: 0 }))
let shardCursor = 0, smokeCursor = 0, sparkCursor = 0, ringCursor = 0

/** Zero-allocation pooled explosion trigger for hero knockables & crates. */
export function triggerExplosion(x: number, y: number, z: number, hex = '#ff7a52') {
  const baseCol = new T.Color(hex)
  const warmCol = new T.Color('#ffd166')
  for (let i = 0; i < 14; i++) {
    const p = shards[shardCursor]
    shardCursor = (shardCursor + 1) % MAX_SHARDS
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4
    const spd = 4.5 + Math.random() * 8
    p.active = true; p.age = 0; p.life = 1.4 + Math.random() * 0.8
    p.x = x; p.y = y + 0.5; p.z = z
    p.vx = Math.cos(a) * spd; p.vy = 7 + Math.random() * 9; p.vz = Math.sin(a) * spd
    p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.rz = Math.random() * 6
    p.scale = 0.24 + Math.random() * 0.26
    p.color.copy(i % 2 ? baseCol : warmCol)
  }
  for (let i = 0; i < 6; i++) {
    const p = smoke[smokeCursor]
    smokeCursor = (smokeCursor + 1) % MAX_SMOKE
    const a = Math.random() * Math.PI * 2
    p.active = true; p.age = 0; p.life = 0.9 + Math.random() * 0.5
    p.x = x + Math.cos(a) * 0.6; p.y = y + 0.6; p.z = z + Math.sin(a) * 0.6
    p.vx = Math.cos(a) * 1.4; p.vy = 3.2 + Math.random() * 2.5; p.vz = Math.sin(a) * 1.4
    p.scale = 0.55 + Math.random() * 0.45
  }
  for (let i = 0; i < 8; i++) {
    const p = sparks[sparkCursor]
    sparkCursor = (sparkCursor + 1) % MAX_SPARKS
    const a = Math.random() * Math.PI * 2
    p.active = true; p.age = 0; p.life = 0.45 + Math.random() * 0.35
    p.x = x; p.y = y + 0.7; p.z = z
    p.vx = Math.cos(a) * 12; p.vy = 9 + Math.random() * 7; p.vz = Math.sin(a) * 12
    p.scale = 0.16 + Math.random() * 0.12
  }
  const r = rings[ringCursor]
  ringCursor = (ringCursor + 1) % MAX_RINGS
  r.active = true; r.age = 0; r.x = x; r.y = y + 0.18; r.z = z
}

const dummy = new T.Object3D()
const shardGeo = new T.BoxGeometry(1, 0.7, 0.45)
const smokeGeo = new T.IcosahedronGeometry(1, 0)
const sparkGeo = new T.OctahedronGeometry(1, 0)
const ringGeo = new T.RingGeometry(0.65, 1.0, 28)

export function Explosions() {
  const shardRef = useRef<T.InstancedMesh>(null)
  const smokeRef = useRef<T.InstancedMesh>(null)
  const sparkRef = useRef<T.InstancedMesh>(null)
  const ringRef = useRef<T.InstancedMesh>(null)

  // Park all inactive explosion instances far underground on mount so no default identity mesh sits at (0,0,0).
  useLayoutEffect(() => {
    dummy.position.set(0, -999, 0)
    dummy.rotation.set(0, 0, 0)
    dummy.scale.setScalar(0)
    dummy.updateMatrix()
    for (const [ref, max] of [
      [shardRef, MAX_SHARDS],
      [smokeRef, MAX_SMOKE],
      [sparkRef, MAX_SPARKS],
      [ringRef, MAX_RINGS],
    ] as const) {
      const m = ref.current
      if (!m) continue
      for (let i = 0; i < max; i++) m.setMatrixAt(i, dummy.matrix)
      m.instanceMatrix.needsUpdate = true
    }
  }, [])

  useFrame((_, rawDt) => {
    if (currentUi().simFrozen) return
    const dt = Math.min(0.05, rawDt)

    if (shardRef.current) {
      let dirty = false
      for (let i = 0; i < MAX_SHARDS; i++) {
        const p = shards[i]
        if (!p.active) continue
        dirty = true
        p.age += dt
        p.vy -= 26 * dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
        const fl = terrainHeight(p.x, p.z)
        if (p.y < fl + 0.1) { p.y = fl + 0.1; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.72; p.vz *= 0.72 }
        p.rx += dt * 7; p.ry += dt * 5
        const s = p.scale * (1 - Math.max(0, (p.age - p.life * 0.6) / (p.life * 0.4)))
        if (p.age >= p.life) { p.active = false; dummy.scale.setScalar(0); dummy.position.set(0, -999, 0) }
        else { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx, p.ry, p.rz); dummy.scale.setScalar(Math.max(0.001, s)) }
        dummy.updateMatrix()
        shardRef.current.setMatrixAt(i, dummy.matrix)
        shardRef.current.setColorAt(i, p.color)
      }
      if (dirty) {
        shardRef.current.instanceMatrix.needsUpdate = true
        if (shardRef.current.instanceColor) shardRef.current.instanceColor.needsUpdate = true
      }
    }

    if (smokeRef.current) {
      let dirty = false
      for (let i = 0; i < MAX_SMOKE; i++) {
        const p = smoke[i]
        if (!p.active) continue
        dirty = true
        p.age += dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
        p.vx *= 0.94; p.vz *= 0.94
        const t = p.age / p.life
        if (t >= 1) { p.active = false; dummy.scale.setScalar(0); dummy.position.set(0, -999, 0) }
        else { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(t * 2, t, 0); dummy.scale.setScalar(p.scale * (0.6 + t * 1.6) * (1 - t * 0.75)) }
        dummy.updateMatrix()
        smokeRef.current.setMatrixAt(i, dummy.matrix)
      }
      if (dirty) smokeRef.current.instanceMatrix.needsUpdate = true
    }

    if (sparkRef.current) {
      let dirty = false
      for (let i = 0; i < MAX_SPARKS; i++) {
        const p = sparks[i]
        if (!p.active) continue
        dirty = true
        p.age += dt
        p.vy -= 22 * dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
        const t = p.age / p.life
        if (t >= 1) { p.active = false; dummy.scale.setScalar(0); dummy.position.set(0, -999, 0) }
        else { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(p.scale * (1 - t)) }
        dummy.updateMatrix()
        sparkRef.current.setMatrixAt(i, dummy.matrix)
      }
      if (dirty) sparkRef.current.instanceMatrix.needsUpdate = true
    }

    if (ringRef.current) {
      let dirty = false
      for (let i = 0; i < MAX_RINGS; i++) {
        const r = rings[i]
        if (!r.active) continue
        dirty = true
        r.age += dt
        const t = r.age / 0.55
        if (t >= 1) { r.active = false; dummy.scale.setScalar(0); dummy.position.set(0, -999, 0) }
        else { dummy.position.set(r.x, r.y, r.z); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.setScalar(0.8 + t * 7.8) }
        dummy.updateMatrix()
        ringRef.current.setMatrixAt(i, dummy.matrix)
      }
      if (dirty) ringRef.current.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      <instancedMesh ref={shardRef} args={[shardGeo, undefined, MAX_SHARDS]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.6} flatShading />
      </instancedMesh>
      <instancedMesh ref={smokeRef} args={[smokeGeo, undefined, MAX_SMOKE]} frustumCulled={false}>
        <meshBasicMaterial color="#e6d6d2" transparent opacity={0.48} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={sparkRef} args={[sparkGeo, undefined, MAX_SPARKS]} frustumCulled={false}>
        <meshBasicMaterial color="#fff3a1" toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={ringRef} args={[ringGeo, undefined, MAX_RINGS]} frustumCulled={false}>
        <meshBasicMaterial color="#ff9d5c" transparent opacity={0.65} depthWrite={false} side={T.DoubleSide} toneMapped={false} />
      </instancedMesh>
    </>
  )
}
