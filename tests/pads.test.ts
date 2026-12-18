import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { PADS } from '../src/game/worldData'
import { createDwell, stepDwell } from '../src/game/dwell'
import { contentMatrix, projects } from '../src/contentMatrix'
import { SECTIONS } from '../src/content'

const pad = PADS[0]
for (const dt of [.016, .033, .1]) {
  test(`dwell at ${dt * 1000}ms: grounded rise, freeze, decay and release margins`, () => {
    const state = createDwell()
    const car = { ...pad, grounded: false }
    const step = (t = dt, frozen = false, kiosk: string | null = null) =>
      stepDwell(state, PADS, car, t, frozen, kiosk)
    for (let t = 0; t < 3; t += dt) assert.equal(step(), undefined)
    assert.equal(state.charge, 0)
    car.grounded = true
    let elapsed = 0
    while (elapsed + dt < 2 - 1e-9) {
      assert.equal(step(), undefined)
      elapsed += dt
    }
    const charge = state.charge
    assert.ok(Math.abs(charge - elapsed / 2) < 1e-8)
    step(5, true)
    assert.equal(state.charge, charge)
    car.x += pad.r + 1
    step(.3)
    assert.ok(Math.abs(state.charge - charge + .5) < 1e-8)
    step(.3)
    assert.equal(state.charge, 0)
    car.x = pad.x
    for (let t = 0; t < elapsed - 1e-9; t += dt) assert.equal(step(), undefined)
    assert.equal(step(2 - elapsed), pad)
    assert.equal(step(4, false, pad.id), undefined)
    car.x += pad.r + 5
    assert.equal(step(dt, false, pad.id), undefined)
    car.x = pad.x
    assert.equal(step(3), undefined)
    car.x += pad.r + 3
    step()
    assert.ok(state.latched)
    car.x += 2
    step()
    assert.ok(!state.latched)
    car.x = pad.x
    assert.equal(step(2), pad)
    car.x += pad.r + 7
    assert.equal(step(dt, false, pad.id), 'close')
    assert.deepEqual(state, createDwell())
  })
}

test('every district and project is backed by exact source fields and local art', () => {
  assert.equal(projects.length, 5)
  const ids = [...PADS.filter(p => p.section).map(p => p.id),
    'project-internship', 'project-resume', 'project-shield', 'project-detection', 'project-snake']
  assert.deepEqual(contentMatrix.map(r => r.id).sort(), ids.sort())
  for (const row of contentMatrix) {
    assert.equal(row.source.split('.')[1], row.district)
    const source = row.source.split('.').reduce<any>((obj, k) => obj[k], { SECTIONS })
    for (const [key, value] of Object.entries(row.text)) {
      if (row.id === 'secret' && key === 'blocks') assert.deepEqual(value, [])
      else assert.deepEqual(value, source[key])
    }
    if (row.kind === 'project') assert.ok(existsSync(`public${row.cover}`))
  }
})
