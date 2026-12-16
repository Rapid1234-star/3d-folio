import { useEffect, useRef } from 'react'
import { ALL_ISLANDS, SECTION_ORDER } from '../game/config'
import { circuitLocal, START } from '../game/circuitData'
import { CIRCUIT_ORIGIN } from '../game/config'
import { live, useStore } from '../store'

const SIZE = 148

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
      ctx.fillStyle = 'rgba(43,33,64,0.55)'
      ctx.beginPath()
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2)
      ctx.fill()
      let tx: (x: number) => number
      let tz: (z: number) => number
      if (st.mode === 'hub') {
        const minX = -210, maxX = 230, minZ = -240, maxZ = 330
        const s = (SIZE - 22) / Math.max(maxX - minX, maxZ - minZ)
        tx = (x) => SIZE / 2 + (x - (minX + maxX) / 2) * s
        tz = (z) => SIZE / 2 + (z - (minZ + maxZ) / 2) * s
        const open = SECTION_ORDER.every((k) => st.visited.includes(k))
        for (const isl of ALL_ISLANDS) {
          if (isl.id === 'secret' && !open) continue
          const done = isl.id === 'hub' || st.visited.includes(isl.id)
          ctx.fillStyle = done ? isl.accent : 'rgba(255,241,222,0.55)'
          ctx.beginPath()
          ctx.arc(tx(isl.x), tz(isl.z), Math.max(3, isl.r * s), 0, Math.PI * 2)
          ctx.fill()
        }
      } else {
        const s = (SIZE - 22) / 620
        const ox = CIRCUIT_ORIGIN.x + 140
        tx = (x) => SIZE / 2 + (x - ox) * s
        tz = (z) => SIZE / 2 + (z - 10) * s
        ctx.strokeStyle = '#fff1de'
        ctx.lineWidth = 3
        ctx.beginPath()
        circuitLocal.forEach((p, i) => {
          const X = tx(p.x + CIRCUIT_ORIGIN.x), Z = tz(p.z + CIRCUIT_ORIGIN.z)
          if (i === 0) ctx.moveTo(X, Z)
          else ctx.lineTo(X, Z)
        })
        ctx.closePath()
        ctx.stroke()
        ctx.fillStyle = '#ffd166'
        ctx.fillRect(tx(START.x) - 3, tz(START.z) - 1.5, 6, 3)
      }
      const x = tx(live.car.x), z = tz(live.car.z)
      ctx.save()
      ctx.translate(x, z)
      ctx.rotate(-live.car.h + Math.PI)
      ctx.fillStyle = '#ff6f61'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(0, -6)
      ctx.lineTo(4.5, 5)
      ctx.lineTo(-4.5, 5)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }, 80)
    return () => clearInterval(id)
  }, [])
  return <canvas ref={ref} className="minimap" style={{ width: SIZE, height: SIZE }} aria-label="Minimap" />
}
