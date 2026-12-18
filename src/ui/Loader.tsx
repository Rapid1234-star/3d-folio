import { useEffect, useRef, useState } from 'react'
import { useStore, type Quality } from '../store'
import { LORE_INTRO } from '../content'
import { SECTION_ORDER } from '../game/config'
import { initAudio } from '../audio'
import { snapCamera } from '../game/CameraRig'
import { FastNav, Panel, ResetButton, SectionOverlay } from './Panels'
import { Icon } from './Icon'
import { isTouchDevice } from './hooks'

const controls = () => isTouchDevice()
  ? 'Steer on the left. Gas, brake and jump on the right. Hold TURBO for unlimited boost.'
  : 'WASD or arrows to drive · Hold Shift or Y/RB on gamepad for turbo · Space to jump · R to reset · T for time · Y for rain · P to pause'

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
  const lit = useStore(s => SECTION_ORDER.filter(id => s.visited.includes(id)).length)
  const resume = useStore(s => s.seenIntro || !!lit)
  const ready = boot === 'ready'
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (ready) button.current?.focus({ preventScroll: true }) }, [ready])
  function start() {
    initAudio()
    snapCamera()
    useStore.getState().start()
  }
  return <main className="start">
    <div className="start-card">
      <p className="eyebrow"><Icon name="spark" size={16} /> Aayan Desai · Portfolio</p>
      <h1>Sky Courier</h1>
      <p className="role">QA automation · Full-stack development</p>
      <div className="lore">{LORE_INTRO.map(l => <p key={l}>{l}</p>)}</div>
      <div className="milestone">
        <span>{ready ? 'Valley ready' : boot === 'calibrating' ? 'Tuning graphics' : boot === 'compiling' ? 'Warming shaders' : 'Building the valley'}</span>
        <progress aria-label="Valley loading" value={percent} max="100" /> {percent}%
      </div>
      <button ref={button} className="cta" disabled={!ready} onClick={start}>
        <Icon name="route" />{resume ? `Continue · ${lit}/${SECTION_ORDER.length} lit` : 'Tap to begin'}<Icon name="arrow" />
      </button>
      <fieldset className="start-row" disabled={!ready}>
        <button className="ghost" onClick={() => useStore.getState().setFastNav(true)}>Browse without driving</button>
        <Graphics />
      </fieldset>
      <p className="hint">{controls()}</p>
    </div>
  </main>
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
