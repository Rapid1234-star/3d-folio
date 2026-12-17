import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, Mesh, type Material, type Object3D } from 'three'

function solid(m: Material) {
  return m.depthWrite && !m.transparent && !('isShaderMaterial' in m) && m.type !== 'MeshBasicMaterial'
}

/** Observe new subtrees, including late GLTF loads and garage model swaps. */
export function ShadowWorld({ children }: { children: ReactNode }) {
  const root = useRef<Group>(null)
  useLayoutEffect(() => {
    const group = root.current!
    // R3F attaches nested JSX materials after dispatching childadded. Batch
    // additions until the commit ends so the final material is available.
    const pending = new Set<Object3D>()
    function added({ child }: { child: Object3D }) {
      if (!pending.size) queueMicrotask(() => {
        pending.forEach(node => node.traverse(attach))
        pending.clear()
      })
      pending.add(child)
    }
    function removed({ child }: { child: Object3D }) { child.traverse(detach) }
    function attach(node: Object3D) {
      node.addEventListener('childadded', added)
      node.addEventListener('childremoved', removed)
      if (!(node instanceof Mesh) || node.userData.noShadow) return
      const mat = node.material
      if (!(Array.isArray(mat) ? mat.some(solid) : solid(mat))) return
      node.receiveShadow = true
      if (!node.userData.receiveOnly && node.geometry.type !== 'PlaneGeometry') node.castShadow = true
    }
    function detach(node: Object3D) {
      pending.delete(node)
      node.removeEventListener('childadded', added)
      node.removeEventListener('childremoved', removed)
    }
    group.traverse(attach)
    return () => {
      pending.clear()
      group.traverse(detach)
    }
  }, [])
  return <group ref={root}>{children}</group>
}

declare global {
  interface Window {
    __perf?: { fps: number; calls: number; drawCalls: number; triangles: number; dpr: number }
  }
}

export function DevPerf() {
  const gl = useThree(s => s.gl)
  const sample = useRef({ frames: 0, seconds: 0 })
  useLayoutEffect(() => {
    const reset = gl.info.autoReset
    gl.info.autoReset = false
    window.__perf = { fps: 0, calls: 0, drawCalls: 0, triangles: 0, dpr: gl.getPixelRatio() }
    return () => {
      gl.info.autoReset = reset
      delete window.__perf
    }
  }, [gl])
  // Read the previous whole frame, including shadow maps and all composer passes.
  useFrame((_, dt) => {
    const s = sample.current
    s.frames++
    s.seconds += dt
    if (s.seconds >= 0.5 && window.__perf) {
      const { calls, triangles } = gl.info.render
      Object.assign(window.__perf, {
        fps: Math.round(s.frames / s.seconds), calls, drawCalls: calls, triangles, dpr: gl.getPixelRatio(),
      })
      s.frames = s.seconds = 0
    }
    gl.info.reset()
  }, -100)
  return null
}
