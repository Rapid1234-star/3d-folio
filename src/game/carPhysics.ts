import { CAR_RADIUS, FALL_Y, GRAVITY } from './config'
import { colliders, groundAt, surfaces } from './surfaces'
import type { Controls } from './input'

/** Arcade vehicle model: yaw + slip + hop physics over analytic surfaces. */

export const car = {
  x: 6, y: 0, z: 23, h: Math.PI + 0.15,
  vx: 0, vz: 0, vy: 0,
  grounded: true,
  drifting: false,
  driftDir: 0,
  meter: 0,
  boostT: 0, // timed boost (pads / drift release)
  boosting: false,
  speed: 0, // signed forward speed
  steerVis: 0,
  roll: 0,
  pitch: 0,
  wheelSpin: 0,
  airTime: 0,
  landKick: 0,
  groundVy: 0,
  safe: { x: 6, y: 0, z: 23, h: Math.PI + 0.15 },
  prevTurbo: false,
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

export function stepCar(dt: number, c: Controls, locked: boolean) {
  const input = locked ? { throttle: 0, steer: 0, drift: false, turbo: false } : c
  const hs = Math.sin(car.h)
  const hc = Math.cos(car.h)

  let vf = car.vx * hs + car.vz * hc
  let vl = car.vx * -hc + car.vz * hs
  const driveable = car.grounded

  // --- drift state
  if (!car.drifting && driveable && input.drift && Math.abs(input.steer) > 0.25 && vf > 16) {
    car.drifting = true
    car.driftDir = Math.sign(input.steer)
  }
  if (car.drifting && (!input.drift || vf < 9 || !driveable)) {
    if (car.meter > 0.2 && car.drifting) car.boostT = Math.max(car.boostT, 0.35 + car.meter * 0.6)
    car.drifting = false
  }
  if (car.drifting) {
    car.meter = Math.min(1, car.meter + dt * (0.22 + Math.abs(input.steer) * 0.2))
    carEvents.onDrift?.(dt)
  }

  // --- turbo
  const wantTurbo = input.turbo && car.meter > 0.02
  if (wantTurbo) {
    car.meter = Math.max(0, car.meter - dt * 0.38)
    if (!car.prevTurbo) carEvents.onBoost?.()
  }
  car.prevTurbo = wantTurbo
  if (car.boostT > 0) car.boostT -= dt
  car.boosting = wantTurbo || car.boostT > 0

  // --- steering
  const effSteer = car.drifting ? car.driftDir * 0.55 + input.steer * 0.65 : input.steer
  const auth = Math.min(Math.abs(vf) / 7, 1) * (vf >= 0 ? 1 : -1)
  const rate = effSteer * (2.5 / (1 + Math.abs(vf) / 40)) * (car.drifting ? 1.5 : 1) * auth * (driveable ? 1 : 0.25)
  car.h -= rate * dt
  const nhs = Math.sin(car.h)
  const nhc = Math.cos(car.h)
  vf = car.vx * nhs + car.vz * nhc
  vl = car.vx * -nhc + car.vz * nhs

  // --- drive
  const maxV = car.boosting ? BOOST_MAX : MAX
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
    if (car.boosting && input.throttle <= 0) vf = Math.min(maxV, vf + 40 * dt) // turbo pushes even off-throttle
    if (vf > maxV) vf -= (vf - maxV) * 1.6 * dt
    vl *= Math.exp(-(car.drifting ? 1.9 : 8.5) * dt)
  } else {
    vf *= Math.exp(-0.05 * dt)
    vl *= Math.exp(-0.3 * dt)
  }

  car.vx = nhs * vf + -nhc * vl
  car.vz = nhc * vf + nhs * vl
  car.speed = vf

  car.x += car.vx * dt
  car.z += car.vz * dt

  // --- circle colliders
  for (let i = 0; i < colliders.length; i++) {
    const o = colliders[i]
    if (o.enabled && !o.enabled()) continue
    const dx = car.x - o.x
    const dz = car.z - o.z
    const min = o.r + CAR_RADIUS
    const d2 = dx * dx + dz * dz
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2)
      const nx = dx / d
      const nz = dz / d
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
      car.landKick = Math.min(1, Math.abs(car.vy) / 24)
      car.vy = 0
      if (car.airTime > 0.25) carEvents.onLand?.(car.airTime)
      car.airTime = 0
    }
    if (car.y < car.fallY) respawnCar()
  }

  // remember safe spots (deep inside an island)
  if (car.grounded) {
    for (let i = 0; i < surfaces.length; i++) {
      const s = surfaces[i]
      if (s.kind === 'disc' && (!s.enabled || s.enabled()) && Math.abs(car.y - s.y) < 0.5 && Math.hypot(car.x - s.x, car.z - s.z) < s.r - 9) {
        car.safe = { x: car.x, y: car.y, z: car.z, h: car.h }
        break
      }
    }
  }

  // --- visuals
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10)
  const rollT = -(effSteer * Math.min(Math.abs(vf) / 30, 1)) * 0.16 - vl * 0.012
  car.roll += (rollT - car.roll) * Math.min(1, dt * 8)
  const pitchT = car.grounded ? -(vf - (car.speed)) * 0 - input.throttle * 0.03 : Math.max(-0.5, Math.min(0.5, -car.vy * 0.02))
  car.pitch += (pitchT - car.pitch) * Math.min(1, dt * 6)
  car.wheelSpin += vf * dt * 0.9
  car.landKick *= Math.exp(-6 * dt)
}
