import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { currentUi, useStore } from '../store'
import { car } from './carPhysics'
import { roadClearance } from './roads'
import { LAKE, terrainHeight } from './terrainData'

/** Curved 2-segment tapered grass tuft (3 blades crossed at 120° = lush silhouette). */
function bladeGeometry() {
  const positions: number[] = []
  const colors: number[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3
    const c = Math.cos(a), s = Math.sin(a)
    const lean = 0.08
    // Lower quad (2 tris)
    positions.push(
      -0.18 * c, 0, -0.18 * s,
       0.18 * c, 0,  0.18 * s,
       0.10 * c + lean * s, 0.52, 0.10 * s - lean * c,
      -0.18 * c, 0, -0.18 * s,
       0.10 * c + lean * s, 0.52, 0.10 * s - lean * c,
      -0.10 * c + lean * s, 0.52, -0.10 * s - lean * c,
    )
    colors.push(
      0.14, 0.40, 0.16,  0.16, 0.44, 0.18,  0.46, 0.72, 0.24,
      0.14, 0.40, 0.16,  0.46, 0.72, 0.24,  0.44, 0.70, 0.23,
    )
    // Upper tapered tip (1 tri)
    positions.push(
      -0.10 * c + lean * s, 0.52, -0.10 * s - lean * c,
       0.10 * c + lean * s, 0.52,  0.10 * s - lean * c,
       lean * 2.2 * s, 1.0, -lean * 2.2 * c,
    )
    colors.push(
      0.44, 0.70, 0.23,  0.46, 0.72, 0.24,  0.84, 0.94, 0.42,
    )
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

const blade = bladeGeometry()
const STAMPS = 64

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function scatter(count: number) {
  const spots: { x: number; z: number; h: number; shade: number }[] = []
  for (let n = 0; spots.length < count && n < count * 5; n++) {
    const x = (hash(n) - 0.5) * 480
    const z = (hash(n + 19) - 0.5) * 520
    const clr = roadClearance(x, z)
    if (clr < 1.1 || terrainHeight(x, z) < LAKE.y + 0.35) continue
    // Clump naturally near meadows, verges, and hills.
    const clump = Math.sin(x * 0.065) * Math.cos(z * 0.055) + 0.3 * Math.sin(x * 0.14 - z * 0.11)
    if (clump < -0.35 && clr > 8) continue
    const h = clump > 0.32 ? 1.12 : clump > -0.05 ? 0.62 : 0.32
    spots.push({ x, z, h, shade: hash(n + 3) })
  }
  return spots
}

export function Grass() {
  const quality = useStore((s) => s.quality)
  const count = quality === 'high' ? 38000 : quality === 'medium' ? 22000 : 5500
  const spots = useMemo(() => scatter(count), [count])
  const mesh = useRef<THREE.InstancedMesh>(null)
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])
  const trail = useMemo(() => ({
    time: { value: 0 },
    stamps: { value: Array.from({ length: STAMPS }, () => new THREE.Vector3()) },
    cursor: 0,
    wait: 0,
  }), [])

  useLayoutEffect(() => {
    const object = new THREE.Object3D()
    const color = new THREE.Color()
    spots.forEach((spot, i) => {
      object.position.set(spot.x, terrainHeight(spot.x, spot.z), spot.z)
      object.rotation.y = spot.shade * 6.28
      object.scale.set(0.8 + spot.shade * 0.45, spot.h, 0.8 + spot.shade * 0.45)
      object.updateMatrix()
      mesh.current!.setMatrixAt(i, object.matrix)
      color.set(spot.h > 0.95 ? '#d8f08c' : '#9ed868').lerp(new THREE.Color('#f0e898'), spot.shade * 0.32)
      mesh.current!.setColorAt(i, color)
    })
    mesh.current!.instanceMatrix.needsUpdate = true
    if (mesh.current!.instanceColor) mesh.current!.instanceColor.needsUpdate = true
    mesh.current!.computeBoundingSphere()
  }, [spots])

  useFrame((_, dt) => {
    const st = useStore.getState()
    if (st.mode !== 'hub' || currentUi(st).simFrozen) return
    const step = Math.min(0.05, dt)
    if (!reduced.matches) trail.time.value += step
    for (let i = 0; i < STAMPS; i++) trail.stamps.value[i].z = Math.max(0, trail.stamps.value[i].z - step * 0.13)
    trail.wait -= step
    if (trail.wait <= 0 && car.grounded && Math.abs(car.speed) > 2 && roadClearance(car.x, car.z) > 0.25 && quality !== 'low') {
      trail.wait = 0.08
      const stamp = trail.stamps.value[trail.cursor]
      trail.cursor = (trail.cursor + 1) % STAMPS
      stamp.set(car.x, car.z, 1)
    }
  })

  return (
    <instancedMesh ref={mesh} args={[blade, undefined, spots.length]} frustumCulled={false}>
      <meshStandardMaterial
        vertexColors
        roughness={0.95}
        side={THREE.DoubleSide}
        customProgramCacheKey={() => 'valley-grass-v2'}
        onBeforeCompile={(shader) => {
          shader.uniforms.windTime = trail.time
          shader.uniforms.stamps = trail.stamps
          shader.vertexShader = `uniform float windTime; uniform vec3 stamps[${STAMPS}];\n` + shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            vec3 root = instanceMatrix[3].xyz;
            float bend = 0.0;
            for (int i = 0; i < ${STAMPS}; i++) {
              bend = max(bend, stamps[i].z * (1.0 - smoothstep(0.5, 3.6, distance(root.xz, stamps[i].xy))));
            }
            float wave = sin(windTime * 1.45 + root.x * 0.18 + root.z * 0.13) * 0.7 + 0.3 * sin(windTime * 2.6 + root.x * 0.09);
            transformed.y *= mix(1.0, 0.18, bend);
            transformed.x += wave * position.y * 0.18 * (1.0 - bend * 0.85);
            transformed.z += bend * position.y * 0.32;
          `)
        }}
      />
    </instancedMesh>
  )
}
