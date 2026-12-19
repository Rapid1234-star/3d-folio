import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import { car, carEvents, respawnCar, stepCar } from './carPhysics'
import { controls, installInput, pressed, readInput } from './input'
import { groundAt } from './surfaces'
import { coachwork, wheelGeometry } from './carGeometry'
import { CarEffects } from './CarEffects'
import { BoostTrails, exhaust } from './BoostTrails'
import { currentUi, live, useStore, type Customization } from '../store'
import { setMusic, sfx, updateEngine } from '../audio'

const corners = [[-1, 1], [1, 1], [-1, -1], [1, -1]]
const ghostPaint = { color: '#9ff3ff', transparent: true, opacity: .25, depthWrite: false }

const flameVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const flameFrag = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uCore;
uniform float uTime;
varying vec2 vUv;
void main() {
  float across = abs(vUv.x * 2.0 - 1.0);
  // Wide rounded mouth at exhaust tip tapering smoothly to a sharp point.
  float width = pow(max(0.0, 1.0 - vUv.y), 0.72);
  float edge = smoothstep(width, width * 0.15, across);
  float flicker = 0.85 + 0.15 * sin(uTime * 38.0 - vUv.y * 14.0);
  float core = smoothstep(width * 0.52, 0.0, across) * pow(1.0 - vUv.y, 1.25);
  float alpha = edge * pow(1.0 - vUv.y, 0.9) * flicker;
  if (alpha < 0.01) discard;
  vec3 col = mix(uColor, uCore, clamp(core * 1.15, 0.0, 1.0));
  gl_FragColor = vec4(col * (1.25 + 0.65 * core), alpha * 0.92);
}`
const poolFrag = /* glsl */ `
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(vec2(p.x * 0.85, p.y));
  float a = pow(max(0.0, 1.0 - r), 2.0) * 0.52;
  if (a < 0.005) discard;
  gl_FragColor = vec4(uColor * 1.25, a);
}`

export function CarModel({ custom, ghost = false }: { custom: Customization; ghost?: boolean }) {
  const parts = useMemo(() => coachwork(custom), [custom.body, custom.accent, custom.decal])
  const wheel = useMemo(() => wheelGeometry(custom.wheels, custom.accent), [custom.wheels, custom.accent])
  const shell = useRef<T.Group>(null)
  const brakes = useRef<T.MeshStandardMaterial>(null)
  const headlights = useRef<T.MeshStandardMaterial>(null)
  const light = useRef<T.SpotLight>(null)
  const aim = useMemo(() => new T.Object3D(), [])
  const wheels = useRef<(T.Group | null)[]>([])
  const flames = useRef<(T.Group | null)[]>([])
  const boostPool = useRef<T.Mesh>(null)
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])
  const flameUniforms = useMemo(() => ({
    uColor: { value: new T.Color(exhaust.turbo) },
    uCore: { value: new T.Color('#fff4c4') },
    uTime: { value: 0 },
  }), [])
  const coreMap: Record<string, string> = { turbo: '#fff4c4', pad: '#e3ffff', stack: '#ffd4ef' }
  const poolUniforms = useMemo(() => ({ uColor: { value: new T.Color(exhaust.turbo) } }), [])
  useEffect(() => () => { Object.values(parts).forEach(g => g.dispose()) }, [parts])
  useEffect(() => () => wheel.dispose(), [wheel])

  useFrame(({ clock }) => {
    if (ghost || !shell.current) return
    const time = clock.elapsedTime
    const bounce = car.grounded ? Math.sin(car.wheelSpin * .73) * Math.min(.021, Math.abs(car.speed) * .001) : .058
    shell.current.position.y = bounce - car.landKick * .115
    shell.current.rotation.set(car.pitch + car.landKick * .065, 0, car.roll * .72)
    wheels.current.forEach((axle, i) => {
      if (!axle) return
      axle.rotation.y = i < 2 ? -car.steerVis * .43 : 0
      axle.children[0].rotation.x = car.wheelSpin
    })
    const night = live.hour < 6.5 || live.hour > 18.5
    const rainy = live.weather > 0.3
    const showcase = !useStore.getState().started
    const lampsOn = night || rainy || showcase
    if (brakes.current) brakes.current.emissiveIntensity = controls.throttle < 0 ? 4.4 : car.boosting ? 3.2 : lampsOn ? 1.85 : 1.05
    if (headlights.current) headlights.current.emissiveIntensity = lampsOn ? 2.6 : .82
    if (light.current) light.current.visible = night || rainy
    if (car.boostKind) {
      flameUniforms.uColor.value.set(exhaust[car.boostKind])
      flameUniforms.uCore.value.set(coreMap[car.boostKind])
      flameUniforms.uTime.value = reduced.matches ? 0 : time
      poolUniforms.uColor.value.set(exhaust[car.boostKind])
    }
    flames.current.forEach((f, i) => {
      if (!f) return
      f.visible = car.boosting
      f.scale.z = (car.boostKind === 'stack' ? 1.48 : car.boostKind === 'pad' ? 1.24 : 1.05) + (reduced.matches ? 0 : .12 * Math.sin(time * 38 + i * 2.1))
    })
    if (boostPool.current) boostPool.current.visible = car.boosting && car.grounded
  })

  return <>
    <group ref={shell}>
      <mesh name="Rally paint and trim" geometry={parts.shell} castShadow={!ghost} receiveShadow={!ghost}>
        {ghost ? <meshBasicMaterial {...ghostPaint} /> :
          <meshStandardMaterial name="Body / accent / decal" vertexColors roughness={.34} metalness={.18} />}
      </mesh>
      <mesh geometry={parts.glass} castShadow={!ghost}>
        {ghost ? <meshBasicMaterial {...ghostPaint} /> :
          <meshStandardMaterial name="Twilight glass" vertexColors roughness={.14} metalness={.28} />}
      </mesh>
      {!ghost && <>
        <mesh geometry={parts.headlights}>
          <meshStandardMaterial ref={headlights} vertexColors emissive="#ffe5a3" />
        </mesh>
        <mesh geometry={parts.brakes}>
          <meshStandardMaterial ref={brakes} vertexColors emissive="#ff1729" />
        </mesh>
        <primitive object={aim} position={[0, 0, 10]} />
        <spotLight ref={light} target={aim} position={[0, .95, 2.2]} color="#ffebbc" intensity={115} distance={22} angle={.47} penumbra={.75} />
        {[-1, 1].map((side, i) =>
          <group key={side} ref={g => { flames.current[i] = g }} position={[side * .64, .44, -2.17]} visible={false}>
            {/* Subtle compact exhaust plumes so the 2 hero taillight ribbons lead the look. */}
            <mesh position-z={-.48} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[.30, .96]} />
              <shaderMaterial vertexShader={flameVert} fragmentShader={flameFrag} uniforms={flameUniforms}
                transparent depthWrite={false} blending={T.AdditiveBlending} toneMapped={false} side={T.DoubleSide} />
            </mesh>
            <group rotation-z={Math.PI / 2}>
              <mesh position-z={-.48} rotation-x={-Math.PI / 2}>
                <planeGeometry args={[.30, .96]} />
                <shaderMaterial vertexShader={flameVert} fragmentShader={flameFrag} uniforms={flameUniforms}
                  transparent depthWrite={false} blending={T.AdditiveBlending} toneMapped={false} side={T.DoubleSide} />
              </mesh>
            </group>
            <mesh rotation-y={Math.PI} position-z={-.03}>
              <planeGeometry args={[.52, .52]} />
              <shaderMaterial transparent depthWrite={false} blending={T.AdditiveBlending} toneMapped={false} uniforms={poolUniforms}
                vertexShader={flameVert}
                fragmentShader={poolFrag} />
            </mesh>
          </group>)}
        {/* Ground bounce glow pool behind the exhaust during boost (no dynamic PointLight). */}
        <mesh ref={boostPool} position={[0, .06, -3.1]} rotation-x={-Math.PI / 2} visible={false}>
          <planeGeometry args={[3.4, 4.4]} />
          <shaderMaterial vertexShader={flameVert} fragmentShader={poolFrag} uniforms={poolUniforms}
            transparent depthWrite={false} blending={T.AdditiveBlending} toneMapped={false} />
        </mesh>
      </>}
    </group>
    {corners.map(([side, end], i) =>
      <group key={i} position={[side * 1.088, .46, end * 1.29]} ref={g => { wheels.current[i] = g }}>
        <group>
          <mesh geometry={wheel} rotation-y={side < 0 ? Math.PI : 0} castShadow={!ghost}>
            {ghost ? <meshBasicMaterial {...ghostPaint} /> :
              <meshStandardMaterial name="Rally wheels" vertexColors roughness={.62} />}
          </mesh>
        </group>
      </group>)}
  </>
}

export function Car() {
  const { scene } = useThree()
  const group = useRef<T.Group>(null)
  const blob = useRef<T.Group>(null)
  const custom = useStore((s) => s.custom)

  useEffect(() => {
    if (group.current) {
      group.current.position.set(car.x, car.y, car.z)
      group.current.rotation.set(0, car.h, 0, 'YXZ')
    }
    if (blob.current) {
      blob.current.position.set(car.x, car.y + .052, car.z)
      blob.current.rotation.set(0, car.h, 0, 'YXZ')
    }
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__sc = { car, live, store: useStore, respawnCar, scene }
    installInput()
    carEvents.onBump = () => sfx.bump()
    carEvents.onLand = (t) => {
      const st = useStore.getState()
      st.setBestAir(t)
      if (t > 1.5) st.unlock('air')
      if (t > .8) st.toast(`Airtime ${t.toFixed(1)}s`)
      sfx.bump()
    }
    carEvents.onRespawn = () => { sfx.respawn(); live.respawnFlash = 1 }
    carEvents.onBoost = () => sfx.turbo()
    carEvents.onDrift = (dt) => useStore.getState().addDrift(dt)
  }, [scene])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, .05)
    const st = useStore.getState()
    const c = readInput()
    const { inputLocked: locked, simFrozen } = currentUi(st)
    if (simFrozen) {
      pressed.reset = false
      updateEngine(0, 0, false, false)
      setMusic(0, live.hour < 6 || live.hour > 19.5 ? 1 : 0)
      return
    }
    if (pressed.reset) { pressed.reset = false; if (!locked) respawnCar() }
    const activeUpgrades = (st.mode === 'hub' || live.activeRaceSpec === 'open') ? st.upgrades : undefined
    for (let i = 0; i < 2; i++) stepCar(dt / 2, c, locked, st.mode, activeUpgrades)

    live.speed = Math.abs(car.speed)
    live.boostKind = car.boostKind
    live.drifting = car.drifting
    live.grounded = car.grounded
    live.airTime = car.grounded ? 0 : car.airTime
    live.car.x = car.x; live.car.z = car.z; live.car.h = car.h
    live.respawnFlash = Math.max(0, live.respawnFlash - dt * 1.6)
    if (car.speed * 3.6 > 150) st.unlock('speed')
    updateEngine(car.speed, c.throttle, car.boosting, !locked)
    setMusic(Math.min(1, Math.abs(car.speed) / 45 + (car.boosting ? .3 : 0)), live.hour < 6 || live.hour > 19.5 ? 1 : 0)

    const g = group.current, bl = blob.current
    if (!g || !bl) return
    const y = car.grounded ? car.y : groundAt(car.x, car.z, car.y)
    const sin = Math.sin(car.h), cos = Math.cos(car.h)
    // Fit the wheelbase to ramps and banked roads, leaving the sprung body independent.
    const sample = (x: number, z: number) => {
      const height = groundAt(car.x + x * cos + z * sin, car.z - x * sin + z * cos, car.y)
      return height !== null && Math.abs(height - car.y) < 1 ? height : car.y
    }
    const pitch = car.grounded ? Math.atan2(sample(0, -1.29) - sample(0, 1.29), 2.58) : 0
    const bank = car.grounded ? Math.atan2(sample(1, 0) - sample(-1, 0), 2) : 0
    g.position.set(car.x, car.y, car.z)
    g.rotation.set(pitch, car.h, bank, 'YXZ')
    bl.visible = y !== null && car.y - y < 9
    if (y !== null) {
      bl.position.set(car.x, y + .052, car.z)
      bl.rotation.copy(g.rotation)
      bl.scale.setScalar(Math.max(.5, 1 - (car.y - y) * .06))
    }
  })

  return <>
    <group visible ref={group}><CarModel custom={custom} /></group>
    <group visible ref={blob}>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[3.8, 5.7]} />
        <shaderMaterial transparent depthWrite={false}
          vertexShader={`varying vec2 p; void main(){ p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`}
          fragmentShader={`varying vec2 p; void main(){ gl_FragColor=vec4(.075,.036,.13,.42*(1.-smoothstep(.12,.98,length(p*p)))); }`} />
      </mesh>
    </group>
    <BoostTrails vehicle={group} />
    <CarEffects />
  </>
}
