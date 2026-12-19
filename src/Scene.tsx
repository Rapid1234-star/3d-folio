import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, HueSaturation, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { PCFShadowMap } from 'three'
import { DevPerf, ShadowWorld } from './game/RenderRig'
import { currentUi, useStore } from './store'
import { calibratedTier, deviceHints, initialTier, qualityMonitor, software } from './quality'
import { SkyRig } from './game/Sky'
import { World } from './game/World'
import { Circuit } from './game/Circuit'
import { Car } from './game/Car'
import { CameraRig } from './game/CameraRig'
import { StartStage } from './game/StartStage'

const Q = {
  low: { dpr: 1, clouds: 14, shadow: 0 },
  medium: { dpr: 1.25, clouds: 24, shadow: 1024 },
  high: { dpr: 1.75, clouds: 36, shadow: 2048 },
}

function PerformanceMonitor() {
  const { gl, scene, camera } = useThree()
  const generation = useStore(s => s.calibration)
  const losses = useRef(0)
  const monitor = useRef(qualityMonitor())
  const windowStats = useRef({ frames: 0, seconds: 0 })
  const ceiling = useRef<ReturnType<typeof initialTier>>('medium')
  useEffect(() => {
    const canvas = gl.domElement
    function lost(e: Event) {
      e.preventDefault()
      if (++losses.current >= 3) useStore.setState({ boot: 'failed' })
      else useStore.setState({ contextLost: true })
    }
    // Three's own restore listener rebuilds GPU resources before this listener.
    function restored() {
      gl.info.autoReset = !import.meta.env.DEV
      useStore.setState({ contextLost: false })
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [gl])

  useEffect(() => {
    const hints = deviceHints(gl.getContext())
    if (software(hints.renderer)) {
      useStore.setState({ software: true, quality: 'low', qualityTier: 'low' })
    } else if (useStore.getState().qualityMode === 'auto' && useStore.getState().boot !== 'ready') {
      useStore.getState().setAutoQuality(initialTier(hints))
    }
    ceiling.current = initialTier(hints)
    monitor.current = qualityMonitor()
    let cancelled = false, frame = 0, timer = 0, warmup = 0
    const next = () => new Promise<void>(resolve => { frame = requestAnimationFrame(() => resolve()) })
    async function prepare() {
      const booting = useStore.getState().boot !== 'ready'
      if (booting) {
        useStore.setState({ boot: 'compiling', percent: 50 })
        await next()
        try {
          if (!gl.compileAsync) throw Error('compileAsync unavailable')
          // During a long driver wait, credit only completed preview passes.
          let rendered = gl.info.render.frame
          warmup = window.setInterval(() => {
            if (gl.info.render.frame <= rendered) return
            rendered = gl.info.render.frame
            useStore.setState(s => ({ percent: Math.min(58, s.percent + 2) }))
          }, 900)
          await Promise.race([gl.compileAsync(scene, camera), new Promise<never>((_, reject) => {
            timer = window.setTimeout(() => reject(Error('compileAsync timeout')), 4000)
          })])
          useStore.setState({ percent: 70 })
        } catch (err) {
          console.warn('Using warm-up frames instead of async compile', err)
          useStore.setState({ percent: 60 })
        } finally { clearTimeout(timer); clearInterval(warmup) }
      } else useStore.getState().setAutoQuality(ceiling.current)
      if (cancelled) return
      await next()
      await next()
      if (booting) useStore.setState({ boot: 'calibrating', percent: 75 })
      const start = performance.now(), samples: number[] = []
      let last = start
      while (last - start < 650 && samples.length < 42) {
        await next()
        const now = performance.now()
        samples.push(now - last)
        last = now
        if (booting && samples.length % 6 === 0) useStore.setState({ percent: 75 + samples.length / 2 })
      }
      useStore.getState().setAutoQuality(calibratedTier(hints, samples))
      if (booting) useStore.setState({ boot: 'ready', percent: 100, benchmarkMs: last - start })
    }
    prepare().catch(() => { if (!cancelled) useStore.setState({ boot: 'failed' }) })
    return () => { cancelled = true; clearTimeout(timer); clearInterval(warmup); cancelAnimationFrame(frame) }
  }, [generation, scene, camera, gl])

  useFrame((_, dt) => {
    const s = useStore.getState(), stats = windowStats.current
    if (s.qualityMode !== 'auto' || currentUi(s).simFrozen) {
      stats.frames = stats.seconds = 0
      return
    }
    stats.frames++
    stats.seconds += dt
    if (stats.seconds >= 1) {
      s.setAutoQuality(monitor.current(s.quality, stats.frames / stats.seconds, ceiling.current))
      stats.frames = stats.seconds = 0
    }
  })
  return null
}

export default function Scene() {
  const quality = useStore((s) => s.quality)
  const lost = useStore(s => s.contextLost)
  const q = Q[quality]
  const dprCap = typeof window !== 'undefined' && window.innerWidth > 2200 ? Math.min(q.dpr, 1.5) : q.dpr
  return (
    <Canvas
      frameloop={lost ? 'never' : 'always'}
      shadows={q.shadow ? { type: PCFShadowMap } : false}
      dpr={[1, dprCap]}
      camera={{ fov: 62, near: 0.5, far: 3200, position: [0, 24, 70] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      style={{ position: 'fixed', inset: 0 }}
    >
      {(import.meta.env.DEV || (typeof location !== 'undefined' && location.search.includes('perf'))) && <DevPerf />}
      <Suspense fallback={null}>
        <PerformanceMonitor />
        <SkyRig cloudCount={q.clouds} shadowSize={q.shadow} />
        <ShadowWorld>
          <World />
          <Circuit />
          <Car />
        </ShadowWorld>
        <StartStage />
        <CameraRig />
        {quality === 'high' && (
          <EffectComposer multisampling={0}>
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
