import assert from 'node:assert/strict'
import test from 'node:test'
import { deriveUiState, type UiInput, type UiState } from '../src/ui/uiState'

// Highest first. Expected flags are inputLocked, simFrozen, cameraScripted.
const cases: [UiState['mode'], Partial<UiInput>, boolean, boolean, boolean][] = [
  ['fallback', { fallback: true }, true, true, false],
  ['context-lost', { contextLost: true }, true, true, false],
  ['loader', { boot: 'loading' }, true, true, false],
  ['rotate', { orientationBlocked: true }, true, true, false],
  ['ready', { started: false }, true, true, false],
  ['paused', { paused: true }, true, true, false],
  ['expanded', { expanded: true }, true, true, false],
  ['race-results', { race: { phase: 'results' } }, true, true, false],
  ['garage', { garage: true }, true, true, false],
  ['achievements', { achievementsOpen: true }, true, true, false],
  ['fast-nav', { fastNav: true }, true, true, false],
  ['map', { map: true }, true, true, false],
  ['kiosk', { kiosk: 'projects' }, false, false, false],
  ['cine', { cine: true }, true, false, true],
  ['countdown', { countdown: 2 }, true, false, false],
  ['race-running', { race: { phase: 'running' } }, false, false, false],
  ['playing', {}, false, false, false],
]

for (const [i, [mode, winner, locked, frozen, scripted]] of cases.entries()) {
  test(`${mode} alone and over every lower state`, () => {
    for (const [other, lower] of cases.slice(i)) {
      // Results and running share a single phase; finishing replaces running.
      const input = Object.freeze({ started: true, ...lower, ...winner })
      const ui = deriveUiState(input)
      assert.deepEqual(
        [ui.mode, ui.inputLocked, ui.simFrozen, ui.cameraScripted],
        [mode, locked, frozen, scripted],
        `${mode} + ${other}`,
      )
    }
  })
}

test('boot gates and WebGL failure', () => {
  for (const boot of ['calibrating', 'compiling'] as const) {
    assert.equal(deriveUiState({ started: false, boot }).mode, 'loader')
  }
  assert.equal(deriveUiState({ started: false, boot: 'ready' }).mode, 'ready')
  assert.equal(deriveUiState({ started: false, boot: 'failed' }).mode, 'fallback')
  assert.equal(deriveUiState({ started: true, webglAvailable: false }).mode, 'fallback')
})

test('legacy overlay and separate live data', () => {
  const store = { started: true, overlay: 'about', race: { phase: 'idle' } }
  assert.equal(deriveUiState(store).mode, 'kiosk')
  const closed = { ...store, kiosk: null }
  assert.equal(deriveUiState(closed, { cine: { target: 'tower' } }).mode, 'cine')
  assert.equal(deriveUiState(closed, { countdown: 0.01 }).mode, 'countdown')
  assert.equal(deriveUiState(closed, { countdown: 0 }).mode, 'playing')
})

test('context restoration and Escape expose only the next layer', () => {
  const kiosk = Object.freeze({ started: true, kiosk: 'about' })
  const panel = { ...kiosk, garage: true }
  const results = { ...panel, race: { phase: 'finished' } }
  const expanded = { ...results, expanded: true }
  for (const state of [expanded, results]) {
    const before = deriveUiState(state)
    assert.equal(deriveUiState({ ...state, contextLost: true }).escape, null)
    assert.deepEqual(deriveUiState({ ...state, contextLost: false }), before)
  }
  assert.equal(deriveUiState(expanded).escape, 'collapse')
  assert.equal(deriveUiState(results).escape, 'return-to-valley')
  assert.equal(deriveUiState(panel).escape, 'close-garage')
  assert.equal(deriveUiState({ ...kiosk, paused: true }).escape, 'resume')
  assert.equal(deriveUiState(kiosk).escape, 'close-kiosk')
  assert.equal(deriveUiState({ started: true }).escape, 'pause')
})
