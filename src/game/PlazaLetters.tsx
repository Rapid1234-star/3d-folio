import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, ExtrudeGeometry, Group, InstancedMesh, MeshStandardMaterial, Object3D, Shape, Vector2, MathUtils } from 'three'
import { car } from './carPhysics'
import { sfx } from '../audio'
import { currentUi, useStore } from '../store'

// Hand-drawn sign painter's alphabet styled as heavy hinged domino slabs.
const outlines: Record<string, number[][]> = {
  A: [[0,0, 2,10, 6,10, 8,0, 5.5,0, 5,2, 3,2, 2.5,0], [3.25,4, 4,7.7, 4.75,4]],
  Y: [[3,0, 3,4, 0,10, 2.8,10, 4.2,6.7, 5.7,10, 8.4,10, 5.4,4, 5.4,0]],
  N: [[0,0, 0,10, 2.3,10, 5.6,4.6, 5.6,10, 8,10, 8,0, 5.7,0, 2.4,5.4, 2.4,0]],
  D: [[0,0, 0,10, 5,10, 8,7.5, 8,2.5, 5,0], [2.5,2.2, 4.3,2.2, 5.5,3.4, 5.5,6.6, 4.3,7.8, 2.5,7.8]],
  E: [[0,0, 0,10, 7.5,10, 7.5,7.8, 2.5,7.8, 2.5,6, 6.5,6, 6.5,4, 2.5,4, 2.5,2.2, 7.5,2.2, 7.5,0]],
  S: [[0,0, 0,2.2, 5.5,2.2, 5.5,3.8, 1.4,4.4, 0,5.8, 0,8.6, 1.4,10, 8,10, 8,7.8, 2.5,7.8, 2.5,6.2, 6.6,5.6, 8,4.2, 8,1.4, 6.6,0]],
  I: [[1,0, 1,2, 2.7,2, 2.7,8, 1,8, 1,10, 7,10, 7,8, 5.3,8, 5.3,2, 7,2, 7,0]],
}
function path(coords: number[]) {
  const points = []
  for (let i = 0; i < coords.length; i += 2) points.push(new Vector2((coords[i] - 4) * 0.185, (coords[i + 1] - 5) * 0.21))
  return new Shape(points)
}
const glyphs = Object.fromEntries(Object.entries(outlines).map(([key, [outer, ...holes]]) => {
  const shape = path(outer)
  shape.holes = holes.map(path)
  // Shift geometry upward so pivot sits cleanly at the bottom edge (y = 0) like a real domino slab.
  const g = new ExtrudeGeometry(shape, { depth: 0.56, bevelSegments: 3, bevelSize: 0.04, bevelThickness: 0.05 })
  g.center()
  g.translate(0, 1.08, 0)
  return [key, g]
}))
const face = new MeshStandardMaterial({ color: '#fff2b6', roughness: 0.52 })
const paints = ['#c2482d', '#167577'].map((color) => [face, new MeshStandardMaterial({ color })])
const plinthMat = new MeshStandardMaterial({ color: '#2b2140', roughness: 0.85 })
const plinthGeo = new BoxGeometry(1.05, 0.1, 0.72)

interface DominoState {
  key: string
  x: number
  state: 'standing' | 'falling' | 'down' | 'rising'
  angle: number
  vel: number
  dir: number
  age: number
  chainArmed: boolean
}

export function PlazaLetters() {
  const root = useRef<Group>(null)
  const plinthRef = useRef<InstancedMesh>(null)
  const awarded = useRef(false)
  const letters = useMemo<DominoState[]>(() => Array.from('AAYANDESAI', (key, i) => ({
    key,
    x: 4.4 + (i - 4.5) * 1.72 + (i < 5 ? -0.45 : 0.45),
    state: 'standing',
    angle: 0,
    vel: 0,
    dir: -1,
    age: 0,
    chainArmed: false,
  })), [])
  useLayoutEffect(() => {
    const m = plinthRef.current
    if (!m) return
    const o = new Object3D()
    letters.forEach(({ x }, i) => {
      o.position.set(x, 0.11, 12)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  }, [letters])

  useFrame((_, delta) => {
    const st = useStore.getState()
    if (st.mode !== 'hub' || currentUi(st).simFrozen) return
    const dt = Math.min(0.05, delta)
    let hitCount = 0
    for (let i = 0; i < letters.length; i++) {
      const b = letters[i]
      const pivot = root.current?.children[i] as Group | undefined
      if (!pivot) continue

      if (b.state === 'standing') {
        const struck = Math.abs(car.speed) > 2.2 && car.y < 2.2 && Math.hypot(car.x - b.x, car.z - 12) < 2.45
        if (struck) {
          b.state = 'falling'
          b.dir = car.vz < 0 ? -1 : 1
          b.vel = 3.2 + Math.min(5, Math.abs(car.speed) * 0.14)
          b.age = 0
          b.chainArmed = true
          hitCount++
        }
      } else if (b.state === 'falling') {
        b.age += dt
        b.vel += 14 * dt
        b.angle += b.vel * dt
        // Trigger immediate neighbor once slab tilts past ~18° (true domino cascade).
        if (b.chainArmed && b.angle > 0.32) {
          b.chainArmed = false
          for (const j of [i - 1, i + 1]) {
            const nb = letters[j]
            if (nb && nb.state === 'standing') {
              nb.state = 'falling'
              nb.dir = b.dir
              nb.vel = 2.6
              nb.age = 0
              nb.chainArmed = true
              sfx.charge(Math.min(7, j % 8))
            }
          }
        }
        if (b.angle >= Math.PI / 2 - 0.04) {
          b.angle = Math.PI / 2 - 0.04
          if (Math.abs(b.vel) > 3.5) {
            b.vel = -b.vel * 0.24
          } else {
            b.state = 'down'
            b.vel = 0
            b.age = 0
          }
        }
      } else if (b.state === 'down') {
        b.age += dt
        if (b.age > 4.2 && Math.hypot(car.x - b.x, car.z - 12) > 4.5) {
          b.state = 'rising'
          b.age = 0
        }
      } else if (b.state === 'rising') {
        b.age += dt
        const k = MathUtils.smoothstep(b.age, 0, 0.9)
        b.angle = (Math.PI / 2 - 0.04) * (1 - k)
        if (k >= 1) {
          b.state = 'standing'
          b.angle = 0
          b.vel = 0
        }
      }
      pivot.rotation.x = b.angle * b.dir
    }
    if (hitCount) sfx.bump()
    if (!awarded.current && letters.every((l) => l.state === 'down' || l.state === 'falling')) {
      awarded.current = true
      sfx.beacon()
      useStore.getState().unlock('name')
      useStore.getState().showBanner('SIGN PAINTER!', 'All 10 domino slabs toppled')
    }
  })

  return (
    <group dispose={null}>
      <group ref={root}>
        {letters.map(({ key, x }, i) => (
          <group key={i} position={[x, 0.06, 12]}>
            <mesh geometry={glyphs[key]} material={paints[Number(i >= 5)]} castShadow receiveShadow />
          </group>
        ))}
      </group>
      <instancedMesh ref={plinthRef} args={[plinthGeo, plinthMat, letters.length]} frustumCulled={false} />
    </group>
  )
}
