import test from 'node:test'
import assert from 'node:assert/strict'
import { car, carEvents, PAD_SECONDS, placeCar, stepCar } from '../src/game/carPhysics'
import { addSurface, removeSurface } from '../src/game/surfaces'

test('held turbo stacks, releases immediately and survives pad expiry', t => {
  const ground = addSurface({ kind: 'terrain', heightAt: () => 0 })
  t.after(() => { removeSurface(ground); delete carEvents.onBoost })
  let sounds = 0
  carEvents.onBoost = () => sounds++
  const drive = (turbo: boolean, frames = 1, locked = false) => {
    for (let i = 0; i < frames; i++) stepCar(1 / 120, { throttle: 1, steer: 0, jump: false, turbo }, locked)
  }
  placeCar(0, 0, 0, 0)
  drive(true, 600)
  assert.equal(car.boostKind, 'turbo')
  assert.equal(sounds, 1)
  assert.ok(Math.abs(car.speed - 52) < .2)
  car.boostT = PAD_SECONDS
  drive(true, 100)
  assert.equal(car.boostKind, 'stack')
  assert.ok(Math.abs(car.speed - 58) < .2)
  drive(false)
  assert.equal(car.boostKind, 'pad')
  drive(true, 45)
  assert.equal(car.boostKind, 'turbo')
  drive(false)
  assert.equal(car.boostKind, null)
  drive(true)
  assert.equal(car.boostKind, 'turbo')
  drive(true, 1, true)
  assert.equal(car.boostKind, null)
})

test('Skyline Circuit coordinates at x=1200 are never clamped by hub boundary', async (t) => {
  const { CIRCUIT_ORIGIN } = await import('../src/game/config')
  const { ptAt, registerCircuit } = await import('../src/game/circuitData')
  const { useStore } = await import('../src/store')
  registerCircuit()
  const prevMode = useStore.getState().mode
  useStore.setState({ mode: 'circuit' })
  t.after(() => useStore.setState({ mode: prevMode }))

  const start = ptAt(-4)
  placeCar(start.x, CIRCUIT_ORIGIN.y, start.z, start.h)
  car.fallY = CIRCUIT_ORIGIN.y - 16
  const initialSafe = { ...car.safe }

  // Simulate 120 ticks (2 s) of countdown/running on the circuit straight.
  for (let i = 0; i < 120; i++) {
    stepCar(1 / 60, { throttle: i > 30 ? 1 : 0, steer: 0, jump: false, turbo: false }, i <= 30, 'circuit')
  }
  assert.ok(car.x > 1000, `expected circuit car to stay near x=1200, got x=${car.x}`)
  assert.ok(car.grounded, `expected circuit car to remain grounded on track, got y=${car.y}`)
  assert.deepEqual(car.safe, initialSafe, 'hub roadClearance safe-point must not overwrite circuit checkpoint safe-point')
})
