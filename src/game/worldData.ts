import { GRAVITY, ISLANDS, SECTION_ORDER, type IslandDef, type IslandId, type SectionId } from './config'
import { addCollider, addSurface, type Ramp } from './surfaces'
import { EDGE, terrainHeight } from './terrainData'
import { useStore } from '../store'

export const allDelivered = () => {
  const v = useStore.getState().visited
  return SECTION_ORDER.every((k) => v.includes(k))
}
export const secretOpen = () => allDelivered()

/** Delivery pads and other triggers. World coordinates are derived from island centres. */
export interface Pad {
  id: string
  kind: 'section' | 'garage' | 'race'
  island: IslandId
  x: number
  z: number
  y: number
  r: number
  section?: SectionId
  label: string
}

const hub = ISLANDS.hub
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
export const OUT = { x: Math.cos(0.1), z: -Math.sin(0.1) }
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
  const secret = ISLANDS.secret
  addCollider(secret.x, secret.z, secret.r, () => !secretOpen())
  for (const k of Object.values(ISLANDS)) {
    addSurface({
      kind: 'disc',
      x: k.x, z: k.z, r: k.r, y: k.y,
      enabled: k.id === 'secret' ? secretOpen : undefined,
    })
  }
  addRamp('skills-jump', sk, JUMP.rampDist + JUMP.rampLen / 2, JUMP.heading, JUMP.rampLen, JUMP.rampH, 9, OUT.x, OUT.z)
  const pr = ISLANDS.projects
  const ang = Math.atan2(pr.x - hub.x, pr.z - hub.z)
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
