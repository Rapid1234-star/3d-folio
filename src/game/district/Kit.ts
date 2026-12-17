import * as T from 'three'
import { Model, brass, cedar, cream, half, ink, iron, light, oak, pi, red, teal } from './Model'

const gableShape = new T.Shape()
gableShape.moveTo(-0.5, 0)
gableShape.lineTo(0, 1)
gableShape.lineTo(0.5, 0)
gableShape.closePath()
const gable = new T.ExtrudeGeometry(gableShape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)

export function windowBay(m: Model, x: number, y: number, z: number, w = 1.55, h = 1.85) {
  m.box(cedar, [x, y, z], [w + 0.3, h + 0.3, 0.24])
  m.box('!' + light, [x, y, z + 0.13], [w, h, 0.05])
  m.detail(() => {
    m.box(ink, [x, y, z + 0.2], [0.09, h, 0.12])
    m.box(ink, [x, y + 0.18, z + 0.2], [w, 0.1, 0.12])
    m.box(cream, [x, y - h / 2 - 0.1, z + 0.15], [w + 0.55, 0.2, 0.5])
    m.box(cream, [x, y + h / 2 + 0.1, z + 0.1], [w + 0.42, 0.16, 0.38])
  })
}

export function door(m: Model, z: number, c = teal) {
  m.box(cedar, [0, 1.86, z], [2.58, 3.72, 0.38])
  m.box(c, [0, 1.74, z + 0.21], [2.16, 3.4, 0.16])
  m.box(iron, [0, 0.14, z + 0.68], [3.5, 0.28, 1.7])
  m.box(cream, [0, 0.32, z + 0.45], [3.1, 0.2, 1.2])
  m.tube(brass, [0, 2.62, z + 0.32], 0.54, 0.12, 0.54, 12, [half, 0, 0])
  m.tube('!' + light, [0, 2.62, z + 0.4], 0.42, 0.08, 0.42, 12, [half, 0, 0])
  m.detail(() => {
    for (const s of [-1, 1]) m.box(cedar, [s * 0.48, 1.22, z + 0.31], [0.8, 1.26, 0.06])
    m.egg(brass, [0.81, 1.72, z + 0.44], [0.14, 0.14, 0.15])
  })
}

export function awning(m: Model, y: number, z: number, w: number, c: string) {
  const n = Math.floor(w / 0.74) | 1
  for (let i = 0; i < n; i++) {
    const x = w * ((i + 0.5) / n - 0.5),
      paint = i % 2 ? cream : c
    m.box(paint, [x, y, z + 0.96], [w / n, 0.16, 2.18], [0.35, 0, 0])
    m.box(paint, [x, y - 0.53, z + 1.96], [w / n, 0.38, 0.13])
    m.detail(() => m.tube(paint, [x, y - 0.7, z + 1.96], w / n / 2, 0.13, w / n / 2, 10, [half, 0, 0]))
  }
  for (const s of [-1, 1]) m.rod(cedar, [s * w * 0.46, y - 1.6, z], [s * w * 0.46, y - 0.45, z + 1.93], 0.078)
}

/** Local +Z is the storefront; the back and alley sides also face drivable space. */
export function lodge(
  m: Model,
  w: number,
  d: number,
  h: number,
  wall: string,
  roof: string,
  bay = false,
  rise = 3,
  doorColor = roof,
) {
  const x = w / 2,
    z = d / 2,
    pitch = Math.atan2(rise, x),
    run = Math.hypot(rise, x) + 0.72
  m.box(wall, [0, h / 2, 0], [w, h, d])
  m.box(iron, [0, 0.12, 0], [w + 0.55, 1.04, d + 0.55])
  m.box(cream, [0, 0.71, 0], [w + 0.32, 0.22, d + 0.32])
  m.shape(gable, wall, [0, h, 0], [w, rise, d])
  for (const s of [-1, 1]) {
    m.box(
      roof,
      [s * run * 0.5 * Math.cos(pitch), h + rise - 0.5 * run * Math.sin(pitch), 0],
      [run, 0.42, d + 1.5],
      [0, 0, -s * pitch],
    )
    m.box(cedar, [0, h - 0.28, s * z], [w + 0.52, 0.36, 0.35])
    m.at([s * x, 0, 0], s * half, () => {
      for (const i of [-1, 1]) {
        m.box(cedar, [i * z, h / 2, 0], [0.39, h, 0.42])
        windowBay(m, i * z * 0.48, 2.75, 0)
      }
      m.box(cedar, [0, h - 0.44, 0], [d, 0.29, 0.33])
      if (h > 7) for (const i of [-1, 1]) windowBay(m, i * z * 0.48, h - 2, 0)
    })
    m.at([0, 0, s * z], s === 1 ? 0 : pi, () => {
      for (const i of [-1, 1]) {
        windowBay(m, i * x * 0.68, 2.7, 0, w > 11 ? 2 : 1.45)
        m.rod(cream, [0, h + rise, 0.81], [i * (x + 0.59), h - (0.59 * rise) / x, 0.81], 0.19)
        if (h > 7) windowBay(m, i * x * 0.68, h - 2, 0)
      }
      m.tube(cedar, [0, h + rise * 0.36, 0.09], 0.8, 0.22, 0.8, 12, [half, 0, 0])
      m.tube('!' + light, [0, h + rise * 0.36, 0.22], 0.59, 0.1, 0.59, 12, [half, 0, 0])
    })
    m.detail(() => {
      for (let i = 1; i <= 6; i++)
        m.box(
          roof,
          [(s * (x + 0.53) * i) / 6, h + rise + 0.24 - ((rise + (0.53 * rise) / x) * i) / 6, 0],
          [0.16, 0.13, d + 1.54],
          [0, 0, -s * pitch],
        )
      for (let j = -z; j <= z; j += 1.5)
        m.box(oak, [s * (x + 0.22), h - 0.62, j], [0.84, 0.24, 0.24], [0, 0, -s * pitch])
    })
  }
  m.rod(cedar, [0, h + rise + 0.2, -z - 0.88], [0, h + rise + 0.2, z + 0.88], 0.32)
  if (bay) {
    m.box(ink, [0, 2.12, z + 0.12], [5.26, 4.24, 0.4])
    for (let i = 0; i < 9; i++) m.box(i === 6 ? '!' + light : iron, [0, 0.22 + i * 0.44, z + 0.33], [4.85, 0.4, 0.16])
    for (const s of [-1, 1]) m.box(brass, [s * 2.56, 2, z + 0.36], [0.18, 4, 0.12])
  } else door(m, z, doorColor)
  awning(m, 4.44, z, bay ? 6.2 : 4.4, roof)
  for (let i = 0; i < 4; i++) {
    m.box(i % 2 ? '#dfaf89' : '#ebc59b', [0, 0.018, z + 1 + i * 0.91], [bay ? 5.7 : 3.17, 0.094, 0.84])
  }
  m.detail(() => {
    for (const side of [-1, 1]) {
      const offset = side * x * 0.68
      m.box(oak, [offset, 1.31, z + 0.37], [2.26, 0.53, 0.84])
      m.box(cedar, [offset, 1.55, z + 0.37], [2.39, 0.14, 0.94])
      for (let i = -2; i <= 2; i++) {
        m.jewel(i % 2 ? '#699549' : '#92b352', [offset + i * 0.41, 1.73, z + 0.5], [0.34, 0.39, 0.33])
        m.jewel(i % 2 ? red : brass, [offset + i * 0.41, 1.97, z + 0.68], [0.18, 0.18, 0.16])
      }
    }
  })
  m.box(cedar, [-x * 0.65, h + 1.5, -z * 0.58], [1.22, 4.7, 1.32])
  m.box(ink, [-x * 0.65, h + 3.87, -z * 0.58], [1.58, 0.44, 1.7])
  m.box(oak, [-x * 0.65, h + 3.46, -z * 0.58], [1.36, 0.25, 1.49])
}

export function lamp(m: Model, h = 4.8, c = light) {
  m.tube(ink, [0, h / 2, 0], 0.18, h, 0.11, 8)
  m.tube(iron, [0, 0.42, 0], 0.46, 1.1, 0.27, 8)
  for (const y of [0.94, h - 1, h - 0.22]) m.tube(brass, [0, y, 0], 0.22, 0.16)
  m.tube(ink, [0, h, 0], 0.32, 0.36, 0.63, 6)
  m.tube('!' + c, [0, h + 0.67, 0], 0.48, 1, 0.56, 6)
  m.tube(teal, [0, h + 1.44, 0], 0.81, 0.56, 0.16, 6)
  m.jewel(brass, [0, h + 1.86, 0], [0.18, 0.35, 0.18])
  m.detail(() => m.radial(6, 0.49, () => m.rod(ink, [0, 0.16 + h, -0.02], [0, 1.22 + h, 0.08], 0.043)))
}

export function crate(m: Model, x: number, z: number, y = 0) {
  m.at([x, y, z], 0.12, () => {
    m.box(oak, [0, 0.76, 0], [1.48, 1.52, 1.48])
    m.radial(4, 0.76, () => {
      m.box(cedar, [0.73, 0.78, 0], [0.16, 1.46, 0.13])
      for (const h of [0.1, 1.45]) m.box('#e29b60', [0, h, 0], [1.64, 0.2, 0.18])
      m.detail(() => m.box('#e29b60', [0, 0.77, 0.04], [1.78, 0.18, 0.12], [0, 0, 0.71]))
    })
  })
}

export function barrel(m: Model, x: number, z: number) {
  for (const s of [-1, 1]) {
    m.tube(oak, [x, 0.86 + s * 0.43, z], s > 0 ? 0.84 : 0.67, 0.86, s > 0 ? 0.67 : 0.84)
    for (const a of [0.34, 0.72]) m.tube(iron, [x, 0.86 + s * a, z], 0.89 - a * 0.19, 0.13)
  }
  m.tube(cedar, [x, 1.73, z], 0.57, 0.04)
  m.tube(brass, [x + 0.25, 1.77, z], 0.11, 0.07)
}

export function bench(m: Model) {
  for (const s of [-1, 1]) {
    for (const z of [-0.45, 0.45]) m.box(ink, [s * 1.42, 0.44, z], [0.24, 0.92, 0.22])
    m.box(iron, [s * 1.42, 0.86, 0], [0.26, 0.2, 1.3])
    m.box(ink, [s * 1.42, 1.49, -0.6], [0.18, 1.54, 0.2], [-0.15, 0, 0])
  }
  for (let i = 0; i < 3; i++) {
    m.box(oak, [0, 1, 0.44 - i * 0.44], [4, 0.16, 0.39])
    m.box(i === 2 ? brass : oak, [0, 1.31 + i * 0.38, -0.45 - i * 0.055], [4, 0.33, 0.14], [-0.15, 0, 0])
  }
}

export function stall(m: Model, c = red) {
  for (const s of [-1, 1]) {
    m.box(cedar, [s * 2.42, 2, 0], [0.18, 4, 0.22])
    m.tube(ink, [s * 2.58, 0.68, 0], 0.66, 0.22, 0.66, 12, [0, 0, half])
    m.tube(brass, [s * 2.58, 0.68, 0], 0.21, 0.29, 0.21, 8, [0, 0, half])
  }
  m.box(cedar, [0, 0.94, 0], [4.9, 1.05, 1.95])
  m.box(oak, [0, 1.49, 0], [5.34, 0.2, 2.34])
  m.box(c, [0, 0.94, 1], [4.55, 0.76, 0.08])
  awning(m, 4, -0.15, 5.7, c)
  m.box(c, [0, 4.1, -0.75], [5.7, 0.16, 1.66], [-0.34, 0, 0])
  m.detail(() => {
    for (let i = -3; i <= 3; i++)
      for (let j = -1; j <= 1; j++)
        m.egg(i < 0 ? red : i === 0 ? '#a4c557' : brass, [i * 0.62, 1.86, j * 0.63], [0.33, 0.32, 0.31])
  })
}
