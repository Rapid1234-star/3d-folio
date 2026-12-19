import { useEffect, useRef, useState } from 'react'
import { ALL_ISLANDS, ISLANDS, SECTION_ORDER, type SectionId } from '../game/config'
import { CHECKPOINTS, circuitPts, START } from '../game/circuitData'
import { ROADS } from '../game/roads'
import { LAKE, terrainHeight } from '../game/terrainData'
import { PADS } from '../game/worldData'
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
    cx, cz,
    tx: (x: number) => size / 2 + (x - cx) * scale,
    tz: (z: number) => size / 2 + (z - cz) * scale,
    scale,
  }
}

function buildValleyBase(size: number, open: boolean, labels = false) {
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const ctx = cv.getContext('2d')!
  const proj = projection(ALL_ISLANDS, size)
  ctx.fillStyle = '#211834'
  ctx.fillRect(0, 0, size, size)

  const img = ctx.getImageData(0, 0, size, size)
  const data = img.data
  const inv = 1 / proj.scale
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = px - size / 2
      const dz = py - size / 2
      if (dx * dx + dz * dz > (size / 2 - 1) ** 2) continue
      const wx = proj.cx + dx * inv
      const wz = proj.cz + dz * inv
      const h = terrainHeight(wx, wz)
      const lake = Math.hypot((wx - LAKE.x) * 0.83, wz - LAKE.z) < 56
      const i = (py * size + px) * 4
      if (lake) {
        data[i] = 44; data[i + 1] = 172; data[i + 2] = 166; data[i + 3] = 245
      } else {
        const shade = Math.max(0.72, Math.min(1.28, 0.90 + h * 0.017))
        const rock = h > 20 ? (h - 20) * 0.04 : 0
        data[i] = Math.min(255, Math.round((50 + rock * 95) * shade))
        data[i + 1] = Math.min(255, Math.round((96 + rock * 20) * shade))
        data[i + 2] = Math.min(255, Math.round((68 + rock * 15) * shade))
        data[i + 3] = 240
      }
    }
  }
  ctx.putImageData(img, 0, 0)

  // Draw full multi-segment polyline road network + runways + plazas
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const road of ROADS) {
    if (road.id === 'spoke-secret' && !open) continue
    ctx.strokeStyle = road.kind === 'runway' ? '#ff9475' : road.kind === 'spur' ? '#ffdca8ee' : '#f5d2a4d8'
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
    ctx.fillStyle = '#f2d3a8e6'
    ctx.beginPath()
    ctx.arc(proj.tx(isl.x), proj.tz(isl.z), (isl.id === 'hub' ? 24 : 15) * proj.scale, 0, Math.PI * 2)
    ctx.fill()
  }

  // Sky Lift & Garage micro-icons on Dawn Plaza
  const liftPad = PADS.find((p) => p.kind === 'race')
  const garPad = PADS.find((p) => p.kind === 'garage')
  if (liftPad) {
    ctx.fillStyle = open ? '#2be6db' : '#8b8399'
    ctx.strokeStyle = '#1b102e'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(proj.tx(liftPad.x), proj.tz(liftPad.z), labels ? 6.5 : 3.2, 0, Math.PI * 2)
    ctx.fill(); ctx.stroke()
  }
  if (garPad) {
    ctx.fillStyle = '#ff6f61'
    ctx.fillRect(proj.tx(garPad.x) - (labels ? 4 : 2), proj.tz(garPad.z) - (labels ? 4 : 2), labels ? 8 : 4, labels ? 8 : 4)
  }

  if (labels) {
    ctx.font = '700 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    for (const isl of ALL_ISLANDS) {
      if (isl.id === 'secret' && !open) continue
      const yOff = isl.id === 'secret' ? -13 : 19
      const px = proj.tx(isl.x), pz = proj.tz(isl.z) + yOff
      ctx.fillStyle = '#120820cc'
      ctx.fillText(isl.tag, px + 1, pz + 1)
      ctx.fillStyle = '#fff6e8'
      ctx.fillText(isl.tag, px, pz)
    }
  }
  return cv
}

const valleyProj = projection(ALL_ISLANDS, SIZE)
const trackProj = projection(circuitPts, SIZE)

function drawArrow(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, size = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-h + Math.PI)
  ctx.fillStyle = '#ff6f61'
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(0, -8 * size)
  ctx.lineTo(5.5 * size, 6 * size)
  ctx.lineTo(0, 3 * size)
  ctx.lineTo(-5.5 * size, 6 * size)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null)
  const baseCache = useRef<{ open: boolean; canvas: HTMLCanvasElement } | null>(null)
  const [zoom, setZoom] = useState<1 | 2>(1)
  const [rotate, setRotate] = useState(false)
  const zoomRef = useRef<1 | 2>(1)
  const rotRef = useRef(false)
  zoomRef.current = zoom
  rotRef.current = rotate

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
      const z = zoomRef.current
      const rot = rotRef.current
      ctx.clearRect(0, 0, SIZE, SIZE)
      ctx.save()
      ctx.beginPath()
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2)
      ctx.clip()

      if (st.mode === 'hub') {
        if (!baseCache.current || baseCache.current.open !== open) {
          baseCache.current = { open, canvas: buildValleyBase(SIZE * 2, open, false) }
        }
        const cx = valleyProj.tx(live.car.x), cz = valleyProj.tz(live.car.z)
        ctx.save()
        if (rot) {
          ctx.translate(SIZE / 2, SIZE / 2)
          ctx.rotate(live.car.h - Math.PI)
          ctx.translate(-SIZE / 2, -SIZE / 2)
        }
        if (z === 2) {
          ctx.translate(SIZE / 2 - cx * 2, SIZE / 2 - cz * 2)
          ctx.scale(2, 2)
        }
        ctx.drawImage(baseCache.current.canvas, 0, 0, SIZE, SIZE)
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 280)
        for (const isl of ALL_ISLANDS) {
          if (isl.id === 'secret' && !open) continue
          const done = isl.id === 'hub' || st.visited.includes(isl.id)
          const px = valleyProj.tx(isl.x), pz = valleyProj.tz(isl.z)
          ctx.fillStyle = done ? isl.accent : '#2a203e'
          ctx.strokeStyle = done ? '#fff1de' : isl.accent
          ctx.lineWidth = (done ? 1.8 : 2.1) / z
          ctx.globalAlpha = done ? 1 : 0.65 + pulse * 0.35
          ctx.beginPath()
          ctx.arc(px, pz, (done ? 5.2 : 4.6) / (z === 2 ? 1.4 : 1), 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          ctx.globalAlpha = 1
          if (done && isl.id !== 'hub') {
            ctx.strokeStyle = '#1b102e'
            ctx.lineWidth = 1.5 / z
            ctx.beginPath()
            ctx.moveTo(px - 2 / z, pz)
            ctx.lineTo(px - 0.3 / z, pz + 1.8 / z)
            ctx.lineTo(px + 2.5 / z, pz - 2 / z)
            ctx.stroke()
          }
          if (live.pad.id === isl.id && !live.pad.latched && live.pad.charge > 0) {
            ctx.strokeStyle = '#fff9cd'
            ctx.lineWidth = 2.4 / z
            ctx.beginPath()
            ctx.arc(px, pz, 8 / (z === 2 ? 1.3 : 1), -Math.PI / 2, -Math.PI / 2 + live.pad.charge * Math.PI * 2)
            ctx.stroke()
          }
        }
        ctx.restore()

        // Nearest unvisited direction pointer (always on outer ring)
        const next = SECTION_ORDER.filter((k) => !st.visited.includes(k))
          .map((k) => ISLANDS[k])
          .sort((a, b) => Math.hypot(a.x - live.car.x, a.z - live.car.z) - Math.hypot(b.x - live.car.x, b.z - live.car.z))[0]
        if (next) {
          let ang = Math.atan2(valleyProj.tz(next.z) - SIZE / 2, valleyProj.tx(next.x) - SIZE / 2)
          if (rot) ang += live.car.h - Math.PI
          ctx.fillStyle = next.accent
          ctx.beginPath()
          ctx.moveTo(SIZE / 2 + Math.cos(ang) * (SIZE / 2 - 7), SIZE / 2 + Math.sin(ang) * (SIZE / 2 - 7))
          ctx.lineTo(SIZE / 2 + Math.cos(ang + 0.18) * (SIZE / 2 - 15), SIZE / 2 + Math.sin(ang + 0.18) * (SIZE / 2 - 15))
          ctx.lineTo(SIZE / 2 + Math.cos(ang - 0.18) * (SIZE / 2 - 15), SIZE / 2 + Math.sin(ang - 0.18) * (SIZE / 2 - 15))
          ctx.fill()
        }
        if (z === 2) drawArrow(ctx, SIZE / 2, SIZE / 2, rot ? Math.PI : live.car.h)
        else {
          const offset = Math.hypot(cx - SIZE / 2, cz - SIZE / 2)
          const clamp = Math.min(1, (SIZE / 2 - 9) / (offset || 1))
          drawArrow(ctx, SIZE / 2 + (cx - SIZE / 2) * clamp, SIZE / 2 + (cz - SIZE / 2) * clamp, rot ? Math.PI : live.car.h)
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
        const x = trackProj.tx(live.car.x), z2 = trackProj.tz(live.car.z)
        const offset = Math.hypot(x - SIZE / 2, z2 - SIZE / 2)
        const clamp = Math.min(1, (SIZE / 2 - 9) / (offset || 1))
        drawArrow(ctx, SIZE / 2 + (x - SIZE / 2) * clamp, SIZE / 2 + (z2 - SIZE / 2) * clamp, live.car.h)
      }
      ctx.restore()
    }, 66)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="minimap-wrap">
      <div className="minimap-tools">
        <button className={zoom === 2 ? 'on' : ''} onClick={() => setZoom(zoom === 1 ? 2 : 1)} aria-label="Toggle minimap zoom">{zoom}×</button>
        <button className={rotate ? 'on' : ''} onClick={() => setRotate(!rotate)} aria-label="Toggle heading-up map">{rotate ? 'HDG' : 'N'}</button>
      </div>
      <canvas ref={ref} className="minimap" style={{ width: SIZE, height: SIZE }} aria-label="Minimap" />
    </div>
  )
}

export function ValleyMap({ onTravel }: { onTravel?: (id: SectionId) => void }) {
  const visited = useStore((s) => s.visited)
  const open = SECTION_ORDER.every((id) => visited.includes(id))
  const cvRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = cvRef.current
    if (!cv) return
    const big = 420
    cv.width = big
    cv.height = big
    const ctx = cv.getContext('2d')!
    const base = buildValleyBase(big, open, true)
    ctx.drawImage(base, 0, 0)
    const proj = projection(ALL_ISLANDS, big)
    for (const isl of ALL_ISLANDS) {
      if (isl.id === 'secret' && !open) continue
      const done = isl.id === 'hub' || visited.includes(isl.id)
      const px = proj.tx(isl.x), pz = proj.tz(isl.z)
      ctx.fillStyle = done ? isl.accent : '#2a203e'
      ctx.strokeStyle = done ? '#fff1de' : isl.accent
      ctx.lineWidth = 2.6
      ctx.beginPath()
      ctx.arc(px, pz, done ? 9 : 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
    drawArrow(ctx, proj.tx(live.car.x), proj.tz(live.car.z), live.car.h, 1.35)
  }, [visited, open])
  return (
    <Panel label="Valley map" close={() => useStore.setState({ map: false })}>
      <p className="eyebrow">Lantern Valley</p>
      <h2>Valley map</h2>
      <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0 12px' }}>
        <canvas ref={cvRef} style={{ width: 320, height: 320, maxWidth: '100%', borderRadius: '50%', border: '2px solid #2b2140' }} aria-label="Full valley map" />
      </div>
      <p className="sub" style={{ textAlign: 'center', marginTop: 0 }}>● Visited &nbsp; ○ Unvisited &nbsp; ▲ You &nbsp; <span style={{ color: '#ff6f61' }}>■</span> Garage &nbsp; <span style={{ color: open ? '#2be6db' : '#8b8399' }}>●</span> Sky Lift</p>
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
