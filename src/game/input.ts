/** Unified keyboard / touch / gamepad input. Read `readInput()` once per frame. */

const keys = new Set<string>()

export const touchInput = { steer: 0, gas: false, brake: false, jump: false, turbo: false, active: false }

export interface Controls {
  throttle: number
  steer: number
  jump: boolean
  turbo: boolean
}

export const controls: Controls = { throttle: 0, steer: 0, jump: false, turbo: false }
export const pressed = { reset: false, jump: false }
/** Frozen during the expanding start reveal so Enter/Space/drive keys never leak into physics. */
export const inputGate = { frozen: false }
let padReset = false

let installed = false
export function installInput() {
  if (installed) return
  installed = true
  const typing = (t: EventTarget | null) => t instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(t.tagName)
  addEventListener('keydown', (e) => {
    if (typing(e.target)) return
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault()
    keys.add(e.code)
    if (!e.repeat && e.code === 'KeyR') pressed.reset = true
    if (!e.repeat && e.code === 'Space') pressed.jump = true
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  addEventListener('blur', () => {
    keys.clear()
    pressed.jump = pressed.reset = false
  })
}

const dead = (v: number) => (Math.abs(v) < 0.15 ? 0 : v)

export function readInput(): Controls {
  if (inputGate.frozen) {
    pressed.jump = false
    pressed.reset = false
    controls.throttle = 0
    controls.steer = 0
    controls.jump = false
    controls.turbo = false
    return controls
  }
  let throttle = 0
  let steer = 0
  if (keys.has('KeyW') || keys.has('ArrowUp')) throttle += 1
  if (keys.has('KeyS') || keys.has('ArrowDown')) throttle -= 1
  if (keys.has('KeyA') || keys.has('ArrowLeft')) steer -= 1
  if (keys.has('KeyD') || keys.has('ArrowRight')) steer += 1
  let jump = pressed.jump || keys.has('Space')
  pressed.jump = false
  let turbo = keys.has('ShiftLeft') || keys.has('ShiftRight')

  if (touchInput.active) {
    steer += touchInput.steer
    if (touchInput.gas) throttle += 1
    if (touchInput.brake) throttle -= 1
    jump = jump || touchInput.jump
    turbo = turbo || touchInput.turbo
  }

  const pads = navigator.getGamepads ? navigator.getGamepads() : []
  let reset = false
  for (const p of pads) {
    if (!p) continue
    steer += dead(p.axes[0] ?? 0)
    const rt = p.buttons[7]?.value ?? 0
    const lt = p.buttons[6]?.value ?? 0
    throttle += rt - lt
    if (p.buttons[0]?.pressed) throttle += 1
    if (p.buttons[1]?.pressed) throttle -= 1
    jump ||= !!p.buttons[2]?.pressed
    turbo ||= !!p.buttons[3]?.pressed || !!p.buttons[5]?.pressed
    reset = !!p.buttons[8]?.pressed
    break
  }

  controls.throttle = Math.max(-1, Math.min(1, throttle))
  controls.steer = Math.max(-1, Math.min(1, steer))
  if (reset && !padReset) pressed.reset = true
  padReset = reset
  controls.jump = jump
  controls.turbo = turbo
  return controls
}
