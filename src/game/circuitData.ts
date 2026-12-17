import * as THREE from 'three'
import { CIRCUIT_ORIGIN } from './config'
import { addSurface } from './surfaces'
import { useStore } from '../store'

/** Skyline Circuit. Keep the launch straight collinear through the landing. */

const CONTROL: [number, number][] = [
  [0, -80], [0, 0], [0, 80], [0, 150], [50, 230], [160, 272], [292, 232], [345, 120],
  [292, 22], [322, -90], [252, -202], [120, -252], [-10, -242], [-80, -190], [-64, -132],
]

export const TRACK_W = 34
export const TRACK_Y = CIRCUIT_ORIGIN.y
const SPACING = 5

function build() {
  const curve = new THREE.CatmullRomCurve3(CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.5)
  curve.arcLengthDivisions = 1600
  const len = curve.getLength()
  const n = Math.round(len / SPACING)
  const raw = curve.getSpacedPoints(n).slice(0, n)
  // rotate so index 0 is the start line near (0, 0)
  let best = 0
  let bd = Infinity
  raw.forEach((p, i) => {
    const d = Math.hypot(p.x, p.z)
    if (d < bd) { bd = d; best = i }
  })
  const pts = raw.map((_, i) => {
    const p = raw[(i + best) % n]
    // Smooth the transition between the last bend and the starting grid.
    if (p.z > -80 && p.z < 0 && Math.abs(p.x) < 10) p.x *= (p.z / 80) ** 2
    return p
  })
  const tangents = pts.map((p, i) => {
    const a = pts[(i + 1) % n]
    const b = pts[(i - 1 + n) % n]
    return new THREE.Vector3(a.x - b.x, 0, a.z - b.z).normalize()
  })
  return { pts, tangents, len, n }
}

const base = build()
export const CIRCUIT_N = base.n
export const CIRCUIT_LEN = base.len
export const circuitLocal = base.pts.map((p) => ({ x: p.x, z: p.z }))
export const circuitTangents = base.tangents
export const circuitPts = base.pts.map((p) => ({ x: p.x + CIRCUIT_ORIGIN.x, z: p.z + CIRCUIT_ORIGIN.z }))

const lip = 9
export const GAP = new Set([lip, lip + 1, lip + 2])
export const JUMP_RAMP = {
  x: CIRCUIT_ORIGIN.x, z: circuitPts[lip].z - 7.5, len: 15, h: 3.6, w: TRACK_W, heading: 0,
}

// Signed crossfall: raise the outside of a bend, easing in over ~30 metres.
export const bank = circuitTangents.map((_, i, ts) => {
  const a = ts[(i + ts.length - 3) % ts.length], b = ts[(i + 3) % ts.length]
  return -0.18 * Math.tanh(2.3 * (a.z * b.x - a.x * b.z))
})

export function roadPoint(i: number, side: number, lift = 0) {
  const p = circuitPts[i], t = circuitTangents[i]
  const rise = i >= lip - 3 && i <= lip ? JUMP_RAMP.h * (i - lip + 3) / 3 : 0
  return new THREE.Vector3(p.x + t.z * side, TRACK_Y + bank[i] * side + rise + lift, p.z - t.x * side)
}

/** Locate the same pair of transverse sections used by the ribbon and rails. */
export function roadSample(x: number, z: number) {
  let nearest = 0, min = Infinity
  for (let i = 0; i < CIRCUIT_N; i++) {
    const p = circuitPts[i]
    const d = (x - p.x) ** 2 + (z - p.z) ** 2
    if (d < min) { min = d; nearest = i }
  }
  const along = (k: number) => (x - circuitPts[k].x) * circuitTangents[k].x + (z - circuitPts[k].z) * circuitTangents[k].z
  const i = along(nearest) < 0 ? (nearest + CIRCUIT_N - 1) % CIRCUIT_N : nearest
  const j = (i + 1) % CIRCUIT_N
  const t = THREE.MathUtils.clamp(along(i) / (along(i) - along(j)), 0, 1)
  const mix = THREE.MathUtils.lerp
  const nx = mix(circuitTangents[i].z, circuitTangents[j].z, t)
  const nz = -mix(circuitTangents[i].x, circuitTangents[j].x, t)
  const side = ((x - mix(circuitPts[i].x, circuitPts[j].x, t)) * nx +
    (z - mix(circuitPts[i].z, circuitPts[j].z, t)) * nz) / (nx * nx + nz * nz)
  return { i, nx, nz, side, slope: mix(bank[i], bank[j], t) }
}

function heightAt(x: number, z: number, base: number) {
  const s = roadSample(x, z)
  // The generic track uses rounded segment caps. Reject their overlap in the
  // opening (NaN fails groundAt's step-up comparison) for a square takeoff.
  if (GAP.has(s.i)) return NaN
  return base + s.side * s.slope
}

export const startIdx = 0
export const START = {
  x: circuitPts[0].x,
  z: circuitPts[0].z,
  h: Math.atan2(circuitTangents[0].x, circuitTangents[0].z),
}

/** Checkpoint indices; the finish line is index 0. */
export const CHECKPOINTS = [0.25, 0.5, 0.75].map((f) => Math.floor(f * CIRCUIT_N))

export const BOOST_PADS = [0.014, 0.16, 0.38, 0.58, 0.82].map((fraction, k) => {
  const i = Math.floor(fraction * CIRCUIT_N)
  return { ...ptAt(i), i, width: k === 0 ? 30 : 11 }
})

let registered = false
export function registerCircuit() {
  if (registered) return
  registered = true
  const on = () => useStore.getState().mode === 'circuit'
  addSurface({ kind: 'track', pts: circuitPts, skip: GAP, w: TRACK_W, y: TRACK_Y, heightAt, enabled: on })
  addSurface({ kind: 'ramp', ...JUMP_RAMP, base: TRACK_Y, enabled: on })
}

export function ptAt(i: number) {
  const k = ((i % CIRCUIT_N) + CIRCUIT_N) % CIRCUIT_N
  return { x: circuitPts[k].x, z: circuitPts[k].z, h: Math.atan2(circuitTangents[k].x, circuitTangents[k].z) }
}
