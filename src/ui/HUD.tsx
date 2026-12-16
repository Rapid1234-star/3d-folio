import { useEffect, useRef } from 'react'
import { live, useStore } from '../store'
import { SECTION_ORDER, ISLANDS, LAPS } from '../game/config'
import { exitRace, fmt } from '../game/raceControl'
import { setMuted } from '../audio'
import { useLive, isTouchDevice } from './hooks'
import { Minimap } from './Minimap'

function Speedo() {
  const speed = useLive(() => Math.round(live.speed * 3.6), 80)
  const meter = useLive(() => live.meter, 80)
  const boosting = useLive(() => live.boosting, 80)
  const drifting = useLive(() => live.drifting, 80)
  return (
    <div className={`speedo ${boosting ? 'boost' : ''}`}>
      <div className="kmh"><b>{speed}</b><span>km/h</span></div>
      <div className="meter" title="Drift to charge, Space to spend">
        <i style={{ width: `${meter * 100}%` }} className={drifting ? 'hot' : ''} />
        <span>{drifting ? 'DRIFTING' : meter > 0.95 ? 'TURBO FULL' : 'TURBO'}</span>
      </div>
    </div>
  )
}

function Progress() {
  const visited = useStore((s) => s.visited)
  const sparks = useStore((s) => s.sparks)
  const n = SECTION_ORDER.filter((k) => visited.includes(k)).length
  return (
    <div className="chip progress">
      <div className="dots" aria-label={`${n} of 5 islands lit`}>
        {SECTION_ORDER.map((k) => <i key={k} className={visited.includes(k) ? 'on' : ''} style={{ ['--c' as string]: ISLANDS[k].accent }} title={ISLANDS[k].tag} />)}
      </div>
      <span>{n}/5 lit</span>
      <span className="sep" />
      <span>✦ {sparks}</span>
    </div>
  )
}

function Clock() {
  const hour = useLive(() => live.hour, 500)
  const wet = useLive(() => live.weather > 0.4, 500)
  const h = Math.floor(hour)
  const m = Math.floor((hour - h) * 60 / 10) * 10
  const night = hour < 5.5 || hour > 20.3
  return <span className="chip small" title="T skips ahead, Y toggles rain">{wet ? '🌧' : night ? '🌙' : '☀'} {String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}</span>
}

function RaceHud() {
  const mode = useStore((s) => s.mode)
  const race = useStore((s) => s.race)
  const ms = useLive(() => live.raceMs, 50)
  const lapMs = useLive(() => live.lapMs, 50)
  const cd = useLive(() => Math.ceil(live.countdown), 100)
  const bestLap = useStore((s) => s.bestLap)
  if (mode !== 'circuit') return null
  return (
    <>
      <div className="racehud">
        <div><small>LAP</small><b>{Math.min(race.lap, LAPS)}/{LAPS}</b></div>
        <div><small>TIME</small><b>{fmt(race.phase === 'finished' ? race.total : ms)}</b></div>
        <div><small>LAP TIME</small><b>{fmt(lapMs)}</b></div>
        <div><small>BEST</small><b>{bestLap ? fmt(bestLap) : '--'}</b></div>
        <div><small>CP</small><b>{race.cp}/4</b></div>
        <button className="ghost" onClick={() => exitRace()}>Exit race</button>
      </div>
      {race.phase === 'countdown' && cd > 0 && <div className="countdown" key={cd}>{cd}</div>}
      {race.phase === 'running' && ms < 900 && <div className="countdown go">GO!</div>}
    </>
  )
}

function Rings() {
  const n = useLive(() => live.ringCount, 100)
  const air = useLive(() => !live.grounded, 100)
  if (!air || n === 0) return null
  return <div className="rings">RINGS {n}/5</div>
}

function Flash() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      if (ref.current) ref.current.style.opacity = String(Math.min(1, live.respawnFlash))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <div className="flash" ref={ref} />
}

function Toasts() {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className={`toast ${t.kind ?? ''}`}>{t.text}</div>)}
    </div>
  )
}

export function HUD() {
  const started = useStore((s) => s.started)
  const muted = useStore((s) => s.muted)
  const toggleMute = useStore((s) => s.toggleMute)
  const quality = useStore((s) => s.quality)
  const setQuality = useStore((s) => s.setQuality)
  const setGarage = useStore((s) => s.setGarage)
  const setFastNav = useStore((s) => s.setFastNav)
  const setAch = useStore((s) => s.setAchievementsOpen)
  const touch = isTouchDevice()
  if (!started) return <Flash />
  const cycle = () => setQuality(quality === 'low' ? 'medium' : quality === 'medium' ? 'high' : 'low')
  return (
    <>
      <Flash />
      <Toasts />
      <div className="top-left"><Progress /><Clock /></div>
      <div className="top-right">
        <button className="ibtn" onClick={() => setFastNav(true)} title="All sections" aria-label="All sections">☰</button>
        <button className="ibtn" onClick={() => setGarage(true)} title="Garage" aria-label="Garage">🎨</button>
        <button className="ibtn" onClick={() => setAch(true)} title="Achievements" aria-label="Achievements">🏆</button>
        <button className="ibtn" onClick={() => { toggleMute(); setMuted(!muted) }} title="Sound" aria-label="Toggle sound">{muted ? '🔇' : '🔊'}</button>
        <button className="ibtn txt" onClick={cycle} title="Graphics quality" aria-label="Graphics quality">{quality[0].toUpperCase()}</button>
      </div>
      <RaceHud />
      <Rings />
      {!touch && <div className="keys">WASD drive · Shift drift · Space turbo · R reset</div>}
      <div className="bottom-left"><Minimap /></div>
      <Speedo />
    </>
  )
}
