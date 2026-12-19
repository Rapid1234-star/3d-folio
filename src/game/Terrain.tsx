import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CELLS, EDGE, LAKE, smooth, terrainHeight } from './terrainData'
import { Meadow } from './TerrainFoliage'
import { Grass } from './Grass'
import { onLake, placeBeside, plazaEdge, roadClearance, roadPaintEdge, ROADS } from './roads'
import { live } from '../store'

/** Crisp 1024×1024 signed-distance-field texture for smooth curves, plazas, spurs and runways (~0.78m/texel). */
function buildRoadSdfTexture() {
  const size = 1024
  const data = new Uint8Array(size * size * 4)
  const span = EDGE * 2
  const toWorld = (i: number) => (i / (size - 1)) * span - EDGE
  for (let j = 0; j < size; j++) {
    const z = toWorld(j)
    for (let i = 0; i < size; i++) {
      const x = toWorld(i)
      const rEdge = roadPaintEdge(x, z)
      const pEdge = plazaEdge(x, z)
      // Map [-12, +12] m into [0, 255]
      const enc = (v: number) => Math.max(0, Math.min(255, Math.round((v / 24 + 0.5) * 255)))
      const idx = (j * size + i) * 4
      data[idx] = enc(rEdge)
      data[idx + 1] = enc(pEdge)
      data[idx + 2] = 0
      data[idx + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.needsUpdate = true
  return tex
}

function valley() {
  const g = new THREE.PlaneGeometry(EDGE * 2, EDGE * 2, CELLS, CELLS).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3)
  const col = new THREE.Color()
  const grass = new THREE.Color('#56ad70')
  const lime = new THREE.Color('#bbd66e')
  const shade = new THREE.Color('#2c7a48')
  const sand = new THREE.Color('#f5d596')
  const rock = new THREE.Color('#b6857c')
  const snow = new THREE.Color('#ffe7cf')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = terrainHeight(x, z)
    p.setY(i, y)
    const patch = Math.sin(0.12 * x + 0.047 * z) * Math.cos(0.081 * z) + 0.55 * Math.sin(0.26 * z + 0.19 * x)
    col.copy(grass).lerp(lime, 0.34 + 0.22 * patch).lerp(shade, patch < 0 ? 0.24 : 0.04)
    if (Math.abs(x - LAKE.x) < 85 && Math.abs(z - LAKE.z) < 75)
      col.lerp(sand, 1 - smooth(0.2, 1.6, y - LAKE.y))
    col.lerp(rock, smooth(19, 39, y + patch * 3)).lerp(snow, smooth(56, 69, y + patch * 4))
    col.toArray(colors, 3 * i)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const tiles: THREE.BufferGeometry[] = []
  const span = CELLS / 5
  const point = new THREE.Vector3()
  for (let row = 0; row < CELLS; row += span) {
    for (let colIdx = 0; colIdx < CELLS; colIdx += span) {
      const tile = new THREE.BufferGeometry()
      for (const [name, attr] of Object.entries(g.attributes)) tile.setAttribute(name, attr)
      const indices = new Uint32Array(span * span * 6)
      const bounds = new THREE.Box3()
      for (let j = 0; j <= span; j++) {
        const offset = ((row + j) * CELLS + colIdx) * 6
        if (j < span) indices.set(g.index!.array.subarray(offset, offset + span * 6), j * span * 6)
        for (let i = 0; i <= span; i++) {
          bounds.expandByPoint(point.fromBufferAttribute(p, (row + j) * (CELLS + 1) + colIdx + i))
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

function Lagoon() {
  const clock = useMemo(() => ({ value: 0 }), [])
  const x = 187.5, z = 210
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
    <meshStandardMaterial roughness={0.26} onBeforeCompile={water} />
  </mesh>
}

export const VALLEY_GARDENS = ROADS.filter((road) => (road.kind === 'spoke' || road.kind === 'ring') && road.id !== 'spoke-secret')
  .map((road, i) => {
    const side = (road.half + 6.5) * (i % 2 ? 1 : -1)
    const p = placeBeside(road.id, i % 2 ? 0.35 : 0.65, side)
    if (roadClearance(p.x, p.z) < 2.8 || onLake(p.x, p.z)) return null
    return { x: p.x, z: p.z, y: terrainHeight(p.x, p.z), hue: i % 3 === 0 ? '#e36b8a' : i % 3 === 1 ? '#f0c14a' : '#a88cf0' }
  })
  .filter((g): g is { x: number; z: number; y: number; hue: string } => g !== null)

function Gardens() {
  return <>
    {VALLEY_GARDENS.map((bed, i) => (
      <group key={i} position={[bed.x, bed.y, bed.z]}>
        <mesh position={[0, 0.14, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[2.1, 2.35, 0.36, 10]} />
          <meshStandardMaterial color="#875a3c" roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.31, 0]} receiveShadow>
          <cylinderGeometry args={[1.85, 1.85, 0.08, 10]} />
          <meshStandardMaterial color="#4e3829" roughness={1} />
        </mesh>
        {[[-0.65, -0.35], [0.55, -0.45], [0.1, 0.65], [-0.4, 0.55], [0.8, 0.25]].map(([dx, dz], k) => (
          <group key={k} position={[dx, 0.42, dz]}>
            <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.16, 0.22, 0.18, 6]} /><meshStandardMaterial color="#3c8a4b" roughness={1} /></mesh>
            <mesh position={[0, 0.22, 0]}><icosahedronGeometry args={[0.2, 0]} /><meshStandardMaterial color={bed.hue} roughness={0.65} flatShading /></mesh>
          </group>
        ))}
      </group>
    ))}
  </>
}

export function Terrain() {
  const tiles = useMemo(valley, [])
  const sdfTex = useMemo(buildRoadSdfTexture, [])
  const wetUniform = useMemo(() => ({ value: 0 }), [])
  const timeUniform = useMemo(() => ({ value: 0 }), [])
  useEffect(() => () => sdfTex.dispose(), [sdfTex])
  useFrame(({ clock }) => {
    wetUniform.value = live.weather
    timeUniform.value = clock.elapsedTime
  })

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0 })
    m.customProgramCacheKey = () => 'valley-sdf-road-v1'
    m.onBeforeCompile = (shader: Shader) => {
      shader.uniforms.uSdf = { value: sdfTex }
      shader.uniforms.uEdge = { value: EDGE }
      shader.uniforms.uWet = wetUniform
      shader.uniforms.uTime = timeUniform
      shader.vertexShader = `varying vec2 vWorldXZ;\n` + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWorldXZ = position.xz;',
      )
      shader.fragmentShader = `uniform sampler2D uSdf; uniform float uEdge; uniform float uWet; uniform float uTime; varying vec2 vWorldXZ;\n`
        + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec2 sUv = clamp((vWorldXZ + uEdge) / (2.0 * uEdge), 0.0, 1.0);
          vec2 sdf = (texture2D(uSdf, sUv).rg - 0.5) * 24.0;
          float dRoad = sdf.x;
          float dPlaza = sdf.y;
          vec2 q = vWorldXZ;
          float grain = sin(q.x * 2.9 + q.y * 0.8) * sin(q.y * 2.3 - q.x * 0.7);
          float soft = dRoad + 0.14 * grain;

          // Warm cobblestone/terracotta road and sandy sunlit plaza paving.
          vec3 clay = mix(vec3(0.76, 0.49, 0.30), vec3(0.95, 0.76, 0.52), smoothstep(-0.8, 0.35, soft));
          clay *= 0.96 + 0.035 * grain + 0.03 * sin(q.x * 0.41 + q.y * 0.52);
          // Subtle warm curb line right near road edge.
          clay *= 1.0 - 0.11 * (1.0 - smoothstep(0.08, 0.55, abs(soft + 1.15)));

          // Subtle flagstone tile pattern inside plazas.
          float tileX = abs(fract(q.x * 0.25) - 0.5);
          float tileZ = abs(fract(q.y * 0.25) - 0.5);
          float grout = 1.0 - 0.08 * (smoothstep(0.42, 0.48, tileX) + smoothstep(0.42, 0.48, tileZ));
          vec3 stone = mix(vec3(0.94, 0.79, 0.58), vec3(0.84, 0.66, 0.46), smoothstep(-10.0, 0.0, dPlaza)) * grout;
          float plazaMask = 1.0 - smoothstep(-0.4, 0.5, dPlaza);
          vec3 paved = mix(clay, stone, plazaMask * 0.85);

          float roadMask = 1.0 - smoothstep(-0.32, 0.42, soft);
          // Wet-road darkening & puddles during rain.
          float puddle = smoothstep(0.35, 0.75, sin(q.x * 0.18 + q.y * 0.13) * cos(q.y * 0.22 - q.x * 0.11)) * uWet;
          paved *= mix(1.0, 0.62, uWet * (0.65 + 0.35 * puddle));
          paved = mix(paved, vec3(0.50, 0.60, 0.72), puddle * 0.22);
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.78, uWet), paved, roadMask);
        `).replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          vec2 rUv = clamp((vWorldXZ + uEdge) / (2.0 * uEdge), 0.0, 1.0);
          float rRoad = (texture2D(uSdf, rUv).r - 0.5) * 24.0;
          float onRoadWet = (1.0 - smoothstep(-0.3, 0.4, rRoad)) * uWet;
          roughnessFactor = mix(roughnessFactor, 0.22, onRoadWet * 0.85);
        `)
    }
    return m
  }, [sdfTex, wetUniform, timeUniform])

  return <>
    {tiles.map((g) => <mesh key={g.uuid} geometry={g} material={material} userData={{ receiveOnly: true }} receiveShadow />)}
    <Lagoon />
    <Meadow roadEdge={roadPaintEdge} />
    <Grass />
    <Gardens />
  </>
}
