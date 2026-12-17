import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, HueSaturation, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { PCFShadowMap } from 'three'
import { DevPerf, ShadowWorld } from './game/RenderRig'
import { useStore } from './store'
import { SkyRig } from './game/Sky'
import { World } from './game/World'
import { Circuit } from './game/Circuit'
import { Car } from './game/Car'
import { CameraRig } from './game/CameraRig'

const Q = {
  low: { dpr: 1, clouds: 14, shadow: 0 },
  medium: { dpr: 1.25, clouds: 24, shadow: 1024 },
  high: { dpr: 1.75, clouds: 36, shadow: 2048 },
}

export default function Scene() {
  const quality = useStore((s) => s.quality)
  const setQuality = useStore((s) => s.setQuality)
  const q = Q[quality]
  return (
    <Canvas
      shadows={q.shadow ? { type: PCFShadowMap } : false}
      dpr={[1, q.dpr]}
      camera={{ fov: 62, near: 0.5, far: 3200, position: [0, 24, 70] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ position: 'fixed', inset: 0 }}
    >
      {import.meta.env.DEV && <DevPerf />}
      <PerformanceMonitor
        onDecline={() => {
          if (quality === 'high') setQuality('medium')
          else if (quality === 'medium') setQuality('low')
        }}
        flipflops={2}
        bounds={() => [38, 120]}
      />
      <Suspense fallback={null}>
        <SkyRig cloudCount={q.clouds} shadowSize={q.shadow} />
        <ShadowWorld>
          <World />
          <Circuit />
          <Car />
        </ShadowWorld>
        <CameraRig />
        {quality === 'high' && (
          <EffectComposer multisampling={2}>
            <N8AO halfRes quality="medium" aoRadius={1.8} distanceFalloff={0.65} intensity={1.4} color="#352039" />
            <Bloom mipmapBlur intensity={0.34} luminanceThreshold={1.3} luminanceSmoothing={0.25} radius={0.55} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <HueSaturation saturation={0.055} />
            <Vignette eskil={false} offset={0.26} darkness={0.38} />
          </EffectComposer>
        )}
      </Suspense>
    </Canvas>
  )
}
