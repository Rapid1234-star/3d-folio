import { useEffect, useRef } from 'react'
import { ALL_ISLANDS, ISLANDS, SECTION_ORDER, type SectionId } from '../game/config'
import { CHECKPOINTS, circuitPts, START } from '../game/circuitData'
import { ROADS } from '../game/roads'
import { LAKE, terrainHeight } from '../game/terrainData'
import { live, useStore } from '../store'
import { Panel } from './Panels'

const SIZE = 152

function projection(points: { x: number; z: number }[], size: number) {
  const xs = points.map((p) => p.x), zs = points.map((p) => p.z)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2
  const radius = Math.max(...points.map((p) => Math.hypot(p.x - cx, p.z - cz)))
  const scale = (size / 2 - 14) / radius
  return {
    tx: (x: number) => size / 2 + (x - cx) * scale,
    tz: (z: number) => size / 2 + (z - cz) * scale,
    scale,
  }
}

function buildValleyBase(size: number, open: boolean) {
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const ctx = cv.getContext('2d')!
  const proj = projection(ALL_ISLANDS, size)
  ctx.fillStyle = '#251c39'
  ctx.fillRect(0, 0, size, size)

  // Subtle hill-shaded valley terrain pass
  const img = ctx.getImageData(0, 0, size, size)
  const data = img.data
  const inv = 1 / proj.scale
  const xs = ALL_ISLANDS.map((p) => p.x), zs = ALL_ISLANDS.map((p) => p.z)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px - size / 2
      const dz = py - size / 2
      if (dx * dx + dz * dz > (size / 2 - 1) ** 2) continue
      const wx = cx + dx * inv
      const wz = cz + dz * inv
      const h = terrainHeight(wx, wz)
      const lake = Math.hypot((wx - LAKE.x) * 0.83, wz - LAKE.z) < 56
      const i = (py * size + px) * 4
      if (lake) {
        data[i] = 48; data[i + 1] = 165; data[i + 2] = 162; data[i + 3] = 240
      } else {
        const shade = Math.max(0.75, Math.min(1.25, 0.92 + h * 0.015))
        data[i] = Math.min(255, Math.round(52 * shade))
        data[i + 1] = Math.min(255, Math.round(92 * shade))
        data[i + 2] = Math.min(255, Math.round(70 * shade))
        data[i + 3] = 235
      }
    }
  }
  ctx.putImageData(img, 0, 0)

  // Draw full multi-segment polyline road network + plazas
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const road of ROADS) {
    if (road.id === 'spoke-secret' && !open) continue
    ctx.strokeStyle = road.kind === 'runway' ? '#ff9d7a' : '#f5d2a4cc'
    ctx.lineWidth = Math.max(1.8, road.half * 2 * proj.scale)
    ctx.beginPath()
    road.points.forEach((p, idx) => {
      const x = proj.tx(p.x), z = proj.tz(p.z)
      if (idx === 0) ctx.moveTo(x, z); else ctx.lineTo(x, z)
    })
    if (road.closed) ctx.closePath()
    ctx.stroke()
  }
  for (const isl of ALL_ISLANDS) {
    if (isl.id === 'secret' && !open) continue
    ctx.fillStyle = '#efd0a4dd'
    ctx.beginPath()
    ctx.arc(proj.tx(isl.x), proj.tz(isl.z), (isl.id === 'hub' ? 24 : 15) * proj.scale, 0, Math.PI * 2)
    ctx.fill()
  }
  return cv
}

const valleyProj = projection(ALL_ISLANDS, SIZE)
const trackProj = projection(circuitPts, SIZE)

export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null)
  const baseCache = useRef<{ open: boolean; canvas: HTMLCanvasElement } | null>(null)
  useEffect(() => {
    const c = ref.current!
    const ctx = c.getContext('2d')!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = SIZE * dpr
    c.height = SIZE * dpr
    ctx.scale(dpr, dpr)
    const id = setInterval(() => {
      const st = useStore.getState()
      const open = SECTION_ORDER.every((k) => st.visited.includes(k))
      ctx.clearRect(0, 0, SIZE, SIZE)
      ctx.save()
      ctx.beginPath()
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2)
      ctx.clip()

      if (st.mode === 'hub') {
        if (!baseCache.current || baseCache.current.open !== open) {
          baseCache.current = { open, canvas: buildValleyBase(SIZE, open) }
        }
        ctx.drawImage(baseCache.current.canvas, 0, 0, SIZE, SIZE)
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 280)
        for (const isl of ALL_ISLANDS) {
          if (isl.id === 'secret' && !open) continue
          const done = isl.id === 'hub' || st.visited.includes(isl.id)
          const px = valleyProj.tx(isl.x), pz = valleyProj.tz(isl.z)
          ctx.fillStyle = done ? isl.accent : '#2a203e'
          ctx.strokeStyle = done ? '#fff1de' : isl.accent
          ctx.lineWidth = done ? 1.8 : 2.1
          ctx.globalAlpha = done ? 1 : 0.65 + pulse * 0.35
          ctx.beginPath()
          ctx.arc(px, pz, done ? 5.2 : 4.6, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          ctx.globalAlpha = 1
          // Charging dwell arc
          if (live.pad.id === isl.id && !live.pad.latched && live.pad.charge > 0) {
            ctx.strokeStyle = '#fff9cd'
            ctx.lineWidth = 2.4
            ctx.beginPath()
            ctx.arc(px, pz, 8, -Math.PI / 2, -Math.PI / 2 + live.pad.charge * Math.PI * 2)
            ctx.stroke()
          }
        }
        // Nearest unvisited direction pointer
        const next = SECTION_ORDER.filter((k) => !st.visited.includes(k))
          .map((k) => ISLANDS[k])
          .sort((a, b) => Math.hypot(a.x - live.car.x, a.z - live.car.z) - Math.hypot(b.x - live.car.x, b.z - live.car.z))[0]
        if (next) {
          const ang = Math.atan2(valleyProj.tz(next.z) - SIZE / 2, valleyProj.tx(next.x) - SIZE / 2)
          ctx.fillStyle = next.accent
          ctx.beginPath()
          ctx.moveTo(SIZE / 2 + Math.cos(ang) * (SIZE / 2 - 7), SIZE / 2 + Math.sin(ang) * (SIZE / 2 - 7))
          ctx.lineTo(SIZE / 2 + Math.cos(ang + 0.18) * (SIZE / 2 - 15), SIZE / 2 + Math.sin(ang + 0.18) * (SIZE / 2 - 15))
          ctx.lineTo(SIZE / 2 + Math.cos(ang - 0.18) * (SIZE / 2 - 15), SIZE / 2 + Math.sin(ang - 0.18) * (SIZE / 2 - 15))
          ctx.fill()
        }
      } else {
        ctx.fillStyle = 'rgba(37,27,56,0.9)'
        ctx.fillRect(0, 0, SIZE, SIZE)
        ctx.strokeStyle = '#fff1de'
        ctx.lineWidth = 3
        ctx.beginPath()
        circuitPts.forEach((p, i) => {
          const X = trackProj.tx(p.x), Z = trackProj.tz(p.z)
          if (i === 0) ctx.moveTo(X, Z); else ctx.lineTo(X, Z)
        })
        ctx.closePath()
        ctx.stroke()
        ctx.fillStyle = '#ffd166'
        const target = circuitPts[CHECKPOINTS[st.race.cp]] ?? START
        ctx.beginPath()
        ctx.arc(trackProj.tx(target.x), trackProj.tz(target.z), 4.5, 0, Math.PI * 2)
        ctx.fill()
      }

      const proj = st.mode === 'hub' ? valleyProj : trackProj
      const x = proj.tx(live.car.x), z = proj.tz(live.car.z)
      ctx.save()
      const offset = Math.hypot(x - SIZE / 2, z - SIZE / 2)
      const clamp = Math.min(1, (SIZE / 2 - 9) / (offset || 1))
      ctx.translate(SIZE / 2 + (x - SIZE / 2) * clamp, SIZE / 2 + (z - SIZE / 2) * clamp)
      ctx.rotate(-live.car.h + Math.PI)
      ctx.fillStyle = '#ff6f61'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(0, -8)
      ctx.lineTo(5.5, 6)
      ctx.lineTo(0, 3)
      ctx.lineTo(-5.5, 6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
      ctx.restore()
    }, 66)
    return () => clearInterval(id)
  }, [])
  return <canvas ref={ref} className="minimap" style={{ width: SIZE, height: SIZE }} aria-label="Minimap" />
}

export function ValleyMap({ onTravel }: { onTravel?: (id: SectionId) => void }) {
  const visited = useStore((s) => s.visited)
  const open = SECTION_ORDER.every((id) => visited.includes(id))
  const cvRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = cvRef.current
    if (!cv) return
    const big = 320
    cv.width = big
    cv.height = big
    const ctx = cv.getContext('2d')!
    const base = buildValleyBase(big, open)
    ctx.drawImage(base, 0, 0)
    const proj = projection(ALL_ISLANDS, big)
    for (const isl of ALL_ISLANDS) {
      if (isl.id === 'secret' && !open) continue
      const done = isl.id === 'hub' || visited.includes(isl.id)
      const px = proj.tx(isl.x), pz = proj.tz(isl.z)
      ctx.fillStyle = done ? isl.accent : '#2a203e'
      ctx.strokeStyle = done ? '#fff1de' : isl.accent
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(px, pz, done ? 8 : 7, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    ctx.fillStyle = '#ff6f61'
    ctx.beginPath()
    ctx.arc(proj.tx(live.car.x), proj.tz(live.car.z), 5, 0, Math.PI * 2)
    ctx.fill()
  }, [visited, open])
  return (
    <Panel label="Valley map" close={() => useStore.setState({ map: false })}>
      <p className="eyebrow">Lantern Valley</p>
      <h2>Valley map</h2>
      <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0 14px' }}>
        <canvas ref={cvRef} style={{ width: 260, height: 260, borderRadius: '50%', border: '2px solid #2b2140' }} aria-label="Full valley map" />
      </div>
      <ul className="navlist">
        {SECTION_ORDER.map((id) => (
          <li key={id}>
            <button disabled={!open} onClick={() => onTravel?.(id)} style={{ borderLeftColor: ISLANDS[id].accent }}>
              <b>{ISLANDS[id].name} {visited.includes(id) && <em>Delivered</em>}</b>
              <span>{open ? 'Fast travel' : visited.includes(id) ? 'Visited' : 'Not visited yet'}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="sub">Sky Lift: {open ? 'Open on Dawn Plaza' : 'Locked until all 7 districts are lit'} · Observatory: {open ? 'Open south road' : 'Hidden'}</p>
    </Panel>
  )
}
