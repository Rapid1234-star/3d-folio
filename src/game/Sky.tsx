import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { currentUi, live, useStore } from '../store'
import { startVeil } from './StartSpotlight3D'
import { G } from './materials'

import { car } from './carPhysics'
import { terrainHeight } from './terrainData'

const DAY_SECONDS = 720
const PRESETS = [7, 12, 16, 18.75, 22]
const gray = new THREE.Color('#9aa4b8')

interface Key { h: number; top: string; bottom: string; light: string; li: number; hs: string; hg: string; hi: number; fog: string }
const KEYS: Key[] = [
  { h: 0, top: '#0c0920', bottom: '#3a1f4a', light: '#c3d5ff', li: 0.56, hs: '#7d8fe6', hg: '#5a3a66', hi: 0.62, fog: '#2c1840' },
  { h: 5.5, top: '#312b64', bottom: '#a96e8c', light: '#e2cbff', li: 0.8, hs: '#b9b4f2', hg: '#8d6590', hi: 1.05, fog: '#8c628a' },
  { h: 7, top: '#6f8fe0', bottom: '#ffb59a', light: '#ffd0a0', li: 1.0, hs: '#ffe0c8', hg: '#9a8a7a', hi: 0.85, fog: '#ffcdb0' },
  { h: 12, top: '#3fa9f5', bottom: '#d4f0ff', light: '#fff6e0', li: 1.5, hs: '#d8efff', hg: '#9bbf8a', hi: 1.0, fog: '#cdeaff' },
  { h: 16, top: '#519fe6', bottom: '#ffdab9', light: '#ffdaa3', li: 1.55, hs: '#deebff', hg: '#c59989', hi: 1.12, fog: '#ffe1ca' },
  { h: 18.7, top: '#7a62d0', bottom: '#ffa66e', light: '#ffa76b', li: 1.1, hs: '#ffd0b0', hg: '#8a6a7a', hi: 0.85, fog: '#ffbf9c' },
  { h: 20.3, top: '#362768', bottom: '#c45b7c', light: '#ffc8b8', li: 0.8, hs: '#cfaae6', hg: '#8d5b86', hi: 1.06, fog: '#7f4478' },
  { h: 22, top: '#0f0c28', bottom: '#41224f', light: '#c8d6ff', li: 0.58, hs: '#8698ee', hg: '#613e6e', hi: 0.66, fog: '#311b47' },
  { h: 24, top: '#0c0920', bottom: '#3a1f4a', light: '#c3d5ff', li: 0.56, hs: '#7d8fe6', hg: '#5a3a66', hi: 0.62, fog: '#2c1840' },
]

const cA = new THREE.Color()
const cB = new THREE.Color()
function lerpColor(out: THREE.Color, a: string, b: string, t: number) {
  cA.set(a)
  cB.set(b)
  out.copy(cA).lerp(cB, t)
}

interface Sample { top: THREE.Color; bottom: THREE.Color; light: THREE.Color; li: number; hs: THREE.Color; hg: THREE.Color; hi: number; fog: THREE.Color }
function makeSample(): Sample {
  return { top: new THREE.Color(), bottom: new THREE.Color(), light: new THREE.Color(), li: 1, hs: new THREE.Color(), hg: new THREE.Color(), hi: 1, fog: new THREE.Color() }
}
function sample(h: number, out: Sample) {
  let i = 0
  while (i < KEYS.length - 2 && h >= KEYS[i + 1].h) i++
  const a = KEYS[i]
  const b = KEYS[i + 1]
  const t = (h - a.h) / (b.h - a.h)
  lerpColor(out.top, a.top, b.top, t)
  lerpColor(out.bottom, a.bottom, b.bottom, t)
  lerpColor(out.light, a.light, b.light, t)
  lerpColor(out.hs, a.hs, b.hs, t)
  lerpColor(out.hg, a.hg, b.hg, t)
  lerpColor(out.fog, a.fog, b.fog, t)
  out.li = a.li + (b.li - a.li) * t
  out.hi = a.hi + (b.hi - a.hi) * t
}

const domeVert = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const domeFrag = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uSun; uniform vec3 uSunCol;
uniform float uNight;
void main(){
  float h = clamp(vDir.y * 1.25 + 0.08, 0.0, 1.0);
  vec3 col = mix(uBottom, uTop, pow(h, 0.75));
  if (vDir.y < 0.0) col = mix(uBottom, uBottom * 0.8, clamp(-vDir.y * 3.0, 0.0, 1.0));
  vec3 dir = normalize(vDir);
  float s = clamp(dot(dir, uSun), 0.0, 1.0);
  float disc = smoothstep(0.9988, 0.9991, s);
  float halo = pow(s, 90.0) * 0.55 + pow(s, 12.0) * 0.2;
  vec2 delta = vec2(dot(dir, normalize(cross(uSun, vec3(0.,1.,0.)))), dir.y-uSun.y);
  float angle = atan(delta.y, delta.x + 0.00001);
  float rays = pow(max(0., sin(angle*13.) * cos(angle*7.)), 2.) * pow(s, 16.);
  col += uSunCol * (disc * 3.5 + halo * (1.0 - 0.7*uNight)
    + rays * (1.0-uNight) * (1.0-smoothstep(0.2,0.6,uSun.y)) * 0.14);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

function Clouds({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const { camera } = useThree()
  const data = useMemo(() => {
    const arr: { x: number; y: number; z: number; s: number; sp: number }[] = []
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let c = 0; c < count; c++) {
      const cx = (rnd() - 0.5) * 1200
      const high = rnd() > 0.65
      const cy = high ? 225 + rnd() * 60 : 78 + rnd() * 32
      const cz = (rnd() - 0.5) * 1200
      const big = 14 + rnd() * 18
      for (let p = 0; p < 4; p++) {
        arr.push({ x: cx + (rnd() - 0.5) * big * 1.8, y: cy + (rnd() - 0.3) * 4, z: cz + (rnd() - 0.5) * big, s: big * (0.5 + rnd() * 0.6), sp: 1.2 + rnd() * 1.4 })
      }
    }
    return arr
  }, [count])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff' }), [])
  const smp = useMemo(makeSample, [])

  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    // Prevent unplaced default identity instances from rendering a white cluster at (0,0,0) while simFrozen.
    m.count = 0
    m.visible = false
  }, [data.length])

  useFrame(({ clock }) => {
    const m = ref.current
    if (!m || currentUi().simFrozen) return
    const t = clock.elapsedTime
    const cx = camera.position.x
    const cz = camera.position.z
    for (let i = 0; i < data.length; i++) {
      const d = data[i]
      let x = d.x + t * d.sp - cx
      let z = d.z - cz
      x = ((((x + 600) % 1200) + 1200) % 1200) - 600
      z = ((((z + 600) % 1200) + 1200) % 1200) - 600
      dummy.position.set(cx + x, d.y, cz + z)
      dummy.scale.set(d.s, d.s * 0.45, d.s * 0.9)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (m.count !== data.length) {
      m.count = data.length
      m.visible = true
    }
    sample(live.hour, smp)
    mat.color.copy(smp.fog).lerp(smp.hs, 0.42).multiplyScalar(smp.li * 0.78)
  })

  return <instancedMesh ref={ref} args={[G.ico1, mat, data.length]} frustumCulled={false} />
}

const streak = new THREE.PlaneGeometry(0.068, 1)
const splashGeo = new THREE.RingGeometry(0.28, 0.34, 14)
const rainDummy = new THREE.Object3D()
const rainVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`
const rainFrag = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float x = abs(vUv.x * 2.0 - 1.0);
  float across = 1.0 - smoothstep(0.0, 1.0, x);
  float along = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.58, 1.0, vUv.y));
  float a = across * along * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.86, 0.94, 1.0), a);
}`

function Rain() {
  const quality = useStore((s) => s.quality)
  const count = quality === 'low' ? 320 : quality === 'high' ? 1400 : 800
  const splashCount = quality === 'low' ? 0 : quality === 'high' ? 48 : 28
  const { camera } = useThree()
  const mesh = useRef<THREE.InstancedMesh>(null)
  const splashMesh = useRef<THREE.InstancedMesh>(null)
  const uniforms = useMemo(() => ({ uOpacity: { value: 0 } }), [])
  const drops = useMemo(() => Array.from({ length: count }, () => ({
    x: (Math.random() - 0.5) * 48,
    y: Math.random() * 36,
    z: (Math.random() - 0.5) * 48,
    speed: 22 + Math.random() * 20,
    len: 1.4 + Math.random() * 2.2,
  })), [count])
  const splashes = useMemo(() => Array.from({ length: splashCount }, () => ({
    age: Math.random(),
    x: 0, z: 0, y: 0,
  })), [splashCount])
  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    const wet = live.weather
    uniforms.uOpacity.value = wet * 0.72
    m.visible = wet > 0.02
    if (splashMesh.current) splashMesh.current.visible = wet > 0.12 && splashCount > 0
    if (!m.visible || currentUi().simFrozen) return
    const step = Math.min(0.05, dt)
    const windTilt = 0.10 + Math.min(0.32, Math.abs(car.speed) * 0.007)
    for (let i = 0; i < drops.length; i++) {
      const drop = drops[i]
      drop.y -= step * drop.speed
      if (drop.y < 0) drop.y += 36
      rainDummy.position.set(camera.position.x + drop.x, camera.position.y + drop.y - 11, camera.position.z + drop.z)
      rainDummy.lookAt(camera.position.x, rainDummy.position.y, camera.position.z)
      rainDummy.rotateZ(windTilt)
      rainDummy.scale.set(1, drop.len, 1)
      rainDummy.updateMatrix()
      m.setMatrixAt(i, rainDummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true

    if (splashMesh.current && splashCount > 0) {
      for (let i = 0; i < splashCount; i++) {
        const sp = splashes[i]
        sp.age += step * 2.4
        if (sp.age >= 1) {
          sp.age = 0
          sp.x = car.x + (Math.random() - 0.5) * 34
          sp.z = car.z + (Math.random() - 0.5) * 34
          sp.y = (useStore.getState().mode === 'hub' ? terrainHeight(sp.x, sp.z) : car.y) + 0.08
        }
        const s = 0.35 + sp.age * 1.9
        rainDummy.position.set(sp.x, sp.y, sp.z)
        rainDummy.rotation.set(-Math.PI / 2, 0, 0)
        rainDummy.scale.setScalar(s)
        rainDummy.updateMatrix()
        splashMesh.current.setMatrixAt(i, rainDummy.matrix)
      }
      splashMesh.current.instanceMatrix.needsUpdate = true
    }
  })
  return <>
    <instancedMesh ref={mesh} args={[streak, undefined, count]} frustumCulled={false}>
      <shaderMaterial vertexShader={rainVert} fragmentShader={rainFrag} uniforms={uniforms} transparent depthWrite={false} side={THREE.DoubleSide} />
    </instancedMesh>
    {splashCount > 0 && (
      <instancedMesh ref={splashMesh} args={[splashGeo, undefined, splashCount]} frustumCulled={false}>
        <meshBasicMaterial color="#d8ecff" transparent opacity={0.30} depthWrite={false} side={THREE.DoubleSide} />
      </instancedMesh>
    )}
  </>
}

export function SkyRig({ cloudCount, shadowSize }: { cloudCount: number; shadowSize: number }) {
  const started = useStore((s) => s.started)
  const { scene, camera } = useThree()
  const dome = useRef<THREE.Mesh>(null)
  const stars = useRef<THREE.Points>(null)
  const sea = useRef<THREE.Mesh>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.DirectionalLight>(null)
  const transition = useRef({ start: 0, span: 0, progress: 1 })
  const extent = shadowSize > 1024 ? 66 : 48
  const hemi = useRef<THREE.HemisphereLight>(null)
  const smp = useMemo(makeSample, [])
  const weather = useRef({ target: 0, next: 50, flash: 0, wait: 8 })
  const sunDir = useMemo(() => new THREE.Vector3(), [])

  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color() },
      uNight: { value: 0 },
    }),
    [],
  )

  const starGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const n = 500
    const p = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2
      const v = Math.random() * 0.95 + 0.04
      const r = 1650
      p[i * 3] = Math.cos(u) * Math.sqrt(1 - v * v) * r
      p[i * 3 + 1] = v * r
      p[i * 3 + 2] = Math.sin(u) * Math.sqrt(1 - v * v) * r
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [])

  useLayoutEffect(() => {
    const previousFog = scene.fog
    scene.fog = new THREE.Fog('#442856', 75, 540)
    live.hour = 22
    const onKey = (e: KeyboardEvent) => {
      if (currentUi().simFrozen || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLElement && e.target.isContentEditable)) return
      if (e.code === 'KeyT') {
        const t = transition.current
        const from = t.progress < 1 ? (t.start + t.span) % 24 : live.hour
        const next = PRESETS.find(h => h > from + 0.01) ?? PRESETS[0]
        transition.current = { start: live.hour, span: (next - live.hour + 24) % 24, progress: 0 }
      }
      if (e.code === 'KeyY') weather.current.target = weather.current.target > 0.5 ? 0 : 1
    }
    addEventListener('keydown', onKey)
    return () => {
      scene.fog = previousFog
      removeEventListener('keydown', onKey)
    }
  }, [scene])

  useFrame((_, rawDt) => {
    const started = !currentUi().simFrozen
    const dt = started ? Math.min(rawDt, 0.1) : 0
    const t = transition.current
    if (t.progress < 1) {
      t.progress = Math.min(1, t.progress + dt / 2.4)
      live.hour = (t.start + t.span * THREE.MathUtils.smoothstep(t.progress, 0, 1)) % 24
    } else if (started) live.hour = (live.hour + dt * 24 / DAY_SECONDS) % 24
    const w = weather.current
    w.next -= dt
    if (w.next <= 0) {
      w.next = 70 + Math.random() * 90
      w.target = Math.random() < 0.28 ? 1 : 0
    }
    live.weather += (w.target - live.weather) * Math.min(1, dt * 0.35)
    const reducedNow = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reducedNow && live.weather > 0.65) {
      w.wait -= dt
      if (w.wait <= 0) { w.flash = 0.25; w.wait = 8 }
    } else w.wait = Math.max(w.wait, 8)
    w.flash = Math.max(0, w.flash - dt)

    const inCircuit = useStore.getState().mode === 'circuit'
    const effHour = inCircuit
      ? (live.activeCircuitCondition === 'midnight' ? 22.25 : live.activeCircuitCondition === 'sunset' ? 18.35 : 14.5)
      : live.hour
    const wet = inCircuit ? 0 : live.weather
    sample(effHour, smp)
    smp.top.lerp(gray, wet * 0.45)
    smp.bottom.lerp(gray, wet * 0.5)
    smp.fog.lerp(gray, wet * 0.5)

    // Keep the key above the horizon as dusk hands over to moonlight.
    const h = effHour
    const night = 1 - THREE.MathUtils.smoothstep(h, 5, 7) + THREE.MathUtils.smoothstep(h, 19, 21)
    const ang = (h - 6) * Math.PI / 12
    const elevation = 0.28 + 0.91 * Math.max(0, Math.sin(ang)) + 0.43 * night
    sunDir.set(Math.cos(ang), elevation, 0.62).normalize()

    const vm = startVeil.mix
    uniforms.uTop.value.copy(smp.top)
    uniforms.uBottom.value.copy(smp.bottom)
    uniforms.uSun.value.copy(sunDir)
    uniforms.uSunCol.value.copy(smp.light).multiplyScalar((1 - wet * 0.92) * (1 - 0.45 * night) * (1 - vm))
    uniforms.uNight.value = night * (1 - vm)
    if (vm > 0.001 && !inCircuit) {
      // Deliberate vertical twilight horizon gradient (deep indigo zenith -> plum mid -> dusty-plum horizon band)
      cA.set('#120b1c')
      uniforms.uTop.value.lerp(cA, vm)
      cA.set('#2b193b')
      uniforms.uBottom.value.lerp(cA, vm)
    }

    const fog = scene.fog as THREE.Fog
    fog.color.copy(smp.fog)
    fog.near = 75 - wet * 45
    fog.far = 540 - wet * 250
    if (vm > 0.001 && !inCircuit) {
      cA.set('#1d1229')
      fog.color.lerp(cA, vm)
      fog.near = THREE.MathUtils.lerp(fog.near, 31, vm)
      fog.far = THREE.MathUtils.lerp(fog.far, 58, vm)
    }
    if (scene.background === null || !(scene.background as THREE.Color).isColor) scene.background = new THREE.Color()
      ; (scene.background as THREE.Color).copy(smp.bottom)
    if (vm > 0.001 && !inCircuit) {
      cA.set('#1d1229')
        ; (scene.background as THREE.Color).lerp(cA, vm)
    }

    if (sun.current) {
      sun.current.color.copy(smp.light)
      const baseSun = smp.li * 1.85 * (1 - wet * 0.45)
      // Photosensitivity-safe cap: lightning flash never exceeds +28% above current sun intensity.
      sun.current.intensity = baseSun * (1 + Math.min(0.28, w.flash * 1.1))
      sun.current.shadow.radius = 2 + wet * 5
      const center = sun.current.target.position.set(car.x, car.y, car.z)
      sun.current.position.copy(center).addScaledVector(sunDir, 110)
      sun.current.target.updateMatrixWorld()
    }
    if (fill.current) fill.current.intensity = 0.42 - night * 0.14
    if (hemi.current) {
      hemi.current.color.copy(smp.hs)
      hemi.current.groundColor.copy(smp.hg)
      hemi.current.intensity = smp.hi * 1.65
    }
    if (dome.current) {
      dome.current.position.copy(camera.position)
    }
    if (stars.current) {
      stars.current.position.copy(camera.position)
      stars.current.visible = night > 0.01 && startVeil.mix < 0.25
        ; (stars.current.material as THREE.PointsMaterial).opacity = night * (1 - wet) * (1 - startVeil.mix)
    }
    if (sea.current) {
      sea.current.position.set(camera.position.x, -62, camera.position.z)
        ; (sea.current.material as THREE.MeshBasicMaterial).color.copy(smp.fog).lerp(cA.set('#ffffff'), 0.35)
    }
  })

  return (
    <>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={fill} color="#bbdbff" position={[4, 2, -6]} />
      <directionalLight key={shadowSize} ref={sun} castShadow={shadowSize > 0}
        shadow-mapSize-width={shadowSize || 512} shadow-mapSize-height={shadowSize || 512}
        shadow-bias={-0.00018} shadow-normalBias={0.055} shadow-radius={2}>
        <orthographicCamera attach="shadow-camera" args={[-extent, extent, extent, -extent, 1, 220]} />
      </directionalLight>
      {/* Last opaque draw: depth rejects sky fragments behind terrain and buildings. */}
      <group userData={{ noReveal: true }}>
        <mesh ref={dome} renderOrder={10} frustumCulled={false}>
          <sphereGeometry args={[1800, 24, 16]} />
          <shaderMaterial vertexShader={domeVert} fragmentShader={domeFrag} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
        </mesh>
        <points ref={stars} geometry={starGeo} frustumCulled={false}>
          <pointsMaterial color="#ffffff" size={2.4} sizeAttenuation={false} transparent opacity={0} depthWrite={false} fog={false} />
        </points>
        <mesh ref={sea} rotation={[-Math.PI / 2, 0, 0]} frustumCulled={false}>
          <planeGeometry args={[4000, 4000]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <Clouds count={cloudCount} />
        <Rain />
      </group>
    </>
  )
}
