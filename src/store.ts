import { createDwell } from './game/dwell'
import { deriveUiState } from './ui/uiState'
import { create } from 'zustand'
import { SECTION_ORDER, type SectionId } from './game/config'
import {
  defaults, loadProgress, RESET_NOTICE, resetProgress, saveProgress, UPGRADE_COSTS,
  type CircuitCondition, type Progress, type RaceSpec, type UpgradeKey, type Upgrades,
} from './persistence/progress'
export type { CircuitCondition, RaceSpec, UpgradeKey, Upgrades }
export { UPGRADE_COSTS }

export type Quality = 'low' | 'medium' | 'high'
export type WheelStyle = 'classic' | 'spoked' | 'chunky'
export type Decal = 'none' | 'stripe' | 'dots' | 'star'
export type TrailStyle = 'classic' | 'star'

export interface Customization {
  body: string
  accent: string
  wheels: WheelStyle
  decal: Decal
  trail?: TrailStyle
}

export interface Achievement {
  id: string
  title: string
  desc: string
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', title: 'First Delivery', desc: 'Deliver your first spark.' },
  { id: 'tour', title: 'Grand Tour', desc: `Light all ${SECTION_ORDER.length} districts to unlock the Sky Lift.` },
  { id: 'collector', title: 'Spark Collector', desc: 'Collect 25 loose sparks.' },
  { id: 'drift', title: 'Sideways', desc: 'Take sharp turns at speed to skid for 20 seconds in total.' },
  { id: 'air', title: 'Big Air', desc: 'Stay airborne for 1.5 seconds in one jump.' },
  { id: 'rings', title: 'Ring Master', desc: 'Fly through all five rings in one jump.' },
  { id: 'speed', title: 'Full Throttle', desc: 'Reach 150 km/h.' },
  { id: 'night', title: 'Night Owl', desc: 'Deliver a spark after dark.' },
  { id: 'lap', title: 'Lap Legend', desc: 'Finish a time trial.' },
  { id: 'secret', title: 'Star Gazer', desc: 'Find the observatory after lighting every district.' },
  { id: 'name', title: 'Sign Painter', desc: 'Topple every letter on the hub plaza.' },
  { id: 'starCourier', title: 'Star Courier', desc: 'Complete all 7 districts and visit the Observatory.' },
]

export interface RaceState {
  phase: 'idle' | 'countdown' | 'running' | 'finished'
  lap: number
  cp: number
  lapTimes: number[]
  total: number
  newBest: boolean
}

interface State extends Progress {
  boot: 'loading' | 'compiling' | 'calibrating' | 'ready' | 'failed'
  percent: number
  benchmarkMs: number
  calibration: number
  software: boolean
  contextLost: boolean
  orientationBlocked: boolean
  paused: boolean
  map: boolean
  // Compatibility selectors for existing HUD, results and graphics consumers.
  quality: Quality
  best: number[]
  bestLap: number | null
  started: boolean
  revealDone: boolean
  setRevealDone: (v: boolean) => void
  mode: 'hub' | 'circuit'
  kiosk: SectionId | null
  expanded: boolean
  openKiosk: (id: SectionId | null) => void
  overlay: SectionId | null
  garage: boolean
  achievementsOpen: boolean
  fastNav: boolean
  monumentOpen: boolean
  celebrate: boolean
  replayPowerUp: boolean
  toasts: { id: number; text: string; kind?: 'ach' | 'info' }[]
  banner: { id: number; title: string; sub: string } | null
  race: RaceState
  start: () => void
  deliver: (id: SectionId) => boolean
  openOverlay: (id: SectionId | null) => void
  setGarage: (v: boolean) => void
  setAchievementsOpen: (v: boolean) => void
  setFastNav: (v: boolean) => void
  setMonumentOpen: (v: boolean) => void
  setCustom: (c: Partial<Customization>) => void
  setQuality: (q: Quality) => void
  setQualityMode: (mode: Progress['qualityMode']) => void
  setAutoQuality: (q: Quality) => void
  toggleMute: () => void
  collect: (id: string) => void
  purchaseUpgrade: (key: UpgradeKey) => boolean
  setRaceSpec: (spec: RaceSpec) => void
  setCircuitCondition: (cond: CircuitCondition) => void
  setSeenPowerUp: (v: boolean) => void
  setReplayPowerUp: (v: boolean) => void
  unlock: (id: string) => void
  toast: (text: string, kind?: 'ach' | 'info') => void
  showBanner: (title: string, sub: string) => void
  setMode: (m: 'hub' | 'circuit') => void
  setRace: (r: Partial<RaceState>) => void
  finishRace: (total: number, bestLap: number, spec?: RaceSpec) => void
  addDrift: (s: number) => void
  setBestAir: (s: number) => void
  setCelebrate: (v: boolean) => void
  resetProgress: () => void
}

function withAliases(p: Progress) {
  return { ...p, quality: p.qualityTier, best: p.records.best, bestLap: p.records.bestLap }
}

let toastId = 1

export const useStore = create<State>((set, get) => {
  const loaded = loadProgress()
  const save = () => saveProgress(get())
  return {
    ...withAliases(loaded.progress),
    boot: 'loading', percent: 0, benchmarkMs: 0, calibration: 0,
    software: false, contextLost: false, orientationBlocked: false, paused: false, map: false,
    started: false,
    revealDone: false,
    setRevealDone: (v) => set({ revealDone: v }),
    mode: 'hub',
    kiosk: null,
    expanded: false,
    openKiosk: kiosk => set({ kiosk }),
    overlay: null,
    garage: false,
    achievementsOpen: false,
    fastNav: false,
    monumentOpen: false,
    celebrate: false,
    replayPowerUp: false,
    toasts: [],
    banner: null,
    race: { phase: 'idle', lap: 1, cp: 0, lapTimes: [], total: 0, newBest: false },
    start: () => {
      if (currentUi(get()).mode !== 'ready') return
      set({ started: true, revealDone: false, seenIntro: true })
      if (loaded.notice) {
        loaded.notice = false
        get().toast(RESET_NOTICE)
      }
      save()
    },
    deliver: (id) => {
      const s = get()
      if (id === 'secret') {
        if (!s.visited.includes('secret')) {
          set({ visited: [...s.visited, 'secret'] })
          get().unlock('secret')
          if (SECTION_ORDER.every((k) => s.visited.includes(k))) get().unlock('starCourier')
          save()
        }
        return false
      }
      if (s.visited.includes(id)) return false
      const visited = [...s.visited, id]
      set({ visited })
      get().unlock('first')
      const done = SECTION_ORDER.every((k) => visited.includes(k))
      if (done) get().unlock('tour')
      save()
      return true
    },
    openOverlay: (id) => set(id ? { overlay: id, expanded: true, garage: false, achievementsOpen: false, fastNav: false, monumentOpen: false } : { overlay: null, expanded: false }),
    setGarage: (v) => set(v ? { garage: true, overlay: null, expanded: false, fastNav: false, achievementsOpen: false, monumentOpen: false } : { garage: false }),
    setAchievementsOpen: (v) => set(v ? { achievementsOpen: true, garage: false, overlay: null, expanded: false, fastNav: false, monumentOpen: false } : { achievementsOpen: false }),
    setFastNav: (v) => set(v ? { fastNav: true, overlay: null, expanded: false, garage: false, achievementsOpen: false, monumentOpen: false } : { fastNav: false }),
    setMonumentOpen: (v) => set(v ? { monumentOpen: true, overlay: null, expanded: false, garage: false, achievementsOpen: false, fastNav: false } : { monumentOpen: false }),
    setCustom: (c) => { set({ custom: { ...get().custom, ...c } }); save() },
    setQuality: (q) => {
      const next = get().software ? 'low' : q
      set({ quality: next, qualityTier: next, manualTier: next, qualityMode: 'manual' })
      save()
    },
    setQualityMode: (qualityMode) => {
      if (qualityMode === 'manual') return get().setQuality(get().manualTier)
      set({ qualityMode, calibration: get().calibration + 1 })
      save()
    },
    setAutoQuality: (q) => {
      if (get().qualityMode === 'auto' && !get().software && get().quality !== q) set({ quality: q, qualityTier: q })
    },
    toggleMute: () => { set({ muted: !get().muted }); save() },
    collect: (id) => {
      const s = get()
      if (s.collected.includes(id)) return
      set({ collected: [...s.collected, id], sparks: s.sparks + 1 })
      if (s.sparks + 1 >= 25) get().unlock('collector')
      save()
    },
    purchaseUpgrade: (key) => {
      const s = get()
      const lv = s.upgrades[key]
      if (lv === 2) return false
      const cost = UPGRADE_COSTS[lv]
      const available = s.sparks - s.spentSparks
      if (available < cost) return false
      const nextLv = (lv + 1) as 1 | 2
      set({
        spentSparks: s.spentSparks + cost,
        upgrades: { ...s.upgrades, [key]: nextLv },
      })
      save()
      return true
    },
    setRaceSpec: (raceSpec) => {
      const ph = get().race.phase
      if (ph === 'countdown' || ph === 'running') return
      set({ raceSpec })
      save()
    },
    setCircuitCondition: (circuitCondition) => {
      const ph = get().race.phase
      if (ph === 'countdown' || ph === 'running') return
      set({ circuitCondition })
      save()
    },
    setSeenPowerUp: (seenPowerUp) => {
      if (get().seenPowerUp === seenPowerUp) return
      set({ seenPowerUp })
      save()
    },
    setReplayPowerUp: (replayPowerUp) => set({ replayPowerUp }),
    unlock: (id) => {
      const s = get()
      if (s.achievements.includes(id)) return
      set({ achievements: [...s.achievements, id] })
      const a = ACHIEVEMENTS.find((x) => x.id === id)
      if (a) get().toast(`Achievement: ${a.title}`, 'ach')
      save()
    },
    toast: (text, kind = 'info') => {
      const id = toastId++
      set({ toasts: [...get().toasts, { id, text, kind }] })
    },
    showBanner: (title, sub) => {
      set({ banner: { id: toastId++, title, sub } })
    },
    setMode: (m) => set({ mode: m }),
    setRace: (r) => set({ race: { ...get().race, ...r } }),
    finishRace: (total, bestLap, spec = get().raceSpec) => {
      const s = get()
      if (spec === 'open') {
        const best = [...s.openRecords.best, total].sort((a, b) => a - b).slice(0, 5)
        const newBest = s.openRecords.bestLap === null || bestLap < s.openRecords.bestLap
        const openRecords = { ...s.openRecords, best, bestLap: newBest ? bestLap : s.openRecords.bestLap }
        set({ openRecords, race: { ...s.race, phase: 'finished', total, newBest } })
      } else {
        const best = [...s.best, total].sort((a, b) => a - b).slice(0, 5)
        const newBest = s.bestLap === null || bestLap < s.bestLap
        const records = { ...s.records, best, bestLap: newBest ? bestLap : s.records.bestLap }
        set({ records, best, bestLap: records.bestLap, race: { ...s.race, phase: 'finished', total, newBest } })
      }
      get().unlock('lap')
      save()
    },
    addDrift: (sec) => {
      const t = get().driftTime + sec
      set({ driftTime: t })
      if (t >= 20) get().unlock('drift')
      else if (Math.floor(t) !== Math.floor(t - sec)) save()
    },
    setBestAir: (sec) => { if (sec > get().bestAir) { set({ bestAir: sec }); save() } },
    setCelebrate: (v) => set({ celebrate: v }),
    resetProgress: () => {
      const { custom, qualityMode, qualityTier, manualTier, quality, muted } = get()
      loaded.notice = false
      Object.assign(live.pad, createDwell())
      live.raceMs = live.lapMs = live.countdown = 0
      live.cine = false
      resetProgress()
      set({ ...withAliases({ ...defaults(), custom, qualityMode, qualityTier, manualTier, muted }), quality,
        kiosk: null, overlay: null, expanded: false, paused: false, map: false, garage: false, achievementsOpen: false,
        fastNav: false, monumentOpen: false, celebrate: false, replayPowerUp: false, toasts: [], banner: null, mode: 'hub',
        race: { phase: 'idle', lap: 1, cp: 0, lapTimes: [], total: 0, newBest: false } })
    },
  }
})

/** Mutable per-frame data. Never triggers React renders; UI polls it. */
export const live = {
  pad: createDwell(),
  pin: { x: 0, y: 0, visible: false },
  cine: false,
  speed: 0,
  boostKind: null as import('./game/carPhysics').BoostKind | null,
  drifting: false,
  raceMs: 0,
  lapMs: 0,
  countdown: 0,
  grounded: true,
  airTime: 0,
  hour: 22,
  weather: 0,
  nearIsland: '' as string,
  car: { x: 0, z: 20, h: Math.PI },
  carScreen: { x: 0.44, y: 0.54 },
  respawnFlash: 0,
  ringCount: 0,
  activeRaceSpec: 'stock' as RaceSpec,
  activeCircuitCondition: 'day' as CircuitCondition,
  powerUpActive: false,
}

export const currentUi = (state = useStore.getState()) => deriveUiState(state, live)
