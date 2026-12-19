import { ISLANDS, SECTION_ORDER, type IslandId } from './config'

/** Single multi-segment polyline road network for terrain height, paint, props, sparks and maps. */

export type RoadKind = 'spoke' | 'ring' | 'hub-loop' | 'spur' | 'runway'

export interface Pt2 { x: number; z: number }

export interface Road {
  id: string
  kind: RoadKind
  points: Pt2[]
  half: number
  ay: number
  by: number
  closed?: boolean
  segLen: number[]
  cumLen: number[]
  length: number
  // Legacy start/end convenience coords derived from points[]
  ax: number; az: number; bx: number; bz: number
  profile?: number[]
}

const LAKE = { x: 188, z: 209, y: -3.65 }
let profilesReady = false

export function districtYaw(id: IslandId) {
  if (id === 'hub') return 0
  const town = ISLANDS[id]
  return Math.atan2(ISLANDS.hub.x - town.x, ISLANDS.hub.z - town.z)
}

function makeRoad(id: string, kind: RoadKind, points: Pt2[], width: number, ay: number, by: number, closed = false): Road {
  const segLen: number[] = []
  const cumLen: number[] = [0]
  let total = 0
  const count = closed ? points.length : points.length - 1
  for (let i = 0; i < count; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    segLen.push(d)
    total += d
    cumLen.push(total)
  }
  const first = points[0]
  const last = points[points.length - 1]
  return {
    id, kind, points, half: width / 2, ay, by, closed,
    segLen, cumLen, length: Math.max(1e-3, total),
    ax: first.x, az: first.z, bx: last.x, bz: last.z,
  }
}

function radialSegment(id: string, kind: RoadKind, a: IslandId, b: IslandId, width: number): Road {
  const from = ISLANDS[a]
  const to = ISLANDS[b]
  const dx = to.x - from.x
  const dz = to.z - from.z
  const span = Math.hypot(dx, dz) || 1
  const nx = dx / span
  const nz = dz / span
  // Extend cleanly into both plazas so roads merge seamlessly with the paved discs.
  const startR = from.id === 'hub' ? 20 : from.r * 0.42
  const endR = to.r * 0.42
  const p0 = { x: from.x + nx * startR, z: from.z + nz * startR }
  const p1 = { x: to.x - nx * endR, z: to.z - nz * endR }
  return makeRoad(id, kind, [p0, p1], width, from.y, to.y)
}

function build(): Road[] {
  const roads: Road[] = []

  // Dawn Plaza inner loop around the beacon — gives clean access to Garage, Sky Lift, and every spoke.
  const loopPts: Pt2[] = []
  const loopR = 19.5
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    loopPts.push({ x: Math.cos(a) * loopR, z: Math.sin(a) * loopR })
  }
  roads.push(makeRoad('hub-loop', 'hub-loop', loopPts, 9, 0, 0, true))

  // Explicit paved spurs onto both the Garage pad and the Sky Lift pad.
  const garagePad = { x: Math.cos(0.1) * 19, z: Math.sin(0.1) * 19 }
  roads.push(makeRoad('spur-garage', 'spur', [
    { x: Math.cos(0.1) * 14.5, z: Math.sin(0.1) * 14.5 },
    garagePad,
  ], 9, 0, 0))

  const liftPad = { x: Math.cos(Math.PI * 0.97) * 27, z: Math.sin(Math.PI * 0.97) * 27 }
  roads.push(makeRoad('spur-lift', 'spur', [
    { x: Math.cos(Math.PI * 0.97) * 16, z: Math.sin(Math.PI * 0.97) * 16 },
    liftPad,
  ], 7.4, 0, 0))
  // Narrow archway link passing cleanly between the Sky Lift pillars (gap >= 2.0m) onto spoke-experience.
  roads.push(makeRoad('spur-experience', 'spur', [
    liftPad,
    { x: -40, z: 4 },
  ], 7.4, 0, 0))

  // District spokes. East (education) connects straight to hub-loop; West (experience) links via spur-experience.
  for (const id of SECTION_ORDER) {
    if (id === 'education') {
      const to = ISLANDS.education
      roads.push(makeRoad('spoke-education', 'spoke', [
        { x: 26.2, z: 2.2 },
        { x: 64, z: -2 },
        { x: 112, z: 8 },
        { x: to.x - 14, z: to.z },
      ], 12, 0, to.y))
    } else if (id === 'experience') {
      const to = ISLANDS.experience
      roads.push(makeRoad('spoke-experience', 'spoke', [
        { x: -40, z: 4 },
        { x: -64, z: -2 },
        { x: -112, z: 8 },
        { x: to.x + 14, z: to.z },
      ], 14, 0, to.y))
    } else {
      roads.push(radialSegment(`spoke-${id}`, 'spoke', 'hub', id, 14))
    }
  }

  // Outer ring connecting all seven districts.
  for (let i = 0; i < SECTION_ORDER.length; i++) {
    const a = SECTION_ORDER[i]
    const b = SECTION_ORDER[(i + 1) % SECTION_ORDER.length]
    roads.push(radialSegment(`ring-${a}-${b}`, 'ring', a, b, 12))
  }

  // Secret Observatory avenue from Dawn Plaza south.
  roads.push(radialSegment('spoke-secret', 'spoke', 'hub', 'secret', 14))

  // Stunt jump runways painted into the terrain SDF.
  const sk = ISLANDS.skills
  const outX = Math.cos(0.1)
  const outZ = -Math.sin(0.1)
  roads.push(makeRoad('runway-skills', 'runway', [
    { x: sk.x, z: sk.z },
    { x: sk.x + outX * 88, z: sk.z + outZ * 88 },
  ], 10, sk.y, sk.y))
  const pr = ISLANDS.projects
  const prAng = Math.atan2(pr.x - ISLANDS.hub.x, pr.z - ISLANDS.hub.z)
  const prDirX = Math.sin(prAng), prDirZ = Math.cos(prAng)
  roads.push(makeRoad('runway-projects', 'runway', [
    { x: pr.x + prDirX * 12, z: pr.z + prDirZ * 12 },
    { x: pr.x + prDirX * 66, z: pr.z + prDirZ * 66 },
  ], 9, pr.y, pr.y))

  return roads
}

export const ROADS: Road[] = build()

export function pointAt(road: Road, t: number): Pt2 {
  const clamped = Math.max(0, Math.min(1, t))
  const target = clamped * road.length
  const count = road.segLen.length
  let i = 0
  while (i < count - 1 && road.cumLen[i + 1] < target) i++
  const seg = road.segLen[i] || 1
  const local = Math.max(0, Math.min(1, (target - road.cumLen[i]) / seg))
  const a = road.points[i]
  const b = road.points[(i + 1) % road.points.length]
  return { x: a.x + (b.x - a.x) * local, z: a.z + (b.z - a.z) * local }
}

export function tangentAt(road: Road, t: number): Pt2 {
  const target = Math.max(0, Math.min(1, t)) * road.length
  const count = road.segLen.length
  let i = 0
  while (i < count - 1 && road.cumLen[i + 1] < target) i++
  const a = road.points[i]
  const b = road.points[(i + 1) % road.points.length]
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
  return { x: (b.x - a.x) / len, z: (b.z - a.z) / len }
}

export function findRoadCrossings(): { a: Road; b: Road; ta: number; tb: number; x: number; z: number }[] {
  const out: { a: Road; b: Road; ta: number; tb: number; x: number; z: number }[] = []
  for (let i = 0; i < ROADS.length; i++) {
    const a = ROADS[i]
    if (a.kind === 'hub-loop' || a.kind === 'spur') continue
    for (let j = i + 1; j < ROADS.length; j++) {
      const b = ROADS[j]
      if (b.kind === 'hub-loop' || b.kind === 'spur') continue
      for (let sa = 0; sa < a.segLen.length; sa++) {
        const a0 = a.points[sa]
        const a1 = a.points[(sa + 1) % a.points.length]
        const d1x = a1.x - a0.x, d1z = a1.z - a0.z
        for (let sb = 0; sb < b.segLen.length; sb++) {
          const b0 = b.points[sb]
          const b1 = b.points[(sb + 1) % b.points.length]
          const d2x = b1.x - b0.x, d2z = b1.z - b0.z
          const denom = d1x * d2z - d1z * d2x
          if (Math.abs(denom) < 1e-6) continue
          const u = ((b0.x - a0.x) * d2z - (b0.z - a0.z) * d2x) / denom
          const v = ((b0.x - a0.x) * d1z - (b0.z - a0.z) * d1x) / denom
          if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98) {
            out.push({
              a, b,
              ta: (a.cumLen[sa] + u * a.segLen[sa]) / a.length,
              tb: (b.cumLen[sb] + v * b.segLen[sb]) / b.length,
              x: a0.x + d1x * u,
              z: a0.z + d1z * u,
            })
          }
        }
      }
    }
  }
  return out
}

/** Explicit shared initialization (avoids circular import with terrainData.ts). */
export function prepareRoadProfiles(baseElevation: (x: number, z: number) => number) {
  const steps = 48
  for (const road of ROADS) {
    if (road.kind === 'hub-loop' || road.kind === 'spur') {
      road.profile = Array.from({ length: steps + 1 }, () => 0)
      continue
    }
    const rise = 0.12 * road.length / steps
    const h = Array.from({ length: steps + 1 }, (_, i) => {
      const p = pointAt(road, i / steps)
      return baseElevation(p.x, p.z)
    })
    h[0] = road.ay
    h[steps] = road.by
    for (let pass = 0; pass < 14; pass++) {
      for (let i = 1; i < steps; i++) h[i] = Math.min(h[i - 1] + rise, Math.max(h[i - 1] - rise, h[i]))
      for (let i = steps - 1; i > 0; i--) h[i] = Math.min(h[i + 1] + rise, Math.max(h[i + 1] - rise, h[i]))
    }
    road.profile = h
  }

  // Synchronize road-to-road crossings to a single shared elevation and re-smooth around them.
  const crossings = findRoadCrossings()
  for (const cross of crossings) {
    const ia0 = Math.floor(cross.ta * steps), ia1 = Math.min(steps, ia0 + 1)
    const ib0 = Math.floor(cross.tb * steps), ib1 = Math.min(steps, ib0 + 1)
    const shared = (roadHeight(cross.a, cross.ta) + roadHeight(cross.b, cross.tb)) * 0.5
    cross.a.profile![ia0] = cross.a.profile![ia1] = shared
    cross.b.profile![ib0] = cross.b.profile![ib1] = shared
    for (const [road, p0, p1] of [[cross.a, ia0, ia1], [cross.b, ib0, ib1]] as const) {
      const rise = 0.12 * road.length / steps
      const h = road.profile!
      for (let pass = 0; pass < 12; pass++) {
        for (let i = 1; i < steps; i++) {
          if (i === p0 || i === p1) continue
          h[i] = Math.min(h[i - 1] + rise, Math.max(h[i - 1] - rise, h[i]))
        }
        for (let i = steps - 1; i > 0; i--) {
          if (i === p0 || i === p1) continue
          h[i] = Math.min(h[i + 1] + rise, Math.max(h[i + 1] - rise, h[i]))
        }
      }
    }
  }
  profilesReady = true
}

export function areRoadProfilesReady() {
  return profilesReady
}

export function roadHeight(road: Road, t: number) {
  const profile = road.profile
  if (!profile || profile.length < 2) {
    if (!profilesReady) throw new Error(`roadHeight('${road.id}') called before prepareRoadProfiles()`)
    return road.ay + (road.by - road.ay) * t
  }
  const x = Math.max(0, Math.min(0.9999, t)) * (profile.length - 1)
  const i = Math.floor(x)
  return profile[i] + (profile[i + 1] - profile[i]) * (x - i)
}

export function project(road: Road, x: number, z: number) {
  let bestDist = Infinity
  let bestT = 0
  let bestX = road.points[0].x
  let bestZ = road.points[0].z
  const count = road.segLen.length
  for (let i = 0; i < count; i++) {
    const a = road.points[i]
    const b = road.points[(i + 1) % road.points.length]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const len2 = dx * dx + dz * dz || 1
    const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2))
    const cx = a.x + dx * u
    const cz = a.z + dz * u
    const d = Math.hypot(x - cx, z - cz)
    if (d < bestDist) {
      bestDist = d
      bestX = cx
      bestZ = cz
      bestT = (road.cumLen[i] + u * road.segLen[i]) / road.length
    }
  }
  return { t: bestT, cx: bestX, cz: bestZ, lateral: bestDist, length: road.length }
}

/** Signed distance to paved plaza discs only. Negative = inside plaza floor. */
export function plazaEdge(x: number, z: number) {
  let best = 40
  for (const town of Object.values(ISLANDS)) {
    const r = town.id === 'hub' ? 24 : 15
    const d = Math.hypot(x - town.x, z - town.z) - r
    if (d < best) best = d
  }
  return best
}

/** Signed distance to paved road/plaza surface. Positive = clear of paved edge. */
export function roadClearance(x: number, z: number) {
  let best = plazaEdge(x, z)
  for (const road of ROADS) {
    const d = project(road, x, z).lateral - road.half
    if (d < best) best = d
  }
  return best
}

/** Signed distance to painted road network (includes plazas, hub loop, spurs and jump runway). */
export function roadPaintEdge(x: number, z: number) {
  return Math.min(roadClearance(x, z), 20)
}

export function nearestRoad(x: number, z: number) {
  let best = { dist: Infinity, half: 0, cx: x, cz: z, road: ROADS[0], t: 0 }
  for (const road of ROADS) {
    const hit = project(road, x, z)
    if (hit.lateral < best.dist) best = { dist: hit.lateral, half: road.half, cx: hit.cx, cz: hit.cz, road, t: hit.t }
  }
  return best
}

/** Drive height on a corridor, or null when outside the embankment. Smoothly blends crossings. */
export function corridor(x: number, z: number): { height: number; blend: number } | null {
  let bestBlend = 1
  let sumW = 0
  let sumH = 0
  for (const road of ROADS) {
    if (road.kind === 'runway') continue
    const hit = project(road, x, z)
    const flat = road.half + 12
    const band = 12
    if (hit.lateral > flat + band) continue
    const blend = hit.lateral <= flat ? 0 : (hit.lateral - flat) / band
    const w = hit.lateral <= road.half ? 1.0 : Math.max(0.001, 1 - hit.lateral / (flat + band))
    const h = roadHeight(road, hit.t)
    const weight = (hit.lateral <= road.half ? 10 : 1) * w * w
    sumH += h * weight
    sumW += weight
    if (blend < bestBlend) bestBlend = blend
  }
  if (!sumW) return null
  return { height: sumH / sumW, blend: bestBlend }
}

/** Move a district-local prop onto the verge. Returns the authored point when already clear. */
export function settle(id: IslandId, x: number, z: number, radius: number) {
  const town = ISLANDS[id]
  const yaw = districtYaw(id)
  let lx = x
  let lz = z
  for (let step = 0; step < 12; step++) {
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
  const p = pointAt(road, t)
  const tan = tangentAt(road, t)
  const ox = -tan.z
  const oz = tan.x
  const x = p.x + ox * side
  const z = p.z + oz * side
  return { x, z, y: roadHeight(road, t) }
}

export function onLake(x: number, z: number) {
  return Math.hypot((x - LAKE.x) * 0.83, z - LAKE.z) < 56
}
