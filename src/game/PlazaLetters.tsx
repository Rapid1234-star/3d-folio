import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ExtrudeGeometry, Group, MeshStandardMaterial, Shape, Vector2, MathUtils } from 'three'
import { car } from './carPhysics'
import { sfx } from '../audio'
import { currentUi, useStore } from '../store'

// Hand-drawn sign painter's alphabet. Each glyph is a separate bouncing body.
const outlines: Record<string, number[][]> = {
  A: [[0,0, 2,10, 6,10, 8,0, 5.5,0, 5,2, 3,2, 2.5,0], [3.25,4, 4,7.7, 4.75,4]],
  Y: [[3,0, 3,4, 0,10, 2.8,10, 4.2,6.7, 5.7,10, 8.4,10, 5.4,4, 5.4,0]],
  N: [[0,0, 0,10, 2.3,10, 5.6,4.6, 5.6,10, 8,10, 8,0, 5.7,0, 2.4,5.4, 2.4,0]],
  D: [[0,0, 0,10, 5,10, 8,7.5, 8,2.5, 5,0], [2.5,2.2, 4.3,2.2, 5.5,3.4, 5.5,6.6, 4.3,7.8, 2.5,7.8]],
  E: [[0,0, 0,10, 7.5,10, 7.5,7.8, 2.5,7.8, 2.5,6, 6.5,6, 6.5,4, 2.5,4, 2.5,2.2, 7.5,2.2, 7.5,0]],
  S: [[0,0, 0,2.2, 5.5,2.2, 5.5,3.8, 1.4,4.4, 0,5.8, 0,8.6, 1.4,10, 8,10, 8,7.8, 2.5,7.8, 2.5,6.2, 6.6,5.6, 8,4.2, 8,1.4, 6.6,0]],
  I: [[1,0, 1,2, 2.7,2, 2.7,8, 1,8, 1,10, 7,10, 7,8, 5.3,8, 5.3,2, 7,2, 7,0]],
}
function path(coords: number[]) {
  const points = []
  for (let i=0; i<coords.length; i+=2) points.push(new Vector2((coords[i]-4)*.185, (coords[i+1]-5)*.21))
  return new Shape(points)
}
const glyphs = Object.fromEntries(Object.entries(outlines).map(([key, [outer, ...holes]]) => {
  const shape = path(outer)
  shape.holes = holes.map(path)
  return [key, new ExtrudeGeometry(shape, {depth:.62, bevelSegments:3, bevelSize:.043, bevelThickness:.055}).center()]
}))
const face = new MeshStandardMaterial({color:'#fff2b6',roughness:.55})
const paints = ['#c2482d','#167577'].map(color=>[face,new MeshStandardMaterial({color})])

export function PlazaLetters() {
  const root = useRef<Group>(null)
  const awarded = useRef(false)
  const letters = useMemo(()=>Array.from('AAYANDESAI', (key,i)=>({
    key, x:4.4+(i-4.5)*1.79+(i<5?-.54:.54), vx:0, vy:0, vz:0, age:0,
  })), [])
  useFrame((_,delta)=>{
    const st = useStore.getState()
    if (st.mode !== 'hub' || currentUi(st).simFrozen) return
    const dt=Math.min(.05,delta)
    let impact=false
    letters.forEach((body,i)=>{
      const mesh=root.current!.children[i]
      const p=mesh.position
      if(!body.age){
        const struck = Math.abs(car.speed) > 3 && car.y < 2 && Math.hypot(car.x - body.x, car.z - 12) < 2.65
        const chain = letters.some((other, j) => Math.abs(j - i) === 1 && other.age > 0.08 && other.age < 0.28)
        if (!struck && !chain) return
        body.vx=car.vx*.3+(p.x-car.x)*4
        body.vz=car.vz*.38
        body.vy=9+i%3*2
        body.age=dt
        impact=true
      }
      body.age+=dt
      if(body.age<3){
        body.vy-=26*dt
        p.x+=body.vx*dt
        p.y+=body.vy*dt
        p.z+=body.vz*dt
        if(p.y<.38){
          p.y=.38
          body.vy=Math.abs(body.vy)*.38
          body.vx*=.68
          body.vz*=.68
        }
        mesh.rotation.x=Math.min(Math.PI*1.5,body.age*4)
        mesh.rotation.y=body.age*(i%2?1:-1)
      } else {
        if(Math.hypot(car.x-body.x,car.z-12)<4) return
        const k=MathUtils.smoothstep(body.age,3,4)
        p.lerp({x:body.x,y:1.1,z:12},k)
        mesh.rotation.x*=1-k
        mesh.rotation.y*=1-k
        if(k===1) body.age=0
      }
    })
    if (impact) sfx.bump()
    if (!awarded.current && letters.every((body) => body.age > 0.2)) {
      awarded.current = true
      useStore.getState().unlock('name')
    }
  })
  return <group ref={root} dispose={null}>
    {letters.map(({key,x},i)=><mesh key={i} position={[x,1.1,12]} geometry={glyphs[key]} material={paints[Number(i>=5)]} />)}
  </group>
}
