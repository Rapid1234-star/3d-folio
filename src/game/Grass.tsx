import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { car } from './carPhysics'
import { roadClearance } from './roads'
import { LAKE, terrainHeight } from './terrainData'

function bladeGeometry() {
  const positions: number[] = []
  const colors: number[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3
    const c = Math.cos(a)
    const s = Math.sin(a)
    positions.push(-0.22 * c, 0, -0.22 * s, 0.22 * c, 0, 0.22 * s, 0.05 * s, 1, -0.05 * c)
    colors.push(0.15, 0.38, 0.14, 0.2, 0.46, 0.16, 0.78, 0.9, 0.38)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

const blade = bladeGeometry()
const STAMPS = 28

function hash(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function scatter(count: number) {
  const spots: { x: number; z: number; h: number; shade: number }[] = []
  for (let n = 0; spots.length < count && n < count * 6; n++) {
    const x = (hash(n) - 0.5) * 500
    const z = (hash(n + 19) - 0.5) * 560
    if (roadClearance(x, z) < 1.2 || terrainHeight(x, z) < LAKE.y + 0.35) continue
    const clump = Math.sin(x * 0.07) * Math.cos(z * 0.05)
    const h = clump > 0.35 ? 1.2 : clump > -0.05 ? 0.58 : 0.26
    spots.push({ x, z, h, shade: hash(n + 3) })
  }
  return spots
}

export function Grass() {
  const quality = useStore((s) => s.quality)
  const count = quality === 'high' ? 22000 : quality === 'medium' ? 14000 : 3500
  const spots = useMemo(() => scatter(count), [count])
  const mesh = useRef<THREE.InstancedMesh>(null)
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
      object.rotation.y = spot.shade * 6.2
      object.scale.set(0.75 + spot.shade * 0.4, spot.h, 1)
      object.updateMatrix()
      mesh.current!.setMatrixAt(i, object.matrix)
      color.set(spot.h > 1 ? '#d7f08a' : '#b6e06a').lerp(new THREE.Color('#f3e7a2'), spot.shade * 0.35)
      mesh.current!.setColorAt(i, color)
    })
    mesh.current!.instanceMatrix.needsUpdate = true
    if (mesh.current!.instanceColor) mesh.current!.instanceColor.needsUpdate = true
    mesh.current!.computeBoundingSphere()
  }, [spots])
  useFrame((_, dt) => {
    const step = Math.min(0.05, dt)
    trail.time.value += step
    for (const stamp of trail.stamps.value) stamp.z = Math.max(0, stamp.z - step * 0.12)
    trail.wait -= step
    if (trail.wait <= 0 && car.grounded && Math.abs(car.speed) > 2 && roadClearance(car.x, car.z) > 0.3 && quality !== 'low') {
      trail.wait = 0.08
      const stamp = trail.stamps.value[trail.cursor]
      trail.cursor = (trail.cursor + 1) % STAMPS
      stamp.set(car.x, car.z, 1)
    }
  })
  return <instancedMesh ref={mesh} args={[blade, undefined, spots.length]} frustumCulled={false}>
    <meshStandardMaterial vertexColors roughness={1} side={THREE.DoubleSide}
      onBeforeCompile={(shader) => {
        shader.uniforms.windTime = trail.time
        shader.uniforms.stamps = trail.stamps
        shader.vertexShader = `uniform float windTime; uniform vec3 stamps[${STAMPS}];\n` + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec3 root = instanceMatrix[3].xyz;
          float bend = 0.0;
          for (int i = 0; i < ${STAMPS}; i++) {
            bend = max(bend, stamps[i].z * (1.0 - smoothstep(0.4, 3.4, distance(root.xz, stamps[i].xy))));
          }
          float wave = sin(windTime * 1.4 + root.x * 0.18 + root.z * 0.13);
          transformed.y *= mix(1.0, 0.2, bend);
          transformed.x += wave * position.y * 0.16 * (1.0 - bend);
        `)
      }} />
  </instancedMesh>
}
