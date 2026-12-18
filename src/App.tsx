import { lazy, Suspense, useState } from 'react'
import { Kiosk } from './ui/Kiosk'
import { HUD } from './ui/HUD'
import { Achievements, FastNav, Garage, RaceResults, SectionOverlay, StartScreen } from './ui/Panels'
import { TouchControls } from './ui/TouchControls'

const Scene = lazy(() => import('./Scene'))

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!c.getContext('webgl2')
  } catch { return false }
}

export default function App() {
  const [supported] = useState(hasWebGL)
  if (!supported) {
    return (
      <>
        <FastNav fallback />
        <SectionOverlay />
      </>
    )
  }
  return (
    <>
      <Suspense fallback={<div className="loading">Loading Lantern Valley…</div>}>
        <Scene />
      </Suspense>
      <HUD />
      <Kiosk />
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
