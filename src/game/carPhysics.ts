import { CAR_RADIUS, FALL_Y, GRAVITY } from './config'
import { colliders, groundAt, surfaces } from './surfaces'
import { onLake, roadClearance } from './roads'
import type { Controls } from './input'

/** Arcade vehicle model: yaw + slip + hop physics over analytic surfaces. */

export type BoostKind = 'turbo' | 'pad' | 'stack'
export const car = {
  x: 6, y: 0, z: 23, h: Math.PI + 0.15,
  vx: 0, vz: 0, vy: 0,
  grounded: true,
  drifting: false,
  boostT: 0, // pad boosts are independent of manual turbo
  boostKind: null as BoostKind | null,
  get boosting() { return this.boostKind !== null },
  speed: 0, // signed forward speed
  steerVis: 0,
  roll: 0,
  pitch: 0,
  wheelSpin: 0,
  airTime: 0,
  landKick: 0,
  groundVy: 0,
  safe: { x: 6, y: 0, z: 23, h: Math.PI + 0.15 },
  prevJump: false,
  stuckT: 0, anchorX: 6, anchorZ: 23,
  fallY: FALL_Y,
}

export const carEvents: {
  onBump?: () => void
  onLand?: (airTime: number) => void
  onRespawn?: () => void
  onBoost?: () => void
  onDrift?: (dt: number) => void
} = {}

export function placeCar(x: number, y: number, z: number, h: number) {
  car.x = x; car.y = y; car.z = z; car.h = h
  car.vx = 0; car.vz = 0; car.vy = 0
  car.speed = 0
  car.grounded = true
  car.drifting = false
  car.boostT = 0
  car.boostKind = null
  car.stuckT = 0; car.anchorX = x; car.anchorZ = z
  car.groundVy = car.landKick = car.pitch = car.roll = car.steerVis = 0
  car.airTime = 0
  car.safe = { x, y, z, h }
}

export function respawnCar() {
  const s = car.safe
  placeCar(s.x, s.y + 0.5, s.z, s.h)
  car.safe = s
  carEvents.onRespawn?.()
}

const MAX = 34
const BOOST_MAX = 52
const STACK_MAX = 58
export const PAD_SECONDS = 1.15
const IDLE = { throttle: 0, steer: 0, jump: false, turbo: false }

export function stepCar(dt: number, c: Controls, locked: boolean) {
  const input = locked ? IDLE : c
  const hs = Math.sin(car.h)
  const hc = Math.cos(car.h)

  let vf = car.vx * hs + car.vz * hc
  if (input.jump && !car.prevJump && car.grounded) {
    car.grounded = false
    car.vy = Math.max(15, car.groundVy)
    car.airTime = 0
  }
  car.prevJump = c.jump
  const driveable = car.grounded

  // --- turbo
  if (input.turbo && (car.boostKind === null || car.boostKind === 'pad')) carEvents.onBoost?.()
  car.boostT = Math.max(0, car.boostT - dt)
  car.boostKind = car.boostT > 0 ? (input.turbo ? 'stack' : 'pad') : (input.turbo ? 'turbo' : null)

  // --- steering
  car.drifting = driveable && vf > 17 && Math.abs(input.steer) > 0.68
  if (car.drifting) carEvents.onDrift?.(dt)
  const auth = Math.min(Math.abs(vf) / 7, 1) * (vf >= 0 ? 1 : -1)
  const rate = input.steer * (2.8 / (1 + Math.abs(vf) / 45)) * auth * (driveable ? 1 : 0.25)
  car.h -= rate * dt
  const nhs = Math.sin(car.h)
  const nhc = Math.cos(car.h)
  vf = car.vx * nhs + car.vz * nhc
  let vl = car.vx * -nhc + car.vz * nhs

  // --- drive
  const maxV = car.boostKind === 'stack' ? STACK_MAX : car.boosting ? BOOST_MAX : MAX
  if (driveable) {
    if (input.throttle > 0) {
      const acc = car.boosting ? 62 : 30
      if (vf < maxV) vf += acc * input.throttle * (1 - Math.max(vf, 0) / (maxV * 1.15)) * dt
    } else if (input.throttle < 0) {
      if (vf > 0.5) vf -= 52 * dt
      else vf = Math.max(vf - 22 * dt, -13)
    } else {
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), 9 * dt)
    }
    if (car.boosting && input.throttle === 0 && !locked) vf = Math.min(maxV, vf + 40 * dt)
    if (vf > maxV) vf -= (vf - maxV) * 1.6 * dt
    vl *= Math.exp(-10 * dt)
  } else {
    vf *= Math.exp(-0.05 * dt)
    vl *= Math.exp(-0.3 * dt)
  }

  car.vx = nhs * vf + -nhc * vl
  car.vz = nhc * vf + nhs * vl
  car.speed = vf

  car.x += car.vx * dt
  car.z += car.vz * dt
  const reach = Math.hypot(car.x, car.z)
  if (reach > 300) {
    const nx = car.x / reach, nz = car.z / reach
    const push = Math.min(1, (reach - 300) / 30)
    car.vx -= nx * push * 48 * dt
    car.vz -= nz * push * 48 * dt
    if (reach > 336) { car.x = nx * 336; car.z = nz * 336 }
  }

  // --- circle colliders
  for (let i = 0; i < colliders.length; i++) {
    const o = colliders[i]
    if (o.enabled && !o.enabled()) continue
    const dx = car.x - o.x
    const dz = car.z - o.z
    const min = o.r + CAR_RADIUS
    const d2 = dx * dx + dz * dz
    if (d2 < min * min) {
      const d = Math.sqrt(d2)
      const nx = d ? dx / d : -nhs
      const nz = d ? dz / d : -nhc
      car.x = o.x + nx * min
      car.z = o.z + nz * min
      const into = car.vx * nx + car.vz * nz
      if (into < 0) {
        car.vx -= into * nx * 1.4
        car.vz -= into * nz * 1.4
        car.vx *= 0.9
        car.vz *= 0.9
        if (into < -6) carEvents.onBump?.()
      }
    }
  }

  // --- vertical
  const g = groundAt(car.x, car.z, car.y)
  if (car.grounded) {
    if (g !== null && car.y - g < 0.8) {
      const vy = (g - car.y) / Math.max(dt, 1e-3)
      car.groundVy = Math.max(-8, Math.min(26, vy))
      car.y = g
      car.vy = 0
    } else {
      car.grounded = false
      car.vy = Math.max(car.groundVy, -2)
      car.airTime = 0
    }
  }
  if (!car.grounded) {
    car.vy -= GRAVITY * dt
    car.y += car.vy * dt
    car.airTime += dt
    if (g !== null && car.y <= g && car.vy <= 0) {
      car.y = g
      car.grounded = true
      car.groundVy = 0
      car.landKick = Math.min(1, Math.abs(car.vy) / 24)
      car.vy = 0
      if (car.airTime > 0.25) carEvents.onLand?.(car.airTime)
      car.airTime = 0
    }
    if (car.y < car.fallY) respawnCar()
  }
  if (onLake(car.x, car.z) && car.y < -4.35) {
    respawnCar()
    return
  }

  // Measure displacement, not speed: a collider can undo each physics step.
  if (!car.grounded || Math.abs(input.throttle) < 0.35 || Math.hypot(car.x - car.anchorX, car.z - car.anchorZ) > 1) {
    car.anchorX = car.x; car.anchorZ = car.z; car.stuckT = 0
  } else if ((car.stuckT += dt) >= 2) {
    const back = -Math.sign(input.throttle) * 4
    const x = car.x + nhs * back, z = car.z + nhc * back
    const y = groundAt(x, z, car.y)
    if (y !== null && Math.abs(y - car.y) < 1 &&
      !colliders.some(o => (!o.enabled || o.enabled()) && Math.hypot(x - o.x, z - o.z) < o.r + CAR_RADIUS)) {
      car.x = car.anchorX = x; car.z = car.anchorZ = z; car.y = y
      car.vx = car.vz = car.speed = car.stuckT = 0
      car.h += 0.9
    } else respawnCar()
    return
  }

  if (car.grounded && Math.abs(vf) > 3 && reach < 310 && roadClearance(car.x, car.z) < 4) {
    const blocked = colliders.some((o) => (!o.enabled || o.enabled()) && Math.hypot(car.x - o.x, car.z - o.z) < o.r + 2.4)
    if (!blocked) car.safe = { x: car.x, y: car.y, z: car.z, h: car.h }
  }

  // --- visuals
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10)
  const rollT = -input.steer * Math.min(Math.abs(vf) / 30, 1) * 0.12
  car.roll += (rollT - car.roll) * Math.min(1, dt * 8)
  const pitchT = car.grounded ? -input.throttle * 0.035 - (car.boosting ? 0.025 : 0) : Math.max(-0.5, Math.min(0.5, -car.vy * 0.02))
  car.pitch += (pitchT - car.pitch) * Math.min(1, dt * 6)
  car.wheelSpin += vf * dt / 0.46
  car.landKick *= Math.exp(-6 * dt)
}
