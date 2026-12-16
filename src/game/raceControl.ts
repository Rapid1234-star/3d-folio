import { CIRCUIT_N, CHECKPOINTS, START, ptAt, registerCircuit } from './circuitData'
import { car, placeCar } from './carPhysics'
import { snapCamera } from './CameraRig'
import { LAPS } from './config'
import { live, useStore } from '../store'
import { sfx } from '../audio'

/** Time-trial state machine. Called every frame from <RaceController/>. */

const GHOST_KEY = 'sky-courier-ghost'
export const ghost = {
  data: loadGhost(), // flat [x,z,h,...] at 20 Hz, best lap
  rec: [] as number[],
  lapBest: Infinity,
  active: false,
  t: 0,
}

function loadGhost(): number[] {
  try {
    const raw = localStorage.getItem(GHOST_KEY)
    return raw ? (JSON.parse(raw) as number[]) : []
  } catch { return [] }
}

const rt = {
  startAt: 0,
  lapStart: 0,
  nextCp: 0, // index into [...CHECKPOINTS, finish]
  lastBeep: 4,
  recAcc: 0,
  cooldown: 0,
}

export function startRace() {
  registerCircuit()
  const st = useStore.getState()
  st.setMode('circuit')
  car.fallY = -22
  const p = ptAt(-3)
  placeCar(p.x, 0.2, p.z, p.h)
  snapCamera()
  live.respawnFlash = 1
  st.setRace({ phase: 'countdown', lap: 1, cp: 0, lapTimes: [], total: 0, newBest: false })
  live.countdown = 3.0
  live.raceMs = 0
  live.lapMs = 0
  rt.nextCp = 0
  rt.lastBeep = 4
  ghost.rec = []
  ghost.lapBest = Infinity
  ghost.active = ghost.data.length > 0
  ghost.t = 0
}

export function exitRace() {
  const st = useStore.getState()
  st.setMode('hub')
  car.fallY = -70
  const a = Math.PI * 0.97
  const x = Math.cos(a) * 17
  const z = Math.sin(a) * 17
  placeCar(x, 0, z, Math.atan2(-x, -z))
  snapCamera()
  live.respawnFlash = 1
  live.countdown = 0
  ghost.active = false
  st.setRace({ phase: 'idle', lap: 1, cp: 0, lapTimes: [], total: 0 })
}

function targetPoint(i: number) {
  return i < CHECKPOINTS.length ? ptAt(CHECKPOINTS[i]) : ptAt(0)
}

export function updateRace(dt: number) {
  const st = useStore.getState()
  if (st.mode !== 'circuit') return
  const race = st.race
  if (race.phase === 'countdown') {
    live.countdown -= dt
    const n = Math.ceil(live.countdown)
    if (n < rt.lastBeep && n > 0) { rt.lastBeep = n; sfx.beep(false) }
    if (live.countdown <= 0) {
      live.countdown = 0
      sfx.beep(true)
      rt.startAt = performance.now()
      rt.lapStart = rt.startAt
      rt.recAcc = 0
      ghost.t = 0
      st.setRace({ phase: 'running' })
    }
    return
  }
  if (race.phase !== 'running') return

  const now = performance.now()
  live.raceMs = now - rt.startAt
  live.lapMs = now - rt.lapStart

  // ghost recording at 20 Hz
  rt.recAcc += dt
  while (rt.recAcc >= 0.05) {
    rt.recAcc -= 0.05
    ghost.rec.push(car.x, car.z, car.h)
  }
  ghost.t = live.lapMs / 1000

  // checkpoints
  const tp = targetPoint(rt.nextCp)
  if (Math.hypot(car.x - tp.x, car.z - tp.z) < 16 && car.grounded) {
    if (rt.nextCp < CHECKPOINTS.length) {
      car.safe = { x: tp.x, y: 0.2, z: tp.z, h: tp.h }
      rt.nextCp++
      st.setRace({ cp: rt.nextCp })
      sfx.collect()
    } else {
      // finish line: lap complete
      const lapMs = now - rt.lapStart
      const lapTimes = [...race.lapTimes, lapMs]
      if (lapMs < Math.min(ghost.lapBest, st.bestLap ?? Infinity)) {
        ghost.lapBest = lapMs
        ghost.data = ghost.rec.slice()
        try { localStorage.setItem(GHOST_KEY, JSON.stringify(ghost.data)) } catch { /* ignore */ }
      }
      ghost.rec = []
      rt.nextCp = 0
      rt.lapStart = now
      rt.recAcc = 0
      car.safe = { x: tp.x, y: 0.2, z: tp.z, h: tp.h }
      if (lapTimes.length >= LAPS) {
        st.setRace({ lapTimes, cp: 0 })
        st.finishRace(now - rt.startAt, Math.min(...lapTimes))
        sfx.deliver()
      } else {
        st.setRace({ lap: race.lap + 1, cp: 0, lapTimes })
        sfx.ring()
        st.toast(`Lap ${lapTimes.length}: ${fmt(lapMs)}`)
      }
    }
  }
}

export function fmt(ms: number) {
  const s = ms / 1000
  const m = Math.floor(s / 60)
  return `${m}:${(s % 60).toFixed(2).padStart(5, '0')}`
}

export { CIRCUIT_N, START }
