import { useEffect, useRef, useState } from 'react'
import { touchInput } from '../game/input'
import { isTouchDevice } from './hooks'

function HoldButton({ k, label, cls }: { k: 'gas' | 'brake' | 'drift' | 'turbo'; label: string; cls: string }) {
  const [down, setDown] = useState(false)
  const set = (v: boolean) => { touchInput[k] = v; setDown(v) }
  return (
    <button
      className={`tbtn ${cls} ${down ? 'down' : ''}`}
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); set(true) }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={label}
    >
      {label}
    </button>
  )
}

export function TouchControls() {
  const [on, setOn] = useState(isTouchDevice())
  const [knob, setKnob] = useState(0)
  const base = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const first = () => setOn(true)
    window.addEventListener('touchstart', first, { once: true })
    return () => window.removeEventListener('touchstart', first)
  }, [])
  useEffect(() => { touchInput.active = on }, [on])
  if (!on) return null

  const move = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect()
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
    const v = Math.max(-1, Math.min(1, dx * 1.2))
    touchInput.steer = Math.abs(v) < 0.08 ? 0 : v
    setKnob(v)
  }
  const end = () => { touchInput.steer = 0; setKnob(0) }

  return (
    <div className="touch" onContextMenu={(e) => e.preventDefault()}>
      <div
        className="stick"
        ref={base}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e) }}
        onPointerMove={(e) => { if (e.buttons || e.pressure > 0) move(e) }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <i style={{ transform: `translateX(${knob * 44}px)` }} />
        <span>STEER</span>
      </div>
      <div className="tbtns">
        <HoldButton k="turbo" label="TURBO" cls="turbo" />
        <HoldButton k="drift" label="DRIFT" cls="drift" />
        <HoldButton k="brake" label="BRAKE" cls="brake" />
        <HoldButton k="gas" label="GAS" cls="gas" />
      </div>
    </div>
  )
}
