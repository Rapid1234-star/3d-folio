import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { car } from './carPhysics'
import { currentUi, live } from '../store'
import { groundAt } from './surfaces'

const smokeCount = 48, markCount = 144

export function CarEffects() {
  const dust = useRef<T.InstancedMesh>(null)
  const marks = useRef<T.InstancedMesh>(null)
  const state = useMemo(() => ({
    puffs: Array.from({ length: smokeCount }, () => ({
      p: new T.Vector3(), age: 1, size: 0, side: 0, color: new T.Color(),
    })),
    tracks: Array.from({ length: markCount }, () => ({
      transform: new T.Object3D(), age: 5,
    })),
    last: [new T.Vector3(), new T.Vector3()],
    point: new T.Vector3(), puff: new T.Object3D(),
    skid: false, timer: 0, puffIndex: 0, trackIndex: 0,
  }), [])

  useLayoutEffect(() => {
    if (dust.current) dust.current.count = 0
    if (marks.current) marks.current.count = 0
  }, [])

  useFrame((_, delta) => {
    if (!dust.current || !marks.current || currentUi().simFrozen) return
    const dt = Math.min(.05, delta)
    const s = state
    s.timer -= dt
    const skid = car.grounded && car.drifting
    const rainy = live.weather > 0.25
    if (s.timer <= 0 && car.grounded && Math.abs(car.speed) > (rainy ? 4 : 9)) {
      s.timer = skid ? .026 : rainy ? .045 : .085
      const sin = Math.sin(car.h), cos = Math.cos(car.h)
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1
        const at = s.point.set(car.x - sin * 1.29 + cos * side * 1.09, car.y, car.z - cos * 1.29 - sin * side * 1.09)
        const y = groundAt(at.x, at.z, car.y)
        if (y === null || Math.abs(y - car.y) > 1) { s.skid = false; continue }
        at.y = y + .044
        const p = s.puffs[s.puffIndex]
        p.age = 0; p.side = side
        p.size = (skid ? .31 : rainy ? .22 : .135) * (.7 + Math.random() * .5)
        p.p.copy(at)
        p.color.set(skid ? '#f5eaff' : rainy ? '#d8ecff' : '#efc998')
        s.puffIndex = (s.puffIndex + 1) % smokeCount
        const last = s.last[i]
        const length = last.distanceTo(at)
        if (skid && s.skid && length > .03 && length < 4) {
          const track = s.tracks[s.trackIndex]
          s.trackIndex = (s.trackIndex + 1) % markCount
          track.age = 0
          track.transform.position.lerpVectors(last, at, .5)
          track.transform.lookAt(at)
          track.transform.scale.set(.24, 1, length + .035)
        }
        last.copy(at)
      }
      s.skid = skid
    }
    if (!skid) s.skid = false
    let count = 0
    for (const p of s.puffs) {
      p.age += dt * 1.95
      if (p.age >= 1) continue
      p.p.y += dt * 1.32
      s.puff.position.copy(p.p)
      s.puff.rotation.set(p.age, p.side, p.side * p.age * 2)
      s.puff.scale.setScalar(p.size * Math.sin(.34 + p.age * 2.8))
      s.puff.updateMatrix()
      dust.current.setMatrixAt(count, s.puff.matrix)
      dust.current.setColorAt(count++, p.color)
    }
    dust.current.count = count
    dust.current.instanceMatrix.needsUpdate = true
    if (dust.current.instanceColor) dust.current.instanceColor.needsUpdate = true
    count = 0
    for (const t of s.tracks) {
      t.age += dt
      if (t.age >= 3) continue
      t.transform.scale.x = .24 * Math.min(1, 3 - t.age)
      t.transform.updateMatrix()
      marks.current.setMatrixAt(count++, t.transform.matrix)
    }
    marks.current.count = count
    marks.current.instanceMatrix.needsUpdate = true
  })

  const plane = useMemo(() => new T.PlaneGeometry().rotateX(-Math.PI / 2), [])
  return <>
    <instancedMesh ref={dust} args={[undefined, undefined, smokeCount]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} />
      <meshBasicMaterial transparent opacity={.36} depthWrite={false} />
    </instancedMesh>
    <instancedMesh ref={marks} args={[plane, undefined, markCount]} frustumCulled={false}>
      <meshBasicMaterial color="#271d36" transparent opacity={.36} depthWrite={false} />
    </instancedMesh>
  </>
}
