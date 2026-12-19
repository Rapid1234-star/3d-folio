import { useEffect, useRef, useState } from 'react'
import { useStore, type Quality } from '../store'
import { SECTION_ORDER } from '../game/config'
import { initAudio, setMuted } from '../audio'
import { snapCamera } from '../game/CameraRig'
import { FastNav, Panel, ResetButton, SectionOverlay } from './Panels'
import { Icon } from './Icon'
import { isTouchDevice } from './hooks'

const controls = () => isTouchDevice()
  ? 'Steer on the left. Gas, brake and jump on the right. Hold TURBO for unlimited boost.'
  : 'WASD or arrows to drive · Hold Shift or Y/RB on gamepad for turbo · Space to jump · R to reset · T for time · Y for rain · M for map · P to pause'

function Graphics() {
  const mode = useStore(s => s.qualityMode)
  const tier = useStore(s => s.quality)
  const software = useStore(s => s.software)
  return <label className="sel">Graphics
    <select disabled={software} value={software ? 'low' : mode === 'auto' ? 'auto' : tier}
      onChange={({ target: { value } }) => value === 'auto'
        ? useStore.getState().setQualityMode('auto') : useStore.getState().setQuality(value as Quality)}>
      <option value="auto">Auto ({tier})</option>
      <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
    </select>
  </label>
}

export function Loader() {
  const boot = useStore(s => s.boot)
  const percent = useStore(s => s.percent)
  const muted = useStore(s => s.muted)
  const lit = useStore(s => SECTION_ORDER.filter(id => s.visited.includes(id)).length)
  const ready = boot === 'ready'
  const cta = useRef<HTMLButtonElement>(null)
  const touch = isTouchDevice()
  useEffect(() => { if (ready) cta.current?.focus({ preventScroll: true }) }, [ready])

  function start() {
    if (!ready) return
    initAudio()
    setMuted(useStore.getState().muted)
    snapCamera()
    useStore.getState().start()
  }

  const radius = 49
  const circ = 2 * Math.PI * radius
  const dashOffset = circ * (1 - Math.max(0, Math.min(100, percent)) / 100)

  return (
    <main className="spotlight-screen" aria-label="Start Sky Courier">
      <div className="spotlight-grid" aria-hidden="true" />
      <div className="spotlight-stage">
        <button
          ref={cta}
          className={`spotlight-ring ${ready ? 'ready' : ''}`}
          disabled={!ready}
          onClick={start}
          aria-label={ready ? `Start Sky Courier${lit ? `, ${lit} of ${SECTION_ORDER.length} lit` : ''}` : `Loading valley ${percent} percent`}
        >
          <svg className="spotlight-progress" viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r={radius} className="track" />
            <circle
              cx="50" cy="50" r={radius}
              className="fill"
              style={{ strokeDasharray: circ, strokeDashoffset: dashOffset }}
            />
          </svg>
        </button>

        <div className="spotlight-callout">
          {ready ? (
            <button className="spotlight-cta" onClick={start}>
              <span>{touch ? 'TAP TO' : 'CLICK TO'}<br />START</span>
              {lit > 0 && <small>{lit}/{SECTION_ORDER.length} lit</small>}
            </button>
          ) : (
            <span className="spotlight-loading" role="status" aria-live="polite">
              {percent}%
            </span>
          )}
          <svg className="spotlight-arrow" viewBox="0 0 64 36" aria-hidden="true">
            <path d="M58 6 Q34 2 8 24 M8 24 L20 26 M8 24 L13 12" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <button
            className="spotlight-sound"
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            onClick={(e) => { e.stopPropagation(); useStore.getState().toggleMute() }}
          >
            <Icon name={muted ? 'muted' : 'sound'} size={24} />
          </button>
        </div>
      </div>

      <div className="spotlight-corners">
        <button className="corner-link" disabled={!ready} onClick={() => useStore.getState().setFastNav(true)}>
          Browse without driving
        </button>
        <div className="corner-gfx"><Graphics /></div>
      </div>
    </main>
  )
}

export function Pause() {
  const muted = useStore(s => s.muted)
  const browse = useStore(s => s.fastNav || s.expanded)
  const resume = () => useStore.setState({ paused: false })
  if (browse) return <><FastNav /><SectionOverlay /></>
  return <Panel label="Paused" close={resume}>
    <p className="eyebrow">Sky Courier</p>
    <h2>Paused</h2>
    <div className="links">
      <button className="cta small" onClick={resume}>Resume</button>
      <button className="ghost" onClick={useStore.getState().toggleMute}>Sound: {muted ? 'Off' : 'On'}</button>
    </div>
    <Graphics />
    <h3>Controls</h3><p>{controls()}</p>
    <div className="links">
      <button className="ghost" onClick={() => useStore.getState().setFastNav(true)}>Browse sections</button>
      <ResetButton />
    </div>
  </Panel>
}

export function Rotate() {
  return <main className="notice"><Icon name="route" size={54} /><h1>Rotate your device</h1>
    <p>Turn to landscape to drive.</p><button className="ghost rotate-retry">Try fullscreen</button></main>
}

export function Failure({ lost = false }: { lost?: boolean }) {
  const [browse, setBrowse] = useState(!lost)
  return <main className="notice">
    <h1>{lost ? 'Graphics interrupted' : 'Valley unavailable'}</h1>
    <p>{lost ? 'Your drive is paused while graphics reconnect.' : 'You can still explore the full portfolio.'}</p>
    <button className="ghost" onClick={() => setBrowse(true)}>Browse sections</button>
    <button className="cta" onClick={() => location.reload()}>Reload valley</button>
    {browse && <FastNav fallback onDismiss={() => setBrowse(false)} />}
  </main>
}
