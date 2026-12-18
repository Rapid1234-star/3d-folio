import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Kiosk } from './ui/Kiosk'
import { HUD } from './ui/HUD'
import { ValleyMap } from './ui/Minimap'
import { Achievements, FastNav, Garage, RaceResults, SectionOverlay } from './ui/Panels'
import { TouchControls } from './ui/TouchControls'
import { Failure, Loader, Pause, Rotate } from './ui/Loader'
import { currentUi, useStore } from './store'
import { setMuted } from './audio'
import { deviceHints, initialTier, software } from './quality'
import './ui/boot.css'

const Scene = lazy(async () => {
  const scene = await import('./Scene')
  useStore.setState({ percent: 20 })
  await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 1200))])
  useStore.setState({ percent: 30 })
  return scene
})

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { useStore.setState({ boot: 'failed' }) }
  render() { return this.state.failed ? null : this.props.children }
}

const portrait = matchMedia('(pointer: coarse) and (orientation: portrait)')
const rotate = () => useStore.setState({ orientationBlocked: portrait.matches })
rotate()
try {
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' })
  if (!gl) useStore.setState({ boot: 'failed' })
  else {
    const hints = deviceHints(gl)
    const state = useStore.getState()
    if (software(hints.renderer)) useStore.setState({ software: true, quality: 'low' })
    else state.setAutoQuality(initialTier(hints))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
} catch { useStore.setState({ boot: 'failed' }) }

export default function App() {
  const ui = useStore(s => currentUi(s))
  const started = useStore(s => s.started)
  const muted = useStore(s => s.muted)
  useEffect(() => setMuted(muted || ui.simFrozen), [muted, ui.simFrozen])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      const top = currentUi()
      const { fastNav, expanded } = useStore.getState()
      if (e.code === 'KeyM' && (top.mode === 'playing' || top.mode === 'map')) useStore.setState({ map: top.mode !== 'map' })
      else if (e.code === 'Escape' && top.mode === 'map') useStore.setState({ map: false })
      else if (e.code === 'KeyP' && top.mode === 'paused' && !fastNav && !expanded) useStore.setState({ paused: false })
      else if (!top.simFrozen && (e.code === 'KeyP' || (e.key === 'Escape' && top.escape === 'pause'))) {
        e.preventDefault()
        useStore.setState({ paused: true })
      }
    }
    let attempted = false
    async function landscape(e: MouseEvent) {
      if (attempted && !(e.target instanceof Element && e.target.closest('.rotate-retry'))) return
      attempted = true
      try { await document.documentElement.requestFullscreen() } catch { /* unsupported */ }
      try { await (screen.orientation as ScreenOrientation & { lock(v: string): Promise<void> }).lock('landscape') } catch { /* manual rotation */ }
    }
    if (matchMedia('(pointer: coarse)').matches) window.addEventListener('click', landscape, true)
    portrait.addEventListener('change', rotate)
    window.addEventListener('keydown', keys, true)
    return () => {
      window.removeEventListener('click', landscape, true)
      portrait.removeEventListener('change', rotate)
      window.removeEventListener('keydown', keys, true)
    }
  }, [])
  if (ui.mode === 'fallback') return <Failure />
  const lost = ui.mode === 'context-lost'
  const blocked = lost || ui.mode === 'rotate'
  return <>
    <div className={`valley ${started ? 'entered' : ''}`} style={{ visibility: lost ? 'hidden' : undefined }}>
      <Boundary><Suspense fallback={null}><Scene /></Suspense></Boundary>
    </div>
    <div inert={blocked}>
      {started ? <><HUD /><Kiosk /><TouchControls /></> : <Loader />}
    </div>
    {lost ? <Failure lost /> : blocked ? <Rotate /> : ui.mode === 'map' ? <ValleyMap /> : ui.mode === 'paused' ? <Pause /> :
      ui.mode === 'race-results' ? <RaceResults /> :
      <><SectionOverlay /><Garage /><Achievements /><FastNav /></>}
  </>
}
