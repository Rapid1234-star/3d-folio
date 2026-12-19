import assert from 'node:assert/strict'
import test from 'node:test'
import { LINKS, SECTIONS } from '../src/content'
import { SECTION_ORDER } from '../src/game/config'
import { car, placeCar, stepCar } from '../src/game/carPhysics'
import {
  defaults, ghost, GHOST_KEY, loadProgress, OPEN_GHOST_KEY, openGhost,
  SAVE_KEY, SAVE_SCHEMA, saveGhost, saveOpenGhost, saveProgress,
} from '../src/persistence/progress'

class MemoryDisk extends Map<string, string> {
  getItem(key: string) { return this.get(key) ?? null }
  setItem(key: string, value: string) { this.set(key, value) }
  removeItem(key: string) { this.delete(key) }
}

const framesStock = Array.from({ length: 12 }, (_, i) => i)
const framesOpen = Array.from({ length: 12 }, (_, i) => i + 100)

test('v2 -> v3 migration sets seenPowerUp=true for already 7/7 saves and false otherwise', () => {
  const diskDone = new MemoryDisk([[SAVE_KEY, JSON.stringify({
    schema: 2,
    data: { visited: [...SECTION_ORDER], sparks: 18, records: { rev: 4, fingerprint: 'dbac91e4', best: [], bestLap: null } },
  })]])
  const resDone = loadProgress(diskDone)
  assert.equal(resDone.progress.seenPowerUp, true)
  assert.equal(resDone.progress.sparks, 18)
  assert.equal(resDone.progress.spentSparks, 0)
  assert.deepEqual(resDone.progress.upgrades, { turboSpeed: 0, boostAccel: 0, jumpPower: 0 })
  assert.equal(JSON.parse(diskDone.get(SAVE_KEY)!).schema, SAVE_SCHEMA)

  const diskPartial = new MemoryDisk([[SAVE_KEY, JSON.stringify({
    schema: 2,
    data: { visited: ['about'], sparks: 3, records: { rev: 4, fingerprint: 'dbac91e4', best: [], bestLap: null } },
  })]])
  assert.equal(loadProgress(diskPartial).progress.seenPowerUp, false)
})

test('Stock and Open ghosts & records stay strictly isolated across save/load/reset', () => {
  const disk = new MemoryDisk()
  const p = defaults()
  p.records.best = [4000]
  p.records.bestLap = 1800
  p.openRecords.best = [3100]
  p.openRecords.bestLap = 1400
  saveProgress(p, disk)
  Object.assign(ghost, { data: framesStock, lapBest: 1800 })
  saveGhost(disk)
  Object.assign(openGhost, { data: framesOpen, lapBest: 1400 })
  saveOpenGhost(disk)

  assert.ok(disk.has(GHOST_KEY))
  assert.ok(disk.has(OPEN_GHOST_KEY))
  const loaded = loadProgress(disk).progress
  assert.deepEqual(loaded.records.best, [4000])
  assert.deepEqual(loaded.openRecords.best, [3100])
  assert.deepEqual(ghost.data, framesStock)
  assert.deepEqual(openGhost.data, framesOpen)
})

test('atomic upgrade purchase deducts spentSparks, preserves lifetime sparks, enforces caps & mid-race lock', async () => {
  const disk = new MemoryDisk()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: disk })
  try {
    const { useStore } = await import('../src/store')
    const s = useStore.getState
    s().resetProgress()
    useStore.setState({ sparks: 15, spentSparks: 0 })
    assert.equal(s().purchaseUpgrade('turboSpeed'), true) // costs 5 -> spent 5, avail 10
    assert.equal(s().sparks, 15)
    assert.equal(s().spentSparks, 5)
    assert.equal(s().upgrades.turboSpeed, 1)
    assert.equal(s().purchaseUpgrade('turboSpeed'), true) // costs 10 -> spent 15, avail 0
    assert.equal(s().upgrades.turboSpeed, 2)
    assert.equal(s().purchaseUpgrade('turboSpeed'), false) // maxed
    assert.equal(s().purchaseUpgrade('jumpPower'), false) // insufficient sparks

    // Mid-race lock
    useStore.setState({ race: { ...s().race, phase: 'running' }, raceSpec: 'stock', circuitCondition: 'day' })
    s().setRaceSpec('open')
    s().setCircuitCondition('midnight')
    assert.equal(s().raceSpec, 'stock')
    assert.equal(s().circuitCondition, 'day')

    // Idle allows changes
    useStore.setState({ race: { ...s().race, phase: 'idle' } })
    s().setRaceSpec('open')
    s().setCircuitCondition('midnight')
    assert.equal(s().raceSpec, 'open')
    assert.equal(s().circuitCondition, 'midnight')

    // Reset clears spentSparks, upgrades, and Open ghost
    s().resetProgress()
    assert.equal(s().spentSparks, 0)
    assert.deepEqual(s().upgrades, { turboSpeed: 0, boostAccel: 0, jumpPower: 0 })
    assert.equal(disk.has(OPEN_GHOST_KEY), false)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('Stock physics parity vs Open Lv 2 upgrade scaling (ramp/jump viability)', () => {
  const drive = { throttle: 1, steer: 0, jump: false, turbo: true }
  placeCar(0, 0, 0, 0)
  for (let i = 0; i < 60; i++) stepCar(1 / 60, drive, false, 'circuit', undefined)
  const stockV = car.speed

  placeCar(0, 0, 0, 0)
  for (let i = 0; i < 60; i++) stepCar(1 / 60, drive, false, 'circuit', { turboSpeed: 0, boostAccel: 0, jumpPower: 0 })
  assert.equal(car.speed, stockV, 'Zero upgrades must match Stock physics identically')

  placeCar(0, 0, 0, 0)
  for (let i = 0; i < 60; i++) stepCar(1 / 60, drive, false, 'circuit', { turboSpeed: 2, boostAccel: 2, jumpPower: 2 })
  assert.ok(car.speed > stockV, 'Open Lv 2 upgrades must accelerate/top-out faster than Stock')
})

test('About permanently exposes Resume PDF link with zero unlock gate', () => {
  assert.ok(SECTIONS.about.links?.some(([, href]) => href === LINKS.resume), 'SECTIONS.about.links must include LINKS.resume')
})
