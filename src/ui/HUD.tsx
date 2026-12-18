import { useEffect, useRef } from 'react'
import { currentUi, live, useStore } from '../store'
import { SECTION_ORDER, ISLANDS, LAPS } from '../game/config'
import { exitRace, fmt } from '../game/raceControl'
import { setMuted } from '../audio'
import { useLive, isTouchDevice } from './hooks'
import { Minimap } from './Minimap'
import { CHECKPOINTS } from '../game/circuitData'
import { Icon, type IconName } from './Icon'

function Tool({ icon, label, action }: { icon: IconName; label: string; action: () => void }) {
  return (
    <button className="ibtn" onClick={action} title={label} aria-label={label}>
      <Icon name={icon} /><span aria-hidden="true">{label}</span>
    </button>
  )
}

function Speedo() {
  const speed = useLive(() => Math.round(live.speed * 3.6), 80)
  const meter = useLive(() => live.meter, 80)
  const boosting = useLive(() => live.boosting, 80)
  const status = boosting ? 'Boosting' : meter >= 1 ? 'Turbo ready' : 'Cooling'
  return (
    <div className={`speedo ${boosting ? 'boost' : ''}`}>
      <div className="kmh"><b>{Math.abs(speed)}</b><span>km/h</span></div>
      <div className="meter" role="meter" aria-label="Turbo readiness" aria-valuenow={Math.round(meter * 100)} aria-valuetext={status}>
        <span><Icon name="bolt" size={14} />{status}</span>
        <div><i style={{ transform: `scaleX(${meter})` }} /></div>
      </div>
    </div>
  )
}

function Progress() {
  const visited = useStore((s) => s.visited)
  const sparks = useStore((s) => s.sparks)
  const n = SECTION_ORDER.filter((k) => visited.includes(k)).length
  return (
    <div className="chip progress" title={n === SECTION_ORDER.length ? 'Sky Lift unlocked' : 'Light every district to unlock the Sky Lift'}>
      <span>Districts <b>{n}/{SECTION_ORDER.length}</b></span>
      <div className="dots" aria-hidden="true">
        {SECTION_ORDER.map((k) => <i key={k} className={visited.includes(k) ? 'on' : ''} style={{ ['--c' as string]: ISLANDS[k].accent }} title={ISLANDS[k].tag} />)}
      </div>
      <span className="sep" />
      <Icon name="spark" size={16} /><span>Sparks <b>{sparks}</b></span>
    </div>
  )
}

function Clock() {
  const hour = useLive(() => live.hour, 500)
  const wet = useLive(() => live.weather > 0.4, 500)
  const h = Math.floor(hour)
  const m = Math.floor((hour - h) * 60 / 10) * 10
  const night = hour < 5.5 || hour > 20.3
  return <span className="chip small" title="T changes time of day · Y toggles rain"><Icon name={wet ? 'rain' : night ? 'moon' : 'sun'} size={18} />{String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}</span>
}

function PauseTool() {
  return <Tool icon="pause" label="Pause" action={() => useStore.setState({ paused: true })} />
}

function RaceHud() {
  const race = useStore((s) => s.race)
  const ms = useLive(() => live.raceMs, 50)
  const lapMs = useLive(() => live.lapMs, 50)
  const cd = useLive(() => Math.ceil(live.countdown), 100)
  const bestLap = useStore((s) => s.bestLap)
  return (
    <>
      <div className="racehud">
        <div><small>LAP</small><b>{Math.min(race.lap, LAPS)}/{LAPS}</b></div>
        <div><small>TIME</small><b>{fmt(race.phase === 'finished' ? race.total : ms)}</b></div>
        <div><small>LAP TIME</small><b>{fmt(lapMs)}</b></div>
        <div><small>BEST</small><b>{bestLap ? fmt(bestLap) : '--'}</b></div>
        <div><small>CP</small><b>{race.cp}/{CHECKPOINTS.length}</b></div>
        <button className="ghost" onClick={() => exitRace()}>Exit</button>
        <PauseTool />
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
  const toast = useStore(s => s.toasts[0])
  const frozen = useStore(s => currentUi(s).simFrozen)
  useEffect(() => {
    if (!toast || frozen) return
    const timer = setTimeout(() => useStore.setState(s =>
      s.toasts[0] === toast ? { toasts: s.toasts.slice(1) } : s), 3000)
    return () => clearTimeout(timer)
  }, [toast, frozen])
  return (
    <div className="toasts" aria-live="polite">
      {toast && <div key={toast.id} className={`toast ${toast.kind}`}>{toast.text}</div>}
    </div>
  )
}

function Opening() {
  const percent = useLive(() => live.pad.latched ? 0 : Math.ceil(live.pad.charge * 100), 40)
  if (!percent) return null
  return <div className="chip opening" role="progressbar" aria-label="Opening" aria-valuenow={percent}>Opening… {percent}%</div>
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
  const racing = useStore((s) => s.mode === 'circuit')
  const touch = isTouchDevice()
  if (!started) return <Flash />
  const cycle = () => setQuality(quality === 'low' ? 'medium' : quality === 'medium' ? 'high' : 'low')
  return (
    <div className={`hud ${touch ? 'mobile' : ''} ${racing ? 'racing' : ''}`}>
      <Flash />
      <Toasts />
      {!racing && <Opening />}
      {racing ? <RaceHud /> : (
        <div className="hud-row">
          <div className="top-left"><Progress /><Clock /></div>
          <div className="top-right">
            <Tool icon="menu" label="All sections" action={() => setFastNav(true)} />
            <Tool icon="garage" label="Garage" action={() => setGarage(true)} />
            <Tool icon="trophy" label="Achievements" action={() => setAch(true)} />
            <Tool icon={muted ? 'muted' : 'sound'} label={muted ? 'Unmute sound' : 'Mute sound'} action={() => { toggleMute(); setMuted(!muted) }} />
            <Tool icon="graphics" label={`Graphics: ${quality}`} action={cycle} />
            <PauseTool />
          </div>
        </div>
      )}
      <Rings />
      {!touch && <div className="keys"><kbd>WASD</kbd> Drive <kbd>Shift</kbd> Turbo <kbd>Space</kbd> Jump <kbd>R</kbd> Reset</div>}
      <div className="bottom-left"><Minimap /></div>
      <Speedo />
    </div>
  )
}
