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
      const ahead = 8.4
      const side = -4.2 + sway
      tmp.set(car.x + fx * ahead + rx * side, car.y + 3.45, car.z + fz * ahead + rz * side)
      // Shift look target toward viewer-right negative space so Jeep + cherry tree fill left two-thirds.
      look.set(car.x + rx * 1.65, car.y + 1.05, car.z + rz * 1.65)
      if (!introSnapped.current) {
        introSnapped.current = true
        pos.current.copy(tmp)
        lookAt.current.copy(look)
      } else {
        pos.current.lerp(tmp, 1 - Math.exp(-3 * dt))
        lookAt.current.lerp(look, 1 - Math.exp(-4 * dt))
      }
      targetFov = 44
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
    if (kick) camera.position.y += .035 * kick * Math.sin(clock.elapsedTime * 42)
    if (car.landKick > 0.05 && st.started && !reduced.matches) {
      camera.position.y += (Math.random() - 0.5) * car.landKick * 0.5
    }
    camera.lookAt(lookAt.current)
    cam.fov += (targetFov - cam.fov) * (1 - Math.exp(-4 * dt))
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
