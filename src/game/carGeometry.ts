import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Customization } from '../store'

const ink = '#232038', rubber = '#191829', alloy = '#c3c9d8', ivory = '#fff1d6'
const half = Math.PI / 2

// Bake trim into the paint mesh: a single draw for the whole shell.
function batch() {
  const parts: T.BufferGeometry[] = []
  function add(shape: T.BufferGeometry, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const c = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(g)
  }
  function box(c: string, w: number, h: number, d: number, r: number, ...pose: number[]) {
    add(new RoundedBoxGeometry(w, h, d, 1, r), c, ...pose)
  }
  return { add, box, finish: () => mergeGeometries(parts) }
}

// Longitudinal stations: z, half-beam, sill, crown, roof taper.
type Station = [number, number, number, number, number]
function loft(stations: Station[]) {
  const vertices: number[] = [], indices: number[] = []
  const n = 24
  for (const [z, width, low, high, taper] of stations) {
    const start = vertices.length / 3
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n
      const square = (x: number) => Math.sign(x) * Math.sqrt(Math.abs(x))
      const t = (1 + square(Math.sin(a))) / 2
      vertices.push(width * square(Math.cos(a)) * (1 - taper * t), low + t * (high - low), z)
      const p = start + i, q = start + (i + 1) % n
      if (start) indices.push(p - n, q - n, p, p, q - n, q)
    }
  }
  const end = vertices.length / 3 - n
  for (let i = 1; i < n - 1; i++) indices.push(0, i + 1, i, end, end + i, end + i + 1)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function coachwork({ body, accent, decal }: Customization) {
  const { add, box, finish } = batch()
  const headlights = batch(), brakes = batch()
  add(loft([
    [-2.05, .98, .42, .92, 0], [-1.55, 1.08, .36, 1.05, 0],
    [-.7, 1.08, .34, 1.62, .04], [.15, 1.08, .34, 1.68, .05],
    [.85, 1.08, .34, 1.55, .04], [1.55, 1.06, .36, 1.08, 0],
    [2.08, .96, .42, .9, 0],
  ]), body)
  box(ink, 1.92, .21, 3.97, .1, 0, .34, 0)
  const glass = loft([
    [-1.68, .87, 1.08, 1.22, .11], [-1.16, .98, 1.08, 1.77, .18],
    [-.89, .99, 1.08, 1.86, .18], [.33, .99, 1.06, 1.85, .18],
    [.55, .98, 1.06, 1.76, .17], [1.22, .9, 1.06, 1.13, .08],
  ])
  const tint = []
  for (let i = 0; i < glass.attributes.position.count; i++) {
    const t = (glass.attributes.position.getY(i) - 1.06) / .8
    tint.push(...new T.Color('#171c36').lerp(new T.Color('#527597'), t ** 3).toArray())
  }
  glass.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  box(body, 1.59, .145, 1.64, .07, 0, 1.851, -.292)
  // Intake and chin, rear valance, luggage-height aerofoil.
  box(ink, 1.14, .31, .16, .075, 0, .686, 2.049)
  for (const y of [.61, .69, .77]) box('#48475a', .89, .025, .04, .01, 0, y, 2.13)
  box(ink, 1.97, .18, .4, .085, 0, .427, 1.88)
  box(accent, 1.86, .066, .31, .032, 0, .36, 1.98)
  box(ink, 1.96, .25, .37, .1, 0, .46, -1.93)
  box(ink, 1.7, .14, .16, .04, 0, .52, 2.12)
  box(alloy, .28, .28, .08, .02, 0, .58, 2.2)
  for (const s of [-1, 1]) box(ink, .09, .72, .09, .03, s * .72, 1.72, -.85)
  box(ink, 1.55, .09, .09, .03, 0, 2.08, -.85)
  box(ink, 1.35, .06, 1.15, .02, 0, 2.16, -.15)
  add(new T.TorusGeometry(.38, .11, 8, 18), rubber, 0, 1.15, -2.12, half)
  box(ivory, .52, .19, .04, .018, 0, .862, -2.103)
  for (let i = -1; i <= 1; i++) box(ink, .065, .1, .012, .005, i * .117, .86, -2.128, 0, 0, -.32)
  for (const s of [-1, 1]) {
    box(ink, .09, .38, .14, .04, .68 * s, 1.328, -1.85, -.24)
    // Pillars, beltline, mirrors, handle and sill.
    box(body, .124, .85, .21, .06, .814 * s, 1.464, -1.31, .73, 0, s * .18)
    box(ink, .093, .7, .105, .04, .887 * s, 1.46, -.44, .08, 0, s * .23)
    box(body, .097, .983, .111, .048, .803 * s, 1.45, .798, -.8, 0, s * .156)
    box(accent, .115, .066, 1.95, .03, s * 1.004, 1.067, -.049, .045)
    box(ink, .21, .08, .083, .04, .99 * s, 1.22, .61)
    box(accent, .24, .164, .21, .078, 1.137 * s, 1.28, .578)
    box(ink, .16, .102, .035, .017, 1.137 * s, 1.28, .483)
    box(ink, .066, .062, .232, .03, s * 1.055, .907, -.34)
    box(accent, .141, .109, 1.66, .05, s * 1.032, .374, 0)
    for (const z of [-1.29, 1.29]) {
      add(new T.TorusGeometry(.55, .086, 8, 20, Math.PI), ink, s * 1.109, .46, z, 0, half)
      add(new T.TorusGeometry(.612, .037, 6, 20, Math.PI), body, s * 1.116, .46, z, 0, half)
    }
    // Round inset lamp pods with chrome bezels, twin rear stop clusters.
    add(new T.CylinderGeometry(.267, .277, .21, 24), ink, s * .758, .818, 1.954, half, s * .31)
    add(new T.TorusGeometry(.204, .027, 6, 24), alloy, s * .793, .818, 2.057, 0, s * .31)
    headlights.add(new T.CylinderGeometry(.18, .18, .055, 24), '#ffe7a2', s * .796, .818, 2.062, half, s * .31)
    for (const x of [.47, .755]) {
      brakes.add(new T.TorusGeometry(.096, .035, 8, 20), '#ff3438', s * x, .88, -2.104)
      add(new T.CylinderGeometry(.057, .057, .05, 16), '#9f2338', s * x, .88, -2.095, half)
    }
    add(new T.CylinderGeometry(.135, .135, .29, 18), alloy, s * .64, .454, -2.038, half)
    add(new T.CylinderGeometry(.105, .105, .04, 18), ink, s * .64, .454, -2.171, half)
  }
  if (decal === 'stripe') {
    for (const x of [-.137, .137]) {
      box(accent, .204, .012, 1.54, .006, x, 1.927, -.292)
      box(accent, .204, .024, .65, .01, x, 1.109, 1.53, .226)
    }
  } else if (decal === 'star') {
    const star = new T.Shape()
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5, r = i % 2 ? .29 : .65
      const x = r * Math.sin(a), y = r * Math.cos(a)
      if (!i) star.moveTo(x, y)
      else star.lineTo(x, y)
    }
    add(new T.ShapeGeometry(star), accent, 0, 1.927, -.29, -half)
  } else if (decal === 'dots') {
    for (const z of [-.774, -.292, .19]) add(new T.CylinderGeometry(.185, .185, .012, 20), accent, 0, 1.926, z)
  }
  return { shell: finish(), glass, headlights: headlights.finish(), brakes: brakes.finish() }
}

export function wheelGeometry(style: Customization['wheels'], accent: string) {
  const { add, box, finish } = batch()
  const chunky = style === 'chunky'
  const w = chunky ? .41 : .35
  add(new T.CylinderGeometry(.43, .43, w, 28), rubber, 0, 0, 0, 0, 0, half)
  for (const s of [-1, 1]) add(new T.TorusGeometry(.381, .079, 8, 28), rubber, s * (w / 2 - .055), 0, 0, 0, half)
  if (chunky) for (let i = 0; i < 18; i++) {
    const a = Math.PI * i / 9
    box('#282639', w, .067, .105, .022, 0, .433 * Math.cos(a), .433 * Math.sin(a), a)
  }
  const edge = w / 2 + .022
  add(new T.TorusGeometry(.29, .026, 6, 24), alloy, edge, 0, 0, 0, half)
  const count = style === 'spoked' ? 9 : 5
  for (let i = 0; i < count; i++) {
    const a = Math.PI * 2 * i / count
    box(ivory, .056, .232, count === 9 ? .041 : .118, .02, edge, .17 * Math.cos(a), .17 * Math.sin(a), a)
  }
  add(new T.CylinderGeometry(.12, .12, .094, 12), ink, edge, 0, 0, 0, 0, half)
  add(new T.CylinderGeometry(.078, .078, .034, 6), accent, edge + .046, 0, 0, 0, 0, half)
  return finish()
}
