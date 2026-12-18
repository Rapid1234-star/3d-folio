import { ISLANDS, SECTION_ORDER, type IslandId } from './config'

/** One road description for paint, driving height, props and the minimap. */

export interface Road {
  id: string
  ax: number
  az: number
  bx: number
  bz: number
  ay: number
  by: number
  half: number
  bridge: boolean
  profile?: number[]
}

const LAKE = { x: 188, z: 209, y: -3.65 }

export function districtYaw(id: IslandId) {
  if (id === 'hub') return 0
  const town = ISLANDS[id]
  return Math.atan2(ISLANDS.hub.x - town.x, ISLANDS.hub.z - town.z)
}

function segment(id: string, a: IslandId, b: IslandId, width: number): Road {
  const from = ISLANDS[a]
  const to = ISLANDS[b]
  const dx = to.x - from.x
  const dz = to.z - from.z
  const span = Math.hypot(dx, dz) || 1
  const nx = dx / span
  const nz = dz / span
  const inset = 4
  let ay = from.y
  let by = to.y
  const roadSpan = Math.max(8, span - (from.r - inset) - (to.r - inset))
  const rise = by - ay
  if (Math.abs(rise) / roadSpan > 0.14) {
    const cap = Math.sign(rise) * 0.14 * roadSpan
    if (Math.abs(from.y) <= Math.abs(to.y)) by = ay + cap
    else ay = by - cap
  }
  return {
    id, half: width / 2, ay, by, bridge: false,
    ax: from.x + nx * (from.r - inset), az: from.z + nz * (from.r - inset),
    bx: to.x - nx * (to.r - inset), bz: to.z - nz * (to.r - inset),
  }
}

function build(): Road[] {
  const roads: Road[] = []
  for (const id of SECTION_ORDER) {
    const spoke = segment(`spoke-${id}`, 'hub', id, 14)
    if (id === 'experience' || id === 'education') spoke.az = 17
    roads.push(spoke)
  }
  for (let i = 0; i < SECTION_ORDER.length; i++) {
    const a = SECTION_ORDER[i]
    const b = SECTION_ORDER[(i + 1) % SECTION_ORDER.length]
    roads.push(segment(`ring-${a}-${b}`, a, b, 12))
  }
  roads.push(segment('spoke-secret', 'hub', 'secret', 14))
  for (const road of roads) {
    const steps = 24
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const x = road.ax + (road.bx - road.ax) * t
      const z = road.az + (road.bz - road.az) * t
      const lake = Math.hypot((x - LAKE.x) * 0.83, z - LAKE.z)
      if (lake < 58) road.bridge = true
    }
  }
  return roads
}

export const ROADS: Road[] = build()

export function roadHeight(road: Road, t: number) {
  const profile = road.profile
  if (!profile || profile.length < 2) return road.ay + (road.by - road.ay) * t
  const x = Math.max(0, Math.min(0.9999, t)) * (profile.length - 1)
  const i = Math.floor(x)
  return profile[i] + (profile[i + 1] - profile[i]) * (x - i)
}

export function project(road: Road, x: number, z: number) {
  const dx = road.bx - road.ax
  const dz = road.bz - road.az
  const len2 = dx * dx + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((x - road.ax) * dx + (z - road.az) * dz) / len2))
  const cx = road.ax + dx * t
  const cz = road.az + dz * t
  return { t, cx, cz, lateral: Math.hypot(x - cx, z - cz), length: Math.sqrt(len2) }
}

/** Positive means clear of the painted edge. Ignores plaza interiors. */
export function roadClearance(x: number, z: number) {
  let best = 80
  for (const town of Object.values(ISLANDS)) {
    best = Math.min(best, Math.hypot(x - town.x, z - town.z) - (town.id === 'hub' ? 24 : 15))
  }
  for (const road of ROADS) best = Math.min(best, project(road, x, z).lateral - road.half)
  return best
}

export function nearestRoad(x: number, z: number) {
  let best = { dist: Infinity, half: 0, cx: x, cz: z, road: ROADS[0], t: 0 }
  for (const road of ROADS) {
    const hit = project(road, x, z)
    if (hit.lateral < best.dist) best = { dist: hit.lateral, half: road.half, cx: hit.cx, cz: hit.cz, road, t: hit.t }
  }
  return best
}

/** Drive height on a corridor, or null when the point is outside the embankment. */
export function corridor(x: number, z: number): { height: number; blend: number; bridge: boolean } | null {
  let best: { height: number; blend: number; bridge: boolean; score: number; paved: boolean } | null = null
  for (const road of ROADS) {
    const hit = project(road, x, z)
    const flat = road.half + 14
    const band = 12
    if (hit.lateral > flat + band) continue
    const blend = hit.lateral <= flat ? 0 : (hit.lateral - flat) / band
    const deck = Math.max(roadHeight(road, hit.t), road.bridge ? LAKE.y + 1.5 : -999)
    const paved = hit.lateral <= road.half
    // A crossing keeps the lower road on the ground. The higher road rides its own bridge surface.
    const better = !best
      || (paved && !best.paved)
      || (paved && best.paved && deck < best.height)
      || (!paved && !best.paved && hit.lateral < best.score)
    if (better) best = { height: deck, blend, bridge: onLake(x, z), score: hit.lateral, paved }
  }
  return best
}

/** Move a district-local prop onto the verge. Returns the authored point when it is already clear. */
export function settle(id: IslandId, x: number, z: number, radius: number) {
  const town = ISLANDS[id]
  const yaw = districtYaw(id)
  let lx = x
  let lz = z
  for (let step = 0; step < 10; step++) {
    const wx = town.x + lx * Math.cos(yaw) + lz * Math.sin(yaw)
    const wz = town.z + lz * Math.cos(yaw) - lx * Math.sin(yaw)
    const hit = nearestRoad(wx, wz)
    const need = hit.half + 2 + radius
    if (hit.dist >= need || hit.dist < 0.001) break
    const awayX = wx - hit.cx
    const awayZ = wz - hit.cz
    const len = Math.hypot(awayX, awayZ) || 1
    const push = need - hit.dist + 0.8
    const nx = wx + (awayX / len) * push - town.x
    const nz = wz + (awayZ / len) * push - town.z
    lx = nx * Math.cos(yaw) - nz * Math.sin(yaw)
    lz = nz * Math.cos(yaw) + nx * Math.sin(yaw)
  }
  return { x: lx, z: lz }
}

export function placeBeside(roadId: string, t: number, side: number) {
  const road = ROADS.find((item) => item.id === roadId) ?? ROADS[0]
  const hit = project(road, road.ax + (road.bx - road.ax) * t, road.az + (road.bz - road.az) * t)
  const dx = road.bx - road.ax
  const dz = road.bz - road.az
  const len = Math.hypot(dx, dz) || 1
  const ox = -dz / len
  const oz = dx / len
  const x = hit.cx + ox * side
  const z = hit.cz + oz * side
  return { x, z, y: roadHeight(road, t) }
}

export function onLake(x: number, z: number) {
  return Math.hypot((x - LAKE.x) * 0.83, z - LAKE.z) < 56
}

export function deckSpans() {
  const spans: { id: string; ax: number; az: number; bx: number; bz: number; ay: number; by: number; half: number }[] = []
  for (const road of ROADS) {
    const steps = 24
    let start = -1
    const at = (i: number) => {
      const t = i / steps
      return {
        x: road.ax + (road.bx - road.ax) * t,
        z: road.az + (road.bz - road.az) * t,
        y: Math.max(roadHeight(road, t), LAKE.y + 1.5),
      }
    }
    for (let i = 0; i <= steps; i++) {
      const wet = onLake(at(i).x, at(i).z)
      if (wet && start < 0) start = i
      if ((!wet || i === steps) && start >= 0) {
        const end = wet && i === steps ? i : Math.max(start, i - 1)
        const a = at(Math.max(0, start - 1))
        const b = at(Math.min(steps, end + 1))
        spans.push({ id: `${road.id}-${start}`, ax: a.x, az: a.z, bx: b.x, bz: b.z, ay: a.y, by: b.y, half: road.half })
        start = -1
      }
    }
  }
  return spans
}
