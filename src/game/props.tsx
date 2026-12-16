import { createContext, useContext, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ISLANDS, type IslandDef } from './config'
import { G, glow, toon } from './materials'
import { addCollider, removeCollider } from './surfaces'

export const IslandCtx = createContext<IslandDef>(ISLANDS.hub)
export type V3 = [number, number, number]

/** Polar helper in island-local XZ. */
export const pol = (angle: number, r: number): [number, number] => [Math.cos(angle) * r, Math.sin(angle) * r]
/** Angle (radians) pointing from an island toward the hub. */
export const entryAngle = (isl: IslandDef) => Math.atan2(ISLANDS.hub.z - isl.z, ISLANDS.hub.x - isl.x)

export function Collide({ x, z, r }: { x: number; z: number; r: number }) {
  const isl = useContext(IslandCtx)
  useEffect(() => {
    const c = addCollider(isl.x + x, isl.z + z, r)
    return () => removeCollider(c)
  }, [isl, x, z, r])
  return null
}

export function Mesh({ g, m, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] }: { g: THREE.BufferGeometry; m: THREE.Material; p?: V3; s?: V3 | number; r?: V3 }) {
  return <mesh geometry={g} material={m} position={p} scale={s as V3} rotation={r} />
}

export function Block({ p, s, c, r, flat = true }: { p: V3; s: V3; c: string; r?: V3; flat?: boolean }) {
  return <mesh geometry={G.box} material={toon(c, { flat })} position={p} scale={s} rotation={r ?? [0, 0, 0]} />
}

export function Light({ p, s = 1, c = '#ffd98a', boost = 2.2 }: { p: V3; s?: number; c?: string; boost?: number }) {
  return <mesh geometry={G.ico} material={glow(c, boost)} position={p} scale={s} />
}

/** Small building with a pyramid or flat roof and glowing windows. */
export function House({ x, z, w, d, h, rot = 0, wall, roof, rh = 3, flatRoof = false, door = '#5a3d73', collide = true }: {
  x: number; z: number; w: number; d: number; h: number; rot?: number; wall: string; roof: string; rh?: number; flatRoof?: boolean; door?: string; collide?: boolean
}) {
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      <Block p={[0, h / 2, 0]} s={[w, h, d]} c={wall} />
      {flatRoof ? (
        <Block p={[0, h + 0.3, 0]} s={[w + 0.8, 0.6, d + 0.8]} c={roof} />
      ) : (
        <mesh geometry={G.cone6} material={toon(roof)} position={[0, h + rh / 2, 0]} scale={[Math.max(w, d) * 0.78, rh, Math.max(w, d) * 0.78]} rotation={[0, Math.PI / 6, 0]} />
      )}
      <Block p={[0, 1.2, d / 2 + 0.05]} s={[1.5, 2.4, 0.15]} c={door} />
      {[-1, 1].map((sx) => (
        <mesh key={sx} geometry={G.box} material={glow('#ffd98a', 1.5)} position={[sx * (w / 2 - 1.4), h * 0.62, d / 2 + 0.05]} scale={[1, 1, 0.12]} />
      ))}
      {collide && <ColliderLocal x={x} z={z} r={Math.max(w, d) * 0.62} />}
    </group>
  )
}

function ColliderLocal({ x, z, r }: { x: number; z: number; r: number }) {
  return <Collide x={x} z={z} r={r} />
}

export function Lamp({ x, z, h = 4.2, c = '#ffd98a' }: { x: number; z: number; h?: number; c?: string }) {
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={G.cyl6} material={toon('#5a3d73')} position={[0, h / 2, 0]} scale={[0.13, h, 0.13]} />
      <mesh geometry={G.ico} material={glow(c, 2.4)} position={[0, h + 0.2, 0]} scale={0.38} />
      <Collide x={x} z={z} r={0.4} />
    </group>
  )
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const words = text.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (ctx.measureText(t).width > max && cur) { lines.push(cur); cur = w } else cur = t
  }
  if (cur) lines.push(cur)
  return lines
}

/** Canvas-drawn world-space text sprite. Cheaper and sturdier than DOM overlays. */
export function useCardTexture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number, deps: unknown[]) {
  return useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    const paint = () => {
      const ctx = cv.getContext('2d')!
      ctx.clearRect(0, 0, w, h)
      draw(ctx, w, h)
      tex.needsUpdate = true
    }
    paint()
    void document.fonts?.load('800 40px "Baloo 2"').then(paint).catch(() => undefined)
    void document.fonts?.load('500 28px "DM Sans"').then(paint).catch(() => undefined)
    return tex
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

export function Label({ p, text, sub, c = '#fff1de', width = 7 }: { p: V3; text: string; sub?: string; c?: string; width?: number }) {
  const W = 512
  const H = sub ? 150 : 100
  const tex = useCardTexture((ctx, w, h) => {
    ctx.fillStyle = 'rgba(43,33,64,0.86)'
    roundRect(ctx, 6, 6, w - 12, h - 12, 28)
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = c
    ctx.stroke()
    ctx.fillStyle = '#fff1de'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '800 54px "Baloo 2", system-ui, sans-serif'
    ctx.fillText(text, w / 2, sub ? 52 : h / 2 + 2, w - 40)
    if (sub) {
      ctx.fillStyle = 'rgba(255,241,222,0.8)'
      ctx.font = '500 32px "DM Sans", system-ui, sans-serif'
      ctx.fillText(sub, w / 2, 110, w - 40)
    }
  }, W, H, [text, sub, c])
  const ref = useRef<THREE.Sprite>(null)
  useNearFade(ref, 16, 32)
  return (
    <sprite ref={ref} position={p} scale={[width, (width * H) / W, 1]} renderOrder={5}>
      <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} fog={false} />
    </sprite>
  )
}

const wp = new THREE.Vector3()
/** Fade a sprite out when the camera gets close (and when very far). */
function useNearFade(ref: React.RefObject<THREE.Sprite | null>, near: number, far: number) {
  useFrame(({ camera }) => {
    const s = ref.current
    if (!s) return
    s.getWorldPosition(wp)
    const d = wp.distanceTo(camera.position)
    const m = s.material as THREE.SpriteMaterial
    m.opacity = Math.max(0, Math.min(1, (d - near * 0.6) / (far - near * 0.6)))
    s.visible = m.opacity > 0.02 && d < 260
  })
}

export function Bubble({ p, name, text }: { p: V3; name: string; text: string }) {
  const W = 560
  const lines = useMemo(() => {
    const cv = document.createElement('canvas').getContext('2d')!
    cv.font = '500 32px "DM Sans", system-ui, sans-serif'
    return wrap(cv, text, W - 70)
  }, [text])
  const H = 110 + lines.length * 42
  const tex = useCardTexture((ctx, w, h) => {
    ctx.fillStyle = '#fff1de'
    roundRect(ctx, 6, 6, w - 12, h - 36, 30)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(60, h - 32)
    ctx.lineTo(96, h - 4)
    ctx.lineTo(120, h - 32)
    ctx.fill()
    ctx.fillStyle = '#c4483c'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.font = '800 38px "Baloo 2", system-ui, sans-serif'
    ctx.fillText(name, 34, 58)
    ctx.fillStyle = '#2b2140'
    ctx.font = '500 32px "DM Sans", system-ui, sans-serif'
    lines.forEach((l, i) => ctx.fillText(l, 34, 102 + i * 42))
  }, W, H, [name, text, lines])
  const width = 6.2
  return (
    <sprite position={p} center={[0.2, 0]} scale={[width, (width * H) / W, 1]} renderOrder={6}>
      <spriteMaterial map={tex} transparent depthWrite={false} depthTest={false} toneMapped={false} fog={false} />
    </sprite>
  )
}

interface TreeDef { x: number; z: number; s: number; t: number }
const FOLIAGE = ['#5fbf7a', '#7bd08a', '#4aa9a0', '#9bd96f', '#ffa07a']

/** Instanced low-poly trees. */
export function Trees({ trees, collide = true }: { trees: TreeDef[]; collide?: boolean }) {
  const trunk = useRef<THREE.InstancedMesh>(null)
  const low = useRef<THREE.InstancedMesh>(null)
  const high = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const d = new THREE.Object3D()
    const col = new THREE.Color()
    trees.forEach((t, i) => {
      d.rotation.set(0, i, 0)
      d.position.set(t.x, 1.1 * t.s, t.z)
      d.scale.set(0.35 * t.s, 2.2 * t.s, 0.35 * t.s)
      d.updateMatrix()
      trunk.current!.setMatrixAt(i, d.matrix)
      d.position.set(t.x, 3.4 * t.s, t.z)
      d.scale.set(1.8 * t.s, 1.5 * t.s, 1.8 * t.s)
      d.updateMatrix()
      low.current!.setMatrixAt(i, d.matrix)
      col.set(FOLIAGE[t.t % FOLIAGE.length])
      low.current!.setColorAt(i, col)
      d.position.set(t.x, 4.7 * t.s, t.z)
      d.scale.set(1.25 * t.s, 1.3 * t.s, 1.25 * t.s)
      d.updateMatrix()
      high.current!.setMatrixAt(i, d.matrix)
      col.offsetHSL(0, 0, 0.06)
      high.current!.setColorAt(i, col)
    })
    ;[trunk, low, high].forEach((r) => {
      r.current!.instanceMatrix.needsUpdate = true
      if (r.current!.instanceColor) r.current!.instanceColor.needsUpdate = true
    })
  }, [trees])
  const n = trees.length
  const isl = useContext(IslandCtx)
  useEffect(() => {
    if (!collide) return
    const cs = trees.map((t) => addCollider(isl.x + t.x, isl.z + t.z, 0.8 * t.s))
    return () => cs.forEach(removeCollider)
  }, [trees, collide, isl])
  if (!n) return null
  return (
    <>
      <instancedMesh ref={trunk} args={[G.cyl6, toon('#8a5a44'), n]} />
      <instancedMesh ref={low} args={[G.cone6, toon('#ffffff'), n]} />
      <instancedMesh ref={high} args={[G.cone6, toon('#ffffff'), n]} />
    </>
  )
}

const FLOWER = ['#ffd166', '#ff8fb1', '#ffffff', '#b69cff', '#ff7a66']
export function Flowers({ items }: { items: { x: number; z: number }[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const d = new THREE.Object3D()
    const col = new THREE.Color()
    items.forEach((f, i) => {
      d.position.set(f.x, 0.25, f.z)
      d.scale.setScalar(0.22 + ((i * 37) % 10) / 60)
      d.updateMatrix()
      ref.current!.setMatrixAt(i, d.matrix)
      col.set(FLOWER[i % FLOWER.length])
      ref.current!.setColorAt(i, col)
    })
    ref.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
  }, [items])
  if (!items.length) return null
  return <instancedMesh ref={ref} args={[G.ico, toon('#ffffff'), items.length]} />
}

/** Deterministic scatter inside an annulus, avoiding listed circles. */
export function scatter(seed: number, n: number, rMin: number, rMax: number, avoid: { x: number; z: number; r: number }[] = [], arc?: [number, number]) {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const out: { x: number; z: number; s: number; t: number }[] = []
  let guard = 0
  while (out.length < n && guard++ < n * 40) {
    const a = arc ? arc[0] + rnd() * (arc[1] - arc[0]) : rnd() * Math.PI * 2
    const r = rMin + rnd() * (rMax - rMin)
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (avoid.some((c) => Math.hypot(c.x - x, c.z - z) < c.r)) continue
    out.push({ x, z, s: 0.8 + rnd() * 0.7, t: Math.floor(rnd() * 5) })
  }
  return out
}

/** Spins/bobs its children. */
export function Spin({ children, speed = 1, bob = 0, p = [0, 0, 0] as V3, axis = 'y' }: { children: React.ReactNode; speed?: number; bob?: number; p?: V3; axis?: 'y' | 'z' }) {
  const ref = useRef<THREE.Group>(null)
  const ph = useMemo(() => Math.random() * 6, [])
  useFrame(({ clock }, dt) => {
    const g = ref.current
    if (!g) return
    if (axis === 'y') g.rotation.y += dt * speed
    else g.rotation.z += dt * speed
    if (bob) g.position.y = p[1] + Math.sin(clock.elapsedTime * 1.6 + ph) * bob
  })
  return <group ref={ref} position={p}>{children}</group>
}
