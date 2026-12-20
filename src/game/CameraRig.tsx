import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { car } from './carPhysics'
import { controls } from './input'
import { currentUi, live, useStore } from '../store'
import { ISLANDS, type SectionId } from './config'
import { terrainHeight } from './terrainData'
import { queryColliders } from './surfaces'
import { revealState } from './reveal'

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

const opening = {
  phase: 'hero' as 'hero' | 'handoff' | 'chase',
  t: 0,
  startPos: new THREE.Vector3(),
  startLook: new THREE.Vector3(),
  cooldownUntil: 0,
}

export function isIntroOrbitActive() { return false }
export function isIntroSkipCooling() { return performance.now() < opening.cooldownUntil }
/** Hold the exact Option A hero angle until revealDone AND the player presses W/A/S/D. */
export function startIntroOrbit() {
  opening.phase = 'hero'
  opening.t = 0
  live.cine = false
}
export function skipIntroOrbit() {
  if (opening.phase === 'chase') return
  opening.phase = 'chase'
  opening.cooldownUntil = performance.now() + 220
  live.cine = false
  window.dispatchEvent(new CustomEvent('sc-orbit-end'))
}

const tmp = new THREE.Vector3()
const look = new THREE.Vector3()
const camOut = new THREE.Vector3()
const ctrlPos = new THREE.Vector3()
const tmpA = new THREE.Vector3()
const tmpB = new THREE.Vector3()

export function CameraRig() {
  const { camera } = useThree()
  const ang = useRef(car.h)
  const pos = useRef(new THREE.Vector3(0, 12, 50))
  const lookAt = useRef(new THREE.Vector3())
  const introSnapped = useRef(false)
  const shift = useRef(0)
  const safeTRef = useRef(1)
  const sheet = useMemo(() => matchMedia('(pointer: coarse), (max-height: 560px), (max-width: 760px)'), [])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])

  useFrame(({ size }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const st = useStore.getState()
    const cam = camera as THREE.PerspectiveCamera
    let targetFov = 62

    const ui = currentUi(st)
    const kick = car.boosting && !reduced.matches && st.quality !== 'low' && !ui.inputLocked
      ? (car.boostKind === 'stack' ? 1.5 : 1) : 0
    const preview = ui.mode === 'ready' || ui.mode === 'loader'
    const heroActive = preview || (st.started && opening.phase === 'hero')
    if (ui.simFrozen && !preview) return

    // Transition hero -> handoff ONLY after revealDone AND first real drive input!
    if (st.started && st.revealDone && opening.phase === 'hero' &&
        (controls.throttle !== 0 || controls.steer !== 0 || controls.jump || controls.turbo || Math.abs(car.speed) > 0.6)) {
      opening.phase = 'handoff'
      opening.t = 0
      opening.startPos.copy(pos.current)
      opening.startLook.copy(lookAt.current)
    }

    if (heroActive) {
      // Option A — closer low rear-side 3/4 (~16.5m from car at (6,23) so 4x4 fills >=25% frame height!)
      // Car sits sculpted & bold, AAYAN DESAI reads crisp & right-side-up behind the headlight beam.
      tmp.set(15.4, 5.8, 35.6)
      look.set(6.6, 1.45, 19.6)
      if (!introSnapped.current) {
        introSnapped.current = true
        pos.current.copy(tmp)
        lookAt.current.copy(look)
      } else {
        pos.current.lerp(tmp, 1 - Math.exp(-5 * dt))
        lookAt.current.lerp(look, 1 - Math.exp(-6 * dt))
      }
      // Subtle FOV breath (46 -> 44.5 -> 46) during expanding reveal when reduced-motion is off
      const breath = st.started && !st.revealDone && !reduced.matches
        ? Math.sin(revealState.progress * Math.PI) * 1.5 : 0
      targetFov = 46 - breath
    } else if (opening.phase === 'handoff') {
      // 1.25s curved quadratic Bezier arc lifting safely clear of letters & lanterns into chase camera
      const hs = Math.sin(car.h), hc = Math.cos(car.h)
      const sp = Math.hypot(car.vx, car.vz)
      const portrait = THREE.MathUtils.smoothstep(1 - cam.aspect, 0, .62)
      const dist = 10 + portrait * 6 + Math.min(sp, 52) * 0.085 + kick
      const hgt = 4.6 + portrait * 3
      tmp.set(car.x - hs * dist, car.y + hgt, car.z - hc * dist)
      look.set(car.x + hs * 6, car.y + 1.6, car.z + hc * 6)

      const dur = reduced.matches ? 0.25 : 1.25
      opening.t = Math.min(1, opening.t + dt / dur)
      const e = opening.t < 0.5 ? 2 * opening.t * opening.t : 1 - Math.pow(-2 * opening.t + 2, 2) / 2
      ctrlPos.lerpVectors(opening.startPos, tmp, 0.5)
      ctrlPos.y += 3.2
      ctrlPos.x += 2.8
      tmpA.lerpVectors(opening.startPos, ctrlPos, e)
      tmpB.lerpVectors(ctrlPos, tmp, e)
      pos.current.lerpVectors(tmpA, tmpB, e)
      lookAt.current.lerpVectors(opening.startLook, look, e)
      ang.current = car.h
      targetFov = THREE.MathUtils.lerp(46, 62 + portrait * 15, e)
      if (opening.t >= 1) opening.phase = 'chase'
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
      pos.current.lerp(tmp, 1 - Math.exp(-4.2 * dt))
      look.set(car.x + Math.sin(ang.current) * 6, car.y + 1.6, car.z + Math.cos(ang.current) * 6)
      if (st.kiosk) {
        look.lerp(building(st.kiosk), .09 / (1 + sp * .2))
      }
      lookAt.current.lerp(look, 1 - Math.exp(-6.5 * dt))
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
    // Hub camera occlusion & terrain-floor clamp (smoothly damped to eliminate discrete collider snaps!).
    if (!heroActive && opening.phase === 'chase' && !ui.cameraScripted && st.mode === 'hub') {
      const ox = car.x, oz = car.z
      const dx = camOut.x - ox, dz = camOut.z - oz
      let targetSafe = 1
      for (let s = 1; s <= 5; s++) {
        const f = s / 5
        const sx = ox + dx * f, sz = oz + dz * f
        const near = queryColliders(sx, sz, 2.2)
        const hit = near.some((o) => (!o.enabled || o.enabled()) && o.r > 0.7 && (sx - o.x) ** 2 + (sz - o.z) ** 2 < (o.r + 0.85) ** 2 && car.y < 18)
        if (hit && f > 0.35) { targetSafe = Math.max(0.35, f - 0.12); break }
      }
      const dampRate = targetSafe < safeTRef.current ? 12 : 5
      safeTRef.current = THREE.MathUtils.damp(safeTRef.current, targetSafe, dampRate, dt)
      if (safeTRef.current < 0.999) {
        camOut.x = ox + dx * safeTRef.current
        camOut.z = oz + dz * safeTRef.current
        camOut.y = Math.max(camOut.y, car.y + 3.2 + (1 - safeTRef.current) * 4.2)
      }
      const floor = terrainHeight(camOut.x, camOut.z)
      if (camOut.y < floor + 1.6) camOut.y = floor + 1.6
    } else {
      safeTRef.current = 1
    }
    camera.position.copy(camOut)
    // Gentle weighted suspension dip on landing instead of harsh high-frequency buzz
    if (car.landKick > 0.04 && st.started && !reduced.matches && !heroActive) {
      camera.position.y -= car.landKick * 0.14
    }
    camera.lookAt(lookAt.current)
    cam.fov = THREE.MathUtils.damp(cam.fov, targetFov, 7, dt)
    if (preview) {
      cam.updateMatrixWorld()
      tmp.set(car.x, car.y + 1.15, car.z).project(cam)
      live.carScreen.x = THREE.MathUtils.clamp((tmp.x + 1) * 0.5, 0.25, 0.65)
      live.carScreen.y = THREE.MathUtils.clamp((1 - tmp.y) * 0.5, 0.35, 0.65)
    }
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
