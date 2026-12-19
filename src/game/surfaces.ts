import { STEP_UP } from './config'

/** Driveable surfaces + static circle colliders with a 16m spatial hash grid. */

export interface Disc { kind: 'disc'; x: number; z: number; r: number; y: number; enabled?: () => boolean }
export interface Bridge { kind: 'bridge'; ax: number; az: number; bx: number; bz: number; ay: number; by: number; w: number; enabled?: () => boolean }
export interface Ramp { kind: 'ramp'; x: number; z: number; h: number; len: number; w: number; base: number; heading: number; enabled?: () => boolean }
export interface Track { kind: 'track'; pts: { x: number; z: number }[]; skip: Set<number>; w: number; y: number; heightAt?: (x: number, z: number, base: number) => number; enabled?: () => boolean }
export interface TerrainSurface { kind: 'terrain'; heightAt: (x: number, z: number) => number | null; enabled?: () => boolean }
export type Surface = Disc | Bridge | Ramp | Track | TerrainSurface
export interface Collider { x: number; z: number; r: number; enabled?: () => boolean }

export const surfaces: Surface[] = []
export const colliders: Collider[] = []

const CELL = 16
const grid = new Map<number, Collider[]>()
let gridDirty = true
const cellKey = (cx: number, cz: number) => (cx + 2048) * 4096 + (cz + 2048)

function rebuildGrid() {
  grid.clear()
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]
    const minX = Math.floor((c.x - c.r) / CELL)
    const maxX = Math.floor((c.x + c.r) / CELL)
    const minZ = Math.floor((c.z - c.r) / CELL)
    const maxZ = Math.floor((c.z + c.r) / CELL)
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const k = cellKey(cx, cz)
        let bucket = grid.get(k)
        if (!bucket) { bucket = []; grid.set(k, bucket) }
        bucket.push(c)
      }
    }
  }
  gridDirty = false
}

const queryResult: Collider[] = []
const querySeen = new Set<Collider>()

/** Return colliders near (x, z) within radius using the 16m spatial grid (zero-leak reusable list). */
export function queryColliders(x: number, z: number, radius: number): readonly Collider[] {
  if (gridDirty) rebuildGrid()
  queryResult.length = 0
  querySeen.clear()
  const minX = Math.floor((x - radius) / CELL)
  const maxX = Math.floor((x + radius) / CELL)
  const minZ = Math.floor((z - radius) / CELL)
  const maxZ = Math.floor((z + radius) / CELL)
  for (let cx = minX; cx <= maxX; cx++) {
    for (let cz = minZ; cz <= maxZ; cz++) {
      const bucket = grid.get(cellKey(cx, cz))
      if (!bucket) continue
      for (let i = 0; i < bucket.length; i++) {
        const c = bucket[i]
        if (!querySeen.has(c)) {
          querySeen.add(c)
          queryResult.push(c)
        }
      }
    }
  }
  return queryResult
}

export function addSurface<T extends Surface>(s: T): T {
  surfaces.push(s)
  return s
}

export function removeSurface(s: Surface) {
  const i = surfaces.indexOf(s)
  if (i >= 0) surfaces.splice(i, 1)
}

export function addCollider(x: number, z: number, r: number, enabled?: () => boolean) {
  const c: Collider = { x, z, r, enabled }
  colliders.push(c)
  gridDirty = true
  return c
}

export function removeCollider(c: Collider) {
  const i = colliders.indexOf(c)
  if (i >= 0) {
    colliders.splice(i, 1)
    gridDirty = true
  }
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  const l2 = dx * dx + dz * dz || 1
  let t = ((px - ax) * dx + (pz - az) * dz) / l2
  t = Math.max(0, Math.min(1, t))
  const cx = ax + dx * t
  const cz = az + dz * t
  return { d: Math.hypot(px - cx, pz - cz), t }
}

function height(s: Surface, x: number, z: number): number | null {
  if (s.enabled && !s.enabled()) return null
  switch (s.kind) {
    case 'terrain': return s.heightAt(x, z)
    case 'disc':
      return Math.hypot(x - s.x, z - s.z) <= s.r ? s.y : null
    case 'bridge': {
      const { d, t } = segDist(x, z, s.ax, s.az, s.bx, s.bz)
      return d <= s.w / 2 ? s.ay + (s.by - s.ay) * t : null
    }
    case 'ramp': {
      const dx = x - s.x
      const dz = z - s.z
      const c = Math.cos(s.heading)
      const sn = Math.sin(s.heading)
      const u = dx * sn + dz * c + s.len / 2
      const v = dx * c - dz * sn
      if (u < 0 || u > s.len || Math.abs(v) > s.w / 2) return null
      return s.base + (s.h * u) / s.len
    }
    case 'track': {
      const n = s.pts.length
      for (let i = 0; i < n; i++) {
        if (s.skip.has(i)) continue
        const a = s.pts[i]
        const b = s.pts[(i + 1) % n]
        if (Math.abs(x - a.x) > 40 && Math.abs(x - b.x) > 40) continue
        if (segDist(x, z, a.x, a.z, b.x, b.z).d <= s.w / 2) return s.heightAt?.(x, z, s.y) ?? s.y
      }
      return null
    }
  }
}

/** Highest surface the car can stand on given its current height. */
export function groundAt(x: number, z: number, y: number): number | null {
  let best: number | null = null
  const limit = y + STEP_UP
  for (let i = 0; i < surfaces.length; i++) {
    const h = height(surfaces[i], x, z)
    if (h !== null && h <= limit && (best === null || h > best)) best = h
  }
  return best
}

export function bridgeBetween(
  a: { x: number; z: number; y: number; r: number },
  b: { x: number; z: number; y: number; r: number },
  w: number,
  enabled?: () => boolean,
): Bridge {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const L = Math.hypot(dx, dz)
  const nx = dx / L
  const nz = dz / L
  const inset = 4
  return {
    kind: 'bridge',
    ax: a.x + nx * (a.r - inset),
    az: a.z + nz * (a.r - inset),
    bx: b.x - nx * (b.r - inset),
    bz: b.z - nz * (b.r - inset),
    ay: a.y,
    by: b.y,
    w,
    enabled,
  }
}
