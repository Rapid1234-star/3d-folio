import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CELLS, EDGE, LAKE, meadowHeight, smooth, terrainHeight } from './terrainData'
import { Meadow } from './TerrainFoliage'
import { Grass } from './Grass'
import { deckSpans, placeBeside, project, ROADS } from './roads'
import { toon } from './materials'

function roadEdge(x: number, z: number) {
  return Math.min(...ROADS.map((road) => project(road, x, z).lateral - road.half), 20)
}

function valley() {
  const g = new THREE.PlaneGeometry(EDGE * 2, EDGE * 2, CELLS, CELLS).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3), roads = new Float32Array(p.count)
    const col = new THREE.Color(), grass = new THREE.Color('#2f7a45'), lime = new THREE.Color('#8fb24e')
    const shade = new THREE.Color('#1d5a36')
  const sand = new THREE.Color('#f5d596'), rock = new THREE.Color('#b6857c'), snow = new THREE.Color('#ffe7cf')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = terrainHeight(x, z)
    p.setY(i, y)
    const patch = Math.sin(.12 * x + .047 * z) * Math.cos(.081 * z) + .55 * Math.sin(.26 * z + .19 * x)
    col.copy(grass).lerp(lime, .28 + .22 * patch).lerp(shade, patch < 0 ? .45 : .08)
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
    <Decks />
    <Meadow roadEdge={roadEdge} />
    <Grass />
    <Gardens />
  </>
}

const GARDENS = ROADS.filter((road) => road.id !== 'spoke-secret').map((road, i) => {
  const side = (road.half + 5) * (i % 2 ? 1 : -1)
  return { ...placeBeside(road.id, 0.55, side), hue: i % 2 ? '#e36b8a' : '#f0c14a' }
})

function Gardens() {
  return <>
    {GARDENS.map((bed) => <group key={bed.x} position={[bed.x, bed.y, bed.z]}>
      <mesh position={[0, 0.12, 0]} receiveShadow>
        <cylinderGeometry args={[2.2, 2.4, 0.24, 10]} />
        <meshStandardMaterial color="#6b4a32" roughness={1} />
      </mesh>
      {[-0.7, 0.2, 0.8].map((dx) => <mesh key={dx} position={[dx, 0.55, dx * 0.4]}>
        <sphereGeometry args={[0.28, 8, 6]} />
        <meshStandardMaterial color={bed.hue} roughness={0.6} />
      </mesh>)}
    </group>)}
  </>
}

function Decks() {
  return <>
    {deckSpans().map((deck) => {
      const dx = deck.bx - deck.ax, dz = deck.bz - deck.az
      const length = Math.max(1, Math.hypot(dx, dz))
      return <group key={deck.id} position={[(deck.ax + deck.bx) / 2, (deck.ay + deck.by) / 2, (deck.az + deck.bz) / 2]} rotation={[0, Math.atan2(dx, dz), 0]}>
        <mesh position={[0, 0.15, 0]} receiveShadow>
          <boxGeometry args={[deck.half * 2, 0.35, length]} />
          <meshStandardMaterial color="#c9a27a" roughness={0.85} />
        </mesh>
        {[-1, 1].map((side) => <mesh key={side} position={[side * (deck.half + 0.15), 0.7, 0]} material={toon('#8d5b45')} castShadow>
          <boxGeometry args={[0.25, 0.9, length]} />
        </mesh>)}
      </group>
    })}
  </>
}

void meadowHeight
