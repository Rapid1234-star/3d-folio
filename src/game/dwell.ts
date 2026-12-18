import type { Pad } from './worldData'

export function createDwell() {
  return { id: null as string | null, charge: 0, latched: false }
}

/** One active pad: the pad discs and their release margins never overlap. */
export function stepDwell(state: ReturnType<typeof createDwell>, pads: readonly Pad[],
  car: { x: number; y: number; z: number; grounded: boolean }, dt: number,
  frozen: boolean, kiosk: string | null) {
  if (frozen) return
  let current: Pad | undefined
  for (const pad of pads) {
    const distance = Math.hypot(car.x - pad.x, car.z - pad.z)
    if (pad.id === kiosk) {
      if (distance > pad.r + 6) {
        Object.assign(state, createDwell())
        return 'close'
      }
      return
    }
    if (state.id === pad.id && state.latched && distance > pad.r + 4) {
      Object.assign(state, createDwell())
    }
    if (distance <= pad.r && car.grounded && Math.abs(car.y - pad.y) < 2.5) current = pad
  }
  if (state.latched) return
  if (!current) {
    state.charge = Math.max(0, state.charge - dt / .6)
    if (state.charge < 1e-9) state.charge = 0
    if (!state.charge) state.id = null
    return
  }
  if (state.id !== current.id) {
    state.id = current.id
    state.charge = 0
  }
  state.charge += dt / 2
  if (state.charge >= 1 - 1e-9) {
    state.charge = 1
    state.latched = true
    return current
  }
}
