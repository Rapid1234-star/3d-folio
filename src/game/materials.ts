import * as THREE from 'three'

// Matte paint with a faint, light-dependent edge on grazing facets.
function paint(options: THREE.MeshStandardMaterialParameters) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.8, ...options })
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += edge * edge * edge * reflectedLight.indirectDiffuse * 0.32;
      #include <opaque_fragment>
    `)
  }
  return material
}

export const toonVertex = paint({ vertexColors: true, side: THREE.DoubleSide })

/** Faceted (flat-shaded) copy of a geometry for the low-poly look. */
export function flat<T extends THREE.BufferGeometry>(g: T): THREE.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g
  f.computeVertexNormals()
  return f
}

export function wedge(w: number, len: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-len / 2, 0)
  s.lineTo(len / 2, 0)
  s.lineTo(len / 2, h)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
  g.translate(0, 0, -w / 2)
  g.rotateY(-Math.PI / 2)
  return g
}

const toonCache = new Map<string, THREE.MeshStandardMaterial>()
export function toon(color: string, { flat = false }: { flat?: boolean } = {}) {
  const key = `${color}|${flat}`
  let m = toonCache.get(key)
  if (!m) {
    m = paint({ color, flatShading: flat })
    toonCache.set(key, m)
  }
  return m
}

const glowCache = new Map<string, THREE.MeshBasicMaterial>()
/** Unlit emissive-looking material; values >1 push into bloom. */
export function glow(color: string, boost = 1.6, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${color}|${boost}|${opacity}`
  let m = glowCache.get(key)
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost), toneMapped: false, transparent: opacity < 1, opacity })
    glowCache.set(key, m)
  }
  return m
}

// shared geometries
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl6: flat(new THREE.CylinderGeometry(1, 1, 1, 6)),
  cyl8: flat(new THREE.CylinderGeometry(1, 1, 1, 8)),
  cyl12: flat(new THREE.CylinderGeometry(1, 1, 1, 12)),
  cone6: flat(new THREE.ConeGeometry(1, 1, 6)),
  cone8: flat(new THREE.ConeGeometry(1, 1, 8)),
  ico: new THREE.IcosahedronGeometry(1, 0),
  ico1: flat(new THREE.IcosahedronGeometry(1, 1)),
  oct: new THREE.OctahedronGeometry(1, 0),
  torus: new THREE.TorusGeometry(1, 0.12, 6, 24),
  sphere: new THREE.SphereGeometry(1, 12, 10),
  dome: new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
}
