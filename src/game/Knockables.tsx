import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { placeBeside, roadClearance } from './roads'
import { terrainHeight } from './terrainData'
import { car } from './carPhysics'
import { SECTION_ORDER } from './config'
import { currentUi, useStore } from '../store'
import { sfx } from '../audio'
import { Explosions, triggerExplosion } from './Explosions'

const QUIPS = [
  'That crate was minding the verge.',
  'The valley felt that one.',
  'Mail for nobody, now slightly airborne.',
  'The cones will stand back up. They always do.',
  'Special delivery: gravity.',
  'Roadside safety: temporarily optional.',
  'Mind the barrels!',
  'Express lane cleared.',
]

type PropKind = 'cone' | 'crate' | 'barrel' | 'mailbox' | 'hazard'
interface PropDef {
  kind: PropKind
  x: number
  y: number
  z: number
  quip: string
}

const RAW_SPECS: { road: string; t: number; side: number; kind: PropKind }[] = [
  { road: 'spoke-about', t: 0.28, side: -10.5, kind: 'crate' },
  { road: 'spoke-about', t: 0.30, side: -10.5, kind: 'hazard' },
  { road: 'spoke-about', t: 0.32, side: -10.5, kind: 'cone' },
  { road: 'spoke-skills', t: 0.34, side: 10.5, kind: 'hazard' },
  { road: 'spoke-skills', t: 0.36, side: 10.5, kind: 'barrel' },
  { road: 'ring-about-skills', t: 0.42, side: -9.5, kind: 'cone' },
  { road: 'spoke-projects', t: 0.36, side: -10.5, kind: 'hazard' },
  { road: 'spoke-projects', t: 0.38, side: -10.5, kind: 'crate' },
  { road: 'spoke-education', t: 0.40, side: 10.5, kind: 'barrel' },
  { road: 'spoke-contact', t: 0.45, side: -10.5, kind: 'mailbox' },
  { road: 'spoke-resume', t: 0.48, side: 10.5, kind: 'hazard' },
  { road: 'spoke-resume', t: 0.50, side: 10.5, kind: 'cone' },
]

const SPOTS: PropDef[] = RAW_SPECS.map((spec, i) => {
  const p = placeBeside(spec.road, spec.t, spec.side)
  return { kind: spec.kind, x: p.x, z: p.z, y: terrainHeight(p.x, p.z), quip: QUIPS[i % QUIPS.length] }
}).filter((p) => roadClearance(p.x, p.z) >= 2.0)

function paintGeo(raw: T.BufferGeometry, hex: string, x = 0, y = 0, z = 0) {
  const g = raw.index ? raw.toNonIndexed() : raw.clone()
  g.deleteAttribute('uv')
  g.translate(x, y, z)
  if (!g.attributes.normal) g.computeVertexNormals()
  const c = new T.Color(hex)
  const n = g.attributes.position.count
  const cols = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b }
  g.setAttribute('color', new T.BufferAttribute(cols, 3))
  raw.dispose()
  return g
}

function buildPropGeo(kind: PropKind): T.BufferGeometry {
  let parts: T.BufferGeometry[]
  if (kind === 'cone') {
    parts = [
      paintGeo(new T.BoxGeometry(0.72, 0.12, 0.72), '#2a243d', 0, 0.06, 0),
      paintGeo(new T.ConeGeometry(0.28, 0.92, 8), '#ff6f48', 0, 0.56, 0),
      paintGeo(new T.CylinderGeometry(0.17, 0.21, 0.16, 8), '#fff6e0', 0, 0.52, 0),
    ]
  } else if (kind === 'barrel') {
    parts = [
      paintGeo(new T.CylinderGeometry(0.38, 0.38, 1.12, 10), '#2b8fa3', 0, 0.56, 0),
      paintGeo(new T.CylinderGeometry(0.40, 0.40, 0.16, 10), '#ffd166', 0, 0.56, 0),
    ]
  } else if (kind === 'hazard') {
    parts = [
      paintGeo(new T.CylinderGeometry(0.42, 0.42, 1.16, 10), '#e84a45', 0, 0.58, 0),
      paintGeo(new T.CylinderGeometry(0.44, 0.44, 0.16, 10), '#ffd166', 0, 0.72, 0),
      paintGeo(new T.CylinderGeometry(0.44, 0.44, 0.14, 10), '#2b2140', 0, 0.42, 0),
    ]
  } else if (kind === 'mailbox') {
    parts = [
      paintGeo(new T.CylinderGeometry(0.09, 0.11, 1.1, 8), '#6b4436', 0, 0.55, 0),
      paintGeo(new T.BoxGeometry(0.46, 0.36, 0.68), '#e85b49', 0, 1.18, 0),
      paintGeo(new T.BoxGeometry(0.06, 0.24, 0.12), '#ffd166', 0.26, 1.24, 0),
    ]
  } else {
    parts = [
      paintGeo(new T.BoxGeometry(0.96, 0.96, 0.96), '#c48a52', 0, 0.48, 0),
      paintGeo(new T.BoxGeometry(1.02, 0.16, 1.02), '#7d4f2d', 0, 0.48, 0),
    ]
  }
  const merged = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  return merged
}

const propGeos: Record<PropKind, T.BufferGeometry> = {
  cone: buildPropGeo('cone'),
  crate: buildPropGeo('crate'),
  barrel: buildPropGeo('barrel'),
  mailbox: buildPropGeo('mailbox'),
  hazard: buildPropGeo('hazard'),
}
const sharedPropMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })
const KINDS: PropKind[] = ['cone', 'crate', 'barrel', 'mailbox', 'hazard']
const KIND_INDICES: Record<PropKind, number[]> = {
  cone: [], crate: [], barrel: [], mailbox: [], hazard: [],
}
SPOTS.forEach((s, i) => KIND_INDICES[s.kind].push(i))

interface BodyState {
  active: boolean
  hidden: boolean
  age: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  rx: number; rz: number
  vrx: number; vrz: number
}

const dummy = new T.Object3D()

export function Knockables() {
  const meshRefs = useRef<Partial<Record<PropKind, T.InstancedMesh | null>>>({})
  const bodies = useMemo<BodyState[]>(() => SPOTS.map((s) => ({
    active: false, hidden: false, age: 0, x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, vrx: 0, vrz: 0,
  })), [])
  const initialized = useRef(false)
  const monumentTimer = useRef(0)
  const monumentLatched = useRef(false)

  useFrame((_, delta) => {
    const st = useStore.getState()
    if (st.mode !== 'hub' || currentUi(st).simFrozen) return
    const dt = Math.min(0.05, delta)
    let dirty = !initialized.current
    initialized.current = true

    for (let i = 0; i < SPOTS.length; i++) {
      const spot = SPOTS[i]
      const b = bodies[i]
      if (!b.active) {
        if (Math.abs(car.speed) > 6 && Math.hypot(car.x - spot.x, car.z - spot.z) < 2.35 && car.y < spot.y + 2.5) {
          b.active = true
          b.age = 0
          b.x = spot.x; b.y = spot.y; b.z = spot.z
          const dx = spot.x - car.x, dz = spot.z - car.z
          const len = Math.hypot(dx, dz) || 1
          b.vx = car.vx * 0.45 + (dx / len) * 6.5
          b.vz = car.vz * 0.45 + (dz / len) * 6.5
          b.vy = 7.5 + Math.min(6, Math.abs(car.speed) * 0.14)
          b.vrx = 4 + (i % 3) * 1.5
          b.vrz = (i % 2 ? 1 : -1) * 5
          if (spot.kind === 'hazard') {
            triggerExplosion(spot.x, spot.y, spot.z, '#ff6854')
            st.toast('BOOM! Hazard barrel cleared.')
            b.hidden = true
          } else {
            triggerExplosion(spot.x, spot.y, spot.z, spot.kind === 'barrel' ? '#45b8cc' : '#e0a56b')
            st.toast(spot.quip)
          }
          sfx.bump()
          dirty = true
        }
        continue
      }
      dirty = true
      b.age += dt
      if (b.age < 4.5) {
        b.vy -= 26 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.z += b.vz * dt
        const floor = terrainHeight(b.x, b.z)
        if (b.y < floor) {
          b.y = floor
          b.vy = Math.abs(b.vy) * 0.36
          b.vx *= 0.72; b.vz *= 0.72
          b.vrx *= 0.72; b.vrz *= 0.72
        }
        b.rx += b.vrx * dt
        b.rz += b.vrz * dt
      } else if (Math.hypot(car.x - spot.x, car.z - spot.z) > 4.5) {
        b.active = false
        b.hidden = false
        b.age = 0
        b.x = spot.x; b.y = spot.y; b.z = spot.z
        b.rx = 0; b.rz = 0
      }
    }

    if (dirty) {
      for (const kind of KINDS) {
        const m = meshRefs.current[kind]
        const idxs = KIND_INDICES[kind]
        if (!m || !idxs.length) continue
        idxs.forEach((spotIdx, localIdx) => {
          const b = bodies[spotIdx]
          if (b.hidden) {
            dummy.position.set(0, -999, 0)
            dummy.scale.setScalar(0.0001)
          } else {
            dummy.position.set(b.x, b.y, b.z)
            dummy.rotation.set(b.rx, spotIdx * 0.5, b.rz)
            dummy.scale.setScalar(1)
          }
          dummy.updateMatrix()
          m.setMatrixAt(localIdx, dummy.matrix)
        })
        m.instanceMatrix.needsUpdate = true
      }
    }

    // Dawn Beacon Monument Kiosk trigger — sits cleanly OUTSIDE the 8.1m collider barrier (8.0..13.5m).
    const done = SECTION_ORDER.every((id) => st.visited.includes(id))
    const dist = Math.hypot(car.x, car.z)
    if (dist > 15) monumentLatched.current = false
    const inRing = done && car.grounded && dist >= 7.8 && dist <= 13.5 && !monumentLatched.current
    monumentTimer.current = inRing ? monumentTimer.current + dt : 0
    if (monumentTimer.current >= 1.5) {
      monumentTimer.current = 0
      monumentLatched.current = true
      useStore.setState({ monumentOpen: true, paused: false })
      st.toast('Dawn Monument opened!')
    }
  })

  return <>
    <Explosions />
    {KINDS.map((kind) => KIND_INDICES[kind].length > 0 && (
      <instancedMesh
        key={kind}
        ref={(el) => { meshRefs.current[kind] = el }}
        args={[propGeos[kind], sharedPropMat, KIND_INDICES[kind].length]}
        castShadow
        frustumCulled={false}
      />
    ))}
  </>
}
