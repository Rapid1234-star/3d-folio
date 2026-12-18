import { ALL_ISLANDS } from './config'
import { corridor, onLake, ROADS, type Road } from './roads'

export const LAKE = { x: 188, z: 209, y: -3.65 }
export const EDGE = 400
export const CELLS = 320
const step = 2 * EDGE / CELLS
const stride = CELLS + 1

export function smooth(a: number, b: number, x: number) {
  const f = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return f * f * (3 - 2 * f)
}

function elevation(x: number, z: number) {
  // Blend a level foundation around each district into the surrounding meadows.
  let total = 0, weights = 0, clearance = Infinity
  for (const town of ALL_ISLANDS) {
    const dx = x - town.x, dz = z - town.z
    const d = Math.sqrt(dx * dx + dz * dz) - town.r - 4
    if (d <= 0) return town.y
    clearance = Math.min(clearance, d)
    const weight = 1 / (d * d)
    total += town.y * weight
    weights += weight
  }
  const hills = 3.3 * Math.sin(x * .043 + z * .017) * Math.cos(z * .052)
    + 1.7 * Math.sin(z * .078 - x * .033) + .65 * Math.cos(x * .113 + z * .068)
  const radius = Math.hypot(x, z)
  const ridge = smooth(263, 405, radius) * (61 + 24 * Math.sin(x * .049 + z * .023) + 14 * Math.cos(z * .08 - x * .016))
  const meadow = total / weights + (hills + ridge) * smooth(0, 48, clearance)
  const lakeDist = Math.hypot((x - LAKE.x) * .83, z - LAKE.z)
    + 4 * Math.sin(x * .07 + z * .055) + 3 * Math.cos(z * .13)
  const basin = LAKE.y + (lakeDist - 51) * .16
  return meadow + (basin - meadow) * (1 - smooth(54, 94, lakeDist)) * smooth(0, 16, clearance)
}

export function meadowHeight(x: number, z: number) {
  return elevation(x, z)
}

function fitRoad(road: Road) {
  const steps = 48
  const length = Math.hypot(road.bx - road.ax, road.bz - road.az) || 1
  const rise = 0.125 * length / steps
  const h = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const x = road.ax + (road.bx - road.ax) * t
    const z = road.az + (road.bz - road.az) * t
    const meadow = elevation(x, z)
    return onLake(x, z) ? Math.max(meadow, LAKE.y + 1.5) : meadow
  })
  h[0] = road.ay
  h[steps] = road.by
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 1; i < steps; i++) h[i] = Math.min(h[i - 1] + rise, Math.max(h[i - 1] - rise, h[i]))
    for (let i = steps - 1; i > 0; i--) h[i] = Math.min(h[i + 1] + rise, Math.max(h[i + 1] - rise, h[i]))
  }
  road.profile = h
}

for (const road of ROADS) fitRoad(road)

function driveHeight(x: number, z: number) {
  const raw = elevation(x, z)
  const road = corridor(x, z)
  if (!road || (onLake(x, z) && road.blend > 0)) return raw
  return raw + (road.height - raw) * (1 - road.blend)
}

// Shared diagonal and vertices keep the tires, shoreline and scenery on the rendered triangles.
const heights = new Float32Array(stride * stride)
for (let j = 0; j <= CELLS; j++) {
  for (let i = 0; i <= CELLS; i++) heights[j * stride + i] = driveHeight(i * step - EDGE, j * step - EDGE)
}

export function terrainHeight(x: number, z: number) {
  const u = Math.min(CELLS, Math.max(0, (x + EDGE) / step))
  const v = Math.min(CELLS, Math.max(0, (z + EDGE) / step))
  const i = Math.min(Math.floor(u), CELLS - 1), j = Math.min(Math.floor(v), CELLS - 1)
  const k = j * stride + i
  const a = heights[k], b = heights[k + 1], c = heights[k + stride], d = heights[k + stride + 1]
  const du = u - i, dv = v - j
  return du + dv <= 1 ? a + (b - a) * du + (c - a) * dv
    : d + (c - d) * (1 - du) + (b - d) * (1 - dv)
}
