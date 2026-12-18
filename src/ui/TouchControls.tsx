import { useEffect, useRef, useState } from 'react'
import { pressed, touchInput } from '../game/input'
import { isTouchDevice } from './hooks'

function HoldButton({ k, label, cls }: { k: 'gas' | 'brake' | 'jump' | 'turbo'; label: string; cls: string }) {
  const [down, setDown] = useState(false)
  const set = (v: boolean) => { touchInput[k] = v; setDown(v) }
  useEffect(() => {
    const release = () => { touchInput[k] = false; setDown(false) }
    window.addEventListener('blur', release)
    return () => { window.removeEventListener('blur', release); touchInput[k] = false }
  }, [k])
  return (
    <button
      className={`tbtn ${cls} ${down ? 'down' : ''}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        if (k === 'jump') pressed.jump = true
        set(true)
      }}
      onLostPointerCapture={() => set(false)}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={k === 'turbo' ? 'Hold for unlimited turbo' : label}
      aria-pressed={down}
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
  useEffect(() => {
    touchInput.active = on
    const release = () => { touchInput.steer = 0; setKnob(0) }
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('blur', release)
      touchInput.active = false
      touchInput.steer = 0
    }
  }, [on])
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
        onLostPointerCapture={end}
      >
        <i style={{ transform: `translateX(${knob * 44}px)` }} />
        <span>STEER</span>
      </div>
      <div className="tbtns">
        <HoldButton k="turbo" label="TURBO" cls="turbo" />
        <HoldButton k="jump" label="JUMP" cls="jump" />
        <HoldButton k="brake" label="BRAKE" cls="brake" />
        <HoldButton k="gas" label="GAS" cls="gas" />
      </div>
    </div>
  )
}
