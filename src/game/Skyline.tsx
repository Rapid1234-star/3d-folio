import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { G } from './materials'
import { bank, CHECKPOINTS, CIRCUIT_N, circuitPts, GAP, ptAt, roadPoint, TRACK_W } from './circuitData'

type Shape = 'box' | 'cyl8' | 'ico' | 'ico1' | 'sphere' | 'light'
type Piece = { matrix: THREE.Matrix4; color: THREE.Color }
const cream = '#fff2d4', coral = '#fc7864', ink = '#443958', gold = '#ffc04d', teal = '#31ada4'

/** Assemble props in the local frame of each track section, then instance by shape. */
function buildSkyline() {
  const batches = new Map<Shape, Piece[]>()
  const frame = new THREE.Object3D(), item = new THREE.Object3D()
  function add(shape: Shape, color: string, x: number, y: number, z: number,
    w: number, h: number, d: number, roll = 0, yaw = 0) {
    item.position.set(x, y, z)
    item.rotation.set(0, yaw, roll)
    item.scale.set(w, h, d)
    item.updateMatrix()
    if (!batches.has(shape)) batches.set(shape, [])
    batches.get(shape)!.push({
      matrix: new THREE.Matrix4().multiplyMatrices(frame.matrix, item.matrix),
      color: new THREE.Color(color).multiplyScalar(shape === 'light' ? 1.7 : 1),
    })
  }

  const gates = [0, ...CHECKPOINTS]
  const edge = TRACK_W / 2
  for (let i = 0; i < CIRCUIT_N; i++) {
    if (GAP.has(i)) continue
    frame.position.copy(roadPoint(i, 0))
    frame.rotation.set(0, ptAt(i).h, Math.atan(bank[i]), 'YXZ')
    frame.updateMatrix()
    const gate = gates.indexOf(i)
    if (gate >= 0) {
      const color = [coral, teal, '#ea86b0', '#9983d6'][gate]
      add('box', ink, 0, 8.1, 0, 38, 1.6, 1.5)
      add('box', color, 0, 9, 0, 39, 0.38, 1.9)
      add('box', gold, 0, 7.28, 0, 34, 0.15, 1.7)
      for (let j = -16; j < 16; j++) {
        if (!gate) {
          for (let r = 0; r < 2; r++) {
            if ((j + r) % 2) add('box', cream, j + 0.5, 7.74 + r * 0.71, 0, 1, 0.71, 1.54)
          }
        } else if (j % 2) add('box', color, j, 8.05, 0, 0.85, 1.32, 1.56, j < 0 ? -0.42 : 0.42)
      }
      for (const s of [-1, 1]) {
        const x = s * (edge + 0.6)
        add('cyl8', cream, x, 4.6, 0, 0.67, 10.5, 0.67)
        add('cyl8', color, x, 1.2, 0, 1, 3.8, 1)
        add('cyl8', ink, x, 3.2, 0, 0.86, 0.45, 0.86)
        add('box', color, x - s * 1.6, 6.1, 0, 0.7, 4.7, 1, s * 0.8)
        add('light', gold, x, 10, 0, 0.77, 0.84, 0.77)
      }
    }
    for (const s of [-1, 1]) {
      const x = s * edge
      add('box', ink, x, 0.4, 0, 0.76, 1.96, 0.55)
      if (i % 2 === 0) add('light', cream, x, 1.41, 0, 0.23, 0.13, 0.23)
      if (gate >= 0 || i % 6 !== 0) continue
      add('cyl8', ink, x, 2.52, 0, 0.13, 4.5, 0.13)
      add('cyl8', coral, x, 3.92, 0, 0.35, 0.24, 0.35)
      add('light', '#ffdc84', x, 4.56, 0, 0.47, 0.68, 0.47)
      add('cyl8', ink, x, 5.19, 0, 0.49, 0.16, 0.49)
      add('sphere', gold, x, 5.38, 0, 0.16, 0.2, 0.16)
      if (s * bank[i] > 0.07) {
        add('box', ink, x, 2.6, 0, 3.2, 1.94, 0.27)
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          add('box', gold, x + a * 0.67, 2.6 + b * 0.36, 0, 1.07, 0.36, 0.34, s * b * 0.76)
        }
      }
    }
  }

  // Stagger the gardens beyond the rails. Reject the inside of tight bends.
  for (let i = 5; i < CIRCUIT_N; i += 13) {
    const center = roadPoint(i, (i % 2 ? -1 : 1) * (53 + i % 35))
    if (circuitPts.some(p => Math.hypot(p.x - center.x, p.z - center.z) < 42)) continue
    frame.position.copy(center)
    frame.position.y += i % 22 - 15
    frame.rotation.set(0, i, 0)
    frame.updateMatrix()
    const r = 10 + i % 9
    add('ico1', '#a76964', 0, -r * 0.59, 0, r, r * 0.92, r * 0.9)
    add('ico1', '#e29973', 0, -r * 0.3, 0, r * 1.04, r * 0.46, r)
    add('ico1', '#90c886', 0, 0, 0, r, r * 0.26, r)
    for (let j = 0; j < 8; j++) {
      const x = Math.sin(j * 2.4) * r * 0.65, z = Math.cos(j * 2.4) * r * 0.65
      add('ico', '#b97871', x, -r * 0.45, z, 3, 5 + j % 4, 3.4, x * -0.05)
      add('ico1', j % 2 ? '#4b9e87' : '#bbdc83', x, 2, z, 2.7, 2.3, 2.5)
      if (j % 3) continue
      const h = 5 + j
      add('cyl8', '#855249', x, h / 2 + 1, z, 0.62, h, 0.62, 0.13)
      add('cyl8', '#855249', x + 1, h - 0.4, z, 0.36, 4, 0.36, -0.76)
      const bloom = (i + j) % 3 === 0
      add('ico1', bloom ? '#ff9b94' : '#3a9c82', x - 1, h + 1.6, z, 4.2, 3.65, 4)
      add('ico1', bloom ? '#ffbfaa' : '#7bc579', x + 2.2, h + 1, z, 3.3, 2.8, 3.3)
      add('ico1', bloom ? '#ffdad1' : '#accf78', x, h + 3.7, z + 1, 3.1, 2.6, 3.3)
    }
    if (i % 3 === 0) continue
    // Striped festival balloons with a gold collar, rigging and lit basket.
    const y = 26 + i % 17
    const color = [coral, teal, '#c387cc', gold][i % 4]
    for (let j = 0; j < 12; j++) {
      const a = j * Math.PI / 6
      add('sphere', j % 2 ? color : cream, Math.sin(a) * 4.3, y, Math.cos(a) * 4.3, 1.93, 8.4, 2.9, 0, a)
    }
    add('sphere', color, 0, y, 0, 5.4, 8.55, 5.4)
    add('cyl8', gold, 0, y - 7.7, 0, 3.6, 0.85, 3.6)
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      add('cyl8', ink, x * 1.45, y - 10, z * 1.4, 0.09, 5, 0.09, -x * 0.16)
    }
    add('light', gold, 0, y - 11, 0, 0.61, 1, 0.61)
    add('box', '#a66546', 0, y - 13, 0, 3.3, 2.4, 3.3)
    add('box', gold, 0, y - 12, 0, 3.65, 0.4, 3.65)
  }
  return Array.from(batches)
}

function Batch({ shape, pieces }: { shape: Shape; pieces: Piece[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const lit = shape === 'light'
  useLayoutEffect(() => {
    const mesh = ref.current!
    pieces.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [pieces])
  return <instancedMesh ref={ref} args={[lit ? G.ico1 : G[shape], undefined, pieces.length]} castShadow={!lit} receiveShadow={!lit}>
    {lit ? <meshBasicMaterial toneMapped={false} /> : <meshStandardMaterial roughness={0.83} flatShading />}
  </instancedMesh>
}

export function Skyline() {
  const batches = useMemo(buildSkyline, [])
  return <>{batches.map(([shape, pieces]) => <Batch key={shape} shape={shape} pieces={pieces} />)}</>
}
