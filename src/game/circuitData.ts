import * as THREE from 'three'
import { CIRCUIT_ORIGIN } from './config'
import { addSurface } from './surfaces'
import { useStore } from '../store'

/** "Skyline Loop": an original closed-circuit layout floating far from the archipelago. */

const CONTROL: [number, number][] = [
  [0, -80], [0, 0], [0, 80], [0, 150], [50, 230], [160, 272], [292, 232], [345, 120],
  [292, 22], [322, -90], [252, -202], [120, -252], [-10, -212], [-100, -150],
]

export const TRACK_W = 22
export const TRACK_Y = 0
const SPACING = 7

function build() {
  const curve = new THREE.CatmullRomCurve3(CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.5)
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
  const pts = raw.map((_, i) => raw[(i + best) % n])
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

const gapSet = new Set<number>()
circuitLocal.forEach((p, i) => {
  if (Math.abs(p.x) < 6 && p.z >= 41 && p.z <= 54) gapSet.add(i)
})
export const GAP = gapSet

export const startIdx = 0
export const START = {
  x: circuitPts[0].x,
  z: circuitPts[0].z,
  h: Math.atan2(circuitTangents[0].x, circuitTangents[0].z),
}

/** Checkpoint indices; the finish line is index 0. */
export const CHECKPOINTS = [0.25, 0.5, 0.75].map((f) => Math.floor(f * CIRCUIT_N))

export interface BoostPad { x: number; z: number; h: number; r: number }
export const BOOST_PADS: BoostPad[] = [
  { idx: 0.014 }, { idx: 0.16 }, { idx: 0.38 }, { idx: 0.58 }, { idx: 0.82 },
].map(({ idx }) => {
  const i = Math.floor(idx * CIRCUIT_N)
  const t = circuitTangents[i]
  return { x: circuitPts[i].x, z: circuitPts[i].z, h: Math.atan2(t.x, t.z), r: 5.5 }
})

export const JUMP_RAMP = { x: CIRCUIT_ORIGIN.x + 0, z: CIRCUIT_ORIGIN.z + 34, len: 12, h: 3.6, w: 12, heading: 0 }

let registered = false
export function registerCircuit() {
  if (registered) return
  registered = true
  const on = () => useStore.getState().mode === 'circuit'
  addSurface({ kind: 'track', pts: circuitPts, skip: gapSet, w: TRACK_W, y: TRACK_Y, enabled: on })
  addSurface({ kind: 'ramp', x: JUMP_RAMP.x, z: JUMP_RAMP.z, len: JUMP_RAMP.len, h: JUMP_RAMP.h, w: JUMP_RAMP.w, base: 0, heading: JUMP_RAMP.heading, enabled: on })
}

export function ptAt(i: number) {
  const k = ((i % CIRCUIT_N) + CIRCUIT_N) % CIRCUIT_N
  return { x: circuitPts[k].x, z: circuitPts[k].z, h: Math.atan2(circuitTangents[k].x, circuitTangents[k].z) }
}
