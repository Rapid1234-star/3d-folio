import type { Quality } from './store'

export interface DeviceHints {
  coarse: boolean; width: number; memory?: number; cores: number
  renderer: string; reduced: boolean
}

export function deviceHints(gl: WebGLRenderingContext | WebGL2RenderingContext): DeviceHints {
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  return {
    coarse: matchMedia('(pointer: coarse)').matches,
    width: Math.min(innerWidth, innerHeight),
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    cores: navigator.hardwareConcurrency || 4,
    renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : '',
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
}

export const software = (renderer: string) => /swiftshader|llvmpipe|software|basic render|softpipe/i.test(renderer)
export function initialTier(h: DeviceHints): Quality {
  if (software(h.renderer) || h.cores <= 2 || (h.memory ?? 8) <= 2 || h.width < 500) return 'low'
  if (!h.coarse && !h.reduced && h.cores >= 8 && (h.memory ?? 4) >= 8 &&
      /geforce|radeon rx|apple m\d/i.test(h.renderer)) return 'high'
  return 'medium'
}

const lower = (tier: Quality): Quality => tier === 'high' ? 'medium' : 'low'
export function calibratedTier(h: DeviceHints, samples: number[]) {
  const tier = initialTier(h)
  const sorted = samples.slice().sort((a, b) => a - b)
  return sorted.length < 5 || sorted[Math.floor(sorted.length * .75)] > 23 ? lower(tier) : tier
}

// Evaluate whole seconds, not isolated slow frames. After a downgrade wait
// another 30s before trying the heavier tier again.
export function qualityMonitor() {
  let good = 0, bad = 0, upgradeDelay = 0
  return (tier: Quality, fps: number, ceiling: Quality): Quality => {
    upgradeDelay = Math.max(0, upgradeDelay - 1)
    good = fps >= 57 && !upgradeDelay ? good + 1 : 0
    bad = fps < 42 ? bad + 1 : 0
    if (bad >= 3) {
      bad = 0
      upgradeDelay = 30
      return lower(tier)
    }
    if (good >= 12) {
      good = 0
      if (tier === 'low' && ceiling !== 'low') return 'medium'
      if (tier === 'medium' && ceiling === 'high') return 'high'
    }
    return tier
  }
}
