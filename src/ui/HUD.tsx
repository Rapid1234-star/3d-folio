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

// Cache the edge rays once. Only the composited SVG layer moves during turbo.
const rays = Array.from({ length: 36 }, (_, i) => {
  const a = i * Math.PI / 18
  const x = Math.cos(a), y = Math.sin(a)
  const near = (i % 3 === 0 ? 38 : 44) / Math.max(Math.abs(x), Math.abs(y))
  return `M${x * near} ${y * near} L${x * 85 - .17 * y} ${y * 85 + .17 * x} l${.34 * y} ${-.34 * x}Z`
}).join(' ')

function Speedo() {
  const speed = useLive(() => Math.round(live.speed * 3.6), 80)
  const kind = useLive(() => live.boostKind, 50)
  const effects = useStore(s => s.quality !== 'low' && !currentUi(s).simFrozen)
  const status = kind === 'stack' ? 'SPEED STACK' : kind === 'pad' ? 'BOOST PAD' : kind ? 'TURBO' : 'HOLD TURBO'
  return <>
    {effects && kind && speed > 65 && <svg className="speed-lines" aria-hidden="true" viewBox="-50 -50 100 100" preserveAspectRatio="none">
      <path d={rays} fill="#ffffff80" />
    </svg>}
    {kind === 'stack' && <div className="stack-burst" aria-hidden="true">SPEED STACK!</div>}
    <div className={`speedo ${kind ?? ''}`}>
      <div className="kmh"><b>{Math.abs(speed)}</b><span>km/h</span></div>
      <span className="boost-label" role="status"><Icon name="bolt" size={14} />{status}</span>
    </div>
  </>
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

function Banner() {
  const banner = useStore(s => s.banner)
  useEffect(() => {
    if (!banner) return
    const timer = setTimeout(() => useStore.setState(s => s.banner?.id === banner.id ? { banner: null } : s), 3000)
    return () => clearTimeout(timer)
  }, [banner])
  if (!banner) return null
  return (
    <div key={banner.id} className="title-sting" role="status" aria-live="polite">
      <div className="sting-bar" />
      <strong>{banner.title}</strong>
      <span>{banner.sub}</span>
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
  const qualityMode = useStore((s) => s.qualityMode)
  const setQuality = useStore((s) => s.setQuality)
  const setQualityMode = useStore((s) => s.setQualityMode)
  const setGarage = useStore((s) => s.setGarage)
  const setFastNav = useStore((s) => s.setFastNav)
  const setAch = useStore((s) => s.setAchievementsOpen)
  const racing = useStore((s) => s.mode === 'circuit')
  const touch = isTouchDevice()
  if (!started) return <Flash />
  // Cycle preserves 'auto': auto -> low -> medium -> high -> auto
  const cycle = () => {
    if (qualityMode === 'auto') setQuality('low')
    else if (quality === 'low') setQuality('medium')
    else if (quality === 'medium') setQuality('high')
    else setQualityMode('auto')
  }
  return (
    <div className={`hud ${touch ? 'mobile' : ''} ${racing ? 'racing' : ''}`}>
      <Flash />
      <Toasts />
      <Banner />
      {!racing && <Opening />}
      {racing ? <RaceHud /> : (
        <div className="hud-row">
          <div className="top-left"><Progress /><Clock /></div>
          <div className="top-right">
            <Tool icon="menu" label="All sections" action={() => setFastNav(true)} />
            <Tool icon="map" label="Valley map" action={() => useStore.setState({ map: true })} />
            <Tool icon="garage" label="Garage" action={() => setGarage(true)} />
            <Tool icon="trophy" label="Achievements" action={() => setAch(true)} />
            <Tool icon={muted ? 'muted' : 'sound'} label={muted ? 'Unmute sound' : 'Mute sound'} action={() => { toggleMute(); setMuted(!muted) }} />
            <Tool icon="graphics" label={qualityMode === 'auto' ? `Graphics: auto (${quality})` : `Graphics: ${quality}`} action={cycle} />
            <PauseTool />
          </div>
        </div>
      )}
      <Rings />
      {!touch && <div className="keys"><kbd>WASD</kbd> Drive <kbd>Shift</kbd> Hold turbo <kbd>Space</kbd> Jump <kbd>R</kbd> Reset</div>}
      <div className="bottom-left"><Minimap /></div>
      <Speedo />
    </div>
  )
}
