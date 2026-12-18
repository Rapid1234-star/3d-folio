import { GRAVITY, ISLANDS, SECTION_ORDER, type IslandDef, type IslandId, type SectionId } from './config'
import { addCollider, addSurface, bridgeBetween, type Bridge, type Ramp } from './surfaces'
import { EDGE, terrainHeight } from './terrainData'
import { deckSpans } from './roads'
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
  const b = bridgeBetween(hub, isl, 14)
  // Lead the east and west roads around the garage and lift entrances.
  if (id === 'experience' || id === 'education') b.az = 17
  BRIDGES.push({ id: `spoke-${id}`, b, energy: false, from: hub, to: isl })
}
for (let i = 0; i < SECTION_ORDER.length; i++) {
  const a = ISLANDS[SECTION_ORDER[i]]
  const b = ISLANDS[SECTION_ORDER[(i + 1) % SECTION_ORDER.length]]
  BRIDGES.push({ id: `ring-${a.id}-${b.id}`, b: bridgeBetween(a, b, 12), energy: false, from: a, to: b })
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
  { id: 'race', kind: 'race', island: 'hub', x: Math.cos(Math.PI * 0.97) * 27, z: Math.sin(Math.PI * 0.97) * 27, y: 0, r: 5.5, label: 'Sky Lift' },
]

export const SPAWN = { x: 6, y: 0, z: 23, h: Math.PI + 0.15 }

// ----- stunt ramp + ring jump on the Skills island -----
const sk = ISLANDS.skills
export const OUT = { x: Math.cos(.1), z: -Math.sin(.1) }
export const JUMP = {
  heading: Math.atan2(OUT.x, OUT.z),
  rampLen: 14,
  rampH: 4.4,
  rampDist: sk.r - 14,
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
  addSurface({ kind: 'terrain', heightAt: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < EDGE ? terrainHeight(x, z) : null })
  for (const deck of deckSpans()) {
    addSurface({ kind: 'bridge', ax: deck.ax, az: deck.az, bx: deck.bx, bz: deck.bz, ay: deck.ay, by: deck.by, w: deck.half * 2 })
  }
  const secret = ISLANDS.secret
  addCollider(secret.x, secret.z, secret.r, () => !secretOpen())
  for (const k of Object.values(ISLANDS)) {
    addSurface({
      kind: 'disc',
      x: k.x, z: k.z, r: k.r, y: k.y,
      enabled: k.id === 'secret' ? secretOpen : undefined,
    })
  }
  // Roads and the jump runout are painted directly on the continuous terrain.
  addRamp('skills-jump', sk, JUMP.rampDist + JUMP.rampLen / 2, JUMP.heading, JUMP.rampLen, JUMP.rampH, 9, OUT.x, OUT.z)
  // Keep the plaza clear for the lift and district approaches.
  const pr = ISLANDS.projects
  const ang = Math.atan2(pr.x - hub.x, pr.z - hub.z) // pointing away from the hub
  addRamp('projects-kick', pr, 21, ang, 9, 2.4, 7, Math.sin(ang), Math.cos(ang))
}

/** Centre each ring between the cruising and turbo trajectories. */
export function jumpRings() {
  const v = 39
  const vy = (v * JUMP.rampH) / JUMP.rampLen
  const out: { x: number; y: number; z: number; id: string }[] = []
  const ts = [0.11, 0.22, 0.33, 0.44, 0.55]
  const startDist = JUMP.rampDist + JUMP.rampLen
  ts.forEach((t, i) => {
    const d = startDist + v * t
    const y = sk.y + JUMP.rampH + 1 + vy * t - 0.5 * GRAVITY * t * t
    out.push({ id: `ring${i}`, x: sk.x + OUT.x * d, y, z: sk.z + OUT.z * d })
  })
  return out
}
