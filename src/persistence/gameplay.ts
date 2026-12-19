import { CAR_RADIUS, GRAVITY, LAPS } from '../game/config'

// Bump for changes to handling, roads, boundaries or lap rules.
export const GAMEPLAY_REV = 4

export function fingerprint(value: unknown): string {
  const text = JSON.stringify(value)
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

// circuitData imports the store, and carPhysics keeps its tuning private.
// persistence.test.ts verifies these snapshots against the actual inputs.
export const gameplay = {
  track: 'b14abed9', width: 34,
  max: 34, boostMax: 52, acceleration: 30, boostAcceleration: 62,
  stackMax: 58, padSeconds: 1.15, turbo: 'held',
  laps: LAPS, radius: CAR_RADIUS, gravity: GRAVITY,
  roadRev: 2, boundaryRev: 2,
}
export const GAMEPLAY_FINGERPRINT = fingerprint(gameplay)
