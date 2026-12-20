import { useEffect, useState } from 'react'
import { Component, lazy, Suspense, type ReactNode } from 'react'
import { Kiosk } from './ui/Kiosk'
import { HUD } from './ui/HUD'
import { ValleyMap } from './ui/Minimap'
import { Achievements, FastNav, Garage, MonumentModal, RaceResults, SectionOverlay } from './ui/Panels'
import { placeCar } from './game/carPhysics'
import { isIntroSkipCooling, snapCamera } from './game/CameraRig'
import { isRevealExpanding, isRevealSkipCooling, skipReveal } from './game/reveal'
import { skipPowerUpCutscene } from './game/World'
import { PADS } from './game/worldData'
import type { SectionId } from './game/config'
import { TouchControls } from './ui/TouchControls'
import { Failure, Loader, Pause, Rotate } from './ui/Loader'
import { currentUi, live, useStore } from './store'
import { setMuted } from './audio'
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
// Lightweight capability check — Scene.tsx owns the single real WebGL2 context.
if (typeof WebGL2RenderingContext === 'undefined') useStore.setState({ boot: 'failed' })

const showPerf = typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf')
function PerfOverlay() {
  const [text, setText] = useState('')
  useEffect(() => {
    if (!showPerf) return
    const id = setInterval(() => {
      const p = window.__perf
      const s = useStore.getState()
      if (!p) return
      setText(`${p.fps} FPS · ${s.qualityMode}:${s.quality} · dpr ${p.dpr.toFixed(2)} · ${p.calls} calls · ${Math.round(p.triangles / 1000)}k tris`)
    }, 500)
    return () => clearInterval(id)
  }, [])
  if (!showPerf || !text) return null
  return <div style={{ position: 'fixed', top: 6, left: '50%', transform: 'translateX(-50%)', zIndex: 99, padding: '4px 10px', borderRadius: 99, background: '#1a1228d9', color: '#ffd166', fontSize: 11, fontFamily: 'monospace', pointerEvents: 'none' }}>{text}</div>
}

export default function App() {
  const ui = useStore(s => currentUi(s))
  const started = useStore(s => s.started)
  const revealDone = useStore(s => s.revealDone)
  const muted = useStore(s => s.muted)
  const [exitingLoader, setExitingLoader] = useState(false)
  const [powerCut, setPowerCut] = useState(false)
  useEffect(() => {
    const id = setInterval(() => setPowerCut(live.powerUpActive), 120)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (!started) return
    setExitingLoader(true)
    const t = setTimeout(() => setExitingLoader(false), 260)
    return () => clearTimeout(t)
  }, [started])
  useEffect(() => setMuted(muted || ui.simFrozen), [muted, ui.simFrozen])
  useEffect(() => {
    let skipCoolUntil = 0
    function keys(e: KeyboardEvent) {
      if (isRevealExpanding()) {
        if (e.key === 'Escape' || e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault()
          e.stopPropagation()
          skipCoolUntil = performance.now() + 260
          skipReveal()
        }
        return
      }
      if (live.powerUpActive) {
        if (e.key === 'Escape' || e.code === 'Space' || e.key === 'Enter') {
          e.preventDefault()
          e.stopPropagation()
          skipCoolUntil = performance.now() + 220
          skipPowerUpCutscene()
        }
        return
      }
      if ((isRevealSkipCooling() || isIntroSkipCooling() || performance.now() < skipCoolUntil) && (e.key === 'Escape' || e.code === 'Space' || e.key === 'Enter')) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      const top = currentUi()
      const { fastNav, expanded, garage, achievementsOpen, monumentOpen } = useStore.getState()
      if (e.code === 'KeyM' && (top.mode === 'playing' || top.mode === 'map')) useStore.setState({ map: top.mode !== 'map' })
      else if (e.code === 'Escape' && top.mode === 'map') useStore.setState({ map: false })
      else if (e.code === 'KeyP' && top.mode === 'paused' && !fastNav && !expanded && !garage && !achievementsOpen && !monumentOpen) useStore.setState({ paused: false })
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
    const revealing = started && !revealDone
    return <>
    <div className={`valley ${started ? 'entered' : ''}`} style={{ visibility: lost ? 'hidden' : undefined }}>
      <Boundary><Suspense fallback={null}><Scene /></Suspense></Boundary>
    </div>
    {(revealing || powerCut) && (
      <button
        className="orbit-skip"
        onClick={(e) => { e.stopPropagation(); if (powerCut) skipPowerUpCutscene(); else skipReveal() }}
        aria-label={powerCut ? 'Skip power-up cutscene' : 'Skip reveal animation'}
      >
        Skip
      </button>
    )}
    <div inert={blocked}>
      {(!started || exitingLoader) && <Loader exiting={started} />}
      {started && revealDone && <div className="hud-reveal"><HUD /><Kiosk /><TouchControls /></div>}
    </div>
    {lost ? <Failure lost /> : blocked ? <Rotate /> : ui.mode === 'map' ? <ValleyMap onTravel={(id: SectionId) => {
      const pad = PADS.find((p) => p.section === id)
      if (!pad) return
      useStore.setState({ map: false, mode: 'hub' })
      placeCar(pad.x, pad.y + 0.2, pad.z, Math.atan2(-pad.x, -pad.z))
      snapCamera()
    }} /> : ui.mode === 'paused' ? <Pause /> :
      ui.mode === 'race-results' ? <RaceResults /> :
      <><SectionOverlay /><Garage /><Achievements /><FastNav /><MonumentModal onTravel={(id: SectionId) => {
        const pad = PADS.find((p) => p.section === id)
        if (!pad) return
        useStore.setState({ monumentOpen: false, mode: 'hub' })
        placeCar(pad.x, pad.y + 0.2, pad.z, Math.atan2(-pad.x, -pad.z))
        snapCamera()
      }} /></>}
    <PerfOverlay />
  </>
}
