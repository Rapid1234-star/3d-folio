import { useEffect, useRef, useState } from 'react'
import { useStore, type Quality } from '../store'
import { SECTION_ORDER } from '../game/config'
import { initAudio, setMuted, sfx } from '../audio'
import { startIntroOrbit } from '../game/CameraRig'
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
  return <label className="sel" onClick={(e) => e.stopPropagation()}>Graphics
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
    sfx.reveal()
    startIntroOrbit()
    useStore.getState().start()
  }

  return (
    <main
      className={`start start-screen spotlight-start ${ready ? 'ready' : ''}`}
      aria-label="Start Sky Courier"
      onClick={() => { if (ready) start() }}
    >
      <div className="spotlight-cta-wrap">
        <button
          ref={cta}
          className={`cta start-cta ${ready ? 'ready' : ''}`}
          disabled={!ready}
          onClick={(e) => { e.stopPropagation(); start() }}
          aria-label={ready ? `Start Sky Courier${lit ? `, ${lit} of ${SECTION_ORDER.length} lit` : ''}` : `Loading valley ${percent} percent`}
        >
          {ready ? (
            <span className="chalk-text">{touch ? 'TAP TO' : 'CLICK TO'}<br />START</span>
          ) : (
            <span className="start-loading-label" role="status" aria-live="polite">
              LOADING<br />{percent}%
            </span>
          )}
        </button>

        {ready && lit > 0 && (
          <span className="start-progress-pill" aria-hidden="true">
            {lit}/{SECTION_ORDER.length} LIT
          </span>
        )}

        {!ready && (
          <div className="milestone" aria-hidden="true">
            <progress max={100} value={percent} />
          </div>
        )}

        <svg className="start-arrow" viewBox="0 0 80 34" aria-hidden="true">
          <path
            d="M72 7 Q40 2 8 23 M8 23 L22 25 M8 23 L14 11"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <button
          className="start-sound"
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          onClick={(e) => { e.stopPropagation(); useStore.getState().toggleMute() }}
        >
          <Icon name={muted ? 'muted' : 'sound'} size={20} />
        </button>
      </div>

      <div className="start-corners" onClick={(e) => e.stopPropagation()}>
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
