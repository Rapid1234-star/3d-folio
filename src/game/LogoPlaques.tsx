import { useEffect, useMemo } from 'react'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ISLANDS, type IslandId } from './config'
import { districtYaw } from './roads'

const LOGOS = [
  'github', 'linkedin', 'playwright', 'n8n', 'typescript',
  'react', 'python', 'google', 'meta', 'azure',
] as const
type LogoKey = (typeof LOGOS)[number]

interface PlaqueSpec {
  district: IslandId
  logo: LogoKey
  /** District-local coordinates facing +Z toward the approach road. */
  x: number
  y: number
  z: number
  w: number
  h: number
  ry?: number
}

const PLAQUES: PlaqueSpec[] = [
  // Contact — official GitHub & LinkedIn plaques mounted above the district entrance frame
  { district: 'contact', logo: 'github', x: -12.0, y: 4.5, z: -0.9, w: 2.0, h: 2.0 },
  { district: 'contact', logo: 'linkedin', x: -9.5, y: 4.5, z: -0.9, w: 2.0, h: 2.0 },
  // Education — credential plaques flanking the campus portico
  { district: 'education', logo: 'google', x: -6.4, y: 6.2, z: -4.2, w: 1.9, h: 1.9 },
  { district: 'education', logo: 'meta', x: 0.0, y: 6.2, z: -4.2, w: 1.9, h: 1.9 },
  { district: 'education', logo: 'azure', x: 6.4, y: 6.2, z: -4.2, w: 1.9, h: 1.9 },
  // Skills — official stack plaques mounted on the 4 element pylons
  { district: 'skills', logo: 'playwright', x: -4.6, y: 3.1, z: -13.1, w: 1.65, h: 1.65 },
  { district: 'skills', logo: 'typescript', x: -1.5, y: 3.8, z: -13.1, w: 1.65, h: 1.65 },
  { district: 'skills', logo: 'react', x: 1.6, y: 4.4, z: -13.1, w: 1.65, h: 1.65 },
  { district: 'skills', logo: 'python', x: 4.7, y: 5.0, z: -13.1, w: 1.65, h: 1.65 },
  // Experience — Playwright & n8n plaques on the courtyard facade
  { district: 'experience', logo: 'playwright', x: -1.9, y: 7.7, z: -8.3, w: 1.9, h: 1.9 },
  { district: 'experience', logo: 'n8n', x: 1.9, y: 7.7, z: -8.3, w: 1.9, h: 1.9 },
]

const COLS = 5
const ROWS = 2
const TILE = 128

function buildPlaqueGeometry() {
  const parts: T.BufferGeometry[] = []
  const m = new T.Matrix4()
  const q = new T.Quaternion()
  const e = new T.Euler()
  const p = new T.Vector3()
  const sc = new T.Vector3()

  for (const spec of PLAQUES) {
    const idx = LOGOS.indexOf(spec.logo)
    const col = idx % COLS
    const row = Math.floor(idx / COLS)
    const u0 = col / COLS
    const u1 = (col + 1) / COLS
    const v1 = 1 - row / ROWS
    const v0 = 1 - (row + 1) / ROWS

    const g = new T.PlaneGeometry(spec.w, spec.h)
    const uv = g.attributes.uv
    uv.setXY(0, u0, v1)
    uv.setXY(1, u1, v1)
    uv.setXY(2, u0, v0)
    uv.setXY(3, u1, v0)
    uv.needsUpdate = true

    const town = ISLANDS[spec.district]
    const yaw = districtYaw(spec.district)
    const wx = town.x + spec.x * Math.cos(yaw) + spec.z * Math.sin(yaw)
    const wz = town.z + spec.z * Math.cos(yaw) - spec.x * Math.sin(yaw)
    const wy = town.y + spec.y
    p.set(wx, wy, wz)
    e.set(0, yaw + (spec.ry ?? 0), 0)
    q.setFromEuler(e)
    sc.set(1, 1, 1)
    m.compose(p, q, sc)
    g.applyMatrix4(m)
    parts.push(g.index ? g.toNonIndexed() : g)
  }

  const merged = mergeGeometries(parts, false)!
  parts.forEach((p0) => p0.dispose())
  return merged
}

/** Single draw-call atlas displaying official unmodified company/tech SVG marks across districts. */
export function LogoPlaques() {
  const geo = useMemo(() => buildPlaqueGeometry(), [])
  const tex = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = COLS * TILE
    cv.height = ROWS * TILE
    const ctx = cv.getContext('2d')!
    ctx.clearRect(0, 0, cv.width, cv.height)
    const t = new T.CanvasTexture(cv)
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    return { tex: t, cv, ctx }
  }, [])

  useEffect(() => {
    let alive = true
    const { cv, ctx, tex: t } = tex
    ctx.clearRect(0, 0, cv.width, cv.height)
    LOGOS.forEach((name, idx) => {
      const col = idx % COLS
      const row = Math.floor(idx / COLS)
      const ox = col * TILE
      const oy = row * TILE
      // Cream rounded plaque background
      ctx.fillStyle = '#fff5e4'
      ctx.strokeStyle = '#2b2140'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.roundRect(ox + 6, oy + 6, TILE - 12, TILE - 12, 22)
      ctx.fill()
      ctx.stroke()

      const img = new Image()
      img.onload = () => {
        if (!alive) return
        const pad = 26
        const max = TILE - pad * 2
        const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1
        const w = ratio >= 1 ? max : max * ratio
        const h = ratio >= 1 ? max / ratio : max
        ctx.drawImage(img, ox + (TILE - w) / 2, oy + (TILE - h) / 2, w, h)
        t.needsUpdate = true
      }
      img.src = `/logos/${name}.svg`
    })
    t.needsUpdate = true
    return () => {
      alive = false
      t.dispose()
      geo.dispose()
    }
  }, [geo, tex])

  return (
    <mesh geometry={geo} frustumCulled={false}>
      <meshBasicMaterial map={tex.tex} transparent alphaTest={0.05} side={T.DoubleSide} />
    </mesh>
  )
}
