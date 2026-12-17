import * as T from 'three'
import { Model, brass, cedar, cream, half, ink, iron, light, oak, pi, red, teal, type Pt } from './Model'
import { door, lodge, windowBay } from './Kit'

const hoop = new T.TorusGeometry(1, 0.043, 6, 32)
const dome = new T.SphereGeometry(1, 24, 9, 0, 2 * pi, 0, half)
const sail = new T.Shape()
sail.moveTo(0, 0)
sail.lineTo(1, 0.1)
sail.quadraticCurveTo(0.76, 0.56, 0, 1)
sail.closePath()
const canvas = new T.ExtrudeGeometry(sail, { depth: 0.06, bevelEnabled: false, curveSegments: 6 })

function gallery(m: Model, y: number, r: number) {
  m.tube(ink, [0, y, 0], r - 0.55, 0.6, r, 16)
  m.tube(brass, [0, y + 0.33, 0], r, 0.13, r, 16)
  m.radial(16, r - 0.18, () => {
    m.tube(iron, [0, y + 0.95, 0], 0.073, 1.23)
    m.box(ink, [0, y + 1.51, -0.06], [r * 0.4, 0.13, 0.13])
    m.detail(() => m.box(iron, [0, y + 0.92, -0.06], [r * 0.4, 0.09, 0.09]))
  })
}

function finial(m: Model, y: number) {
  m.tube(brass, [0, y + 0.95, 0], 0.13, 2.3, 0.06)
  m.egg('!' + light, [0, y + 2.17, 0], [0.24, 0.27, 0.24])
  m.box(red, [0.81, y + 1.57, 0], [1.64, 0.83, 0.09])
  m.box(brass, [1.97, y + 1.48, 0.14], [0.87, 0.81, 0.09], [0, -0.32, -0.15])
}

export function beacon(m: Model) {
  for (const [y, r, h, c] of [
    [0.16, 6.4, 0.66, iron],
    [0.62, 6.15, 0.32, cream],
    [1, 5.77, 0.54, red],
    [1.39, 5.44, 0.24, brass],
  ] as const)
    m.tube(c, [0, y, 0], r, h, r, 16)
  m.tube(red, [0, 5.5, 0], 3.9, 8.2, 3.1, 16)
  m.radial(8, 3.48, () => {
    m.box(cream, [0, 5.45, 0], [0.68, 8, 0.85], [-0.09, 0, 0])
    m.box(teal, [0, 1.87, 0.09], [1.25, 0.82, 1.26])
    m.box(brass, [0, 8.96, -0.23], [1.11, 0.53, 1.11])
    m.at([1.45, 0, -0.39], pi / 8, () => {
      m.box(ink, [0, 5.9, 0], [1.44, 4.21, 0.61], [-0.09, 0, 0])
      m.box('!' + light, [0, 5.9, 0.31], [1, 3.78, 0.15], [-0.09, 0, 0])
      for (const y of [5, 6.8]) m.box(cedar, [0, y, 0.44 - (y - 5.9) * 0.09], [1.12, 0.13, 0.12])
    })
  })
  gallery(m, 9.4, 4.95)
  m.tube(teal, [0, 11.2, 0], 3.89, 2.96, 1.3, 16)
  m.tube(ink, [0, 12.91, 0], 1.52, 0.5, 1.89, 16)
  m.tube('!' + light, [0, 13.23, 0], 1.7, 0.25, 1.7, 16)
}

/** Leave an open vertical shaft over the trigger, including during takeoff. */
export function lift(m: Model, open: boolean) {
  const signal = open ? '!#88ffed' : '!#ffba55'
  m.radial(24, 6.09, (i) => {
    m.box(i % 3 ? iron : cream, [0, 0.07, 0], [1.54, 0.23, 0.96])
    m.box(i % 2 ? signal : brass, [0, 0.2, 0], [1.22, 0.055, 0.23])
  })
  for (const s of [-1, 1])
    m.at([s * 7.63, 0, 0], 0, () => {
      m.tube(ink, [0, 0.6, 0], 1.84, 1.52, 1.5, 8)
      m.tube(brass, [0, 1.53, 0], 1.59, 0.34, 1.49, 8)
      m.tube(cream, [0, 6, 0], 1.21, 8.75, 0.82, 8)
      for (const z of [-1, 1]) {
        m.box(ink, [0, 6, z * 0.93], [1.35, 8.7, 0.51])
        for (let j = 0; j < 5; j++)
          for (const side of [-1, 1])
            m.box(signal, [side * 0.25, 2.5 + j * 1.47, z * 1.21], [0.68, 0.26, 0.16], [0, 0, -side * 0.56])
        m.rod(teal, [0, 1, z * 2.32], [0, 6, z * 0.42], 0.36, 0.18)
        m.tube(iron, [0, 0.44, z * 2.28], 0.65, 1.22, 0.51)
      }
      m.tube(teal, [0, 10.17, 0], 1.18, 0.69, 1.55, 8)
      m.tube(signal, [0, 10.77, 0], 1.32, 0.52, 1.32, 8)
      m.tube(ink, [0, 11.37, 0], 1.64, 0.7, 1, 8)
      m.jewel(signal, [0, 12.84, 0], [0.84, 1.53, 0.84])
      m.box(teal, [s * 1.52, 9.87, 0], [3.6, 0.32, 0.29])
      for (let i = 0; i < 6; i++)
        for (let j = 0; j < 4; j++)
          m.box((i + j) % 2 ? cream : ink, [s * (1.05 + i * 0.41), 9.52 - j * 0.41, 0], [0.41, 0.41, 0.14])
    })
}

export function liftRotor(m: Model) {
  m.radial(32, 6.53, (i) => {
    m.box(i % 4 ? teal : brass, [0, 0, 0], [1.27, 0.41, 0.53])
    m.box('!#bcffef', [0, -0.28, 0], [1.19, 0.14, 0.44])
    if (i % 4 === 0) m.jewel('!' + light, [0, 0.45, 0], [0.38, 0.72, 0.38])
  })
}

export function lighthouse(m: Model) {
  m.tube(iron, [0, 0.35, 0], 5.14, 1, 4.93, 16)
  for (let i = 0; i < 6; i++)
    m.tube(i % 2 ? red : cream, [0, 2.21 + i * 2.8, 0], 4.52 - i * 0.32, 2.8, 4.2 - i * 0.32, 16)
  door(m, 4.3)
  for (let i = 0; i < 8; i++)
    m.at([0, 5.19 + i * 1.53, 0], i * 1.22, () => {
      const z = 4.02 - i * 0.175
      m.tube(ink, [0, 0, z], 0.69, 0.32, 0.69, 12, [half, 0, 0])
      m.tube('!' + light, [0, 0, z + 0.18], 0.49, 0.12, 0.49, 12, [half, 0, 0])
    })
  gallery(m, 17.65, 4.29)
  m.tube('!#ffeaa9', [0, 19.83, 0], 1.96, 3.64, 1.96, 12)
  m.radial(8, 2.1, () => m.tube(ink, [0, 19.9, 0], 0.12, 3.95))
  m.tube(ink, [0, 21.79, 0], 3, 0.48, 3, 12)
  m.tube(teal, [0, 23.02, 0], 3.11, 2, 0.43, 12)
  finial(m, 24)
}

export function mill(m: Model) {
  m.tube(cream, [0, 6.22, 0], 5.55, 12.6, 3.91, 16)
  m.tube(iron, [0, 0.27, 0], 5.83, 0.89, 5.65, 16)
  door(m, 5.29, '#8861ae')
  m.radial(8, 4.69, (i) => {
    m.box(cedar, [0, 6.53, 0], [0.26, 12, 0.36], [-0.13, 0, 0])
    m.at([1.85, 0, -0.57], pi / 8, () => windowBay(m, 0, 9.4, 0, 1.3, 1.7))
    if (i !== 0 && i !== 7) m.at([2.03, 0, -0.14], pi / 8, () => windowBay(m, 0, 3, 0))
  })
  gallery(m, 6.16, 6.19)
  m.tube(cedar, [0, 12.46, 0], 5, 0.51, 5, 16)
  m.shape(dome, '#9474bd', [0, 12.57, 0], [5, 4.92, 5])
  m.rod(ink, [0, 13.24, 0], [0, 13.24, 6.83], 0.52)
  finial(m, 17.38)
}

export function blades(m: Model) {
  for (let i = 0; i < 4; i++)
    m.at([0, 0, 0], [0, 0, i * half], () => {
      m.box(cedar, [0, 5, 0], [0.32, 10, 0.36])
      m.box(i % 2 ? cream : '#dcc8ff', [1.16, 6.35, 0], [2.12, 7.12, 0.14])
      m.box(oak, [2.21, 6.36, 0], [0.14, 7.34, 0.24])
      for (let j = 0; j <= 7; j++) m.box(oak, [1.11, 2.9 + j, 0.13], [2.44, 0.1, 0.15])
      m.rod(cedar, [0, 0.63, 0], [2.2, 2.92, 0], 0.09)
    })
  m.tube(ink, [0, 0, 0.18], 1, 0.82, 1, 12, [half, 0, 0])
  m.tube(brass, [0, 0, 0.66], 0.63, 0.36, 0.55, 12, [half, 0, 0])
}

export function crane(m: Model) {
  m.box(iron, [0, 0.48, 0], [4.6, 1.36, 4.6])
  m.radial(4, 1.31, () => {
    m.box(brass, [1.31, 7, 0], [0.32, 14, 0.32])
    for (let j = 0; j < 5; j++) m.rod(brass, [-1.31, 1 + j * 2.6, 0], [1.31, 3.6 + j * 2.6, 0], 0.13)
  })
  m.tube(ink, [0, 14, 0], 2.25, 0.62, 2.25, 12)
  for (const z of [-0.65, 0.65]) {
    for (const y of [14.6, 15.96]) m.box(brass, [2.5, y, z], [14, 0.24, 0.21])
    for (let i = 0; i < 10; i++)
      m.box(brass, [-3.81 + i * 1.4, 15.26, z], [0.15, 1.97, 0.15], [0, 0, i % 2 ? 0.79 : -0.79])
  }
  m.box(iron, [-3.51, 13.9, 0], [2.23, 1.75, 2.61])
  m.box(teal, [1.1, 12, 1.89], [2.84, 3.51, 2.06])
  m.box('!' + light, [1.1, 12.6, 2], [2.92, 1.58, 2.11])
  m.box(ink, [1.1, 13.7, 2], [3.3, 0.36, 2.52])
  for (const x of [-4, 0, 9]) m.rod(iron, [0, 19.5, 0], [x, 16, 0], 0.091)
  for (const x of [7.8, 8.2]) m.rod(ink, [x, 15, 0], [x, 9, 0], 0.063)
  m.box(red, [8, 9, 0], [0.92, 0.95, 0.91])
  for (const s of [-1, 1]) m.rod(cedar, [8, 9, 0], [8 + s * 1.11, 7, 0], 0.07)
  m.box(teal, [8, 6, 0], [2.6, 2, 2.42])
  for (const s of [-1, 1]) m.box(brass, [8 + s * 0.83, 6, 0], [0.17, 2.1, 2.52])
}

export function foundry(m: Model) {
  lodge(m, 13, 9, 5.74, '#bf7c62', iron, true)
  for (const s of [-1, 1]) {
    const x = s * 4.4
    m.tube(cedar, [x, 6, -3], 1.54, 12, 1.14)
    m.tube(iron, [x, 12.2, -3], 1.27, 0.68, 1.44)
    for (let i = 0; i < 3; i++) m.tube(ink, [x, 8.35 + i * 1.44, -3], 1.43 - i * 0.05, 0.28)
  }
  m.box(ink, [0, 1.99, 4.98], [5, 4, 0.6])
  m.box('!#f4541a', [0, 1.5, 5.31], [3.92, 2.78, 0.13])
  for (let i = -3; i <= 3; i++) m.box(iron, [i * 0.57, 1, 5.74], [0.14, 1.95, 0.17])
  m.box(iron, [0, 0.29, 5.55], [5.5, 0.61, 1.88])
  m.tube(oak, [4.3, 0.72, 6.21], 1.08, 1.44)
  m.box(ink, [4.3, 1.83, 6.21], [1.24, 0.84, 0.92])
  m.box(iron, [4.3, 2.39, 6.21], [2.32, 0.4, 1.06])
  m.rod(iron, [3.31, 2.4, 6.21], [2.31, 2.4, 6.21], 0.33, 0.05)
}

export function clockTower(m: Model) {
  m.box('#d28a6b', [0, 8, 0], [5.34, 16, 5.34])
  for (const y of [8.6, 10.8, 15.8]) m.box(cream, [0, y, 0], [6.1, 0.43, 6.1])
  m.radial(4, 2.75, () => {
    m.box(cream, [-2.64, 12, 0], [0.34, 7.5, 0.38])
    m.tube(ink, [0, 13.24, 0], 2, 0.38, 2, 24, [half, 0, 0])
    m.tube('!' + cream, [0, 13.24, 0.21], 1.73, 0.1, 1.73, 24, [half, 0, 0])
    for (let i = 0; i < 12; i++)
      m.at([0, 13.24, 0.29], [0, 0, (i * pi) / 6], () => m.box(cedar, [0, 1.41, 0], [0.1, 0.34, 0.1]))
    m.rod(ink, [0, 13.24, 0.31], [0.41, 14.47, 0.31], 0.084)
    m.rod(ink, [0, 13.24, 0.31], [-0.87, 13.64, 0.31], 0.11)
  })
  m.tube(teal, [0, 18.38, 0], 4.74, 4.92, 0.61, 4, [0, pi / 4, 0])
  finial(m, 20.84)
}

export function observatory(m: Model) {
  m.tube(cream, [0, 3.65, 0], 7.24, 7.5, 7.24, 20)
  m.tube(iron, [0, 0.42, 0], 7.54, 1.22, 7.48, 20)
  door(m, 7.13, iron)
  m.radial(10, 7.12, (i) => {
    if (i) windowBay(m, 0, 3.7, 0, 1.84, 3.22)
  })
  gallery(m, 7.52, 8)
  m.shape(dome, ink, [0, 7.79, 0], [7.1, 7.1, 7.1])
  m.radial(12, 0, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i * pi) / 12,
        b = a + pi / 12
      m.rod(
        brass,
        [0, 7.79 + 7.1 * Math.sin(a), 7.1 * Math.cos(a)],
        [0, 7.79 + 7.1 * Math.sin(b), 7.1 * Math.cos(b)],
        0.09,
      )
    }
  })
  m.at([0, 8, 0], [-0.6, -0.38, 0], () => {
    for (const [z, r, h, c] of [
      [6, 2.1, 4, iron],
      [8, 2.41, 0.62, brass],
      [10, 1.79, 4, teal],
      [12, 2, 0.8, brass],
      [12.43, 1.72, 0.16, '!#80e9ff'],
    ] as const)
      m.tube(c, [0, 0, z], r, h, r, 16, [half, 0, 0])
  })
}

export function boat(m: Model) {
  for (const [y, r, c] of [
    [-0.12, 0.8, teal],
    [0.29, 0.93, cream],
    [0.7, 1, red],
  ] as const) {
    const hull = new T.CylinderGeometry(r + 0.07, r, 0.43, 12)
    m.shape(hull, c, [0, y, 0], [5.8, 1, 2.1])
  }
  m.box(oak, [0, 0.92, 0], [7.44, 0.1, 2.32])
  m.tube(cedar, [0, 6, 0], 0.16, 11, 0.08)
  m.shape(canvas, cream, [0.21, 1.58, 0], [4.18, 9, 1])
  m.shape(canvas, teal, [-0.18, 1.92, 0], [3.62, 7, 1], [0, pi, 0])
  m.box(red, [0.93, 11.05, 0], [1.81, 0.76, 0.11])
  for (const s of [-1, 1]) {
    const p: Pt = [-1.4, 0.73, s * 2.07]
    m.shape(hoop, cream, p, [0.82, 0.82, 3])
  }
}
