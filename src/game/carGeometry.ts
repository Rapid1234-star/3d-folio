import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Customization } from '../store'

const ink = '#242038'
const slate = '#38324e'
const rubber = '#1a1829'
const tread = '#2d2a42'
const alloy = '#cdd5e6'
const ivory = '#fff1d6'
const amber = '#ffbe45'
const tealTrim = '#23b6b8'
const pearl = '#f4f6fc'
const navy = '#1c3b5e'
const half = Math.PI / 2

/** Original Sky Courier geometric twin-wing crest framing a 4-point compass spark (100% original IP). */
function wingCrest(
  add: (shape: T.BufferGeometry, color: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void,
  sbox: (c: string, w: number, h: number, d: number, ...pose: number[]) => void,
  scale: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
) {
  const mkShape = (pts: [number, number][]) => {
    const sh = new T.Shape()
    pts.forEach(([px, py], i) => (i ? sh.lineTo(px * scale, py * scale) : sh.moveTo(px * scale, py * scale)))
    sh.closePath()
    return new T.ShapeGeometry(sh)
  }
  const cosX = Math.cos(rx), sinX = Math.sin(rx)
  const local = (lx: number, ly: number, lz: number): [number, number, number] => [
    x + lx,
    y + ly * cosX - lz * sinX,
    z + ly * sinX + lz * cosX,
  ]
  // Clean 3-plane swept origami wings (left deep navy-teal, right warm ivory-pearl)
  const blades: [number, number][][] = [
    [[0.12, 0.02], [0.56, 0.34], [0.46, 0.14], [0.12, -0.06]],
    [[0.10, -0.08], [0.48, 0.10], [0.39, -0.06], [0.10, -0.14]],
    [[0.08, -0.16], [0.34, -0.10], [0.26, -0.22], [0.06, -0.21]],
  ]
  for (const pts of blades) {
    const leftPts = pts.map(([px, py]): [number, number] => [-px, py])
    const [lx, ly, lz] = local(0, 0, 0.012)
    add(mkShape(leftPts), navy, lx, ly, lz, rx, ry, rz)
    add(mkShape(pts), pearl, lx, ly, lz, rx, ry, rz)
  }
  // Open 4-point compass spark diamond at center
  const spark = mkShape([[0, 0.24], [0.085, 0], [0, -0.24], [-0.085, 0]])
  const [sx, sy, sz] = local(0, 0.02 * scale, 0.018)
  add(spark, amber, sx, sy, sz, rx, ry, rz)
  sbox(ink, 0.06 * scale, 0.06 * scale, 0.02, ...local(0, 0.02 * scale, 0.01))
}

function shade(hex: string, factor: number) {
  return '#' + new T.Color(hex).multiplyScalar(factor).getHexString()
}

function batch(ao = false) {
  const parts: T.BufferGeometry[] = []
  function add(shape: T.BufferGeometry, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone()
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    if (!g.attributes.normal) g.computeVertexNormals()
    const pos = g.attributes.position
    const c = new T.Color(color)
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const yVal = pos.getY(i)
      const k = ao ? 0.78 + 0.24 * T.MathUtils.smoothstep(yVal, 0.28, 1.18) : 1
      colors[i * 3] = c.r * k
      colors[i * 3 + 1] = c.g * k
      colors[i * 3 + 2] = c.b * k
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(g)
    shape.dispose()
  }
  function rbox(c: string, w: number, h: number, d: number, r: number, ...pose: number[]) {
    add(new RoundedBoxGeometry(w, h, d, 1, r), c, ...pose)
  }
  function sbox(c: string, w: number, h: number, d: number, ...pose: number[]) {
    add(new T.BoxGeometry(w, h, d), c, ...pose)
  }
  function finish() {
    const merged = mergeGeometries(parts, false)
    parts.forEach((p) => p.dispose())
    if (!merged) throw new Error('carGeometry: mergeGeometries failed')
    return merged
  }
  return { add, rbox, sbox, finish }
}

// Rugged angular off-road jeep loft stations: [z, halfWidth, sillY, crownY, crownTaper, pow]
type Station = [number, number, number, number, number, number?]

function loft(stations: Station[], segments = 20, defaultPow = 0.42) {
  const vertices: number[] = []
  const indices: number[] = []
  const spow = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p
  for (const [z, w, low, high, taper, pow = defaultPow] of stations) {
    const start = vertices.length / 3
    for (let i = 0; i < segments; i++) {
      const a = (i * Math.PI * 2) / segments
      const cx = spow(Math.cos(a), pow)
      const sy = spow(Math.sin(a), pow)
      const t = (1 + sy) * 0.5
      vertices.push(w * cx * (1 - taper * t), low + t * (high - low), z)
      const p = start + i
      const q = start + ((i + 1) % segments)
      if (start) indices.push(p - segments, q - segments, p, p, q - segments, q)
    }
  }
  const end = vertices.length / 3 - segments
  for (let i = 1; i < segments - 1; i++) {
    indices.push(0, i + 1, i)
    indices.push(end, end + i, end + i + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function coachwork({ body, accent, decal }: Customization) {
  const bodyDark = shade(body, 0.76)
  const shell = batch(true)
  const headlights = batch(false)
  const brakes = batch(false)
  const { add, rbox, sbox } = shell

  // ── 1. Tough angular off-road lower tub (wide stance, tight overhangs, high ground feel) ──
  add(loft([
    [-2.04, 0.90, 0.48, 1.00, 0.05, 0.40],
    [-1.92, 1.04, 0.40, 1.12, 0.04, 0.36],
    [-1.30, 1.06, 0.39, 1.14, 0.04, 0.36],
    [-0.45, 1.04, 0.38, 1.12, 0.03, 0.36],
    [0.55, 1.04, 0.38, 1.11, 0.04, 0.36],
    [1.15, 1.05, 0.39, 1.12, 0.05, 0.38],
    [1.72, 1.00, 0.44, 1.06, 0.06, 0.40],
    [2.05, 0.88, 0.50, 0.98, 0.08, 0.46],
  ], 20, 0.38), body)

  // Armored skid chassis pan + dark inner wheel-well housings
  rbox(ink, 1.66, 0.20, 3.66, 0.06, 0, 0.38, 0)
  for (const s of [-1, 1]) {
    for (const z of [-1.29, 1.29]) {
      add(new T.CylinderGeometry(0.49, 0.49, 0.32, 12), rubber, s * 0.86, 0.46, z, 0, 0, half)
    }
  }

  // Sculpted rugged hood + power bulge + dark cowl + wipers + original twin-wing courier hood emblem
  rbox(body, 1.42, 0.085, 1.00, 0.032, 0, 1.11, 1.36, 0.06)
  rbox(ink, 0.72, 0.044, 0.62, 0.018, 0, 1.145, 1.44, 0.06)
  sbox(pearl, 0.66, 0.016, 0.04, 0, 1.168, 1.72, 0.06)
  wingCrest(add, sbox, 0.42, 0, 1.178, 1.44, -half + 0.06, 0, 0)
  sbox(ink, 1.48, 0.045, 0.16, 0, 1.12, 0.90, 0.05)
  for (const s of [-1, 1]) sbox(ink, 0.44, 0.022, 0.024, s * 0.28 - 0.1, 1.148, 0.88, 0, 0.14, 0.06)

  // ── 2. Rugged fastback jeep greenhouse ──
  const glass = loft([
    [-1.42, 0.82, 1.10, 1.18, 0.10, 0.40],
    [-1.08, 0.91, 1.10, 1.68, 0.16, 0.36],
    [-0.78, 0.93, 1.10, 1.74, 0.16, 0.34],
    [0.26, 0.93, 1.09, 1.74, 0.16, 0.34],
    [0.44, 0.91, 1.09, 1.67, 0.16, 0.36],
    [0.94, 0.84, 1.08, 1.15, 0.10, 0.42],
  ], 18, 0.38)
  const gPos = glass.attributes.position
  const gCol = new Float32Array(gPos.count * 3)
  const gLow = new T.Color('#161a34')
  const gHigh = new T.Color('#4f799e')
  const tmp = new T.Color()
  for (let i = 0; i < gPos.count; i++) {
    const t = T.MathUtils.clamp((gPos.getY(i) - 1.08) / 0.66, 0, 1)
    tmp.copy(gLow).lerp(gHigh, t ** 2.4)
    tmp.toArray(gCol, i * 3)
  }
  glass.setAttribute('color', new T.BufferAttribute(gCol, 3))

  // Compact rugged roof cap + matte side border frame (leaves center decal wide open!)
  rbox(body, 1.56, 0.11, 1.32, 0.04, 0, 1.74, -0.26)
  for (const s of [-1, 1]) {
    // Low-profile side roof rails
    sbox(ink, 0.09, 0.068, 1.24, s * 0.68, 1.815, -0.26)
    // Heavy-duty A-pillar + B-pillar + sloped fastback C-pillar / roll-cage bars
    rbox(body, 0.11, 0.82, 0.12, 0.036, s * 0.78, 1.42, 0.67, -0.68, 0, s * 0.16)
    sbox(ink, 0.09, 0.66, 0.11, s * 0.84, 1.41, -0.24, 0.03, 0, s * 0.20)
    rbox(ink, 0.12, 0.90, 0.12, 0.036, s * 0.78, 1.42, -1.24, 0.84, 0, s * 0.14)
    rbox(body, 0.10, 0.84, 0.16, 0.036, s * 0.74, 1.42, -1.04, 0.56, 0, s * 0.14)
  }
  // Front & rear slim roof crossbars + 4 iconic glowing amber rally roof pods!
  sbox(ink, 1.42, 0.056, 0.12, 0, 1.835, 0.30)
  sbox(ink, 1.42, 0.056, 0.10, 0, 1.835, -0.82)
  for (const x of [-0.42, -0.14, 0.14, 0.42]) {
    sbox(ink, 0.16, 0.092, 0.12, x, 1.848, 0.36)
    headlights.sbox(amber, 0.12, 0.056, 0.036, x, 1.848, 0.422)
  }
  // Sleek rear roll-bar cargo deck + subtle next-gen pearl/obsidian/cyan aero styling (original IP)
  sbox(ink, 1.34, 0.085, 0.58, 0, 1.138, -1.56)
  for (const s of [-1, 1]) {
    sbox(pearl, 0.34, 0.04, 0.42, s * 0.54, 1.186, -1.58)
    sbox(tealTrim, 0.05, 0.036, 0.38, s * 0.36, 1.188, -1.58)
    // Minimal angled vent louvers (no trademark symbols)
    for (let v = 0; v < 3; v++) sbox(slate, 0.22, 0.02, 0.045, s * 0.54, 1.21, -1.46 - v * 0.11, 0, s * 0.22, 0)
  }
  sbox(ink, 0.62, 0.045, 0.26, 0, 1.19, -1.58)
  sbox(tealTrim, 0.46, 0.022, 0.04, 0, 1.215, -1.70)
  // Low-profile rear aero lip spoiler
  rbox(ink, 1.42, 0.06, 0.22, 0.02, 0, 1.82, -0.94, 0.12)
  for (const s of [-1, 1]) sbox(tealTrim, 0.08, 0.026, 0.24, s * 0.64, 1.83, -0.94, 0.12)

  // ── 3. Bold angular fender flares, rock sliders, mirrors & side details ──
  for (const s of [-1, 1]) {
    // Chunky armored fender flares (flat-topped off-road trapezoid vibe!)
    for (const z of [-1.29, 1.29]) {
      sbox(ink, 0.20, 0.12, 0.74, s * 1.11, 0.99, z)
      sbox(ink, 0.20, 0.44, 0.14, s * 1.11, 0.79, z + 0.43, -0.38)
      sbox(ink, 0.20, 0.44, 0.14, s * 1.11, 0.79, z - 0.43, 0.38)
      sbox(accent, 0.05, 0.045, 0.64, s * 1.205, 1.01, z)
      // Mudflaps
      sbox(ink, 0.28, 0.24, 0.038, s * 1.05, 0.30, z - 0.58)
    }
    // Rock slider step + side crease + door seams + flush handles
    rbox(ink, 0.17, 0.12, 1.56, 0.036, s * 1.04, 0.40, 0)
    sbox(accent, 0.08, 0.052, 1.48, s * 1.09, 0.41, 0)
    sbox(bodyDark, 0.06, 0.055, 1.94, s * 1.04, 0.90, -0.05)
    sbox(ink, 0.02, 0.62, 0.022, s * 1.05, 0.74, 0.56)
    sbox(ink, 0.02, 0.62, 0.022, s * 1.05, 0.74, -0.32)
    rbox(ink, 0.056, 0.056, 0.20, 0.018, s * 1.06, 0.96, -0.14)
    // Chunky square side wing mirrors
    sbox(ink, 0.18, 0.066, 0.066, s * 0.98, 1.21, 0.54)
    rbox(ink, 0.22, 0.16, 0.17, 0.042, s * 1.12, 1.27, 0.52)
    sbox(body, 0.19, 0.05, 0.15, s * 1.12, 1.32, 0.53)
  }

  // ── 4. Front fascia (+Z): wide horizontal amber LED bar, steel skid plate, tow hooks ──
  rbox(ink, 1.92, 0.24, 0.30, 0.06, 0, 0.52, 1.98)
  sbox(alloy, 1.16, 0.065, 0.34, 0, 0.38, 2.02, -0.48)
  for (const s of [-1, 1]) sbox(accent, 0.075, 0.075, 0.14, s * 0.66, 0.50, 2.13)
  // Recessed armored grille with bold horizontal LED bar (signature rugged jeep look!)
  rbox(ink, 1.48, 0.30, 0.14, 0.04, 0, 0.80, 2.01)
  headlights.rbox('#ffd65e', 1.36, 0.105, 0.055, 0.02, 0, 0.80, 2.09)
  for (const s of [-1, 1]) {
    headlights.sbox('#fff2c4', 0.26, 0.068, 0.042, s * 0.52, 0.80, 2.11)
    sbox(slate, 0.12, 0.22, 0.04, s * 0.28, 0.68, 2.085)
  }
  sbox(slate, 0.90, 0.032, 0.034, 0, 0.69, 2.085)

  // ── 5. Rear fascia (-Z): 2 WIDE glowing horizontal LED taillight bars (feed the 2 turbo beams!) ──
  rbox(ink, 1.92, 0.28, 0.30, 0.06, 0, 0.50, -1.96)
  sbox(slate, 1.06, 0.14, 0.12, 0, 0.40, -2.07)
  for (const x of [-0.34, -0.11, 0.11, 0.34]) sbox(ink, 0.036, 0.13, 0.095, x, 0.40, -2.12)

  // Two bold horizontal taillight housings aligned exactly to BoostTrails [±0.76, 0.90, -2.08]
  for (const s of [-1, 1]) {
    rbox(ink, 0.48, 0.20, 0.12, 0.04, s * 0.76, 0.90, -2.02)
    brakes.rbox('#ff3442', 0.40, 0.11, 0.045, 0.02, s * 0.76, 0.90, -2.082)
    brakes.sbox('#ff8794', 0.28, 0.04, 0.03, s * 0.76, 0.90, -2.10)
    // Compact twin exhaust tips tucked beneath bumper
    add(new T.CylinderGeometry(0.095, 0.105, 0.24, 12), alloy, s * 0.64, 0.44, -2.06, half)
    add(new T.CylinderGeometry(0.072, 0.072, 0.04, 10), ink, s * 0.64, 0.44, -2.17, half)
  }

  // Clean recessed center ivory license plate (zero overlap with lights or bumper!)
  sbox(ink, 0.56, 0.21, 0.045, 0, 0.80, -2.05)
  sbox(ivory, 0.50, 0.16, 0.028, 0, 0.80, -2.072)
  for (let i = -1; i <= 1; i++) sbox(ink, 0.056, 0.082, 0.014, i * 0.11, 0.80, -2.086, 0, 0, -0.22)
  // Original Sky Courier pearl/teal tailgate trim + small twin-wing crest badge above plate
  for (const s of [-1, 1]) {
    sbox(pearl, 0.34, 0.045, 0.032, s * 0.36, 0.63, -2.072)
    sbox(tealTrim, 0.22, 0.026, 0.024, s * 0.36, 0.60, -2.076)
  }
  wingCrest(add, sbox, 0.28, 0, 1.00, -2.072, 0, Math.PI, 0)

  // ── 6. Decals (open roof center + hood panel!) ──
  if (decal === 'stripe') {
    for (const x of [-0.14, 0.14]) {
      sbox(accent, 0.19, 0.014, 1.00, x, 1.80, -0.26)
      sbox(accent, 0.17, 0.016, 0.54, x, 1.158, 1.44, 0.06)
    }
  } else if (decal === 'star') {
    const star = new T.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      const r = i % 2 ? 0.21 : 0.46
      const x = r * Math.sin(a), y = r * Math.cos(a)
      if (!i) star.moveTo(x, y); else star.lineTo(x, y)
    }
    add(new T.ShapeGeometry(star), accent, 0, 1.802, -0.26, -half)
  } else if (decal === 'dots') {
    for (const z of [-0.58, -0.26, 0.06]) add(new T.CylinderGeometry(0.145, 0.145, 0.014, 12), accent, 0, 1.80, z)
  }

  return { shell: shell.finish(), glass, headlights: headlights.finish(), brakes: brakes.finish() }
}

export function wheelGeometry(style: Customization['wheels'], accent: string) {
  const { add, sbox, finish } = batch(false)
  const chunky = style === 'chunky'
  const w = chunky ? 0.46 : 0.40
  add(new T.CylinderGeometry(0.425, 0.425, w, 18), rubber, 0, 0, 0, 0, 0, half)
  for (const s of [-1, 1]) add(new T.TorusGeometry(0.372, 0.088, 6, 18), rubber, s * (w / 2 - 0.06), 0, 0, 0, half)
  const lugs = chunky ? 16 : 12
  const lugH = chunky ? 0.072 : 0.036
  for (let i = 0; i < lugs; i++) {
    const a = (Math.PI * 2 * i) / lugs
    sbox(tread, w * 0.96, lugH, chunky ? 0.105 : 0.072, 0, 0.428 * Math.cos(a), 0.428 * Math.sin(a), a)
  }
  const edge = w / 2 + 0.01
  add(new T.CylinderGeometry(0.25, 0.25, w * 0.72, 14), ink, 0.02, 0, 0, 0, 0, half)
  add(new T.TorusGeometry(0.255, 0.032, 5, 14), alloy, edge, 0, 0, 0, half)
  if (chunky) {
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8
      add(new T.CylinderGeometry(0.019, 0.019, 0.024, 5), accent, edge + 0.024, 0.255 * Math.cos(a), 0.255 * Math.sin(a), 0, 0, half)
    }
  }
  const count = style === 'spoked' ? 9 : 5
  const spokeW = style === 'spoked' ? 0.042 : chunky ? 0.112 : 0.095
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count
    sbox(ivory, 0.052, 0.195, spokeW, edge + 0.008, 0.145 * Math.cos(a), 0.145 * Math.sin(a), a)
  }
  add(new T.CylinderGeometry(0.105, 0.11, 0.088, 10), ink, edge + 0.006, 0, 0, 0, 0, half)
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 * i) / 5
    add(new T.CylinderGeometry(0.015, 0.015, 0.024, 5), alloy, edge + 0.048, 0.075 * Math.cos(a), 0.075 * Math.sin(a), 0, 0, half)
  }
  add(new T.CylinderGeometry(0.062, 0.062, 0.034, 8), accent, edge + 0.044, 0, 0, 0, 0, half)
  return finish()
}
