import test from 'node:test'
import assert from 'node:assert/strict'
import { initialTier, calibratedTier, qualityMonitor } from '../src/quality'
import { currentUi, useStore } from '../src/store'
import { loadProgress, saveProgress } from '../src/persistence/progress'

const laptop = { coarse: false, width: 900, memory: 8, cores: 8, renderer: 'Intel UHD', reduced: false }
test('device hints and frame sample calibration', () => {
  assert.equal(initialTier(laptop), 'medium')
  assert.equal(initialTier({ ...laptop, coarse: true, width: 390 }), 'low')
  assert.equal(initialTier({ ...laptop, coarse: true, width: 768 }), 'medium')
  const fast = { ...laptop, renderer: 'GeForce RTX' }
  assert.equal(initialTier(fast), 'high')
  assert.equal(initialTier({ ...fast, reduced: true }), 'medium')
  for (const renderer of ['SwiftShader', 'llvmpipe', 'Software Rasterizer']) {
    assert.equal(initialTier({ ...fast, renderer }), 'low')
  }
  assert.equal(calibratedTier(laptop, [17, 16, 17, 16, 90]), 'medium')
  assert.equal(calibratedTier(laptop, [24, 24, 24, 24, 24]), 'low')
})

test('sustained headroom and downgrade hysteresis', () => {
  const sample = qualityMonitor()
  for (let i = 0; i < 11; i++) assert.equal(sample('medium', 60, 'high'), 'medium')
  assert.equal(sample('medium', 60, 'high'), 'high')
  for (let i = 0; i < 2; i++) assert.equal(sample('high', 30, 'high'), 'high')
  assert.equal(sample('high', 30, 'high'), 'medium')
  for (let i = 0; i < 40; i++) assert.equal(sample('medium', 60, 'high'), 'medium')
  assert.equal(sample('medium', 60, 'high'), 'high')
})

test('manual selection survives persistence and is independent of Auto', () => {
  const s = useStore.getState
  const data = new Map<string, string>()
  const disk = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) }
  s().setQuality('high')
  s().setAutoQuality('low')
  assert.equal(s().quality, 'high')
  saveProgress(s(), disk)
  assert.equal(loadProgress(disk).progress.qualityMode, 'manual')
  assert.equal(loadProgress(disk).progress.qualityTier, 'high')
  const generation = s().calibration
  s().setQualityMode('auto')
  assert.ok(s().calibration > generation)
  s().setAutoQuality('low')
  assert.equal(s().quality, 'low')
  assert.equal(s().qualityTier, 'low')
  assert.equal(s().manualTier, 'high')
})

test('loader gates starts, reset clears active race and modal locks', () => {
  const s = useStore.getState
  s().start()
  assert.equal(s().started, false)
  useStore.setState({ boot: 'ready' })
  s().start()
  s().setMode('circuit')
  s().finishRace(1234, 1234)
  useStore.setState({ paused: true })
  s().resetProgress()
  assert.equal(currentUi().mode, 'playing')
  assert.equal(s().mode, 'hub')
  assert.equal(s().bestLap, null)
})
