import { useEffect, useRef } from 'react'
import { ALL_ISLANDS, ISLANDS, SECTION_ORDER } from '../game/config'
import { CHECKPOINTS, circuitPts, START } from '../game/circuitData'
import { ROADS } from '../game/roads'
import { live, useStore } from '../store'

const SIZE = 148

function projection(points: { x: number; z: number }[]) {
  const xs = points.map((p) => p.x), zs = points.map((p) => p.z)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2
  const radius = Math.max(...points.map((p) => Math.hypot(p.x - cx, p.z - cz)))
  const scale = (SIZE / 2 - 13) / radius
  return {
    tx: (x: number) => SIZE / 2 + (x - cx) * scale,
    tz: (z: number) => SIZE / 2 + (z - cz) * scale,
  }
}

const valley = projection(ALL_ISLANDS)
const track = projection(circuitPts)

export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const ctx = c.getContext('2d')!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = SIZE * dpr
    c.height = SIZE * dpr
    ctx.scale(dpr, dpr)
    const id = setInterval(() => {
      const st = useStore.getState()
      ctx.clearRect(0, 0, SIZE, SIZE)
      ctx.fillStyle = 'rgba(37,27,56,0.84)'
      ctx.beginPath()
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2)
      ctx.fill()
      const { tx, tz } = st.mode === 'hub' ? valley : track
      if (st.mode === 'hub') {
        const open = SECTION_ORDER.every((k) => st.visited.includes(k))
        ctx.strokeStyle = '#fff1de70'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        for (const road of ROADS) {
          if (road.id === 'spoke-secret' && !open) continue
          ctx.moveTo(tx(road.ax), tz(road.az))
          ctx.lineTo(tx(road.bx), tz(road.bz))
        }
        ctx.stroke()
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 280)
        for (const isl of ALL_ISLANDS) {
          if (isl.id === 'secret' && !open) continue
          const done = isl.id === 'hub' || st.visited.includes(isl.id)
          ctx.fillStyle = done ? isl.accent : '#362d4b'
          ctx.strokeStyle = done ? '#fff1de' : isl.accent
          ctx.globalAlpha = done ? 1 : 0.55 + pulse * 0.45
          ctx.beginPath()
          ctx.arc(tx(isl.x), tz(isl.z), done ? 6 : 5, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          ctx.globalAlpha = 1
        }
      } else {
        ctx.strokeStyle = '#fff1de'
        ctx.lineWidth = 3
        ctx.beginPath()
        circuitPts.forEach((p, i) => {
          const X = tx(p.x), Z = tz(p.z)
          if (i === 0) ctx.moveTo(X, Z)
          else ctx.lineTo(X, Z)
        })
        ctx.closePath()
        ctx.stroke()
        ctx.fillStyle = '#ffd166'
        const target = circuitPts[CHECKPOINTS[st.race.cp]] ?? START
        ctx.beginPath()
        ctx.arc(tx(target.x), tz(target.z), 4, 0, Math.PI * 2)
        ctx.fill()
      }
      if (st.mode === 'hub') {
        const next = SECTION_ORDER.filter((id) => !st.visited.includes(id))
          .map((id) => ISLANDS[id])
          .sort((a, b) => Math.hypot(a.x - live.car.x, a.z - live.car.z) - Math.hypot(b.x - live.car.x, b.z - live.car.z))[0]
        if (next) {
          const ang = Math.atan2(tz(next.z) - SIZE / 2, tx(next.x) - SIZE / 2)
          ctx.fillStyle = next.accent
          ctx.beginPath()
          ctx.moveTo(SIZE / 2 + Math.cos(ang) * (SIZE / 2 - 8), SIZE / 2 + Math.sin(ang) * (SIZE / 2 - 8))
          ctx.lineTo(SIZE / 2 + Math.cos(ang + 0.18) * (SIZE / 2 - 16), SIZE / 2 + Math.sin(ang + 0.18) * (SIZE / 2 - 16))
          ctx.lineTo(SIZE / 2 + Math.cos(ang - 0.18) * (SIZE / 2 - 16), SIZE / 2 + Math.sin(ang - 0.18) * (SIZE / 2 - 16))
          ctx.fill()
        }
      }
      const x = tx(live.car.x), z = tz(live.car.z)
      ctx.save()
      const offset = Math.hypot(x - SIZE / 2, z - SIZE / 2)
      const clamp = Math.min(1, (SIZE / 2 - 9) / offset)
      ctx.translate(SIZE / 2 + (x - SIZE / 2) * clamp, SIZE / 2 + (z - SIZE / 2) * clamp)
      ctx.rotate(-live.car.h + Math.PI)
      ctx.fillStyle = '#ff6f61'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(0, -8)
      ctx.lineTo(6, 6)
      ctx.lineTo(0, 3)
      ctx.lineTo(-6, 6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }, 80)
    return () => clearInterval(id)
  }, [])
  return <canvas ref={ref} className="minimap" style={{ width: SIZE, height: SIZE }} aria-label="Minimap" />
}

export function ValleyMap() {
  const visited = useStore((s) => s.visited)
  const open = SECTION_ORDER.every((id) => visited.includes(id))
  return <div className="start">
    <div className="start-card">
      <p className="eyebrow">Lantern Valley</p>
      <h2>The valley map</h2>
      <ul className="navlist">
        {SECTION_ORDER.map((id) => <li key={id}><b>{ISLANDS[id].name}</b> {visited.includes(id) ? 'Delivered' : 'Not visited yet'}</li>)}
        <li><b>Sky Lift</b> {open ? 'Open' : 'Locked until every district is lit'}</li>
        <li><b>Observatory</b> {open ? 'Open' : 'Hidden'}</li>
      </ul>
      <button className="cta" onClick={() => useStore.setState({ map: false })}>Back to driving</button>
    </div>
  </div>
}
