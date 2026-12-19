export interface UiRuntime {
  cine?: unknown
  countdown?: number
}

// Structural subset: callers can pass the store and the live frame data directly.
export interface UiInput extends UiRuntime {
  started: boolean
  overlay?: unknown
  garage?: boolean
  achievementsOpen?: boolean
  fastNav?: boolean
  monumentOpen?: boolean
  map?: boolean
  race?: { phase: string }
  paused?: boolean
  kiosk?: unknown
  expanded?: boolean
  boot?: 'loading' | 'calibrating' | 'compiling' | 'ready' | 'failed'
  orientationBlocked?: boolean
  contextLost?: boolean
  webglAvailable?: boolean
  fallback?: boolean
}

const frozen = { inputLocked: true, simFrozen: true, cameraScripted: false }
const free = { inputLocked: false, simFrozen: false, cameraScripted: false }

// Stable results for frame consumers. Escape describes one action, never a cascade.
const states = {
  fallback: { ...frozen, mode: 'fallback', escape: 'dismiss-fallback' },
  lost: { ...frozen, mode: 'context-lost', escape: null },
  loader: { ...frozen, mode: 'loader', escape: null },
  rotate: { ...frozen, mode: 'rotate', escape: null },
  ready: { ...frozen, mode: 'ready', escape: null },
  paused: { ...frozen, mode: 'paused', escape: 'resume' },
  expanded: { ...frozen, mode: 'expanded', escape: 'collapse' },
  results: { ...frozen, mode: 'race-results', escape: 'return-to-valley' },
  garage: { ...frozen, mode: 'garage', escape: 'close-garage' },
  achievements: { ...frozen, mode: 'achievements', escape: 'close-achievements' },
  fastNav: { ...frozen, mode: 'fast-nav', escape: 'close-fast-nav' },
  map: { ...frozen, mode: 'map', escape: 'close-map' },
  kiosk: { ...free, mode: 'kiosk', escape: 'close-kiosk' },
  cine: { ...free, mode: 'cine', inputLocked: true, cameraScripted: true, escape: 'pause' },
  countdown: { ...free, mode: 'countdown', inputLocked: true, escape: 'pause' },
  running: { ...free, mode: 'race-running', escape: 'pause' },
  playing: { ...free, mode: 'playing', escape: 'pause' },
} as const

export type UiState = (typeof states)[keyof typeof states]

export function deriveUiState(s: UiInput, live: UiRuntime = s): UiState {
  if (s.fallback || s.webglAvailable === false || s.boot === 'failed') return states.fallback
  if (s.contextLost) return states.lost
  if (s.boot && s.boot !== 'ready') return states.loader
  if (s.orientationBlocked) return states.rotate
  if (!s.started) return states.ready
  if (s.paused) return states.paused
  if (s.expanded) return states.expanded
  const phase = s.race?.phase
  if (phase === 'results' || phase === 'finished') return states.results
  if (s.garage) return states.garage
  if (s.achievementsOpen) return states.achievements
  if (s.fastNav || s.monumentOpen) return states.fastNav
  if (s.map) return states.map
  if (s.kiosk === undefined ? s.overlay : s.kiosk) return states.kiosk
  if (live.cine) return states.cine
  if ((live.countdown ?? 0) > 0 || phase === 'countdown') return states.countdown
  if (phase === 'running' || phase === 'racing') return states.running
  return states.playing
}
