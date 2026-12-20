import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { currentUi, useStore } from '../store'
import { car } from './carPhysics'
import { roadClearance } from './roads'
import { LAKE, terrainHeight } from './terrainData'
import { revealUniforms } from './reveal'

/** Crisp 3-blade crossed tapered tuft (6 tris per tuft, rich vertical gradient). */
function bladeGeometry() {
  const positions: number[] = []
  const colors: number[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3
    const c = Math.cos(a), s = Math.sin(a)
    const lean = 0.09
    // Slightly tilted tapered blade (2 tris)
    positions.push(
      -0.18 * c, 0, -0.18 * s,
       0.18 * c, 0,  0.18 * s,
       0.07 * c + lean * s, 0.56, 0.07 * s - lean * c,
      -0.18 * c, 0, -0.18 * s,
       0.07 * c + lean * s, 0.56, 0.07 * s - lean * c,
       lean * 2.1 * s, 1.0, -lean * 2.1 * c,
    )
    colors.push(
      0.14, 0.40, 0.16,  0.16, 0.44, 0.18,  0.46, 0.72, 0.24,
      0.14, 0.40, 0.16,  0.46, 0.72, 0.24,  0.84, 0.94, 0.42,
    )
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

const blade = bladeGeometry()
const MAP_SIZE = 128
const MAP_SPAN = 128 // 1 m per texel, wrapped cleanly around car
const GRID = 3 // 3×3 = 9 frustum-culled chunks (<= 12 grass draw-call budget)
const WORLD_W = 480
const WORLD_D = 520

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

interface Spot { x: number; y: number; z: number; h: number; shade: number }

function scatterChunks(count: number): Spot[][] {
  const buckets: Spot[][] = Array.from({ length: GRID * GRID }, () => [])
  let placed = 0
  for (let n = 0; placed < count && n < count * 5; n++) {
    const x = (hash(n) - 0.5) * WORLD_W
    const z = (hash(n + 19) - 0.5) * WORLD_D
    const clr = roadClearance(x, z)
    if (clr < 1.1) continue
    const y = terrainHeight(x, z)
    if (y < LAKE.y + 0.35) continue
    const clump = Math.sin(x * 0.065) * Math.cos(z * 0.055) + 0.3 * Math.sin(x * 0.14 - z * 0.11)
    if (clump < -0.35 && clr > 8) continue
    const h = clump > 0.32 ? 1.15 : clump > -0.05 ? 0.64 : 0.34
    const gx = Math.min(GRID - 1, Math.max(0, Math.floor(((x + WORLD_W * 0.5) / WORLD_W) * GRID)))
    const gz = Math.min(GRID - 1, Math.max(0, Math.floor(((z + WORLD_D * 0.5) / WORLD_D) * GRID)))
    buckets[gz * GRID + gx].push({ x, y, z, h, shade: hash(n + 3) })
    placed++
  }
  return buckets.filter((b) => b.length > 0)
}

const dummy = new THREE.Object3D()
const tint = new THREE.Color()
const straw = new THREE.Color('#f0e898')
const lush = new THREE.Color('#9ed868')
const bright = new THREE.Color('#d8f08c')

function GrassChunk({ spots, material }: { spots: Spot[]; material: THREE.MeshStandardMaterial }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const bounds = new THREE.Box3()
    const pt = new THREE.Vector3()
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i]
      const scaleXZ = 0.8 + spot.shade * 0.45
      dummy.position.set(spot.x, spot.y, spot.z)
      dummy.rotation.set(0, spot.shade * 6.28318, 0)
      dummy.scale.set(scaleXZ, spot.h, scaleXZ)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
      tint.copy(spot.h > 0.95 ? bright : lush).lerp(straw, spot.shade * 0.32)
      m.setColorAt(i, tint)
      bounds.expandByPoint(pt.set(spot.x, spot.y, spot.z))
      bounds.expandByPoint(pt.set(spot.x, spot.y + spot.h, spot.z))
    }
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere())
    m.boundingSphere.radius += 1.5
  }, [spots])

  return <instancedMesh ref={mesh} args={[blade, material, spots.length]} frustumCulled />
}

export function Grass() {
  const quality = useStore((s) => s.quality)
  // Triangle budgets: high 192k (<=350k), medium 108k (<=150k), low 30k (<=40k).
  const count = quality === 'high' ? 32000 : quality === 'medium' ? 18000 : 5000
  const chunks = useMemo(() => scatterChunks(count), [count])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])

  const flatten = useMemo(() => {
    const data = new Uint8Array(MAP_SIZE * MAP_SIZE)
    const tex = new THREE.DataTexture(data, MAP_SIZE, MAP_SIZE, THREE.RedFormat, THREE.UnsignedByteType)
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.needsUpdate = true
    return { data, tex, fadeAcc: 0, dirty: false }
  }, [])
  useEffect(() => () => flatten.tex.dispose(), [flatten])

  const uniforms = useMemo(() => ({
    windTime: { value: 0 },
    uFlatten: { value: flatten.tex },
    uTrailCenter: { value: new THREE.Vector2(car.x, car.z) },
    uUseTrail: { value: quality === 'low' ? 0 : 1 },
  }), [flatten.tex]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    uniforms.uUseTrail.value = quality === 'low' ? 0 : 1
  }, [quality, uniforms])

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      side: THREE.DoubleSide,
    })
    m.customProgramCacheKey = () => 'valley-grass-v3'
    m.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = uniforms.windTime
      shader.uniforms.uFlatten = uniforms.uFlatten
      shader.uniforms.uTrailCenter = uniforms.uTrailCenter
      shader.uniforms.uUseTrail = uniforms.uUseTrail
      shader.vertexShader = `uniform float windTime; uniform sampler2D uFlatten; uniform vec2 uTrailCenter; uniform float uUseTrail;\n`
        + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec3 root = instanceMatrix[3].xyz;
          float bend = 0.0;
          if (uUseTrail > 0.5) {
            vec2 delta = abs(root.xz - uTrailCenter);
            float inside = step(max(delta.x, delta.y), 52.0);
            bend = texture2D(uFlatten, root.xz / ${MAP_SPAN.toFixed(1)}).r * inside;
          }
          float wave = sin(windTime * 1.45 + root.x * 0.18 + root.z * 0.13) * 0.7 + 0.3 * sin(windTime * 2.6 + root.x * 0.09);
          transformed.y *= mix(1.0, 0.16, bend);
          transformed.x += wave * position.y * 0.18 * (1.0 - bend * 0.85);
          transformed.z += bend * position.y * 0.36;
        `)
    }
    return m
  }, [uniforms])
  useEffect(() => () => material.dispose(), [material])

  useFrame((_, dt) => {
    const st = useStore.getState()
    if (st.mode !== 'hub' || currentUi(st).simFrozen) return
    const step = Math.min(0.05, dt)
    if (!reduced.matches) uniforms.windTime.value += step
    if (quality === 'low') return

    uniforms.uTrailCenter.value.set(car.x, car.z)
    // Gentle ~7.5 s exponential recovery fade (zero allocations)
    flatten.fadeAcc += step
    if (flatten.fadeAcc >= 0.06 && flatten.dirty) {
      const dec = Math.max(1, Math.round(flatten.fadeAcc * 34))
      flatten.fadeAcc = 0
      const d = flatten.data
      let any = false
      for (let i = 0; i < d.length; i++) {
        if (d[i] > 0) {
          const nv = d[i] - dec
          d[i] = nv > 0 ? nv : 0
          if (nv > 0) any = true
        }
      }
      flatten.dirty = any
      flatten.tex.needsUpdate = true
    }

    if (car.grounded && Math.abs(car.speed) > 1.5) {
      const radius = car.boosting || car.drifting ? 3 : 2
      const cx = Math.floor(car.x)
      const cz = Math.floor(car.z)
      const d = flatten.data
      for (let dz = -radius; dz <= radius; dz++) {
        const iz = ((cz + dz) % MAP_SIZE + MAP_SIZE) % MAP_SIZE
        const row = iz * MAP_SIZE
        for (let dx = -radius; dx <= radius; dx++) {
          const dist = Math.hypot(dx, dz)
          if (dist > radius + 0.3) continue
          const ix = ((cx + dx) % MAP_SIZE + MAP_SIZE) % MAP_SIZE
          const val = Math.min(255, Math.round((1 - dist / (radius + 0.8)) * 255))
          if (val > d[row + ix]) {
            d[row + ix] = val
            flatten.dirty = true
          }
        }
      }
      if (flatten.dirty) flatten.tex.needsUpdate = true
    }
  })

  const grassGroupRef = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!grassGroupRef.current) return
    grassGroupRef.current.visible = revealUniforms.uRevealActive.value < 0.5 || revealUniforms.uRevealRadius.value > 13.5
  })
  return <group ref={grassGroupRef}>
    {chunks.map((spots, idx) => <GrassChunk key={idx} spots={spots} material={material} />)}
  </group>
}
