import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { car } from './carPhysics'
import { useStore } from '../store'
import { ISLANDS } from './config'

/** Scripted camera moves (beacon celebration, secret island reveal). */
export const cine = { active: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), k: 1.6 }

const snap = { v: false }
/** Jump the camera straight behind the car (after teleports). */
export function snapCamera() { snap.v = true }

const tmp = new THREE.Vector3()
const look = new THREE.Vector3()

export function CameraRig() {
  const { camera } = useThree()
  const ang = useRef(car.h)
  const pos = useRef(new THREE.Vector3(0, 12, 50))
  const lookAt = useRef(new THREE.Vector3())
  const intro = useRef(0)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const st = useStore.getState()
    const cam = camera as THREE.PerspectiveCamera
    let targetFov = 62

    if (!st.started) {
      // slow orbit around the hub behind the start screen
      intro.current += dt * 0.12
      const hub = ISLANDS.hub
      tmp.set(hub.x + Math.sin(intro.current) * 62, 20, hub.z + Math.cos(intro.current) * 62)
      look.set(hub.x, 8, hub.z)
      pos.current.lerp(tmp, 1 - Math.exp(-2 * dt))
      lookAt.current.lerp(look, 1 - Math.exp(-3 * dt))
    } else if (cine.active) {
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
      const dist = 10 + portrait * 6 + Math.min(sp, 52) * 0.085 + (car.boosting ? 1.8 : 0)
      const hgt = 4.6 + portrait * 3 + (car.grounded ? 0 : car.vy * 0.02)
      tmp.set(car.x - Math.sin(ang.current) * dist, car.y + hgt, car.z - Math.cos(ang.current) * dist)
      pos.current.lerp(tmp, 1 - Math.exp(-7 * dt))
      look.set(car.x + Math.sin(ang.current) * 6, car.y + 1.6, car.z + Math.cos(ang.current) * 6)
      lookAt.current.lerp(look, 1 - Math.exp(-10 * dt))
      if (snap.v) {
        snap.v = false
        ang.current = car.h
        tmp.set(car.x - Math.sin(car.h) * dist, car.y + hgt, car.z - Math.cos(car.h) * dist)
        pos.current.copy(tmp)
        lookAt.current.copy(look)
      }
      targetFov = 62 + portrait * 15 + Math.min(sp / 52, 1) * 10 + (car.boosting ? 6 : 0)
    }

    camera.position.copy(pos.current)
    if (car.landKick > 0.05 && st.started) {
      camera.position.y += (Math.random() - 0.5) * car.landKick * 0.5
    }
    camera.lookAt(lookAt.current)
    cam.fov += (targetFov - cam.fov) * (1 - Math.exp(-4 * dt))
    cam.updateProjectionMatrix()
  })
  return null
}
