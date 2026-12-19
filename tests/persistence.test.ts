import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { SECTION_ORDER } from '../src/game/config'
import { fingerprint, gameplay, GAMEPLAY_FINGERPRINT, GAMEPLAY_REV } from '../src/persistence/gameplay'
import {
  BACKUP_KEY, defaults, ghost, GHOST_KEY, GHOST_SCHEMA, LEGACY_KEY, loadProgress,
  RESET_NOTICE, SAVE_KEY, SAVE_SCHEMA, saveGhost, saveProgress,
} from '../src/persistence/progress'

class MemoryDisk extends Map<string, string> {
  getItem(key: string) { return this.get(key) ?? null }
  setItem(key: string, value: string) { this.set(key, value) }
  removeItem(key: string) { this.delete(key) }
}

const frames = Array.from({ length: 12 }, (_, i) => i)
function recorded() {
  const disk = new MemoryDisk()
  const p = defaults()
  p.records.best = [3000]
  p.records.bestLap = 900
  p.sparks = 22
  p.visited = ['about']
  p.achievements = ['first', 'lap']
  p.custom.wheels = 'spoked'
  saveProgress(p, disk)
  Object.assign(ghost, { data: frames, lapBest: 900 })
  saveGhost(disk)
  return { disk, p }
}

test('v1 migrates once, retaining settings and completed seven-stop progress', () => {
  const legacy = JSON.stringify({
    visited: [...SECTION_ORDER, 'secret'], achievements: ['tour', 'secret'],
    best: [123], bestLap: 40, quality: 'high', muted: true,
  })
  const disk = new MemoryDisk([[LEGACY_KEY, legacy]])
  const { progress } = loadProgress(disk)
  assert.equal(disk.get(LEGACY_KEY), legacy)
  assert.equal(JSON.parse(disk.get(SAVE_KEY)!).schema, SAVE_SCHEMA)
  assert.deepEqual(progress.achievements, ['tour', 'secret', 'starCourier'])
  assert.equal(progress.qualityMode, 'manual')
  assert.equal(progress.qualityTier, 'high')
  assert.equal(progress.muted, true)
  if (GAMEPLAY_REV === 1) {
    assert.deepEqual(progress.records.best, [123])
    assert.equal(progress.records.bestLap, 40)
  }
  disk.set(LEGACY_KEY, '{}')
  assert.deepEqual(loadProgress(disk).progress, progress)
})

test('five-stop migration removes only obsolete completion awards and secret visit', () => {
  const stops = ['projects', 'about', 'skills', 'contact', 'resume']
  const disk = new MemoryDisk([[LEGACY_KEY, JSON.stringify({
    visited: [...stops, 'secret'], achievements: ['first', 'tour', 'secret'],
  })]])
  const { progress } = loadProgress(disk)
  assert.deepEqual(progress.visited, stops)
  assert.deepEqual(progress.achievements, ['first'])
  assert.equal(progress.qualityMode, 'auto')
})

for (const raw of ['{', '{"schema":0,"data":{}}', JSON.stringify({ schema: SAVE_SCHEMA + 1, data: {} })]) {
  test(`backs up invalid save: ${raw}`, () => {
    const disk = new MemoryDisk([[SAVE_KEY, raw], [LEGACY_KEY, '{"sparks":99}']])
    assert.deepEqual(loadProgress(disk).progress, defaults())
    assert.equal(disk.get(BACKUP_KEY), raw)
    assert.deepEqual(loadProgress(disk).progress, defaults())
  })
}

test('matching records and ghost round-trip', () => {
  const { disk, p } = recorded()
  assert.deepEqual(JSON.parse(disk.get(GHOST_KEY)!), {
    schema: GHOST_SCHEMA, rev: GAMEPLAY_REV, fingerprint: GAMEPLAY_FINGERPRINT, lapBest: 900, data: frames,
  })
  assert.deepEqual(loadProgress(disk), { progress: p, notice: false })
  assert.deepEqual(ghost.data, frames)
  assert.equal(ghost.lapBest, 900)
})

for (const change of [{ rev: GAMEPLAY_REV - 1 }, { fingerprint: fingerprint({ ...gameplay, max: gameplay.max + 1 }) }]) {
  test(`ghost mismatch clears only race records once: ${JSON.stringify(change)}`, () => {
    const { disk, p } = recorded()
    disk.set(GHOST_KEY, JSON.stringify({ ...JSON.parse(disk.get(GHOST_KEY)!), ...change }))
    const expected = { ...p, records: defaults().records }
    assert.deepEqual(loadProgress(disk), { progress: expected, notice: true })
    assert.equal(disk.has(GHOST_KEY), false)
    assert.deepEqual(ghost.data, [])
    assert.deepEqual(loadProgress(disk), { progress: expected, notice: false })
  })
}

test('store invalidates stale records, notifies once on start, and resets disk and live ghost', async () => {
  const { disk, p } = recorded()
  p.records.rev--
  saveProgress(p, disk)
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: disk })
  try {
    const { useStore } = await import('../src/store')
    const state = useStore.getState
    assert.equal(disk.has(GHOST_KEY), false)
    assert.deepEqual(state().best, [])
    useStore.setState({ boot: 'ready' })
    state().start()
    state().start()
    assert.deepEqual(state().toasts.map(t => t.text), [RESET_NOTICE])
    state().setQuality('high')
    assert.equal(state().quality, 'high')
    assert.equal(state().qualityMode, 'manual')
    state().setAutoQuality('low')
    assert.equal(state().qualityTier, 'high')
    state().setQualityMode('auto')
    state().setAutoQuality('medium')
    assert.equal(state().quality, 'medium')
    state().finishRace(3000, 900)
    const saved = JSON.parse(disk.get(SAVE_KEY)!).data
    assert.deepEqual(saved.records.best, [3000])
    assert.equal(saved.records.bestLap, 900)
    assert.equal(saved.qualityMode, 'auto')
    assert.equal(saved.qualityTier, 'medium')
    for (const k of ['best', 'quality', 'bestLap', 'started']) assert.equal(k in saved, false)
    disk.set(BACKUP_KEY, '{')
    disk.set(LEGACY_KEY, '{}')
    Object.assign(ghost, { data: frames, lapBest: 900, active: true, t: 12, rec: frames })
    saveGhost(disk)
    state().resetProgress()
    assert.equal(disk.size, 0)
    assert.deepEqual(state().records, defaults().records)
    assert.deepEqual(state().best, [])
    assert.equal(state().bestLap, null)
    assert.deepEqual(ghost, { data: [], lapBest: Infinity, rec: [], active: false, t: 0 })
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('fingerprint snapshots match the circuit and private drive constants', async () => {
  const { circuitPts, CHECKPOINTS, TRACK_Y, GAP, BOOST_PADS, JUMP_RAMP, TRACK_W } = await import('../src/game/circuitData')
  assert.equal(gameplay.track, fingerprint([circuitPts, CHECKPOINTS, TRACK_Y, [...GAP], BOOST_PADS, JUMP_RAMP]))
  assert.equal(gameplay.width, TRACK_W)
  const source = readFileSync(new URL('../src/game/carPhysics.ts', import.meta.url), 'utf8')
  assert.equal(gameplay.max, Number(source.match(/const MAX = ([\d.]+)/)?.[1]))
  assert.equal(gameplay.boostMax, Number(source.match(/const BOOST_MAX = ([\d.]+)/)?.[1]))
  const acc = source.match(/const acc = car\.boosting \? ([\d.]+) : ([\d.]+)/)
  assert.equal(gameplay.boostAcceleration, Number(acc?.[1]))
  assert.equal(gameplay.acceleration, Number(acc?.[2]))
  assert.equal(gameplay.stackMax, Number(source.match(/const STACK_MAX = ([\d.]+)/)?.[1]))
  assert.equal(gameplay.padSeconds, (await import('../src/game/carPhysics')).PAD_SECONDS)
  assert.equal(GAMEPLAY_REV, 4, 'Update expected GAMEPLAY_REV intentionally when handling/track changes')
  assert.equal(GAMEPLAY_FINGERPRINT, 'dbac91e4', 'Update expected GAMEPLAY_FINGERPRINT after intentionally bumping GAMEPLAY_REV')
})
