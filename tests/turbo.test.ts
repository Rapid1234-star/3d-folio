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
