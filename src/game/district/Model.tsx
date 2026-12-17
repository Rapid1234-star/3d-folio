import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as T from 'three'
import { live } from '../../store'

export type Pt = [number, number, number]
export const pi = Math.PI,
  half = pi / 2,
  tau = pi * 2
export const cream = '#ffedce',
  ink = '#34314b',
  iron = '#48516a',
  brass = '#ffb653',
  oak = '#aa6144',
  cedar = '#773f38',
  teal = '#299f9b',
  red = '#e85b49',
  light = '#ffdb8c'
const cube = new T.BoxGeometry()
const oval = new T.SphereGeometry(1, 9, 6)
const gem = new T.OctahedronGeometry()
const tubes = new Map<string, T.BufferGeometry>()
const up = new T.Vector3(0, 1, 0)
const v = new T.Vector3(),
  color = new T.Color()
const zero: Pt = [0, 0, 0]

/** Bake each rigid assembly once. Keep indexed vertices; flat normals come from the shader. */
class Batch {
  positions: number[] = []
  colors: number[] = []
  indices: number[] = []
  append(g: T.BufferGeometry, transform: T.Matrix4, paint: string) {
    const a = g.attributes.position,
      start = this.positions.length / 3
    color.set(paint)
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyMatrix4(transform)
      this.positions.push(v.x, v.y, v.z)
      // Contact shade at the foot of each piece and along the ground.
      const ao =
        (0.88 + Math.min(0.12, Math.max(-0.12, a.getY(i) * 0.23))) *
        (0.73 + 0.27 * T.MathUtils.smoothstep(v.y, -0.3, 0.65))
      this.colors.push(color.r * ao, color.g * ao, color.b * ao)
    }
    const idx = g.index
    for (let i = 0; i < (idx?.count ?? a.count); i++) this.indices.push(start + (idx ? idx.getX(i) : i))
  }
  finish() {
    if (!this.indices.length) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

export class Model {
  private frame = new T.Matrix4()
  private solid = new Batch()
  private trim = new Batch()
  private lights = new Batch()
  private target = this.solid
  detail(draw: () => void) {
    const saved = this.target
    this.target = this.trim
    draw()
    this.target = saved
  }
  at(p: Pt, r: Pt | number, draw: () => void) {
    const saved = this.frame
    this.frame = new T.Matrix4().makeRotationFromEuler(new T.Euler(...(typeof r === 'number' ? ([0, r, 0] as Pt) : r)))
    this.frame.setPosition(...p).premultiply(saved)
    draw()
    this.frame = saved
  }
  radial(count: number, radius: number, draw: (i: number) => void) {
    for (let i = 0; i < count; i++) {
      const a = (tau * i) / count
      this.at([Math.sin(a) * radius, 0, Math.cos(a) * radius], a, () => draw(i))
    }
  }
  shape(g: T.BufferGeometry, c: string, p: Pt, scale: Pt, r: Pt = zero) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...r))
    m.scale(v.set(...scale))
      .setPosition(...p)
      .premultiply(this.frame)
    const lit = c.startsWith('!')
    ;(lit ? this.lights : this.target).append(g, m, lit ? c.slice(1) : c)
  }
  box(c: string, p: Pt, size: Pt, r?: Pt) {
    this.shape(cube, c, p, size, r)
  }
  egg(c: string, p: Pt, size: Pt, r?: Pt) {
    this.shape(oval, c, p, size, r)
  }
  jewel(c: string, p: Pt, size: Pt) {
    this.shape(gem, c, p, size)
  }
  tube(c: string, p: Pt, radius: number, h: number, top = radius, n = 10, r?: Pt) {
    const ratio = top / radius,
      key = `${ratio}:${n}`
    if (!tubes.has(key)) tubes.set(key, new T.CylinderGeometry(ratio, 1, 1, n))
    this.shape(tubes.get(key)!, c, p, [radius, h, radius], r)
  }
  rod(c: string, a: Pt, b: Pt, radius: number, top = radius) {
    const p = new T.Vector3(...a),
      d = new T.Vector3(...b).sub(p)
    const center = p.addScaledVector(d, 0.5).toArray() as Pt
    const h = d.length()
    const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize()))
    this.tube(c, center, radius, h, top, 6, [e.x, e.y, e.z])
  }
  finish() {
    return { solid: this.solid.finish(), trim: this.trim.finish(), lights: this.lights.finish() }
  }
}
export function bake(draw: (m: Model) => void) {
  const m = new Model()
  draw(m)
  return m.finish()
}
export type Assembly = ReturnType<typeof bake>
const matte = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82 })
const lamps = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
const center = new T.Vector3()
export function ModelMesh({ model }: { model: Assembly }) {
  const trim = useRef<T.Mesh>(null)
  useEffect(
    () => () => {
      model.solid?.dispose()
      model.trim?.dispose()
      model.lights?.dispose()
    },
    [model],
  )
  useFrame(({ camera }) => {
    if (model.lights) lamps.color.setScalar(1.05 + 0.8 * T.MathUtils.smoothstep(Math.abs(live.hour - 12), 5, 8))
    if (trim.current)
      trim.current.visible = trim.current.getWorldPosition(center).distanceToSquared(camera.position) < 90 ** 2
  })
  return (
    <>
      {model.solid && <mesh geometry={model.solid} material={matte} castShadow receiveShadow />}
      {model.trim && <mesh ref={trim} geometry={model.trim} material={matte} castShadow receiveShadow />}
      {model.lights && <mesh geometry={model.lights} material={lamps} />}
    </>
  )
}
