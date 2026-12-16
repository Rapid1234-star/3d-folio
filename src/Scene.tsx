import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { useStore } from './store'
import { SkyRig } from './game/Sky'
import { World } from './game/World'
import { Circuit } from './game/Circuit'
import { Car } from './game/Car'
import { CameraRig } from './game/CameraRig'

const Q = {
  low: { dpr: [1, 1] as [number, number], clouds: 14, bloom: false },
  medium: { dpr: [1, 1.5] as [number, number], clouds: 24, bloom: true },
  high: { dpr: [1, 2] as [number, number], clouds: 36, bloom: true },
}

export default function Scene() {
  const quality = useStore((s) => s.quality)
  const setQuality = useStore((s) => s.setQuality)
  const q = Q[quality]
  return (
    <Canvas
      flat
      dpr={q.dpr}
      camera={{ fov: 62, near: 0.5, far: 3200, position: [0, 24, 70] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ position: 'fixed', inset: 0 }}
    >
      <PerformanceMonitor
        onDecline={() => {
          if (quality === 'high') setQuality('medium')
          else if (quality === 'medium') setQuality('low')
        }}
        flipflops={2}
        bounds={() => [38, 120]}
      />
      <Suspense fallback={null}>
        <SkyRig cloudCount={q.clouds} />
        <World />
        <Circuit />
        <Car />
        <CameraRig />
        {q.bloom && (
          <EffectComposer multisampling={quality === 'high' ? 4 : 0}>
            <Bloom mipmapBlur intensity={0.9} luminanceThreshold={1} luminanceSmoothing={0.2} radius={0.7} />
            <Vignette eskil={false} offset={0.25} darkness={0.55} />
          </EffectComposer>
        )}
      </Suspense>
    </Canvas>
  )
}
