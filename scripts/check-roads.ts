import { writeFileSync, mkdirSync } from 'node:fs'
import { ISLANDS, type IslandId } from '../src/game/config'
import { buildDistrict } from '../src/game/Islands'
import { districtYaw, nearestRoad, onLake, ROADS, project, roadHeight } from '../src/game/roads'
import { terrainHeight } from '../src/game/terrainData'
import { PADS, RAMPS, registerWorld } from '../src/game/worldData'

registerWorld()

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
    const onPlaza = Object.values(ISLANDS).some((town) => Math.hypot(circle.x - town.x, circle.z - town.z) < town.r + 8)
    if (!onPlaza && hit.dist > hit.half + 1) failures.push(`${circle.name} is off the road by ${hit.dist.toFixed(2)}`)
    continue
  }
  if (gap < 2) {
    worst = Math.min(worst, gap)
    failures.push(`${circle.name} clearance ${gap.toFixed(2)} on ${hit.road.id}`)
  }
}

const grades: string[] = []
for (const road of ROADS) {
  const length = project(road, road.bx, road.bz).length
  let max = 0
  let cross = 0
  for (let i = 1; i <= 40; i++) {
    const t0 = (i - 1) / 40
    const t1 = i / 40
    const rise = Math.abs(roadHeight(road, t1) - roadHeight(road, t0))
    const run = length / 40
    max = Math.max(max, rise / run)
    const x = road.ax + (road.bx - road.ax) * t1
    const z = road.az + (road.bz - road.az) * t1
    const dx = road.bx - road.ax
    const dz = road.bz - road.az
    const span = Math.hypot(dx, dz) || 1
    const inset = Math.max(1, road.half - 3)
    const ox = -dz / span * inset
    const oz = dx / span * inset
    const left = nearestRoad(x + ox, z + oz)
    const right = nearestRoad(x - ox, z - oz)
    if (left.road.id === road.id && right.road.id === road.id && !onLake(x + ox, z + oz) && !onLake(x - ox, z - oz)) {
      const deck = roadHeight(road, t1)
      const l = Math.max(terrainHeight(x + ox, z + oz), deck)
      const rgt = Math.max(terrainHeight(x - ox, z - oz), deck)
      cross = Math.max(cross, Math.abs(l - rgt))
    }
  }
  grades.push(`${road.id} ${(max * 100).toFixed(1)}% over ${length.toFixed(0)}m`)
  if (max > 0.14) failures.push(`${road.id} grade ${(max * 100).toFixed(1)}%`)
  if (cross > 0.3) failures.push(`${road.id} cross-fall ${cross.toFixed(2)}`)
}

mkdirSync('qa', { recursive: true })
writeFileSync('qa/roads.txt', [...grades, '', ...failures].join('\n'))
console.log(grades.join('\n'))
console.log(`${failures.length} clearance or grade failures; worst gap ${worst.toFixed(2)}`)
if (failures.length) {
  console.log(failures.slice(0, 40).join('\n'))
  process.exit(1)
}
