import { lazy, Suspense } from 'react'
import { HUD } from './ui/HUD'
import { Achievements, FastNav, Garage, RaceResults, SectionOverlay, StartScreen } from './ui/Panels'
import { TouchControls } from './ui/TouchControls'

const Scene = lazy(() => import('./Scene'))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}

export default function App() {
  if (!hasWebGL()) {
    return (
      <div className="start">
        <div className="start-card">
          <h1>Sky<br />Courier</h1>
          <p className="lore">WebGL is not available in this browser, so the 3D world can't start. The plain portfolio sections are listed below.</p>
          <FastNav />
        </div>
      </div>
    )
  }
  return (
    <>
      <Suspense fallback={<div className="loading">Loading the archipelago…</div>}>
        <Scene />
      </Suspense>
      <HUD />
      <TouchControls />
      <SectionOverlay />
      <Garage />
      <Achievements />
      <RaceResults />
      <FastNav />
      <StartScreen />
    </>
  )
}
