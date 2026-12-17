import { create } from 'zustand'
import { SECTION_ORDER, type IslandId, type SectionId } from './game/config'

export type Quality = 'low' | 'medium' | 'high'
export type WheelStyle = 'classic' | 'spoked' | 'chunky'
export type Decal = 'none' | 'stripe' | 'dots' | 'star'

export interface Customization {
  body: string
  accent: string
  wheels: WheelStyle
  decal: Decal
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
]

export interface RaceState {
  phase: 'idle' | 'countdown' | 'running' | 'finished'
  lap: number
  cp: number
  lapTimes: number[]
  total: number
  newBest: boolean
}

interface Persisted {
  visited: IslandId[]
  sparks: number
  collected: string[]
  achievements: string[]
  custom: Customization
  quality: Quality
  muted: boolean
  best: number[] // top lap-total times (ms)
  bestLap: number | null
  bestAir: number
  driftTime: number
  seenIntro: boolean
}

interface State extends Persisted {
  started: boolean
  mode: 'hub' | 'circuit'
  overlay: SectionId | null
  garage: boolean
  achievementsOpen: boolean
  fastNav: boolean
  celebrate: boolean
  toasts: { id: number; text: string; kind?: 'ach' | 'info' }[]
  race: RaceState
  start: () => void
  deliver: (id: SectionId) => boolean
  openOverlay: (id: SectionId | null) => void
  setGarage: (v: boolean) => void
  setAchievementsOpen: (v: boolean) => void
  setFastNav: (v: boolean) => void
  setCustom: (c: Partial<Customization>) => void
  setQuality: (q: Quality) => void
  toggleMute: () => void
  collect: (id: string) => void
  unlock: (id: string) => void
  toast: (text: string, kind?: 'ach' | 'info') => void
  setMode: (m: 'hub' | 'circuit') => void
  setRace: (r: Partial<RaceState>) => void
  finishRace: (total: number, bestLap: number) => void
  addDrift: (s: number) => void
  setBestAir: (s: number) => void
  setCelebrate: (v: boolean) => void
  resetProgress: () => void
}

const KEY = 'sky-courier-v1'
const defaults: Persisted = {
  visited: [],
  sparks: 0,
  collected: [],
  achievements: [],
  custom: { body: '#ff6f61', accent: '#ffd166', wheels: 'classic', decal: 'stripe' },
  quality: 'medium',
  muted: false,
  best: [],
  bestLap: null,
  bestAir: 0,
  driftTime: 0,
  seenIntro: false,
}

function load(): Persisted {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const saved: Persisted = { ...defaults, ...JSON.parse(raw) }
      // Five-stop saves retain deliveries, but the new route has two more stops.
      if (!SECTION_ORDER.every((id) => saved.visited.includes(id))) {
        saved.visited = saved.visited.filter((id) => id !== 'secret')
        saved.achievements = saved.achievements.filter((id) => id !== 'tour' && id !== 'secret')
      }
      return saved
    }
  } catch {
    /* ignore */
  }
  const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  return { ...defaults, quality: coarse ? 'low' : 'medium' }
}

let toastId = 1

export const useStore = create<State>((set, get) => {
  const save = () => {
    const s = get()
    const p: Persisted = {
      visited: s.visited, sparks: s.sparks, collected: s.collected, achievements: s.achievements,
      custom: s.custom, quality: s.quality, muted: s.muted, best: s.best, bestLap: s.bestLap,
      bestAir: s.bestAir, driftTime: s.driftTime, seenIntro: s.seenIntro,
    }
    try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* ignore */ }
  }
  return {
    ...load(),
    started: false,
    mode: 'hub',
    overlay: null,
    garage: false,
    achievementsOpen: false,
    fastNav: false,
    celebrate: false,
    toasts: [],
    race: { phase: 'idle', lap: 1, cp: 0, lapTimes: [], total: 0, newBest: false },
    start: () => { set({ started: true, seenIntro: true }); save() },
    deliver: (id) => {
      const s = get()
      if (id === 'secret') {
        if (!s.visited.includes('secret')) { set({ visited: [...s.visited, 'secret'] }); get().unlock('secret'); save() }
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
    openOverlay: (id) => set(id ? { overlay: id, garage: false, achievementsOpen: false, fastNav: false } : { overlay: null }),
    setGarage: (v) => set(v ? { garage: true, overlay: null, fastNav: false, achievementsOpen: false } : { garage: false }),
    setAchievementsOpen: (v) => set(v ? { achievementsOpen: true, garage: false, overlay: null, fastNav: false } : { achievementsOpen: false }),
    setFastNav: (v) => set(v ? { fastNav: true, overlay: null, garage: false, achievementsOpen: false } : { fastNav: false }),
    setCustom: (c) => { set({ custom: { ...get().custom, ...c } }); save() },
    setQuality: (q) => { set({ quality: q }); save() },
    toggleMute: () => { set({ muted: !get().muted }); save() },
    collect: (id) => {
      const s = get()
      if (s.collected.includes(id)) return
      set({ collected: [...s.collected, id], sparks: s.sparks + 1 })
      if (s.sparks + 1 >= 25) get().unlock('collector')
      save()
    },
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
      setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 3600)
    },
    setMode: (m) => set({ mode: m }),
    setRace: (r) => set({ race: { ...get().race, ...r } }),
    finishRace: (total, bestLap) => {
      const s = get()
      const best = [...s.best, total].sort((a, b) => a - b).slice(0, 5)
      const newBest = s.bestLap === null || bestLap < s.bestLap
      set({ best, bestLap: newBest ? bestLap : s.bestLap, race: { ...s.race, phase: 'finished', total, newBest } })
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
      set({ ...defaults, custom: get().custom, quality: get().quality, muted: get().muted, celebrate: false })
      save()
    },
  }
})

/** Mutable per-frame data. Never triggers React renders; UI polls it. */
export const live = {
  speed: 0,
  meter: 1, // Reusable turbo readiness, 0 (cooling) to 1 (ready).
  boosting: false,
  drifting: false,
  raceMs: 0,
  lapMs: 0,
  countdown: 0,
  grounded: true,
  airTime: 0,
  hour: 16,
  weather: 0,
  nearIsland: '' as string,
  car: { x: 0, z: 20, h: Math.PI },
  respawnFlash: 0,
  ringCount: 0,
}
