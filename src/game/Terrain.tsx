import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CELLS, EDGE, LAKE, smooth, terrainHeight } from './terrainData'
import { Meadow } from './TerrainFoliage'
import { Grass } from './Grass'
import { onLake, placeBeside, roadClearance, roadPaintEdge, ROADS } from './roads'
import { ALL_ISLANDS } from './config'
import { currentUi, live, useStore } from '../store'

/** Fast zero-allocation 1024×1024 road/plaza SDF texture with per-road AABB culling (~0.78m/texel). */
function buildRoadSdfTexture() {
  const size = 1024
  const data = new Uint8Array(size * size * 4)
  const span = EDGE * 2
  const invSpan = span / (size - 1)
  const pad = 16

  // Flatten road segments + bounding boxes once (zero allocations in pixel loop).
  interface FlatSeg { ax: number; az: number; dx: number; dz: number; invLen2: number; half: number; minX: number; maxX: number; minZ: number; maxZ: number }
  const segs: FlatSeg[] = []
  for (const road of ROADS) {
    const count = road.segLen.length
    const rPad = road.half + pad
    for (let s = 0; s < count; s++) {
      const a = road.points[s]
      const b = road.points[(s + 1) % road.points.length]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const len2 = dx * dx + dz * dz || 1
      segs.push({
        ax: a.x, az: a.z, dx, dz, invLen2: 1 / len2, half: road.half,
        minX: Math.min(a.x, b.x) - rPad, maxX: Math.max(a.x, b.x) + rPad,
        minZ: Math.min(a.z, b.z) - rPad, maxZ: Math.max(a.z, b.z) + rPad,
      })
    }
  }
  // Visual paving radius widened slightly on hub (31.5m, zero collider changes) so the start circle sits fully on Dawn Plaza.
  const plazas = ALL_ISLANDS.map((t) => ({ x: t.x, z: t.z, r: t.id === 'hub' ? 31.5 : 15 }))
  const segCount = segs.length
  const plazaCount = plazas.length

  for (let j = 0; j < size; j++) {
    const z = j * invSpan - EDGE
    for (let i = 0; i < size; i++) {
      const x = i * invSpan - EDGE
      let pEdge = 40
      for (let p = 0; p < plazaCount; p++) {
        const pl = plazas[p]
        const dx = x - pl.x
        const dz = z - pl.z
        if (Math.abs(dx) > pl.r + 24 || Math.abs(dz) > pl.r + 24) continue
        const d = Math.hypot(dx, dz) - pl.r
        if (d < pEdge) pEdge = d
      }
      let rEdge = pEdge
      for (let s = 0; s < segCount; s++) {
        const seg = segs[s]
        if (x < seg.minX || x > seg.maxX || z < seg.minZ || z > seg.maxZ) continue
        let u = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) * seg.invLen2
        if (u < 0) u = 0
        else if (u > 1) u = 1
        const cx = seg.ax + seg.dx * u
        const cz = seg.az + seg.dz * u
        const d = Math.hypot(x - cx, z - cz) - seg.half
        if (d < rEdge) rEdge = d
      }
      if (rEdge > 20) rEdge = 20
      const idx = (j * size + i) * 4
      // Map [-12, +12] m into [0, 255]
      const rv = ((rEdge / 24 + 0.5) * 255 + 0.5) | 0
      const pv = ((pEdge / 24 + 0.5) * 255 + 0.5) | 0
      data[idx] = rv < 0 ? 0 : rv > 255 ? 255 : rv
      data[idx + 1] = pv < 0 ? 0 : pv > 255 ? 255 : pv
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
  useFrame((_, dt) => {
    if (!currentUi().simFrozen) clock.value += Math.min(dt, 0.05)
  })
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

const gardenRimGeo = new THREE.CylinderGeometry(2.1, 2.35, 0.36, 10)
const gardenSoilGeo = new THREE.CylinderGeometry(1.85, 1.85, 0.08, 10)
const gardenStemGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.18, 6)
const gardenBloomGeo = new THREE.IcosahedronGeometry(0.2, 0)
const FLOWER_OFFSETS = [[-0.65, -0.35], [0.55, -0.45], [0.1, 0.65], [-0.4, 0.55], [0.8, 0.25]]

function Gardens() {
  const rimRef = useRef<THREE.InstancedMesh>(null)
  const soilRef = useRef<THREE.InstancedMesh>(null)
  const stemRef = useRef<THREE.InstancedMesh>(null)
  const bloomRef = useRef<THREE.InstancedMesh>(null)
  const count = VALLEY_GARDENS.length
  const flowerCount = count * FLOWER_OFFSETS.length

  useEffect(() => {
    if (!count) return
    const obj = new THREE.Object3D()
    const col = new THREE.Color()
    VALLEY_GARDENS.forEach((bed, i) => {
      obj.position.set(bed.x, bed.y + 0.14, bed.z)
      obj.rotation.set(0, 0, 0)
      obj.scale.set(1, 1, 1)
      obj.updateMatrix()
      rimRef.current?.setMatrixAt(i, obj.matrix)
      obj.position.set(bed.x, bed.y + 0.31, bed.z)
      obj.updateMatrix()
      soilRef.current?.setMatrixAt(i, obj.matrix)
      col.set(bed.hue)
      FLOWER_OFFSETS.forEach(([dx, dz], k) => {
        const fi = i * FLOWER_OFFSETS.length + k
        obj.position.set(bed.x + dx, bed.y + 0.47, bed.z + dz)
        obj.updateMatrix()
        stemRef.current?.setMatrixAt(fi, obj.matrix)
        obj.position.set(bed.x + dx, bed.y + 0.64, bed.z + dz)
        obj.updateMatrix()
        bloomRef.current?.setMatrixAt(fi, obj.matrix)
        bloomRef.current?.setColorAt(fi, col)
      })
    })
    if (rimRef.current) rimRef.current.instanceMatrix.needsUpdate = true
    if (soilRef.current) soilRef.current.instanceMatrix.needsUpdate = true
    if (stemRef.current) stemRef.current.instanceMatrix.needsUpdate = true
    if (bloomRef.current) {
      bloomRef.current.instanceMatrix.needsUpdate = true
      if (bloomRef.current.instanceColor) bloomRef.current.instanceColor.needsUpdate = true
    }
  }, [count])

  if (!count) return null
  return <>
    <instancedMesh ref={rimRef} args={[gardenRimGeo, undefined, count]} receiveShadow castShadow>
      <meshStandardMaterial color="#875a3c" roughness={0.95} />
    </instancedMesh>
    <instancedMesh ref={soilRef} args={[gardenSoilGeo, undefined, count]} receiveShadow>
      <meshStandardMaterial color="#4e3829" roughness={1} />
    </instancedMesh>
    <instancedMesh ref={stemRef} args={[gardenStemGeo, undefined, flowerCount]}>
      <meshStandardMaterial color="#3c8a4b" roughness={1} />
    </instancedMesh>
    <instancedMesh ref={bloomRef} args={[gardenBloomGeo, undefined, flowerCount]}>
      <meshStandardMaterial roughness={0.65} flatShading />
    </instancedMesh>
  </>
}

export function Terrain() {
  const tiles = useMemo(valley, [])
  const sdfTex = useMemo(buildRoadSdfTexture, [])
  const wetUniform = useMemo(() => ({ value: 0 }), [])
  const timeUniform = useMemo(() => ({ value: 0 }), [])
  const nightUniform = useMemo(() => ({ value: 1 }), [])
  const accentUniform = useMemo(() => ({ value: new THREE.Color('#26d4d6') }), [])
  useEffect(() => () => sdfTex.dispose(), [sdfTex])
  useFrame(({ clock }) => {
    const st = useStore.getState()
    const inCircuit = st.mode === 'circuit'
    const effHour = inCircuit
      ? (live.activeCircuitCondition === 'midnight' ? 22.25 : live.activeCircuitCondition === 'sunset' ? 18.35 : 14.5)
      : live.hour
    const night = 1 - smooth(5, 7, effHour) + smooth(19, 21, effHour)
    wetUniform.value = inCircuit ? 0 : live.weather
    timeUniform.value = clock.elapsedTime
    nightUniform.value = night
    accentUniform.value.set(st.custom.accent)
  })

  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 })
    m.customProgramCacheKey = () => 'valley-sdf-road-v3'
    m.onBeforeCompile = (shader: Shader) => {
      shader.uniforms.uSdf = { value: sdfTex }
      shader.uniforms.uEdge = { value: EDGE }
      shader.uniforms.uWet = wetUniform
      shader.uniforms.uTime = timeUniform
      shader.uniforms.uNight = nightUniform
      shader.uniforms.uAccent = accentUniform
      shader.vertexShader = `varying vec2 vWorldXZ;\n` + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWorldXZ = position.xz;',
      )
      shader.fragmentShader = `uniform sampler2D uSdf; uniform float uEdge; uniform float uWet; uniform float uTime; uniform float uNight; uniform vec3 uAccent; varying vec2 vWorldXZ;\n`
        + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec2 sUv = clamp((vWorldXZ + uEdge) / (2.0 * uEdge), 0.0, 1.0);
          vec2 sdf = (texture2D(uSdf, sUv).rg - 0.5) * 24.0;
          float dRoad = sdf.x;
          float dPlaza = sdf.y;
          vec2 q = vWorldXZ;
          float n1 = sin(q.x * 0.37 + q.y * 0.19) * cos(q.y * 0.31 - q.x * 0.23);
          float n2 = sin(q.x * 1.13 - q.y * 0.87 + n1 * 1.4);
          float soft = dRoad + 0.08 * n2;

          // Unified permanent road palette: sleek slate-plum by night, sunlit slate-sandstone by day.
          vec3 roadDay = mix(vec3(0.42, 0.38, 0.48), vec3(0.60, 0.53, 0.63), smoothstep(-0.9, 0.4, soft));
          vec3 roadNight = mix(vec3(0.085, 0.058, 0.125), vec3(0.135, 0.095, 0.195), smoothstep(-0.9, 0.4, soft));
          vec3 roadCol = mix(roadDay, roadNight, uNight);
          roadCol *= 0.96 + 0.03 * n1 + 0.015 * n2;
          // Crisp warm brass/peach curb line right along every road edge.
          float curbBand = 1.0 - smoothstep(0.08, 0.48, abs(soft + 0.55));
          vec3 curbCol = mix(vec3(0.84, 0.64, 0.46), vec3(0.46, 0.30, 0.36), uNight);
          roadCol = mix(roadCol, curbCol, curbBand * 0.65);

          // Beveled architectural flagstones across Dawn Plaza & every district plaza.
          float tileSize = 1.85;
          vec2 tf = fract(q / tileSize);
          vec2 tid = floor(q / tileSize);
          float tEdge = min(min(tf.x, 1.0 - tf.x), min(tf.y, 1.0 - tf.y));
          float bevel = smoothstep(0.0, 0.075, tEdge);
          float grout = 1.0 - smoothstep(0.015, 0.045, tEdge);
          float tv = fract(sin(dot(tid, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 plazaDay = mix(vec3(0.60, 0.54, 0.65), vec3(0.76, 0.68, 0.72), tv * 0.55 + 0.45 * bevel);
          plazaDay = mix(plazaDay, vec3(0.36, 0.31, 0.42), grout * 0.62);
          vec3 plazaNight = mix(vec3(0.068, 0.046, 0.105), vec3(0.112, 0.078, 0.165), tv * 0.65 + 0.35 * bevel);
          plazaNight = mix(plazaNight, vec3(0.025, 0.015, 0.042), grout * 0.85);
          vec3 stone = mix(plazaDay, plazaNight, uNight);

          // Soft plaza border bevel right around plaza perimeter.
          float pRim = 1.0 - smoothstep(0.05, 0.55, abs(dPlaza + 0.35));
          stone = mix(stone, curbCol, pRim * 0.52);

          // Permanent Dawn Plaza compass markings & starting chevrons anchored around (4.8, 18.8) — ZERO fake overlay!
          float plazaMask = 1.0 - smoothstep(-0.4, 0.5, dPlaza);
          float hubMask = (1.0 - smoothstep(30.2, 31.4, length(q))) * plazaMask;
          if (hubMask > 0.001) {
            vec2 cd = q - vec2(4.8, 18.8);
            float cDist = length(cd);
            float cRing1 = exp(-pow((cDist - 8.15) / 0.05, 2.0)) * 0.42;
            float cRing2 = exp(-pow((cDist - 10.65) / 0.04, 2.0)) * 0.28;
            float cAng = atan(cd.y, cd.x);
            float tBand = smoothstep(10.30, 10.34, cDist) * (1.0 - smoothstep(10.62, 10.66, cDist));
            float ticks = tBand * smoothstep(0.92, 0.985, cos(cAng * 36.0)) * 0.28;
            vec3 markCol = mix(vec3(0.42, 0.34, 0.52), vec3(0.38, 0.30, 0.62), uNight);
            stone += markCol * (cRing1 + cRing2 + ticks) * hubMask * mix(0.35, 1.0, uNight);

            // Subtle starting-grid chevrons pointing forward from spawn toward AAYAN DESAI
            vec2 cp = q - vec2(6.0, 23.0);
            float chevBand = step(abs(cp.x + 0.3), 1.35) * step(-9.2, cp.y) * step(cp.y, -2.5);
            float chZ = mod(cp.y + abs(cp.x + 0.3) * 0.62, 2.1);
            float chev = (1.0 - smoothstep(0.08, 0.20, abs(chZ - 1.05))) * chevBand * smoothstep(-9.2, -5.5, cp.y) * 0.22;
            stone += uAccent * chev * hubMask * mix(0.25, 0.65, uNight);

            // Subtle permanent warm lantern pools beneath the two Dawn Plaza lanterns (-3.2, 11.2) & (8.2, 8.6)
            float ld1 = dot(q - vec2(-3.2, 11.2), q - vec2(-3.2, 11.2));
            float ld2 = dot(q - vec2(8.2, 8.6), q - vec2(8.2, 8.6));
            float lPool = (exp(-ld1 / 12.0) + exp(-ld2 / 12.0)) * 0.26 + (exp(-ld1 / 28.0) + exp(-ld2 / 28.0)) * 0.14;
            stone += vec3(0.95, 0.56, 0.18) * lPool * hubMask * uNight;
          }

          vec3 paved = mix(roadCol, stone, plazaMask * 0.92);
          float roadMask = 1.0 - smoothstep(-0.34, 0.44, soft);
          // Wet-road darkening & puddles during rain.
          float puddle = smoothstep(0.35, 0.75, sin(q.x * 0.18 + q.y * 0.13) * cos(q.y * 0.22 - q.x * 0.11)) * uWet;
          paved *= mix(1.0, 0.62, uWet * (0.65 + 0.35 * puddle));
          paved = mix(paved, vec3(0.50, 0.60, 0.72), puddle * 0.22);
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.78, uWet), paved, roadMask);
          float cachedRoadMask = roadMask * uWet;
        `).replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.22, cachedRoadMask * 0.85);
        `)
    }
    return m
  }, [sdfTex, wetUniform, timeUniform, nightUniform, accentUniform])

  return <>
    {tiles.map((g) => <mesh key={g.uuid} geometry={g} material={material} userData={{ receiveOnly: true }} receiveShadow />)}
    <Lagoon />
    <Meadow roadEdge={roadPaintEdge} />
    <Grass />
    <Gardens />
  </>
}
