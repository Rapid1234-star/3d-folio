import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { car } from './carPhysics'
import { currentUi, live, useStore } from '../store'
import { ISLANDS, type SectionId } from './config'
import { terrainHeight } from './terrainData'
import { queryColliders } from './surfaces'

// Existing landmark centres in district-local space (see Islands.buildDistrict).
const offsets: Record<SectionId, [number, number]> = {
  projects: [-16, -9], skills: [-16, -10], about: [0, -6], contact: [-5, -11],
  education: [0, -12], experience: [0, -13], resume: [0, -13], secret: [0, -10],
}
const anchor = new THREE.Vector3()
function building(id: SectionId) {
  const a = ISLANDS[id], yaw = Math.atan2(-a.x, -a.z)
  const [x, z] = offsets[id]
  return anchor.set(a.x + x * Math.cos(yaw) + z * Math.sin(yaw), a.y + 6,
    a.z + z * Math.cos(yaw) - x * Math.sin(yaw))
}

/** Scripted camera moves (beacon celebration, secret island reveal). */
export const cine = { get active() { return live.cine }, set active(v: boolean) { live.cine = v }, pos: new THREE.Vector3(), look: new THREE.Vector3(), k: 1.6 }

const snap = { v: false }
/** Jump the camera straight behind the car (after teleports). */
export function snapCamera() { snap.v = true }

const ORBIT_SECONDS = 1.1
const orbit = {
  active: false,
  t: 0,
  startAng: 0,
  startDist: 9.4,
  startH: 3.45,
  startFov: 44,
  startLook: new THREE.Vector3(),
  endAng: 0,
  endDist: 10,
  endH: 4.6,
  endFov: 62,
  captured: false,
  cooldownUntil: 0,
}

export function isIntroOrbitActive() { return orbit.active }
export function isIntroSkipCooling() { return performance.now() < orbit.cooldownUntil }
export function startIntroOrbit() {
  if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
    orbit.active = false
    live.cine = false
    snapCamera()
    return
  }
  orbit.active = true
  orbit.t = 0
  orbit.captured = false
  live.cine = true
}
export function skipIntroOrbit() {
  if (!orbit.active) return
  orbit.active = false
  orbit.captured = false
  orbit.cooldownUntil = performance.now() + 220
  live.cine = false
  snapCamera()
  window.dispatchEvent(new CustomEvent('sc-orbit-end'))
}

const tmp = new THREE.Vector3()
const look = new THREE.Vector3()
const camOut = new THREE.Vector3()

export function CameraRig() {
  const { camera } = useThree()
  const ang = useRef(car.h)
  const pos = useRef(new THREE.Vector3(0, 12, 50))
  const lookAt = useRef(new THREE.Vector3())
  const intro = useRef(0)
  const introSnapped = useRef(false)
  const shift = useRef(0)
  const sheet = useMemo(() => matchMedia('(pointer: coarse), (max-height: 560px), (max-width: 760px)'), [])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])

  useFrame(({ size, clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const st = useStore.getState()
    const cam = camera as THREE.PerspectiveCamera
    let targetFov = 62

    const ui = currentUi(st)
    const kick = car.boosting && !reduced.matches && st.quality !== 'low' && !ui.inputLocked
      ? (car.boostKind === 'stack' ? 1.5 : 1) : 0
    const preview = ui.mode === 'ready' || ui.mode === 'loader'
    if (ui.simFrozen && !preview) return
    if (preview) {
      // Front 3/4 hero framing on the Midnight Cherry Diorama using car forward/right vectors.
      if (!reduced.matches) intro.current += dt * 0.22
      const sway = Math.sin(intro.current) * 0.36
      const fx = Math.sin(car.h), fz = Math.cos(car.h)
      const rx = fz, rz = -fx // car's local right vector
      const ahead = 9.5
      const side = -4.6 + sway
      tmp.set(car.x + fx * ahead + rx * side, car.y + 3.9, car.z + fz * ahead + rz * side)
      // Shift look target toward viewer-right negative space so Jeep + cherry tree fill left two-thirds.
      look.set(car.x + rx * 1.65, car.y + 1.38, car.z + rz * 1.65)
      if (!introSnapped.current) {
        introSnapped.current = true
        pos.current.copy(tmp)
        lookAt.current.copy(look)
      } else {
        pos.current.lerp(tmp, 1 - Math.exp(-3 * dt))
        lookAt.current.lerp(look, 1 - Math.exp(-4 * dt))
      }
      targetFov = 44
    } else if (orbit.active) {
      if (!orbit.captured) {
        orbit.captured = true
        orbit.t = 0
        // Capture the exact current hero front 3/4 cylindrical offset around the car.
        const dx = pos.current.x - car.x
        const dz = pos.current.z - car.z
        orbit.startAng = Math.atan2(dx, dz)
        orbit.startDist = Math.hypot(dx, dz)
        orbit.startH = pos.current.y - car.y
        orbit.startFov = cam.fov
        orbit.startLook.copy(lookAt.current)
        const portrait = THREE.MathUtils.smoothstep(1 - cam.aspect, 0, .62)
        orbit.endDist = 10 + portrait * 6
        orbit.endH = 4.6 + portrait * 3
        orbit.endFov = 62 + portrait * 15
        // Shortest angular arc around the car from front 3/4 to rear chase angle.
        const rearAng = car.h + Math.PI
        const delta = Math.atan2(Math.sin(rearAng - orbit.startAng), Math.cos(rearAng - orbit.startAng))
        orbit.endAng = orbit.startAng + delta
      }
      orbit.t += dt
      const u = Math.min(1, orbit.t / ORBIT_SECONDS)
      // Smooth quintic ease-in-out for zero start/stop jerk.
      const ease = u * u * u * (u * (u * 6 - 15) + 10)
      const a = THREE.MathUtils.lerp(orbit.startAng, orbit.endAng, ease)
      const dist = THREE.MathUtils.lerp(orbit.startDist, orbit.endDist, ease)
      const hgt = THREE.MathUtils.lerp(orbit.startH, orbit.endH, ease)
      pos.current.set(car.x + Math.sin(a) * dist, car.y + hgt, car.z + Math.cos(a) * dist)
      look.set(car.x + Math.sin(car.h) * 6, car.y + 1.6, car.z + Math.cos(car.h) * 6)
      lookAt.current.lerpVectors(orbit.startLook, look, ease)
      targetFov = THREE.MathUtils.lerp(orbit.startFov, orbit.endFov, ease)
      cam.fov = targetFov
      if (u >= 1) {
        orbit.active = false
        orbit.captured = false
        live.cine = false
        ang.current = car.h
        window.dispatchEvent(new CustomEvent('sc-orbit-end'))
      }
    } else if (ui.cameraScripted) {
      pos.current.lerp(cine.pos, 1 - Math.exp(-cine.k * dt))
      lookAt.current.lerp(cine.look, 1 - Math.exp(-cine.k * 1.4 * dt))
      targetFov = 56
    } else {
      // blend heading toward the direction of travel so drifts look good
      const hs = Math.sin(car.h), hc = Math.cos(car.h)
      const sp = Math.hypot(car.vx, car.vz)
      let target = car.h
      if (sp > 6 && car.speed > 0) target = Math.atan2(car.vx * 0.5 + hs * sp * 0.5, car.vz * 0.5 + hc * sp * 0.5)
      let d = target - ang.current
      d = Math.atan2(Math.sin(d), Math.cos(d))
      ang.current += d * (1 - Math.exp(-4.5 * dt))
      const portrait = THREE.MathUtils.smoothstep(1 - cam.aspect, 0, .62)
      const dist = 10 + portrait * 6 + Math.min(sp, 52) * 0.085 + kick
      const hgt = 4.6 + portrait * 3 + (car.grounded ? 0 : car.vy * 0.02)
      tmp.set(car.x - Math.sin(ang.current) * dist, car.y + hgt, car.z - Math.cos(ang.current) * dist)
      pos.current.lerp(tmp, 1 - Math.exp(-7 * dt))
      look.set(car.x + Math.sin(ang.current) * 6, car.y + 1.6, car.z + Math.cos(ang.current) * 6)
      if (st.kiosk) {
        look.lerp(building(st.kiosk), .09 / (1 + sp * .2))
      }
      lookAt.current.lerp(look, 1 - Math.exp(-10 * dt))
      if (snap.v) {
        snap.v = false
        ang.current = car.h
        tmp.set(car.x - Math.sin(car.h) * dist, car.y + hgt, car.z - Math.cos(car.h) * dist)
        pos.current.copy(tmp)
        lookAt.current.copy(look)
      }
      targetFov = 62 + portrait * 15 + Math.min(sp / 52, 1) * 10 + kick * 6
    }

    camOut.copy(pos.current)
    // Hub camera occlusion & terrain-floor clamp so rocks/cliffs never swallow the viewport.
    if (!preview && !ui.cameraScripted && st.mode === 'hub') {
      const ox = car.x, oz = car.z
      const dx = camOut.x - ox, dz = camOut.z - oz
      let safeT = 1
      for (let s = 1; s <= 5; s++) {
        const f = s / 5
        const sx = ox + dx * f, sz = oz + dz * f
        const near = queryColliders(sx, sz, 2.2)
        const hit = near.some((o) => (!o.enabled || o.enabled()) && o.r > 0.7 && (sx - o.x) ** 2 + (sz - o.z) ** 2 < (o.r + 0.85) ** 2 && car.y < 18)
        if (hit && f > 0.35) { safeT = Math.max(0.35, f - 0.12); break }
      }
      if (safeT < 1) {
        camOut.x = ox + dx * safeT
        camOut.z = oz + dz * safeT
        camOut.y = Math.max(camOut.y, car.y + 3.2 + (1 - safeT) * 4.2)
      }
      const floor = terrainHeight(camOut.x, camOut.z)
      if (camOut.y < floor + 1.6) camOut.y = floor + 1.6
    }
    camera.position.copy(camOut)
    if (kick && !orbit.active) camera.position.y += .022 * kick * Math.sin(clock.elapsedTime * 36)
    if (car.landKick > 0.04 && st.started && !reduced.matches && !orbit.active) {
      camera.position.y += Math.sin(clock.elapsedTime * 32) * car.landKick * 0.2
    }
    camera.lookAt(lookAt.current)
    if (orbit.active) cam.fov = targetFov
    else cam.fov += (targetFov - cam.fov) * (1 - Math.exp(-4 * dt))
    // Frame the vehicle above the bottom sheet without changing the driver's heading.
    const offset = st.kiosk && sheet.matches ? .245 : 0
    shift.current = reduced.matches ? offset : THREE.MathUtils.damp(shift.current, offset, 14, dt)
    if (shift.current > .001) {
      cam.setViewOffset(size.width, size.height, 0, size.height * shift.current, size.width, size.height)
    } else if (cam.view?.enabled) cam.clearViewOffset()
    else cam.updateProjectionMatrix()
    live.pin.visible = false
    if (st.kiosk) {
      building(st.kiosk)
      cam.updateMatrixWorld()
      tmp.copy(anchor)
      if (!offsets[st.kiosk][0]) tmp.y += 2
      tmp.project(cam)
      live.pin.visible = Math.max(Math.abs(tmp.x), Math.abs(tmp.y), Math.abs(tmp.z)) < 1
      live.pin.x = (1 + tmp.x) / 2
      live.pin.y = (1 - tmp.y) / 2
    }
  })
  return null
}
