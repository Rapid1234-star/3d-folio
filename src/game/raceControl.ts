import { CIRCUIT_N, CHECKPOINTS, GAP, START, TRACK_W, TRACK_Y, ptAt, registerCircuit, roadSample } from './circuitData'
import { car, carEvents, placeCar } from './carPhysics'
import { cine, snapCamera } from './CameraRig'
import { CAR_RADIUS, FALL_Y, LAPS } from './config'
import { PADS } from './worldData'
import { live, useStore } from '../store'
import { sfx } from '../audio'

/** Time-trial state machine. Called every frame from <RaceController/>. */

const GHOST_KEY = 'sky-courier-ghost:skyline-v2'
export const GHOST_STRIDE = 6
export const ghost = {
  ...loadGhost(), // [x,y,z,heading,pitch,roll] at 20 Hz
  rec: [] as number[],
  active: false,
  t: 0,
}

function loadGhost(): { data: number[]; lapBest: number } {
  try {
    const raw = localStorage.getItem(GHOST_KEY)
    if (raw) {
      const { data, lapBest } = JSON.parse(raw)
      if (Number.isFinite(lapBest) && lapBest > 0 && Array.isArray(data) && data.length >= 2 * GHOST_STRIDE &&
        data.length % GHOST_STRIDE === 0 && data.every(Number.isFinite)) return { data, lapBest }
    }
  } catch { /* unavailable or corrupt storage */ }
  return { data: [], lapBest: Infinity }
}

const rt = {
  startAt: 0,
  lapStart: 0,
  nextCp: 0, // index into [...CHECKPOINTS, finish]
  lastBeep: 4,
  recAcc: 0,
  lift: 0,
}

function recordFrame() {
  const road = roadSample(car.x, car.z)
  const tilt = car.grounded ? Math.atan(road.slope * (road.nx * Math.cos(car.h) - road.nz * Math.sin(car.h))) : 0
  ghost.rec.push(car.x, car.y, car.z, car.h, car.pitch, car.roll + tilt)
}

export function startRace() {
  registerCircuit()
  const st = useStore.getState()
  rt.lift = 0
  cine.active = false
  st.setMode('circuit')
  car.fallY = TRACK_Y - 16
  const p = ptAt(-4)
  placeCar(p.x, TRACK_Y, p.z, p.h)
  snapCamera()
  live.respawnFlash = 1
  st.setRace({ phase: 'countdown', lap: 1, cp: 0, lapTimes: [], total: 0, newBest: false })
  live.countdown = 3.0
  live.raceMs = 0
  live.lapMs = 0
  rt.nextCp = 0
  rt.lastBeep = 4
  ghost.rec = []
  ghost.active = ghost.data.length > 0
  ghost.t = 0
}

export function exitRace() {
  const st = useStore.getState()
  if (st.mode !== 'circuit') return
  st.setMode('hub')
  car.fallY = FALL_Y
  rt.lift = 2.6
  cine.active = false
  updateLift(0)
  snapCamera()
  live.respawnFlash = 1
  ghost.active = false
  st.setRace({ phase: 'idle', lap: 1, cp: 0, lapTimes: [], total: 0 })
}

/** Portal cut to the valley, then ride a luminous deck down to the exit lane. */
export function updateLift(dt: number) {
  if (!rt.lift) return false
  const pad = PADS.find(p => p.kind === 'race')!
  rt.lift = Math.max(0, rt.lift - dt)
  live.countdown = rt.lift
  const t = rt.lift / 2.6
  const k = t * t * (3 - 2 * t)
  const h = Math.atan2(-pad.x, -pad.z)
  const d = (pad.r + 6) * (1 - k)
  placeCar(pad.x + d * Math.sin(h), pad.y + 68 * k, pad.z + d * Math.cos(h), h)
  cine.active = t > 0 && t < 0.97
  cine.k = 7
  cine.pos.set(car.x - Math.sin(h + k) * (10 + k * 13), car.y + 4.6 + k * 11, car.z - Math.cos(h + k) * (10 + k * 13))
  cine.look.set(car.x + 6 * Math.sin(h), car.y + 1.6 - k * 7, car.z + 6 * Math.cos(h))
  return rt.lift > 0
}

/** Continuous rails slide the car along the bend instead of snagging on posts. */
function constrainCar() {
  const s = roadSample(car.x, car.z)
  if (GAP.has(s.i) || car.y < TRACK_Y - 5) return
  const excess = Math.abs(s.side) - (TRACK_W / 2 - CAR_RADIUS - 0.35)
  if (excess <= 0 || excess > 6) return
  const nx = Math.sign(s.side) * s.nx, nz = Math.sign(s.side) * s.nz
  car.x -= nx * excess
  car.z -= nz * excess
  const into = (nx * car.vx + nz * car.vz) / (nx * nx + nz * nz)
  if (into <= 0) return
  car.vx -= nx * into * 1.18
  car.vz -= nz * into * 1.18
  if (into > 6) carEvents.onBump?.()
}

function targetPoint(i: number) {
  return i < CHECKPOINTS.length ? ptAt(CHECKPOINTS[i]) : ptAt(0)
}

export function updateRace(dt: number) {
  const st = useStore.getState()
  if (st.mode !== 'circuit') return
  constrainCar()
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
      recordFrame()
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
    recordFrame()
  }
  ghost.t = live.lapMs / 1000

  // checkpoints
  const tp = targetPoint(rt.nextCp)
  const dx = car.x - tp.x, dz = car.z - tp.z
  const forward = dx * Math.sin(tp.h) + dz * Math.cos(tp.h)
  const across = dx * Math.cos(tp.h) - dz * Math.sin(tp.h)
  if (forward >= 0 && forward < 5 && Math.abs(across) <= TRACK_W / 2 &&
    car.y > TRACK_Y - 4 && car.vx * Math.sin(tp.h) + car.vz * Math.cos(tp.h) > 0) {
    if (rt.nextCp < CHECKPOINTS.length) {
      car.safe = { ...tp, y: TRACK_Y }
      rt.nextCp++
      st.setRace({ cp: rt.nextCp })
      sfx.collect()
    } else {
      // finish line: lap complete
      const lapMs = now - rt.lapStart
      const lapTimes = [...race.lapTimes, lapMs]
      if (lapMs < ghost.lapBest) {
        ghost.lapBest = lapMs
        ghost.data = ghost.rec.slice()
        ghost.active = true
        try { localStorage.setItem(GHOST_KEY, JSON.stringify({ data: ghost.data, lapBest: lapMs })) } catch { /* ignore */ }
      }
      ghost.rec = []
      recordFrame()
      ghost.t = 0
      rt.nextCp = 0
      rt.lapStart = now
      rt.recAcc = 0
      car.safe = { ...tp, y: TRACK_Y }
      if (lapTimes.length >= LAPS) {
        placeCar(tp.x, TRACK_Y, tp.z, tp.h)
        live.countdown = 0.01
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
