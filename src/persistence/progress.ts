import { ISLANDS, SECTION_ORDER, type IslandId } from '../game/config'
import type { Customization, Quality } from '../store'
import { GAMEPLAY_FINGERPRINT, GAMEPLAY_REV } from './gameplay'

export const SAVE_KEY = 'sky-courier'
export const LEGACY_KEY = 'sky-courier-v1'
export const BACKUP_KEY = `${SAVE_KEY}.bak`
export const GHOST_KEY = 'sky-courier-ghost:skyline-v2'
export const OPEN_GHOST_KEY = 'sky-courier-ghost:skyline-open-v1'
export const GHOST_STRIDE = 6 // x, y, z, heading, pitch, roll at 20 Hz
export const GHOST_SCHEMA = 1
export const RESET_NOTICE = 'Records were reset: the track changed'
const stamp = { rev: GAMEPLAY_REV, fingerprint: GAMEPLAY_FINGERPRINT }

export type RaceSpec = 'stock' | 'open'
export type CircuitCondition = 'day' | 'sunset' | 'midnight'
export type UpgradeKey = 'turboSpeed' | 'boostAccel' | 'jumpPower'
export type Upgrades = Record<UpgradeKey, 0 | 1 | 2>
export const UPGRADE_COSTS: readonly [number, number] = [5, 10]

type Disk = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type Fields = Record<string, unknown>
export interface Progress {
  visited: IslandId[]
  sparks: number
  spentSparks: number
  upgrades: Upgrades
  collected: string[]
  achievements: string[]
  custom: Customization
  qualityMode: 'auto' | 'manual'
  qualityTier: Quality
  manualTier: Quality
  muted: boolean
  records: typeof stamp & { best: number[]; bestLap: number | null }
  openRecords: typeof stamp & { best: number[]; bestLap: number | null }
  raceSpec: RaceSpec
  circuitCondition: CircuitCondition
  bestAir: number
  driftTime: number
  seenIntro: boolean
  seenPowerUp: boolean
}

export function defaults(): Progress {
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  return {
    visited: [], sparks: 0, spentSparks: 0,
    upgrades: { turboSpeed: 0, boostAccel: 0, jumpPower: 0 },
    collected: [], achievements: [],
    custom: { body: '#ff6f61', accent: '#ffd166', wheels: 'classic', decal: 'stripe', trail: 'classic' },
    qualityMode: 'auto', qualityTier: coarse ? 'low' : 'medium', manualTier: coarse ? 'low' : 'medium', muted: false,
    records: { ...stamp, best: [], bestLap: null },
    openRecords: { ...stamp, best: [], bestLap: null },
    raceSpec: 'stock',
    circuitCondition: 'day',
    bestAir: 0, driftTime: 0, seenIntro: false, seenPowerUp: false,
  }
}

function emptyGhost() {
  return { data: [] as number[], lapBest: Infinity, rec: [] as number[], active: false, t: 0 }
}
export const ghost = emptyGhost()
export const openGhost = emptyGhost()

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

function level(value: unknown): 0 | 1 | 2 {
  return value === 1 || value === 2 ? value : 0
}

// Pin the original release's record identity, never relabel old times on a future bump.
const migrations: ((data: Fields) => Fields)[] = [
  // v1 -> v2
  (v1) => ({
    ...migrateFiveStops(v1),
    qualityMode: tier(v1.quality) ? 'manual' : 'auto', qualityTier: v1.quality,
    records: { rev: 1, fingerprint: '8bcfca41', best: v1.best, bestLap: v1.bestLap },
  }),
  // v2 -> v3: seenPowerUp (true if already 7/7), spark ledger, upgrades, Open Spec records & circuitCondition
  (v2) => {
    const visited = strings(v2.visited)
    const alreadyDone = SECTION_ORDER.every(id => visited.includes(id))
    return {
      ...v2,
      seenPowerUp: v2.seenPowerUp === true || alreadyDone,
      spentSparks: 0,
      upgrades: { turboSpeed: 0, boostAccel: 0, jumpPower: 0 },
      raceSpec: 'stock',
      circuitCondition: 'day',
      openRecords: { ...stamp, best: [], bestLap: null },
    }
  },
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
  if (typeof data.spentSparks === 'number' && Number.isFinite(data.spentSparks) && data.spentSparks >= 0) {
    p.spentSparks = Math.min(p.sparks, Math.floor(data.spentSparks))
  }
  if (fields(data.upgrades)) {
    p.upgrades = {
      turboSpeed: level(data.upgrades.turboSpeed),
      boostAccel: level(data.upgrades.boostAccel),
      jumpPower: level(data.upgrades.jumpPower),
    }
  }
  if (data.raceSpec === 'stock' || data.raceSpec === 'open') p.raceSpec = data.raceSpec
  if (data.circuitCondition === 'day' || data.circuitCondition === 'sunset' || data.circuitCondition === 'midnight') {
    p.circuitCondition = data.circuitCondition
  }
  p.muted = data.muted === true
  p.seenIntro = data.seenIntro === true
  p.seenPowerUp = data.seenPowerUp === true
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
  const or = data.openRecords
  if (fields(or) && matches(or)) {
    if (Array.isArray(or.best)) p.openRecords.best = or.best.filter(positive).sort((a, b) => a - b).slice(0, 5)
    if (positive(or.bestLap)) p.openRecords.bestLap = or.bestLap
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

export function saveOpenGhost(disk = storage()) {
  write(disk, OPEN_GHOST_KEY, JSON.stringify({ schema: GHOST_SCHEMA, ...stamp, data: openGhost.data, lapBest: openGhost.lapBest }))
}

function loadGhostInto(target: ReturnType<typeof emptyGhost>, key: string, disk: Disk | undefined, allowLoad: boolean) {
  const replay = disk?.getItem(key)
  if (replay == null) return false
  try {
    const g: unknown = JSON.parse(replay)
    if (!fields(g) || g.schema !== GHOST_SCHEMA || !matches(g) || !positive(g.lapBest) ||
        !Array.isArray(g.data) || g.data.length < 2 * GHOST_STRIDE ||
        g.data.length % GHOST_STRIDE !== 0 || !g.data.every(Number.isFinite)) {
      throw Error('Incompatible ghost')
    }
    if (allowLoad) Object.assign(target, { data: g.data, lapBest: g.lapBest })
    return false
  } catch {
    write(disk, key, null)
    return true
  }
}

export function loadProgress(disk = storage()) {
  Object.assign(ghost, emptyGhost())
  Object.assign(openGhost, emptyGhost())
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
    if (loadGhostInto(ghost, GHOST_KEY, disk, !stale)) stale = true
    if (loadGhostInto(openGhost, OPEN_GHOST_KEY, disk, true)) {
      progress.openRecords = defaults().openRecords
      rewrite = true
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
  Object.assign(openGhost, emptyGhost())
  // Also remove v1 and Open ghost so nothing resurrects on next boot.
  for (const key of [LEGACY_KEY, SAVE_KEY, BACKUP_KEY, GHOST_KEY, OPEN_GHOST_KEY]) write(disk, key, null)
}
