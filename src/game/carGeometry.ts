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
const ember = '#ff6b2b'
const brushedGold = '#e6b852'
const goldBright = '#ffd978'
const tealTrim = '#23d2d4'
const pearl = '#f4f6fc'
const half = Math.PI / 2

function shade(hex: string, factor: number) {
  return '#' + new T.Color(hex).multiplyScalar(factor).getHexString()
}

function mkShapeGeo(pts: [number, number][], scale = 1) {
  const sh = new T.Shape()
  pts.forEach(([px, py], i) => (i ? sh.lineTo(px * scale, py * scale) : sh.moveTo(px * scale, py * scale)))
  sh.closePath()
  return new T.ShapeGeometry(sh)
}

/** Original Sky Courier geometric twin-wing compass-spark crest with ember-orange flame tip. */
function wingCrest(
  add: (shape: T.BufferGeometry, color: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void,
  scale: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
) {
  const cosX = Math.cos(rx), sinX = Math.sin(rx)
  const cosY = Math.cos(ry), sinY = Math.sin(ry)
  const local = (lx: number, ly: number, lz: number): [number, number, number] => {
    // Rotate X then Y
    const y1 = ly * cosX - lz * sinX
    const z1 = ly * sinX + lz * cosX
    return [x + lx * cosY + z1 * sinY, y + y1, z - lx * sinY + z1 * cosY]
  }
  const blades: [number, number][][] = [
    [[0.12, 0.04], [0.60, 0.36], [0.48, 0.14], [0.12, -0.04]],
    [[0.10, -0.06], [0.50, 0.11], [0.40, -0.06], [0.10, -0.14]],
    [[0.07, -0.15], [0.34, -0.10], [0.25, -0.22], [0.06, -0.21]],
  ]
  for (const pts of blades) {
    const leftPts = pts.map(([px, py]): [number, number] => [-px, py])
    add(mkShapeGeo(leftPts, scale), tealTrim, ...local(0, 0, 0.010), rx, ry, rz)
    add(mkShapeGeo(pts, scale), pearl, ...local(0, 0, 0.010), rx, ry, rz)
  }
  // Thin gold outer wing outline backing
  const backing = mkShapeGeo([[-0.63, 0.39], [-0.14, 0.11], [0, 0.28], [0.14, 0.11], [0.63, 0.39], [0.34, -0.24], [0, -0.28], [-0.34, -0.24]], scale)
  add(backing, brushedGold, ...local(0, 0, 0.004), rx, ry, rz)
  // Center 4-point compass spark diamond + ember flame crown
  add(mkShapeGeo([[0, 0.27], [0.10, 0], [0, -0.22], [-0.10, 0]], scale), goldBright, ...local(0, 0.02 * scale, 0.016), rx, ry, rz)
  add(mkShapeGeo([[0, 0.36], [0.075, 0.12], [0, 0.02], [-0.075, 0.12]], scale), ember, ...local(0, 0.06 * scale, 0.021), rx, ry, rz)
}

/** Original brushed-gold crossed blades with a small ember flame chevron for both 2-door panels. */
function doorCrossedBlades(
  sbox: (c: string, w: number, h: number, d: number, ...pose: number[]) => void,
  add: (shape: T.BufferGeometry, color: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void,
  side: -1 | 1,
) {
  const x = side * 1.052
  const y = 0.72
  const z = 0.12
  for (const dir of [-1, 1]) {
    const rx = dir * 0.78
    // Blade body
    sbox(brushedGold, 0.016, 0.056, 0.56, x, y, z, rx, 0, 0)
    // Brighter edge highlight along blade spine
    sbox(goldBright, 0.018, 0.018, 0.48, x + side * 0.002, y, z, rx, 0, 0)
    // Crossguard + handle grip angled along the same axis
    const sinR = Math.sin(rx), cosR = Math.cos(rx)
    const hz = z - cosR * 0.20
    const hy = y + sinR * 0.20
    sbox(ink, 0.022, 0.13, 0.032, x, hy, hz, rx, 0, 0)
    sbox(brushedGold, 0.020, 0.038, 0.14, x, y + sinR * 0.28, z - cosR * 0.28, rx, 0, 0)
  }
  // Small ember flame chevron at blade intersection
  const chevron = mkShapeGeo([[0, 0.11], [0.065, -0.02], [0.025, -0.02], [0, -0.075], [-0.025, -0.02], [-0.065, -0.02]], 1)
  add(chevron, ember, x + side * 0.013, y + 0.005, z, 0, side > 0 ? half : -half, 0)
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
      const k = ao ? 0.80 + 0.22 * T.MathUtils.smoothstep(yVal, 0.28, 1.24) : 1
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

type Station = [number, number, number, number, number, number?]

function loft(stations: Station[], segments = 20, defaultPow = 0.40) {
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
  const bodyDark = shade(body, 0.78)
  const shell = batch(true)
  const headlights = batch(false)
  const brakes = batch(false)
  const { add, rbox, sbox } = shell

  // ── 1. Compact 2-door rugged 4x4 lower tub (wide stance, tight overhangs) ──
  add(loft([
    [-2.04, 0.90, 0.48, 1.00, 0.05, 0.40],
    [-1.92, 1.03, 0.41, 1.12, 0.04, 0.36],
    [-1.30, 1.05, 0.40, 1.14, 0.04, 0.36],
    [-0.45, 1.04, 0.39, 1.12, 0.03, 0.36],
    [0.55, 1.04, 0.39, 1.11, 0.04, 0.36],
    [1.15, 1.04, 0.40, 1.12, 0.05, 0.38],
    [1.72, 1.00, 0.44, 1.07, 0.06, 0.40],
    [2.05, 0.88, 0.50, 0.98, 0.08, 0.46],
  ], 20, 0.38), body)

  // Armored skid chassis pan + dark inner wheel-well housings (prevents any see-through clipping)
  rbox(ink, 1.66, 0.20, 3.66, 0.06, 0, 0.39, 0)
  for (const s of [-1, 1]) {
    for (const z of [-1.29, 1.29]) {
      add(new T.CylinderGeometry(0.49, 0.49, 0.34, 12), rubber, s * 0.86, 0.46, z, 0, 0, half)
    }
  }

  // Sculpted hood + clean louver vents + dark cowl + wipers + original twin-wing compass-spark crest
  rbox(body, 1.44, 0.09, 1.04, 0.036, 0, 1.11, 1.38, 0.06)
  rbox(bodyDark, 0.78, 0.036, 0.70, 0.016, 0, 1.142, 1.44, 0.06)
  for (const s of [-1, 1]) {
    sbox(ink, 0.14, 0.018, 0.045, s * 0.48, 1.148, 1.04, 0.06)
    // Hood latches
    sbox(ink, 0.055, 0.055, 0.09, s * 0.82, 1.02, 1.82)
  }
  wingCrest(add, 0.44, 0, 1.168, 1.46, -half + 0.06, 0, 0)
  sbox(ink, 1.50, 0.042, 0.16, 0, 1.12, 0.89, 0.05)
  for (const s of [-1, 1]) sbox(ink, 0.44, 0.022, 0.022, s * 0.28 - 0.1, 1.146, 0.87, 0, 0.14, 0.06)

  // ── 2. Clean 2-door greenhouse + BARE painted roof (no pods, rails, crossbars, lip, or roof decals!) ──
  const glass = loft([
    [-1.42, 0.81, 1.10, 1.18, 0.10, 0.40],
    [-1.08, 0.90, 1.10, 1.67, 0.16, 0.36],
    [-0.78, 0.92, 1.10, 1.72, 0.16, 0.34],
    [0.24, 0.92, 1.09, 1.72, 0.16, 0.34],
    [0.42, 0.90, 1.09, 1.66, 0.16, 0.36],
    [0.92, 0.83, 1.08, 1.15, 0.10, 0.42],
  ], 18, 0.38)
  const gPos = glass.attributes.position
  const gCol = new Float32Array(gPos.count * 3)
  const gLow = new T.Color('#161a34')
  const gHigh = new T.Color('#4f799e')
  const tmp = new T.Color()
  for (let i = 0; i < gPos.count; i++) {
    const t = T.MathUtils.clamp((gPos.getY(i) - 1.08) / 0.64, 0, 1)
    tmp.copy(gLow).lerp(gHigh, t ** 2.3)
    tmp.toArray(gCol, i * 3)
  }
  glass.setAttribute('color', new T.BufferAttribute(gCol, 3))

  // Smooth bare painted roof panel (strictly clean — no rails, pods, crossbars, or decals!)
  rbox(body, 1.56, 0.11, 1.32, 0.048, 0, 1.73, -0.26)
  for (const s of [-1, 1]) {
    // Structural A-pillar, B-pillar & fastback sport-bar cage tubes
    rbox(body, 0.11, 0.80, 0.12, 0.036, s * 0.78, 1.41, 0.66, -0.68, 0, s * 0.16)
    sbox(ink, 0.085, 0.65, 0.10, s * 0.84, 1.40, -0.26, 0.03, 0, s * 0.20)
    rbox(ink, 0.10, 0.88, 0.10, 0.038, s * 0.77, 1.41, -1.24, 0.84, 0, s * 0.14)
    rbox(body, 0.095, 0.82, 0.14, 0.036, s * 0.73, 1.41, -1.04, 0.56, 0, s * 0.14)
  }

  // Rear cargo deck + obsidian/pearl/cyan louvered aero tailgate insert (ZERO PlayStation glyphs)
  sbox(ink, 1.34, 0.08, 0.56, 0, 1.135, -1.56)
  for (const s of [-1, 1]) {
    sbox(pearl, 0.34, 0.038, 0.40, s * 0.54, 1.18, -1.58)
    sbox(tealTrim, 0.044, 0.034, 0.36, s * 0.36, 1.182, -1.58)
    for (let v = 0; v < 3; v++) {
      sbox(slate, 0.22, 0.02, 0.042, s * 0.54, 1.204, -1.46 - v * 0.11, 0, s * 0.22, 0)
    }
  }
  sbox(ink, 0.62, 0.042, 0.24, 0, 1.184, -1.58)
  sbox(tealTrim, 0.48, 0.02, 0.038, 0, 1.208, -1.69)

  // ── 3. Armored trapezoidal fender flares, rock sliders, mirrors & crossed door blades ──
  for (const s of [-1, 1]) {
    for (const z of [-1.29, 1.29]) {
      sbox(ink, 0.20, 0.115, 0.74, s * 1.11, 0.99, z)
      sbox(ink, 0.20, 0.44, 0.14, s * 1.11, 0.79, z + 0.43, -0.38)
      sbox(ink, 0.20, 0.44, 0.14, s * 1.11, 0.79, z - 0.43, 0.38)
      sbox(accent, 0.048, 0.044, 0.64, s * 1.205, 1.01, z)
      sbox(ink, 0.26, 0.22, 0.036, s * 1.05, 0.30, z - 0.58)
    }
    // Rock slider step + door seams + flush handle (clear of crossed blades at z=0.12)
    rbox(ink, 0.16, 0.11, 1.54, 0.036, s * 1.04, 0.41, 0)
    sbox(accent, 0.075, 0.048, 1.46, s * 1.09, 0.42, 0)
    sbox(ink, 0.018, 0.60, 0.022, s * 1.048, 0.73, 0.56)
    sbox(ink, 0.018, 0.60, 0.022, s * 1.048, 0.73, -0.34)
    rbox(ink, 0.052, 0.052, 0.18, 0.016, s * 1.06, 0.97, -0.18)
    // Original brushed-gold crossed door blades with small ember flame chevron
    doorCrossedBlades(sbox, add, s as -1 | 1)
    // Rugged square side mirrors
    sbox(ink, 0.18, 0.062, 0.062, s * 0.98, 1.20, 0.54)
    rbox(ink, 0.21, 0.16, 0.16, 0.04, s * 1.12, 1.26, 0.52)
    sbox(body, 0.18, 0.046, 0.14, s * 1.12, 1.31, 0.53)
  }

  // ── 4. Front fascia (+Z): original 3-bar/hex grille, round LED headlamps, amber fog pods ──
  rbox(ink, 1.92, 0.24, 0.30, 0.06, 0, 0.52, 1.98)
  sbox(alloy, 1.12, 0.065, 0.34, 0, 0.38, 2.02, -0.48)
  // Winch fairlead slot
  rbox(slate, 0.46, 0.11, 0.08, 0.025, 0, 0.52, 2.12)
  sbox(alloy, 0.30, 0.04, 0.04, 0, 0.52, 2.155)
  for (const s of [-1, 1]) {
    // Tow hooks (custom.accent)
    sbox(accent, 0.075, 0.075, 0.14, s * 0.68, 0.50, 2.13)
    // Bumper-mounted round amber fog pods (Option C signature!)
    add(new T.CylinderGeometry(0.082, 0.095, 0.12, 12), ink, s * 0.40, 0.64, 2.09, half)
    headlights.add(new T.CylinderGeometry(0.062, 0.062, 0.045, 12), amber, s * 0.40, 0.64, 2.14, half)
  }
  // Recessed dark grille housing with 3 original horizontal bars + hex center badge
  rbox(ink, 1.50, 0.34, 0.14, 0.04, 0, 0.82, 2.00)
  for (const yBar of [0.73, 0.82, 0.91]) {
    rbox(slate, 0.86, 0.042, 0.055, 0.014, 0, yBar, 2.065)
  }
  // Subtle hex frame behind the center bar
  add(new T.CylinderGeometry(0.11, 0.11, 0.036, 6), alloy, 0, 0.82, 2.075, half)
  add(new T.CylinderGeometry(0.075, 0.075, 0.042, 6), ink, 0, 0.82, 2.08, half)
  // Twin round LED headlamps (distinctive classic 4x4 eyes)
  for (const s of [-1, 1]) {
    add(new T.CylinderGeometry(0.165, 0.175, 0.10, 16), ink, s * 0.56, 0.83, 2.04, half)
    add(new T.TorusGeometry(0.145, 0.018, 6, 16), alloy, s * 0.56, 0.83, 2.095)
    headlights.add(new T.CylinderGeometry(0.132, 0.132, 0.036, 16), '#fff3cf', s * 0.56, 0.83, 2.088, half)
    // Small amber corner turn pod below headlamp
    headlights.add(new T.CylinderGeometry(0.036, 0.036, 0.032, 10), amber, s * 0.56, 0.65, 2.085, half)
  }

  // ── 5. Rear fascia (-Z): louvered obsidian/pearl/cyan tailgate + wide twin tail lamps ──
  rbox(ink, 1.92, 0.28, 0.30, 0.06, 0, 0.50, -1.96)
  sbox(slate, 1.06, 0.14, 0.12, 0, 0.40, -2.07)
  for (const x of [-0.34, -0.11, 0.11, 0.34]) sbox(ink, 0.036, 0.13, 0.095, x, 0.40, -2.12)

  // Louvered obsidian / pearl / cyan tailgate panel (NO PlayStation glyphs)
  sbox(ink, 1.02, 0.46, 0.04, 0, 0.82, -2.035)
  for (const s of [-1, 1]) {
    // Pearl shoulder blades + angled cyan energy accents (echoes Option C rear flanks)
    sbox(pearl, 0.16, 0.32, 0.028, s * 0.42, 0.83, -2.055)
    sbox(tealTrim, 0.036, 0.20, 0.028, s * 0.48, 0.84, -2.062, 0, 0, s * 0.28)
    sbox(tealTrim, 0.036, 0.16, 0.028, s * 0.48, 0.72, -2.062, 0, 0, -s * 0.28)
    // Wide twin horizontal LED tail lamps aligned with BoostTrails [±0.76, 0.90, -2.08]
    rbox(ink, 0.46, 0.20, 0.12, 0.04, s * 0.76, 0.90, -2.02)
    brakes.rbox('#ff3442', 0.38, 0.105, 0.044, 0.02, s * 0.76, 0.90, -2.082)
    brakes.sbox('#ff96a1', 0.26, 0.038, 0.028, s * 0.76, 0.90, -2.10)
    // Compact twin exhaust tips aligned with BoostTrails [±0.64, 0.454, -2.19]
    add(new T.CylinderGeometry(0.095, 0.105, 0.24, 12), alloy, s * 0.64, 0.44, -2.06, half)
    add(new T.CylinderGeometry(0.072, 0.072, 0.04, 10), ink, s * 0.64, 0.44, -2.17, half)
  }
  // Upper louver slats above recessed plate
  for (let i = 0; i < 3; i++) sbox(slate, 0.48, 0.024, 0.026, 0, 0.98 - i * 0.04, -2.058)
  // Recessed center ivory license plate (3 simple neutral ticks)
  sbox(ink, 0.56, 0.20, 0.042, 0, 0.78, -2.05)
  sbox(ivory, 0.50, 0.15, 0.028, 0, 0.78, -2.072)
  for (let i = -1; i <= 1; i++) sbox(ink, 0.052, 0.078, 0.014, i * 0.11, 0.78, -2.086, 0, 0, -0.20)
  // Subtle centered twin-wing badge on upper deck edge
  wingCrest(add, 0.24, 0, 1.07, -2.06, 0, Math.PI, 0)

  // ── 6. Decals relocated to verified hood-flank slots (clear of crest AND bare roof!) ──
  if (decal === 'stripe') {
    for (const s of [-1, 1]) {
      sbox(accent, 0.13, 0.016, 0.62, s * 0.56, 1.158, 1.44, 0.06)
    }
  } else if (decal === 'dots') {
    for (const s of [-1, 1]) {
      for (const [z, r] of [[1.24, 0.058], [1.44, 0.070], [1.64, 0.050]] as const) {
        add(new T.CylinderGeometry(r, r, 0.016, 12), accent, s * 0.56, 1.158 - (z - 1.44) * 0.06, z, 0.06)
      }
    }
  } else if (decal === 'star') {
    const spark = mkShapeGeo([[0, 0.14], [0.045, 0.045], [0.14, 0], [0.045, -0.045], [0, -0.14], [-0.045, -0.045], [-0.14, 0], [-0.045, 0.045]], 1)
    for (const s of [-1, 1]) {
      add(spark.clone(), accent, s * 0.56, 1.162, 1.44, -half + 0.06, 0, 0)
    }
    spark.dispose()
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
