import { ISLANDS, SECTION_ORDER, type IslandDef, type IslandId, type SectionId } from './config'
import { addSurface, bridgeBetween, type Bridge, type Ramp } from './surfaces'
import { useStore } from '../store'

export const allDelivered = () => {
  const v = useStore.getState().visited
  return SECTION_ORDER.every((k) => v.includes(k))
}
export const secretOpen = () => allDelivered()

export interface BridgeDef {
  id: string
  b: Bridge
  energy: boolean
  from: IslandDef
  to: IslandDef
}

const hub = ISLANDS.hub
export const BRIDGES: BridgeDef[] = []

for (const id of SECTION_ORDER) {
  const isl = ISLANDS[id]
  BRIDGES.push({ id: `spoke-${id}`, b: bridgeBetween(hub, isl, 14), energy: false, from: hub, to: isl })
}
for (let i = 0; i < SECTION_ORDER.length; i++) {
  const a = ISLANDS[SECTION_ORDER[i]]
  const b = ISLANDS[SECTION_ORDER[(i + 1) % SECTION_ORDER.length]]
  BRIDGES.push({ id: `ring-${a.id}-${b.id}`, b: bridgeBetween(a, b, 12, allDelivered), energy: true, from: a, to: b })
}
BRIDGES.push({ id: 'spoke-secret', b: bridgeBetween(hub, ISLANDS.secret, 14, secretOpen), energy: true, from: hub, to: ISLANDS.secret })

/** Delivery pads and other triggers. Local positions are relative to the island centre. */
export interface Pad {
  id: string
  kind: 'section' | 'garage' | 'race'
  island: IslandId
  x: number // world
  z: number
  y: number
  r: number
  section?: SectionId
  label: string
}

const toward = (isl: IslandDef, d: number) => {
  const dx = hub.x - isl.x
  const dz = hub.z - isl.z
  const l = Math.hypot(dx, dz)
  return { x: isl.x + (dx / l) * d, z: isl.z + (dz / l) * d }
}

export const PADS: Pad[] = [
  ...(SECTION_ORDER.map((id) => {
    const isl = ISLANDS[id]
    const p = toward(isl, 11)
    return { id, kind: 'section', island: id, x: p.x, z: p.z, y: isl.y, r: 5.2, section: id, label: ISLANDS[id].tag } as Pad
  })),
  { id: 'secret', kind: 'section', island: 'secret', x: ISLANDS.secret.x, z: ISLANDS.secret.z - 10, y: ISLANDS.secret.y, r: 5.2, section: 'secret', label: 'Secret' },
  { id: 'garage', kind: 'garage', island: 'hub', x: Math.cos(0.1) * 19, z: Math.sin(0.1) * 19, y: 0, r: 4.5, label: 'Garage' },
  { id: 'race', kind: 'race', island: 'hub', x: Math.cos(Math.PI * 0.97) * 27, z: Math.sin(Math.PI * 0.97) * 27, y: 0, r: 5.5, label: 'Time Trial' },
]

export const SPAWN = { x: 6, y: 0, z: 23, h: Math.PI + 0.15 }

// ----- stunt ramp + ring jump on the Skills island -----
const sk = ISLANDS.skills
const outDx = sk.x - hub.x
const outDz = sk.z - hub.z
const outL = Math.hypot(outDx, outDz)
export const OUT = { x: outDx / outL, z: outDz / outL }
export const JUMP = {
  heading: Math.atan2(OUT.x, OUT.z),
  rampLen: 14,
  rampH: 4.4,
  rampDist: sk.r - 14,
  platformDist: sk.r + 32,
  platformR: 18,
}

export const RAMPS: (Ramp & { id: string })[] = []
function addRamp(id: string, island: IslandDef, dist: number, heading: number, len: number, h: number, w: number, dirx: number, dirz: number) {
  const r = addSurface({
    kind: 'ramp' as const,
    x: island.x + dirx * dist,
    z: island.z + dirz * dist,
    h, len, w, base: island.y, heading,
  })
  RAMPS.push({ ...r, id })
}

let worldRegistered = false
export function registerWorld() {
  if (worldRegistered) return
  worldRegistered = true
  for (const k of Object.values(ISLANDS)) {
    addSurface({
      kind: 'disc',
      x: k.x, z: k.z, r: k.r, y: k.y,
      enabled: k.id === 'secret' ? secretOpen : undefined,
    })
  }
  // floating ring platform beyond the skills ramp
  addSurface({ kind: 'disc', x: sk.x + OUT.x * JUMP.platformDist, z: sk.z + OUT.z * JUMP.platformDist, r: JUMP.platformR, y: sk.y })
  for (const b of BRIDGES) addSurface(b.b)
  // stunt ramp on the skills island (aimed outward)
  addRamp('skills-jump', sk, JUMP.rampDist + JUMP.rampLen / 2, JUMP.heading, JUMP.rampLen, JUMP.rampH, 9, OUT.x, OUT.z)
  // kicker ramps for airtime on the projects island and the hub
  const pr = ISLANDS.projects
  const ang = Math.atan2(pr.x - hub.x, pr.z - hub.z) // pointing away from the hub
  addRamp('projects-kick', pr, 21, ang, 9, 2.4, 7, Math.sin(ang), Math.cos(ang))
  const hubAng = Math.atan2(-0.48, -0.87)
  addRamp('hub-kick', hub, 26.5, hubAng, 9, 2.4, 7, Math.sin(hubAng), Math.cos(hubAng))
}

/** Rings along the nominal jump arc (speed 40 u/s). */
export function jumpRings() {
  const v = 40
  const vy = (v * JUMP.rampH) / JUMP.rampLen
  const out: { x: number; y: number; z: number; id: string }[] = []
  const ts = [0.22, 0.38, 0.54, 0.7, 0.86]
  const startDist = JUMP.rampDist + JUMP.rampLen
  ts.forEach((t, i) => {
    const d = startDist + v * t
    const y = sk.y + JUMP.rampH + vy * t - 0.5 * 38 * t * t
    out.push({ id: `ring${i}`, x: sk.x + OUT.x * d, y, z: sk.z + OUT.z * d })
  })
  return out
}
