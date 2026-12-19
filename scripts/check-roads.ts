import { writeFileSync, mkdirSync } from 'node:fs'
import { ISLANDS, type IslandId } from '../src/game/config'
import { buildDistrict } from '../src/game/Islands'
import {
  areRoadProfilesReady, districtYaw, findRoadCrossings, nearestRoad, onLake,
  pointAt, project, roadClearance, roadHeight, ROADS,
} from '../src/game/roads'
import { terrainHeight } from '../src/game/terrainData'
import { VALLEY_GARDENS } from '../src/game/Terrain'
import { PADS, RAMPS, registerWorld } from '../src/game/worldData'
void project

registerWorld()
if (!areRoadProfilesReady()) throw new Error('prepareRoadProfiles() did not run before check:roads')

interface Circle { name: string; x: number; z: number; r: number; onRoad?: boolean }

const circles: Circle[] = []
for (const id of Object.keys(ISLANDS) as IslandId[]) {
  const town = ISLANDS[id]
  const yaw = districtYaw(id)
  const { obstacles } = buildDistrict(id, true)
  obstacles.forEach((item, index) => {
    circles.push({
      name: `${id}#${index}`,
      x: town.x + item.x * Math.cos(yaw) + item.z * Math.sin(yaw),
      z: town.z + item.z * Math.cos(yaw) - item.x * Math.sin(yaw),
      r: item.r,
    })
  })
}
for (const pad of PADS) circles.push({ name: `pad:${pad.id}`, x: pad.x, z: pad.z, r: pad.r, onRoad: true })
for (const ramp of RAMPS) circles.push({ name: `ramp:${ramp.id}`, x: ramp.x, z: ramp.z, r: ramp.w / 2, onRoad: true })

const failures: string[] = []
let worst = 2
for (const circle of circles) {
  const hit = nearestRoad(circle.x, circle.z)
  const gap = hit.dist - hit.half - circle.r
  if (circle.onRoad) {
    // Hard gate: Sky Lift & Garage pads MUST be within <= 2.0m of a paved ROADS edge (NO plaza exemption).
    if (circle.name === 'pad:race' || circle.name === 'pad:garage') {
      const edgeGap = hit.dist - hit.half
      if (edgeGap > 2.0) failures.push(`${circle.name} is ${edgeGap.toFixed(2)}m from paved ROADS edge (max 2.0m)`)
      continue
    }
    const onPlaza = Object.values(ISLANDS).some((town) => Math.hypot(circle.x - town.x, circle.z - town.z) < town.r + 8)
    if (!onPlaza && hit.dist > hit.half + 1) failures.push(`${circle.name} is off the road by ${hit.dist.toFixed(2)}`)
    continue
  }
  if (gap < 2) {
    worst = Math.min(worst, gap)
    failures.push(`${circle.name} clearance ${gap.toFixed(2)} on ${hit.road.id}`)
  }
}

// Road-pair crossing height sync check
for (const cross of findRoadCrossings()) {
  const ha = roadHeight(cross.a, cross.ta)
  const hb = roadHeight(cross.b, cross.tb)
  const diff = Math.abs(ha - hb)
  if (diff > 0.15) {
    failures.push(`crossing ${cross.a.id} x ${cross.b.id} height mismatch ${diff.toFixed(2)}m`)
  }
}

// Spoke start overlap check (excluding intentionally shared hub-loop / spur junctions)
const spokes = ROADS.filter((r) => r.kind === 'spoke')
for (let i = 0; i < spokes.length; i++) {
  for (let j = i + 1; j < spokes.length; j++) {
    const a = spokes[i], b = spokes[j]
    const d = Math.hypot(a.points[0].x - b.points[0].x, a.points[0].z - b.points[0].z)
    const need = a.half + b.half + 1
    if (d < need) failures.push(`spoke start overlap ${a.id} & ${b.id}: ${d.toFixed(2)}m < ${need.toFixed(2)}m`)
  }
}

// Garden clearance & grounding check
VALLEY_GARDENS.forEach((g, i) => {
  const clr = roadClearance(g.x, g.z)
  const ty = terrainHeight(g.x, g.z)
  if (clr < 2.0) failures.push(`garden#${i} clearance ${clr.toFixed(2)}m < 2.0m`)
  if (Math.abs(g.y - ty) > 0.25) failures.push(`garden#${i} grounding error ${Math.abs(g.y - ty).toFixed(2)}m`)
  if (onLake(g.x, g.z)) failures.push(`garden#${i} sits on lake`)
})

// Actual terrainHeight() grade & profile error along every drivable road
const grades: string[] = []
for (const road of ROADS) {
  let maxProf = 0
  let maxTerr = 0
  let maxErr = 0
  let cross = 0
  const samples = 48
  for (let i = 1; i <= samples; i++) {
    const t0 = (i - 1) / samples
    const t1 = i / samples
    const p0 = pointAt(road, t0)
    const p1 = pointAt(road, t1)
    const run = Math.max(0.5, Math.hypot(p1.x - p0.x, p1.z - p0.z))
    const h0 = roadHeight(road, t0), h1 = roadHeight(road, t1)
    maxProf = Math.max(maxProf, Math.abs(h1 - h0) / run)
    if (road.kind !== 'runway') {
      const ty0 = terrainHeight(p0.x, p0.z)
      const ty1 = terrainHeight(p1.x, p1.z)
      maxTerr = Math.max(maxTerr, Math.abs(ty1 - ty0) / run)
      maxErr = Math.max(maxErr, Math.abs(ty1 - h1))
    }
    const dx = p1.x - p0.x, dz = p1.z - p0.z
    const span = Math.hypot(dx, dz) || 1
    const inset = Math.max(1, road.half - 3)
    const ox = (-dz / span) * inset, oz = (dx / span) * inset
    const left = nearestRoad(p1.x + ox, p1.z + oz)
    const right = nearestRoad(p1.x - ox, p1.z - oz)
    if (left.road.id === road.id && right.road.id === road.id && !onLake(p1.x + ox, p1.z + oz) && !onLake(p1.x - ox, p1.z - oz)) {
      const deck = h1
      const l = Math.max(terrainHeight(p1.x + ox, p1.z + oz), deck)
      const rgt = Math.max(terrainHeight(p1.x - ox, p1.z - oz), deck)
      cross = Math.max(cross, Math.abs(l - rgt))
    }
  }
  grades.push(`${road.id} prof=${(maxProf * 100).toFixed(1)}% terr=${(maxTerr * 100).toFixed(1)}% err=${maxErr.toFixed(2)}m over ${road.length.toFixed(0)}m`)
  if (maxProf > 0.14) failures.push(`${road.id} profile grade ${(maxProf * 100).toFixed(1)}%`)
  if (maxTerr > 0.145) failures.push(`${road.id} terrain grade ${(maxTerr * 100).toFixed(1)}%`)
  if (maxErr > 0.35 && road.kind !== 'runway') failures.push(`${road.id} height error ${maxErr.toFixed(2)}m`)
  if (cross > 0.35 && road.kind !== 'runway') failures.push(`${road.id} cross-fall ${cross.toFixed(2)}`)
}

mkdirSync('qa', { recursive: true })
writeFileSync('qa/roads.txt', [...grades, '', ...failures].join('\n'))
console.log(grades.join('\n'))
console.log(`${failures.length} clearance/crossing/grade failures; worst gap ${worst.toFixed(2)}`)
if (failures.length) {
  console.log(failures.slice(0, 40).join('\n'))
  process.exit(1)
}
