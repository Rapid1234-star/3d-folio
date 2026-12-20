import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { ALL_ISLANDS } from './config'
import { addCollider, removeCollider } from './surfaces'
import { LAKE, terrainHeight } from './terrainData'
import { G } from './materials'
import { project, ROADS } from './roads'
import { revealUniforms } from './reveal'

type Clearance = (x: number, z: number) => number
type Instance = { matrix: THREE.Matrix4; color: THREE.Color }
const species = [
  ['#327d67', '#56ae74', '#95ce70'],
  ['#708a49', '#b7c958', '#fada68'],
  ['#b35557', '#f28569', '#ffb987'],
  ['#337674', '#4b9f91', '#86c9a1'],
]

function scatter(roadEdge: Clearance) {
  // Stable placements across presets: quality changes thin the small details only.
  let seed = 447
  function rnd() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const trunks: Instance[] = [], leaves: Instance[] = [], stones: Instance[] = []
  const petals: Instance[] = []
  const obstacles: { x: number; z: number; r: number }[] = []
  const obj = new THREE.Object3D()
  function add(batch: Instance[], color: string, x: number, y: number, z: number,
    w: number, h: number, d: number, yaw = rnd() * 6.28, lean = 0) {
    obj.position.set(x, y, z)
    obj.rotation.set(0, yaw, lean, 'YXZ')
    obj.scale.set(w, h, d)
    obj.updateMatrix()
    batch.push({ matrix: obj.matrix.clone(), color: new THREE.Color(color).multiplyScalar(.86 + .24 * rnd()) })
  }
  function tree(x: number, y: number, z: number, size: number) {
    const type = Math.floor(rnd() * species.length)
    const palette = species[type], narrow = type === 3
    const s = size * (narrow ? 1.24 : 1)
    add(trunks, '#82503f', x, y + 2.1 * s, z, .55 * s, 6 * s, .55 * s)
    for (let i = 0; i < 3; i++) {
      const a = i * 2.095 + rnd() * .7, dx = Math.cos(a) * s, dz = -Math.sin(a) * s
      const spread = narrow ? .75 : 1.55
      const h = 4.2 + i * .74 + rnd() * .6
      add(trunks, '#986246', x + dx * spread / 2, y + (h - 1.26) * s, z + dz * spread / 2,
        .21 * s, 2.75 * s, .21 * s, a, -Math.atan(spread / 2.45))
      const radius = (narrow ? 1.21 : 2.18) * s
      add(leaves, palette[i === 0 ? 0 : 1], x + dx * spread, y + h * s, z + dz * spread,
        radius, s * (narrow ? 3.2 : 1.85), radius * .92, a, -.22)
    }
    const r = (narrow ? 1.54 : 2.48) * s
    add(leaves, palette[2], x, y + 6.86 * s, z, r, s * (narrow ? 3.68 : 2.16), r * .87, rnd() * 6, .14)
    obstacles.push({ x, z, r: .55 * s })
  }
  // Frame the entrances with small orchards; reserve clear sightlines down each road.
  for (const town of ALL_ISLANDS) {
    for (let i = 0; i < 21; i++) {
      const angle = (i + rnd() * .35) * Math.PI * 2 / 21
      const radius = town.r + 1 + rnd() * 6
      const x = town.x + Math.cos(angle) * radius, z = town.z + Math.sin(angle) * radius
      const y = terrainHeight(x, z)
      if (roadEdge(x, z) < 4 || y < LAKE.y + 1 || (town.id === 'projects' && x < town.x && z < town.z) || (town.id === 'skills' && x > town.x && Math.abs(z - town.z) < 18)) continue
      tree(x, y, z, .79 + rnd() * .46)
      for (let j = 0; j < 3; j++) {
        const s = .6 + rnd() * .76
        add(leaves, species[0][j], x + 2 * Math.cos(j * 2), y + .39, z + 2 * Math.sin(j * 2), s, s * .73, s)
      }
    }
  }
  const runways = ROADS.filter((r) => r.kind === 'runway')
  const nearRunway = (x: number, z: number, margin: number) =>
    runways.some((r) => project(r, x, z).lateral < r.half + margin)
  for (let i = 0; i < 2100; i++) {
    const x = (rnd() - .5) * 698, z = (rnd() - .5) * 698
    const y = terrainHeight(x, z)
    if (y < LAKE.y || y > 44 || roadEdge(x, z) < 5 || nearRunway(x, z, 11) ||
      ALL_ISLANDS.some(t => Math.hypot(x - t.x, z - t.z) < t.r + 3)) continue
    const grove = Math.sin(x * .073) * Math.cos(z * .071) + .38 * Math.sin(z * .19 - x * .09)
    if (grove > .13 && y > LAKE.y + .7 && !obstacles.some(o => (o.x-x)**2 + (o.z-z)**2 < 64)) {
      tree(x, y, z, .8 + rnd() * .88)
    } else if (rnd() < .57) {
      const stone = rnd() < .42 || y > 19
      // Keep hillside boulders dramatic yet proportionate; register colliders on large rocks.
      const s = (.45 + rnd() * 1.1) * (y > 19 ? 1.65 : 1)
      for (let j = 0; j < 3; j++) {
        const r = s * (1 - j * .25)
        add(stone ? stones : leaves, stone ? ['#947b78','#c19e8d','#eed0a9'][j] : species[0][j],
          x + j * .77 * s, y + .3 * r, z + rnd() * s, r * 1.34, r * (.65 + rnd() * .5), r, rnd() * 6, rnd() * .5)
      }
      if (stone && s > 1.1) obstacles.push({ x: x + s * 0.4, z, r: s * 0.95 })
    }
  }
  // Flowers only (Grass.tsx owns all grass blades).
  for (let i = 0; i < 1400; i++) {
    const x = (rnd() - .5) * 530
    const z = (rnd() - .5) * 610
    if (roadEdge(x, z) < 2 || ALL_ISLANDS.some(t => Math.hypot(x - t.x, z - t.z) < t.r - 5)) continue
    const color = ['#fff5db','#ffd452','#ff9270','#ddadff'][i % 4]
    for (let j = 0; j < 3; j++) {
      const px = x + rnd() * 3, pz = z + rnd() * 3, y = terrainHeight(px, pz)
      if (y < LAKE.y + .2) continue
      add(petals, color, px, y + .35 + rnd() * .25, pz, .21, .145, .21)
    }
  }
  return { trunks, leaves, stones, petals, obstacles }
}

const tuft = new THREE.BufferGeometry()
tuft.setAttribute('position', new THREE.Float32BufferAttribute([
  -.4,0,0, -.12,0,.08, -.72,.82,0, -.13,0,0, .11,0,.02, 0,1,0,
  .15,0,0, .38,0,0, .62,.66,.12, 0,0,-.3, .05,0,.22, .12,.72,.6,
], 3))
tuft.computeVertexNormals()
const bark = new THREE.CylinderGeometry(.64, 1.15, 1, 7)

function Batch({ items, geometry, wind = 0, fraction = 1, shadow = false }: {
  items: Instance[]; geometry: THREE.BufferGeometry; wind?: number; fraction?: number; shadow?: boolean
}) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const time = useMemo(() => ({ value: 0 }), [])
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])
  useFrame(({ clock }) => { time.value = reduced.matches ? 0 : clock.elapsedTime })
  useLayoutEffect(() => {
    const m = mesh.current!
    items.forEach(({ matrix, color }, i) => { m.setMatrixAt(i, matrix); m.setColorAt(i, color) })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [items, geometry, fraction])
  return <instancedMesh ref={mesh} args={[geometry, undefined, items.length]} count={Math.floor(items.length * fraction)} userData={{receiveOnly: !shadow}} castShadow={shadow} receiveShadow>
    <meshStandardMaterial roughness={1} flatShading side={geometry === tuft ? THREE.DoubleSide : THREE.FrontSide}
      customProgramCacheKey={() => `meadow-${wind}`}
      onBeforeCompile={shader => {
        if (!wind) return
        shader.uniforms.windTime = time
        shader.vertexShader = `uniform float windTime;\n` + shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec3 root = instanceMatrix[3].xyz;
          float wave = sin(windTime*1.65+root.x*.21+root.z*.12);
          transformed += inverse(mat3(instanceMatrix))*vec3(${wind}*wave*clamp(position.y+.45,0.,1.),0.,0.);
        `)
      }} />
  </instancedMesh>
}

export function Meadow({ roadEdge }: { roadEdge: Clearance }) {
  const m = useMemo(() => scatter(roadEdge), [roadEdge])
  const quality = useStore(s => s.quality)
  const gRef = useRef<THREE.Group>(null)
  const fraction = quality === 'low' ? .28 : quality === 'medium' ? .65 : 1
  useEffect(() => {
    const trees = m.obstacles.map(o => addCollider(o.x, o.z, o.r))
    return () => trees.forEach(removeCollider)
  }, [m])
  useFrame(() => {
    if (!gRef.current) return
    gRef.current.visible = revealUniforms.uRevealActive.value < 0.5 || revealUniforms.uRevealRadius.value > 15.0
  })
  return <group ref={gRef}>
    <Batch items={m.trunks} geometry={bark} shadow={quality !== 'low'} />
    <Batch items={m.leaves} geometry={quality === 'high' ? G.ico1 : G.ico} wind={.14} shadow={quality !== 'low'} />
    <Batch items={m.stones} geometry={G.ico} fraction={1} shadow={quality !== 'low'} />
    <Batch items={m.petals} geometry={G.ico} wind={.17} fraction={fraction} />
  </group>
}
