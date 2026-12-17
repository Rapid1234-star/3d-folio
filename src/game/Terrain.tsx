import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ALL_ISLANDS, ISLANDS } from './config'
import { BRIDGES, OUT } from './worldData'
import { CELLS, EDGE, LAKE, smooth, terrainHeight } from './terrainData'
import { Meadow } from './TerrainFoliage'

// Extend the map segments into the plazas. Signed distances let intersections
// share the same surface, without overlapping ribbons or z-fighting on hills.
const routes = BRIDGES.map(({ b, from, to }) => {
  const ax = from.x + (b.ax - from.x) * .57
  const az = from.id === 'hub' && (to.id === 'experience' || to.id === 'education')
    ? b.az : from.z + (b.az - from.z) * .57
  const dx = to.x + (b.bx - to.x) * .47 - ax
  const dz = to.z + (b.bz - to.z) * .47 - az
  return { ax, az, dx, dz, inv: 1 / (dx * dx + dz * dz), half: b.w / 2 }
})
const sk = ISLANDS.skills
routes.push({ ax: sk.x, az: sk.z, dx: OUT.x * 88, dz: OUT.z * 88, inv: 1 / (88 * 88), half: 5 })

function roadEdge(x: number, z: number) {
  let dist = 20
  for (const town of ALL_ISLANDS) {
    const dx = town.x - x, dz = town.z - z
    const d = Math.sqrt(dx * dx + dz * dz)
    dist = Math.min(dist, d - (town.id === 'hub' ? 24 : 15))
  }
  for (const r of routes) {
    const u = x - r.ax, v = z - r.az
    const t = Math.min(1, Math.max(0, (u * r.dx + v * r.dz) * r.inv))
    const dx = u - r.dx * t, dz = v - r.dz * t
    dist = Math.min(dist, Math.sqrt(dx * dx + dz * dz) - r.half)
  }
  return dist
}

function valley() {
  const g = new THREE.PlaneGeometry(EDGE * 2, EDGE * 2, CELLS, CELLS).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3), roads = new Float32Array(p.count)
  const col = new THREE.Color(), grass = new THREE.Color('#68b882'), lime = new THREE.Color('#c4d979')
  const sand = new THREE.Color('#f5d596'), rock = new THREE.Color('#b6857c'), snow = new THREE.Color('#ffe7cf')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = terrainHeight(x, z)
    p.setY(i, y)
    const patch = Math.sin(.12 * x + .047 * z) * Math.cos(.081 * z) + .55 * Math.sin(.26 * z + .19 * x)
    col.copy(grass).lerp(lime, .48 + .27 * patch)
    if (Math.abs(x - LAKE.x) < 85 && Math.abs(z - LAKE.z) < 75)
      col.lerp(sand, 1 - smooth(.2, 1.6, y - LAKE.y))
    col.lerp(rock, smooth(19, 39, y + patch * 3)).lerp(snow, smooth(56, 69, y + patch * 4))
    col.toArray(colors, 3 * i)
    roads[i] = roadEdge(x, z)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.setAttribute('road', new THREE.BufferAttribute(roads, 1))
  g.computeVertexNormals()
  // Split only the indices: cull terrain behind the camera while retaining
  // identical edge heights and normals across tile boundaries.
  const tiles: THREE.BufferGeometry[] = []
  const span = CELLS / 5
  const point = new THREE.Vector3()
  for (let row = 0; row < CELLS; row += span) {
    for (let col = 0; col < CELLS; col += span) {
      const tile = new THREE.BufferGeometry()
      for (const [name, attr] of Object.entries(g.attributes)) tile.setAttribute(name, attr)
      const indices = new Uint32Array(span * span * 6)
      const bounds = new THREE.Box3()
      for (let j = 0; j <= span; j++) {
        const offset = ((row + j) * CELLS + col) * 6
        if (j < span) indices.set(g.index!.array.subarray(offset, offset + span * 6), j * span * 6)
        for (let i = 0; i <= span; i++) {
          bounds.expandByPoint(point.fromBufferAttribute(p, (row+j)*(CELLS+1)+col+i))
        }
      }
      tile.setIndex(new THREE.BufferAttribute(indices, 1))
      tile.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere())
      tiles.push(tile)
    }
  }
  return tiles
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]
function paths(shader: Shader) {
  shader.vertexShader = `attribute float road; varying vec3 vPath;\n` + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nvPath=vec3(position.xz,road);')
  shader.fragmentShader = `varying vec3 vPath;\n` + shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec2 q = vPath.xy;
    float fleck = sin(q.x*3.7+q.y)*sin(q.y*2.4-q.x*.6);
    float d = vPath.z + .23*fleck + .2*sin(q.x*1.2+q.y);
    vec3 clay = mix(vec3(.73,.39,.21),vec3(.95,.67,.39),smoothstep(-1.,.6,d));
    clay *= .97+.04*fleck+.04*sin(q.x*.47+q.y*.6);
    clay *= 1.-.12*(1.-smoothstep(.1,.6,abs(d+2.)));
    diffuseColor.rgb = mix(clay,diffuseColor.rgb,smoothstep(-.18,.92,d));
  `)
}

function Lagoon() {
  const clock = useMemo(() => ({ value: 0 }), [])
  const x = 187.5, z = 210 // aligned to the 2.5-unit terrain grid
  useFrame(({ clock: t }) => { clock.value = t.elapsedTime })
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(170, 150, 68, 60).rotateX(-Math.PI / 2)
    const p = g.attributes.position, depth = new Float32Array(p.count)
    for (let i = 0; i < p.count; i++)
      depth[i] = LAKE.y - terrainHeight(x + p.getX(i), z + p.getZ(i))
    g.setAttribute('basinDepth', new THREE.BufferAttribute(depth, 1))
    return g
  }, [])
  const water = useMemo(() => (shader: Shader) => {
    shader.uniforms.tide = clock
    shader.vertexShader = `attribute float basinDepth; varying vec3 vLake;\n` + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvLake=vec3(position.xz,basinDepth);')
    shader.fragmentShader = `uniform float tide; varying vec3 vLake;\n` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = vLake.xy;
      float ripple = sin(p.y*2.8+tide*1.7+sin(.68*p.x+tide))*cos(p.x*.44+tide*.65);
      float depth = vLake.z + .05*ripple;
      float foam = 1.-smoothstep(.09,.21,depth+.07*sin(tide*2.+p.x*.36+p.y*.45));
      foam += .72*(1.-smoothstep(.01,.055,abs(depth-.43-.07*cos(tide+p.y))));
      vec3 sea = mix(vec3(.18,.8,.65),vec3(.028,.34,.49),smoothstep(0.,4.4,depth));
      diffuseColor.rgb = mix(sea+.035*ripple,vec3(.93,1.,.9),clamp(foam+smoothstep(.87,.99,ripple),0.,1.));
    `)
  }, [clock])
  return <mesh geometry={geometry} position={[x, LAKE.y, z]} receiveShadow>
    <meshStandardMaterial roughness={.29} onBeforeCompile={water} />
  </mesh>
}

export function Terrain() {
  const tiles = useMemo(valley, [])
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({vertexColors:true, roughness:1})
    m.onBeforeCompile = paths
    return m
  }, [])
  return <>
    {tiles.map(g => <mesh key={g.uuid} geometry={g} material={material} userData={{receiveOnly:true}} receiveShadow />)}
    <Lagoon />
    <Meadow roadEdge={roadEdge} />
  </>
}
