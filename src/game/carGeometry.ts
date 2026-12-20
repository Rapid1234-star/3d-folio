import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Customization } from '../store'

// Rich stylized matte-armor off-road palette (high 3-value contrast at both 22:00 night & 16:00 day)
const armor = '#2c2734'       // warm charcoal-slate armor fenders/bumpers (never flat dead black!)
const armorDark = '#1c1824'   // deep chassis/underbody/recesses
const armorLit = '#413a4d'    // raised bevels, louvers & hood scoop edges
const rubber = '#1f1c26'      // dark rubber tires
const tread = '#363142'       // visible knobby tread blocks
const rimDark = '#292433'     // deep-dish rim barrel
const alloy = '#b9c2d6'       // metallic trim, skid plate, exhaust tips
const ivory = '#fff2dc'       // crisp plate & subtle highlights
const amber = '#ffb838'       // signature warm amber LED bar & roof pods
const amberHot = '#fff0a8'    // LED core glow
const ember = '#ff6526'       // crest ember accent
const gold = '#e8b954'        // brushed-gold crossed door blades
const teal = '#26d4d6'        // subtle original tech accent
const pearl = '#eef2fa'       // wing crest pearl half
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

/** Extruded polygonal side-profile mesh centered on X (width = depth), giving crisp angled facets! */
function extrudeProfile(pts: [number, number][], width: number, bevel = 0.025) {
  const sh = new T.Shape()
  pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)))
  sh.closePath()
  const g = new T.ExtrudeGeometry(sh, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  })
  // Shape uses (x=z, y=y), extrude along Z -> map to world (X=depth, Y=y, Z=z)
  g.translate(0, 0, -width / 2)
  g.rotateY(-half)
  return g
}

/** Original Sky Courier geometric twin-wing compass-spark crest with ember flame tip. */
function wingCrest(
  add: (shape: T.BufferGeometry, color: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void,
  scale: number,
  x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0,
) {
  const cosX = Math.cos(rx), sinX = Math.sin(rx)
  const cosY = Math.cos(ry), sinY = Math.sin(ry)
  const local = (lx: number, ly: number, lz: number): [number, number, number] => {
    const y1 = ly * cosX - lz * sinX
    const z1 = ly * sinX + lz * cosX
    return [x + lx * cosY + z1 * sinY, y + y1, z - lx * sinY + z1 * cosY]
  }
  const blades: [number, number][][] = [
    [[0.12, 0.04], [0.58, 0.34], [0.46, 0.14], [0.12, -0.04]],
    [[0.10, -0.06], [0.48, 0.11], [0.38, -0.06], [0.10, -0.14]],
    [[0.07, -0.14], [0.32, -0.10], [0.24, -0.21], [0.06, -0.20]],
  ]
  for (const pts of blades) {
    const leftPts = pts.map(([px, py]): [number, number] => [-px, py])
    add(mkShapeGeo(leftPts, scale), teal, ...local(0, 0, 0.010), rx, ry, rz)
    add(mkShapeGeo(pts, scale), pearl, ...local(0, 0, 0.010), rx, ry, rz)
  }
  const back = mkShapeGeo([[-0.60, 0.37], [-0.14, 0.11], [0, 0.27], [0.14, 0.11], [0.60, 0.37], [0.32, -0.23], [0, -0.26], [-0.32, -0.23]], scale)
  add(back, gold, ...local(0, 0, 0.004), rx, ry, rz)
  add(mkShapeGeo([[0, 0.25], [0.09, 0], [0, -0.20], [-0.09, 0]], scale), amberHot, ...local(0, 0.02 * scale, 0.016), rx, ry, rz)
  add(mkShapeGeo([[0, 0.34], [0.07, 0.12], [0, 0.02], [-0.07, 0.12]], scale), ember, ...local(0, 0.06 * scale, 0.020), rx, ry, rz)
}

/** Crisp brushed-gold crossed blades badge on both recessed door panels. */
function doorCrossedBlades(
  sbox: (c: string, w: number, h: number, d: number, ...pose: number[]) => void,
  add: (shape: T.BufferGeometry, color: string, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number) => void,
  side: -1 | 1,
) {
  const x = side * 0.905
  const y = 0.86
  const z = 0.05
  for (const dir of [-1, 1]) {
    const rx = dir * 0.78
    sbox(gold, 0.018, 0.044, 0.42, x, y, z, rx, 0, 0)
    sbox(amberHot, 0.02, 0.015, 0.35, x + side * 0.002, y, z, rx, 0, 0)
    const sinR = Math.sin(rx), cosR = Math.cos(rx)
    sbox(armorDark, 0.024, 0.11, 0.028, x, y + sinR * 0.16, z - cosR * 0.16, rx, 0, 0)
  }
  const chevron = mkShapeGeo([[0, 0.09], [0.052, -0.02], [0.022, -0.02], [0, -0.065], [-0.022, -0.02], [-0.052, -0.02]], 1)
  add(chevron, ember, x + side * 0.013, y + 0.004, z, 0, side > 0 ? half : -half, 0)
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
      const k = ao ? 0.78 + 0.24 * T.MathUtils.smoothstep(yVal, 0.34, 1.55) : 1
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

/**
 * Sculpted Muscular Off-Road 4x4 (Bruno-Simon craft level, 100% original Sky Courier geometry):
 * - Continuous wrap-around sculpted armored fender arches flowing into heavy rock sliders
 * - Tapered aggressive stance (narrower armored cab sitting proud inside wide flared arches!)
 * - Sculpted raised hood cowl + dual recessed side louver strips + original twin-wing crest
 * - Crisp angular cab with recessed dark windows + slanted armored rear roll-cage & 4 amber roof pods
 * - Recessed glowing amber horizontal LED visor bar + ribbed armored front bumper
 * - Clean rear fascia with wide twin horizontal LED tail lamps, diffuser, twin exhausts & crisp plate
 */
export function coachwork({ body, accent, decal }: Customization) {
  const bodyShade = shade(body, 0.80)
  const shell = batch(true)
  const glass = batch(false)
  const headlights = batch(false)
  const brakes = batch(false)
  const { add, rbox, sbox } = shell

  // ── 1. Sculpted armored under-chassis, skid pan & wheel-well core ──
  rbox(armorDark, 1.54, 0.24, 3.68, 0.06, 0, 0.44, 0)
  for (const zAx of [-1.30, 1.30]) {
    add(new T.CylinderGeometry(0.08, 0.08, 1.88, 8), armor, 0, 0.48, zAx, 0, 0, half)
  }

  // ── 2. Muscular tapered main body hull (sculpted side profile extruded, NOT a square brick!) ──
  const lowerHullProfile: [number, number][] = [
    [-1.96, 0.56],
    [-1.88, 1.06],
    [-1.12, 1.18],
    [0.72, 1.18],
    [1.82, 1.08],
    [2.04, 0.90],
    [2.02, 0.56],
    [1.76, 0.48],
    [-1.78, 0.48],
  ]
  add(extrudeProfile(lowerHullProfile, 1.66, 0.055), body)

  // Sculpted angular passenger cab profile (narrower than body = sexy aggressive shoulder!)
  const cabProfile: [number, number][] = [
    [-0.78, 1.12],
    [-0.72, 1.72],
    [0.32, 1.72],
    [0.68, 1.12],
  ]
  add(extrudeProfile(cabProfile, 1.54, 0.045), body)

  // Recessed armored rear utility bed behind the cab (sits crisp inside the sloped sport-cage!)
  rbox(armor, 1.50, 0.16, 1.08, 0.04, 0, 1.14, -1.32)
  rbox(armorLit, 1.18, 0.10, 0.80, 0.03, 0, 1.22, -1.30)
  // Subtle accent bed tie-down rails
  for (const s of [-1, 1]) {
    sbox(armorDark, 0.08, 0.08, 0.94, s * 0.68, 1.24, -1.32)
    sbox(teal, 0.035, 0.03, 0.72, s * 0.62, 1.28, -1.32)
  }

  // ── 3. Recessed crisp dark cab windows (windshield, side front/rear, flat cab back) ──
  // Front windshield angled neatly flush into the cab slope
  glass.sbox('#1d243b', 1.38, 0.48, 0.05, 0, 1.44, 0.515, -0.54)
  glass.sbox('#3b5a7d', 1.30, 0.14, 0.054, 0, 1.57, 0.44, -0.54)
  // Rear cab window
  glass.sbox('#1b2238', 1.30, 0.42, 0.05, 0, 1.45, -0.78)
  // Twin side recessed door windows with painted divider pillar
  for (const s of [-1, 1]) {
    glass.sbox('#1d243b', 0.04, 0.36, 0.44, s * 0.815, 1.45, 0.12)
    glass.sbox('#1d243b', 0.04, 0.36, 0.44, s * 0.815, 1.45, -0.40)
    // Door frame recess outline + painted vertical center pillar
    sbox(bodyShade, 0.025, 0.50, 0.06, s * 0.822, 1.44, -0.14)
    sbox(armorDark, 0.02, 0.52, 0.022, s * 0.885, 0.88, 0.44)
    sbox(armorDark, 0.02, 0.52, 0.022, s * 0.885, 0.88, -0.14)
    sbox(armorDark, 0.02, 0.52, 0.022, s * 0.885, 0.88, -0.70)
    // Compact flush handles
    rbox(armor, 0.05, 0.05, 0.16, 0.015, s * 0.895, 1.04, -0.02)
    rbox(armor, 0.05, 0.05, 0.16, 0.015, s * 0.895, 1.04, -0.56)
    // Original brushed-gold crossed door blades on lower front door
    doorCrossedBlades(sbox, add, s as -1 | 1)
    // Sleek angled side wing mirrors mounted on forward cowl corner
    sbox(armor, 0.18, 0.055, 0.055, s * 0.90, 1.24, 0.56)
    rbox(armorLit, 0.20, 0.13, 0.15, 0.035, s * 1.02, 1.27, 0.52, 0, s * 0.18, 0)
  }

  // ── 4. Iconic continuous sculpted ARMORED FENDER ARCHES flowing into rock sliders! ──
  const archProfile: [number, number][] = [
    // Outer silhouette wraps seamlessly from front bumper -> over front wheel -> rock slider -> over rear wheel -> rear bed!
    [-1.96, 0.54],
    [-1.82, 0.96],
    [-1.56, 1.14],
    [-1.04, 1.14],
    [-0.78, 0.86],
    [-0.64, 0.56],
    [0.64, 0.56],
    [0.80, 0.86],
    [1.04, 1.14],
    [1.56, 1.14],
    [1.82, 0.96],
    [1.98, 0.54],
    // Inner cutouts over the two chunky tires + rock slider bottom line
    [1.76, 0.44],
    [1.68, 0.82],
    [1.46, 0.98],
    [1.14, 0.98],
    [0.92, 0.82],
    [0.82, 0.44],
    [-0.82, 0.44],
    [-0.92, 0.82],
    [-1.14, 0.98],
    [-1.46, 0.98],
    [-1.68, 0.82],
    [-1.76, 0.44],
  ]
  for (const s of [-1, 1]) {
    add(extrudeProfile(archProfile, 0.30, 0.038), armor, s * 1.01, 0, 0)
    // Subtle raised bevel trim along the flat top of each fender arch (follows custom.accent!)
    for (const z of [-1.30, 1.30]) {
      sbox(accent, 0.045, 0.035, 0.52, s * 1.135, 1.16, z)
      // Recessed dark wheel-well liner shield behind tire
      add(new T.CylinderGeometry(0.49, 0.49, 0.28, 12), armorDark, s * 0.84, 0.50, z, 0, 0, half)
    }
    // Thick armored tubular rock-slider step accent
    rbox(armorLit, 0.14, 0.075, 1.24, 0.028, s * 1.12, 0.49, 0)
    sbox(accent, 0.035, 0.03, 1.06, s * 1.185, 0.49, 0)
  }

  // ── 5. Sculpted HOOD POWER-DOME + dual recessed louver strips + original twin-wing crest ──
  // Raised angular charcoal power-scoop sitting squarely on the painted hood
  rbox(armor, 0.72, 0.11, 0.74, 0.032, 0, 1.24, 1.30, 0.06)
  rbox(armorLit, 0.54, 0.055, 0.54, 0.02, 0, 1.29, 1.28, 0.06)
  // Original Sky Courier twin-wing compass-spark crest nestled sharply on the front hood nose
  wingCrest(add, 0.36, 0, 1.23, 1.72, -half + 0.14, 0, 0)
  // Dual recessed side hood louver strips (classic aggressive 4x4 detail!)
  for (const s of [-1, 1]) {
    sbox(armor, 0.16, 0.038, 0.66, s * 0.56, 1.21, 1.32, 0.06)
    for (let i = 0; i < 5; i++) {
      sbox(armorDark, 0.11, 0.025, 0.055, s * 0.56, 1.232, 1.08 + i * 0.12, 0.06)
    }
  }

  // ── 6. Signature angled EXOSKELETON ROLL-CAGE + 4 recessed AMBER ROOF PODS! ──
  // Roof matte armored center panel framing the cab top
  rbox(armor, 1.34, 0.06, 0.72, 0.025, 0, 1.77, -0.18)
  for (const s of [-1, 1]) {
    // Sleek angled A-pillar cage rail flowing up to roof and sweeping cleanly BACK to rear fender!
    const cageProfile: [number, number][] = [
      [-1.78, 1.14],
      [-1.22, 1.56],
      [-0.74, 1.84],
      [0.34, 1.84],
      [0.38, 1.72],
      [-0.70, 1.72],
      [-1.18, 1.44],
      [-1.62, 1.14],
    ]
    add(extrudeProfile(cageProfile, 0.11, 0.02), armor, s * 0.68, 0, 0)
    // Inner rear diagonal support strut
    rbox(armorLit, 0.08, 0.64, 0.08, 0.02, s * 0.54, 1.46, -1.10, 0.62)
  }
  // Crossbar housing + 4 iconic glowing amber LED roof light pods
  rbox(armor, 1.38, 0.095, 0.22, 0.03, 0, 1.84, 0.28)
  for (const x of [-0.45, -0.15, 0.15, 0.45]) {
    rbox(armorLit, 0.20, 0.115, 0.16, 0.024, x, 1.86, 0.34)
    headlights.rbox(amber, 0.15, 0.068, 0.04, 0.015, x, 1.86, 0.42)
    headlights.sbox(amberHot, 0.10, 0.032, 0.025, x, 1.86, 0.442)
  }

  // ── 7. Aggressive FRONT FASCIA (+Z): glowing amber visor LED bar + ribbed armored bumper! ──
  // Heavy angled full-width steel bumper
  rbox(armor, 2.04, 0.30, 0.34, 0.055, 0, 0.60, 1.98)
  for (let i = -3; i <= 3; i++) sbox(armorLit, 0.06, 0.24, 0.09, i * 0.16, 0.56, 2.13)
  // Brushed alloy skid plate tucked sharply underneath bumper
  sbox(alloy, 1.06, 0.075, 0.36, 0, 0.41, 1.96, -0.50)
  for (const s of [-1, 1]) sbox(accent, 0.085, 0.075, 0.13, s * 0.72, 0.56, 2.14)

  // Recessed armored front grille slot with bold glowing amber LED light bar + outer corner pods!
  rbox(armorDark, 1.66, 0.28, 0.14, 0.035, 0, 0.90, 1.99)
  // Center wide glowing amber LED visor bar
  headlights.rbox(amber, 0.86, 0.125, 0.055, 0.02, 0, 0.90, 2.06)
  headlights.sbox(amberHot, 0.74, 0.056, 0.035, 0, 0.90, 2.085)
  // Twin outer amber corner headlamps separated by slim vertical armor mullions
  for (const s of [-1, 1]) {
    sbox(armor, 0.07, 0.22, 0.10, s * 0.47, 0.90, 2.05)
    headlights.rbox(amber, 0.28, 0.13, 0.055, 0.02, s * 0.65, 0.90, 2.055)
    headlights.sbox(amberHot, 0.20, 0.062, 0.035, s * 0.65, 0.90, 2.08)
  }

  // ── 8. Clean Sculpted REAR FASCIA (-Z): wide twin LED tail lamps, diffuser, twin exhausts! ──
  // Heavy angled rear armored bumper & vertical-fin diffuser
  rbox(armor, 2.02, 0.28, 0.30, 0.055, 0, 0.56, -1.94)
  sbox(armorDark, 1.12, 0.16, 0.12, 0, 0.45, -2.05)
  for (const x of [-0.36, -0.12, 0.12, 0.36]) sbox(armorLit, 0.04, 0.14, 0.095, x, 0.45, -2.10)

  // Clean recessed tailgate panel with subtle pearl/teal tech flanks (NO donut blocking plate/window!)
  rbox(armor, 1.04, 0.36, 0.05, 0.02, 0, 0.88, -1.97)
  for (const s of [-1, 1]) {
    sbox(pearl, 0.12, 0.26, 0.03, s * 0.43, 0.88, -1.995)
    sbox(teal, 0.034, 0.22, 0.03, s * 0.48, 0.88, -2.002)
    // Bold wide horizontal LED tail lamps aligned cleanly with BoostTrails [±0.78, 0.90, -2.08]
    rbox(armorDark, 0.46, 0.20, 0.12, 0.035, s * 0.78, 0.90, -1.96)
    brakes.rbox('#ff3344', 0.38, 0.11, 0.045, 0.02, s * 0.78, 0.90, -2.03)
    brakes.sbox('#ff96a2', 0.26, 0.04, 0.028, s * 0.78, 0.90, -2.05)
    // Compact twin alloy exhaust tips aligned cleanly with BoostTrails [±0.64, 0.46, -2.16]
    add(new T.CylinderGeometry(0.095, 0.105, 0.24, 12), alloy, s * 0.64, 0.46, -2.04, half)
    add(new T.CylinderGeometry(0.072, 0.072, 0.04, 10), armorDark, s * 0.64, 0.46, -2.15, half)
  }
  // Crisp center recessed ivory license plate (100% unobstructed!)
  sbox(armorDark, 0.56, 0.20, 0.042, 0, 0.88, -1.995)
  sbox(ivory, 0.50, 0.15, 0.028, 0, 0.88, -2.018)
  for (let i = -1; i <= 1; i++) sbox(armorDark, 0.052, 0.078, 0.014, i * 0.11, 0.88, -2.034, 0, 0, -0.20)
  // Small centered twin-wing crest badge on rear upper tailgate rim
  wingCrest(add, 0.24, 0, 1.13, -1.99, 0, Math.PI, 0)

  // ── 9. Decals cleanly integrated along the front hood flanks (clear of power dome & louvers!) ──
  if (decal === 'stripe') {
    for (const s of [-1, 1]) {
      sbox(accent, 0.10, 0.016, 0.62, s * 0.74, 1.195, 1.32, 0.06)
    }
  } else if (decal === 'dots') {
    for (const s of [-1, 1]) {
      for (const [z, r] of [[1.12, 0.052], [1.34, 0.062], [1.56, 0.046]] as const) {
        add(new T.CylinderGeometry(r, r, 0.016, 10), accent, s * 0.74, 1.196, z, 0.06)
      }
    }
  } else if (decal === 'star') {
    const spark = mkShapeGeo([[0, 0.11], [0.036, 0.036], [0.11, 0], [0.036, -0.036], [0, -0.11], [-0.036, -0.036], [-0.11, 0], [-0.036, 0.036]], 1)
    for (const s of [-1, 1]) {
      add(spark.clone(), accent, s * 0.74, 1.202, 1.34, -half + 0.06, 0, 0)
    }
    spark.dispose()
  }

  return {
    shell: shell.finish(),
    glass: glass.finish(),
    headlights: headlights.finish(),
    brakes: brakes.finish(),
  }
}

export function wheelGeometry(style: Customization['wheels'], accent: string) {
  const { add, sbox, finish } = batch(false)
  const chunky = style === 'chunky'
  const w = chunky ? 0.48 : 0.42
  // Muscular 0.49m deep-dish knobby tire (kisses y=0 at wheel center y=0.49!)
  add(new T.CylinderGeometry(0.445, 0.445, w, 18), rubber, 0, 0, 0, 0, 0, half)
  for (const s of [-1, 1]) add(new T.TorusGeometry(0.39, 0.088, 6, 18), rubber, s * (w / 2 - 0.06), 0, 0, 0, half)
  const lugs = chunky ? 16 : 12
  const lugH = chunky ? 0.078 : 0.048
  for (let i = 0; i < lugs; i++) {
    const a = (Math.PI * 2 * i) / lugs
    sbox(tread, w * 0.96, lugH, chunky ? 0.11 : 0.08, 0, 0.448 * Math.cos(a), 0.448 * Math.sin(a), a)
  }
  const edge = w / 2 + 0.008
  // Recessed deep-dish dark barrel + crisp colored lip ring matching custom.accent!
  add(new T.CylinderGeometry(0.255, 0.255, w * 0.72, 14), rimDark, 0.015, 0, 0, 0, 0, half)
  add(new T.TorusGeometry(0.26, 0.036, 6, 16), accent, edge, 0, 0, 0, half)
  if (chunky) {
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8
      add(new T.CylinderGeometry(0.019, 0.019, 0.024, 5), alloy, edge + 0.022, 0.26 * Math.cos(a), 0.26 * Math.sin(a), 0, 0, half)
    }
  }
  const count = style === 'spoked' ? 8 : 5
  const spokeW = style === 'spoked' ? 0.044 : chunky ? 0.108 : 0.092
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count
    sbox(armorLit, 0.052, 0.195, spokeW, edge - 0.015, 0.145 * Math.cos(a), 0.145 * Math.sin(a), a)
  }
  add(new T.CylinderGeometry(0.105, 0.11, 0.085, 10), rimDark, edge - 0.005, 0, 0, 0, 0, half)
  add(new T.CylinderGeometry(0.058, 0.058, 0.036, 8), accent, edge + 0.035, 0, 0, 0, 0, half)
  return finish()
}
