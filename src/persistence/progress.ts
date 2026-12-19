import { ISLANDS, SECTION_ORDER, type IslandId } from '../game/config'
import type { Customization, Quality } from '../store'
import { GAMEPLAY_FINGERPRINT, GAMEPLAY_REV } from './gameplay'

export const SAVE_KEY = 'sky-courier'
export const LEGACY_KEY = 'sky-courier-v1'
export const BACKUP_KEY = `${SAVE_KEY}.bak`
export const GHOST_KEY = 'sky-courier-ghost:skyline-v2'
export const GHOST_STRIDE = 6 // x, y, z, heading, pitch, roll at 20 Hz
export const GHOST_SCHEMA = 1
export const RESET_NOTICE = 'Records were reset: the track changed'
const stamp = { rev: GAMEPLAY_REV, fingerprint: GAMEPLAY_FINGERPRINT }

type Disk = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Fields = Record<string, unknown>
export interface Progress {
  visited: IslandId[]
  sparks: number
  collected: string[]
  achievements: string[]
  custom: Customization
  qualityMode: 'auto' | 'manual'
  qualityTier: Quality
  manualTier: Quality
  muted: boolean
  records: typeof stamp & { best: number[]; bestLap: number | null }
  bestAir: number
  driftTime: number
  seenIntro: boolean
}

export function defaults(): Progress {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  return {
    visited: [], sparks: 0, collected: [], achievements: [],
    custom: { body: '#ff6f61', accent: '#ffd166', wheels: 'classic', decal: 'stripe', trail: 'classic' },
    qualityMode: 'auto', qualityTier: coarse ? 'low' : 'medium', manualTier: coarse ? 'low' : 'medium', muted: false,
    records: { ...stamp, best: [], bestLap: null },
    bestAir: 0, driftTime: 0, seenIntro: false,
  }
}

function emptyGhost() {
  return { data: [] as number[], lapBest: Infinity, rec: [] as number[], active: false, t: 0 }
}
export const ghost = emptyGhost()

function storage(): Disk | undefined {
  try { return globalThis.localStorage } catch { return undefined }
}
function write(disk: Disk | undefined, key: string, value: string | null) {
  try {
    if (value === null) disk?.removeItem(key)
    else disk?.setItem(key, value)
  } catch { /* storage may be disabled or full */ }
}

function fields(value: unknown): value is Fields {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(v => typeof v === 'string') : []
}
function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}
function tier(value: unknown): value is Quality {
  return value === 'low' || value === 'medium' || value === 'high'
}
function matches(value: Fields) {
  return value.rev === stamp.rev && value.fingerprint === stamp.fingerprint
}

function migrateFiveStops(data: Fields) {
  const visited = strings(data.visited)
  if (SECTION_ORDER.every(id => visited.includes(id))) return data
  return {
    ...data, visited: visited.filter(id => id !== 'secret'),
    achievements: strings(data.achievements).filter(id => id !== 'tour' && id !== 'secret'),
  }
}

// Pin the original release's record identity, never relabel old times on a future bump.
const migrations: ((data: Fields) => Fields)[] = [
  (v1) => ({
    ...migrateFiveStops(v1),
    qualityMode: tier(v1.quality) ? 'manual' : 'auto', qualityTier: v1.quality,
    records: { rev: 1, fingerprint: '8bcfca41', best: v1.best, bestLap: v1.bestLap },
  }),
]
export const SAVE_SCHEMA = migrations.length + 1

function decode(raw: string, legacy: boolean) {
  const parsed: unknown = JSON.parse(raw)
  const envelope = legacy ? { schema: 1, data: parsed } : parsed
  if (!fields(envelope) || !fields(envelope.data) || !positive(envelope.schema) ||
      !Number.isInteger(envelope.schema) || envelope.schema > SAVE_SCHEMA) throw Error('Invalid save')
  const data = migrations.slice(envelope.schema - 1).reduce((d, migrate) => migrate(d), envelope.data)
  const p = defaults()
  p.visited = strings(data.visited).filter((id): id is IslandId => Object.hasOwn(ISLANDS, id))
  p.collected = strings(data.collected)
  p.achievements = strings(data.achievements)
  for (const key of ['sparks', 'bestAir', 'driftTime'] as const) {
    if (positive(data[key])) p[key] = data[key]
  }
  p.muted = data.muted === true
  p.seenIntro = data.seenIntro === true
  if (tier(data.qualityTier)) p.qualityTier = data.qualityTier
  p.manualTier = tier(data.manualTier) ? data.manualTier : p.qualityTier
  if (data.qualityMode === 'manual') p.qualityMode = 'manual'
  if (fields(data.custom)) {
    const { body, accent, wheels, decal, trail } = data.custom
    if (typeof body === 'string') p.custom.body = body
    if (typeof accent === 'string') p.custom.accent = accent
    if (wheels === 'classic' || wheels === 'spoked' || wheels === 'chunky') p.custom.wheels = wheels
    if (decal === 'none' || decal === 'stripe' || decal === 'dots' || decal === 'star') p.custom.decal = decal
    if (trail === 'classic' || trail === 'star') p.custom.trail = trail
  }
  // Backfill Star Courier for existing saves that completed all 7 districts and visited Observatory.
  if (p.visited.includes('secret') && SECTION_ORDER.every((id) => p.visited.includes(id)) && !p.achievements.includes('starCourier')) {
    p.achievements.push('starCourier')
  }
  const r = data.records
  if (fields(r)) {
    if (Array.isArray(r.best)) p.records.best = r.best.filter(positive).sort((a, b) => a - b).slice(0, 5)
    if (positive(r.bestLap)) p.records.bestLap = r.bestLap
  }
  return { progress: p, migrated: envelope.schema !== SAVE_SCHEMA, stale: fields(r) && !matches(r) }
}

const persistedKeys = Object.keys(defaults()) as (keyof Progress)[]
export function saveProgress(state: Progress, disk = storage()) {
  // Only serialize persisted fields, even when handed a full Zustand state.
  const data = Object.fromEntries(persistedKeys.map(k => [k, state[k]]))
  write(disk, SAVE_KEY, JSON.stringify({ schema: SAVE_SCHEMA, data }))
}

export function saveGhost(disk = storage()) {
  write(disk, GHOST_KEY, JSON.stringify({ schema: GHOST_SCHEMA, ...stamp, data: ghost.data, lapBest: ghost.lapBest }))
}

export function loadProgress(disk = storage()) {
  Object.assign(ghost, emptyGhost())
  let progress = defaults()
  let stale = false
  let rewrite = false
  let notice = false
  try {
    const current = disk?.getItem(SAVE_KEY)
    const raw = current ?? disk?.getItem(LEGACY_KEY)
    if (raw != null) {
      try {
        const result = decode(raw, current == null)
        progress = result.progress
        stale = result.stale
        rewrite = result.migrated
      } catch {
        write(disk, BACKUP_KEY, raw)
        rewrite = true
      }
    }
    const replay = disk?.getItem(GHOST_KEY)
    if (replay != null) {
      try {
        const g: unknown = JSON.parse(replay)
        if (!fields(g) || g.schema !== GHOST_SCHEMA || !matches(g) || !positive(g.lapBest) ||
            !Array.isArray(g.data) || g.data.length < 2 * GHOST_STRIDE ||
            g.data.length % GHOST_STRIDE !== 0 || !g.data.every(Number.isFinite)) {
          throw Error('Incompatible ghost')
        }
        if (!stale) Object.assign(ghost, { data: g.data, lapBest: g.lapBest })
      } catch { stale = true }
    }
    if (stale) {
      notice = replay != null || progress.records.best.length > 0 || progress.records.bestLap !== null
      progress.records = defaults().records
      write(disk, GHOST_KEY, null)
      rewrite = true
    }
    if (rewrite) saveProgress(progress, disk)
  } catch { /* storage reads can be blocked */ }
  return { progress, notice }
}

export function resetProgress(disk = storage()) {
  Object.assign(ghost, emptyGhost())
  // Also remove v1 so it cannot resurrect progress on the next boot.
  for (const key of [LEGACY_KEY, SAVE_KEY, BACKUP_KEY, GHOST_KEY]) write(disk, key, null)
}
