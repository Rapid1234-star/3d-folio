import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { live, useStore } from '../store'
import { G } from './materials'

const DAY_SECONDS = 420

interface Key { h: number; top: string; bottom: string; light: string; li: number; hs: string; hg: string; hi: number; fog: string }
const KEYS: Key[] = [
  { h: 0, top: '#0b0920', bottom: '#33265a', light: '#8fa6ff', li: 0.45, hs: '#5a5aa0', hg: '#2a2040', hi: 0.75, fog: '#2a2250' },
  { h: 5.5, top: '#2c2460', bottom: '#8a5a8a', light: '#b4a8ff', li: 0.5, hs: '#7a6aa8', hg: '#3a2a50', hi: 0.7, fog: '#7a5a88' },
  { h: 7, top: '#6f8fe0', bottom: '#ffb59a', light: '#ffd0a0', li: 1.0, hs: '#ffe0c8', hg: '#9a8a7a', hi: 0.85, fog: '#ffcdb0' },
  { h: 12, top: '#3fa9f5', bottom: '#d4f0ff', light: '#fff6e0', li: 1.5, hs: '#d8efff', hg: '#9bbf8a', hi: 1.0, fog: '#cdeaff' },
  { h: 17, top: '#5aa0e8', bottom: '#ffe2b8', light: '#ffe0a8', li: 1.4, hs: '#ffe9cf', hg: '#a8a078', hi: 0.95, fog: '#ffe0bc' },
  { h: 18.7, top: '#7a62d0', bottom: '#ffa66e', light: '#ffa76b', li: 1.1, hs: '#ffd0b0', hg: '#8a6a7a', hi: 0.85, fog: '#ffbf9c' },
  { h: 20.3, top: '#33266e', bottom: '#ff6f61', light: '#ff8a70', li: 0.7, hs: '#c0709a', hg: '#4a3560', hi: 0.7, fog: '#a0507a' },
  { h: 22, top: '#120e30', bottom: '#4a2f6e', light: '#8fa6ff', li: 0.5, hs: '#5a5aa0', hg: '#2a2040', hi: 0.72, fog: '#2f2558' },
  { h: 24, top: '#0b0920', bottom: '#33265a', light: '#8fa6ff', li: 0.45, hs: '#5a5aa0', hg: '#2a2040', hi: 0.75, fog: '#2a2250' },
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
void main(){
  float h = clamp(vDir.y * 1.25 + 0.08, 0.0, 1.0);
  vec3 col = mix(uBottom, uTop, pow(h, 0.75));
  if (vDir.y < 0.0) col = mix(uBottom, uBottom * 0.8, clamp(-vDir.y * 3.0, 0.0, 1.0));
  float s = max(dot(normalize(vDir), normalize(uSun)), 0.0);
  col += uSunCol * (pow(s, 900.0) * 4.0 + pow(s, 14.0) * 0.28);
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
      const high = rnd() > 0.82
      const cy = high ? 50 + rnd() * 40 : -42 + rnd() * 24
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

  useFrame(({ clock }) => {
    const m = ref.current
    if (!m) return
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
    sample(live.hour, smp)
    mat.color.copy(smp.fog).lerp(cA.set('#ffffff'), 0.55).multiplyScalar(0.6 + smp.li * 0.25)
  })

  return <instancedMesh ref={ref} args={[G.ico1, mat, data.length]} frustumCulled={false} />
}

function Rain() {
  const ref = useRef<THREE.Points>(null)
  const { camera } = useThree()
  const N = 700
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const p = new Float32Array(N * 3)
    for (let i = 0; i < N; i++) {
      p[i * 3] = (Math.random() - 0.5) * 80
      p[i * 3 + 1] = Math.random() * 50
      p[i * 3 + 2] = (Math.random() - 0.5) * 80
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [])
  useFrame((_, dt) => {
    const pts = ref.current
    if (!pts) return
    const m = pts.material as THREE.PointsMaterial
    m.opacity = live.weather * 0.7
    pts.visible = live.weather > 0.02
    if (!pts.visible) return
    pts.position.set(camera.position.x, camera.position.y - 20, camera.position.z)
    const a = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < N; i++) {
      let y = a.getY(i) - dt * 55
      if (y < 0) y += 50
      a.setY(i, y)
    }
    a.needsUpdate = true
  })
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial color="#cfe6ff" size={0.35} transparent opacity={0} depthWrite={false} />
    </points>
  )
}

export function SkyRig({ cloudCount }: { cloudCount: number }) {
  const { scene, camera } = useThree()
  const dome = useRef<THREE.Mesh>(null)
  const stars = useRef<THREE.Points>(null)
  const sea = useRef<THREE.Mesh>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const smp = useMemo(makeSample, [])
  const weather = useRef({ target: 0, next: 50 })
  const sunDir = useMemo(() => new THREE.Vector3(), [])

  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color() },
      uBottom: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: new THREE.Color() },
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

  useEffect(() => {
    scene.fog = new THREE.Fog('#ffd0b0', 140, 950)
    live.hour = 17.6
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyT') live.hour = (live.hour + 3) % 24
      if (e.code === 'KeyY') weather.current.target = weather.current.target > 0.5 ? 0 : 1
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [scene])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const started = useStore.getState().started
    live.hour = (live.hour + (dt * 24) / DAY_SECONDS * (started ? 1 : 0.2)) % 24
    const w = weather.current
    w.next -= dt
    if (w.next <= 0) {
      w.next = 70 + Math.random() * 90
      w.target = Math.random() < 0.28 ? 1 : 0
    }
    live.weather += (w.target - live.weather) * Math.min(1, dt * 0.35)

    sample(live.hour, smp)
    const wet = live.weather
    const gray = new THREE.Color('#9aa4b8')
    smp.top.lerp(gray, wet * 0.45)
    smp.bottom.lerp(gray, wet * 0.5)
    smp.fog.lerp(gray, wet * 0.5)

    // sun/moon direction
    const ang = ((live.hour - 6) / 24) * Math.PI * 2
    sunDir.set(Math.cos(ang) * 0.6, Math.sin(ang), -Math.cos(ang) * 0.5 + 0.35).normalize()
    const night = live.hour < 5.3 || live.hour > 20.8
    const lightDir = night ? sunDir.clone().negate().setY(Math.abs(sunDir.y)) : sunDir

    uniforms.uTop.value.copy(smp.top)
    uniforms.uBottom.value.copy(smp.bottom)
    uniforms.uSun.value.copy(sunDir)
    uniforms.uSunCol.value.copy(smp.light).multiplyScalar(night ? 0 : 1)

    const fog = scene.fog as THREE.Fog
    fog.color.copy(smp.fog)
    fog.near = 140 - wet * 90
    fog.far = 950 - wet * 520
    if (scene.background === null || !(scene.background as THREE.Color).isColor) scene.background = new THREE.Color()
    ;(scene.background as THREE.Color).copy(smp.bottom)

    if (sun.current) {
      sun.current.color.copy(smp.light)
      sun.current.intensity = smp.li * (1 - wet * 0.45)
      sun.current.position.set(camera.position.x + lightDir.x * 200, lightDir.y * 200 + 20, camera.position.z + lightDir.z * 200)
      sun.current.target.position.set(camera.position.x, 0, camera.position.z)
      sun.current.target.updateMatrixWorld()
    }
    if (hemi.current) {
      hemi.current.color.copy(smp.hs)
      hemi.current.groundColor.copy(smp.hg)
      hemi.current.intensity = smp.hi * 1.6
    }
    if (dome.current) {
      dome.current.position.copy(camera.position)
    }
    if (stars.current) {
      stars.current.position.copy(camera.position)
      const nightF = night ? 1 : live.hour < 7 ? 1 - (live.hour - 5.3) / 1.7 : live.hour > 19.5 ? (live.hour - 19.5) / 1.3 : 0
      ;(stars.current.material as THREE.PointsMaterial).opacity = Math.max(0, Math.min(1, nightF)) * (1 - wet)
    }
    if (sea.current) {
      sea.current.position.set(camera.position.x, -62, camera.position.z)
      ;(sea.current.material as THREE.MeshBasicMaterial).color.copy(smp.fog).lerp(cA.set('#ffffff'), 0.35)
    }
  })

  return (
    <>
      <hemisphereLight ref={hemi} />
      <directionalLight ref={sun} />
      <mesh ref={dome} renderOrder={-10} frustumCulled={false}>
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
    </>
  )
}
