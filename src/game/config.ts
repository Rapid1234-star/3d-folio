import * as THREE from 'three'

export type IslandId = 'hub' | 'projects' | 'about' | 'skills' | 'contact' | 'resume' | 'secret' | 'experience' | 'education'
export type SectionId = Exclude<IslandId, 'hub'>

export interface IslandDef {
  id: IslandId
  name: string
  tag: string
  x: number
  z: number
  y: number
  r: number
  grass: string
  rock: string
  accent: string
}

export const ISLANDS: Record<IslandId, IslandDef> = {
  hub: { id: 'hub', name: 'Dawn Plaza', tag: 'Hub', x: 0, z: 0, y: 0, r: 40, grass: '#9fd88a', rock: '#c98f7a', accent: '#ffb347' },
  projects: { id: 'projects', name: 'Workshop Reef', tag: 'Projects', x: -150, z: -95, y: 7, r: 36, grass: '#8fd3a6', rock: '#b9806f', accent: '#3fd0c9' },
  about: { id: 'about', name: 'Lantern Hill', tag: 'About', x: 0, z: -195, y: 15, r: 34, grass: '#b5dc86', rock: '#c28a6b', accent: '#ffd166' },
  skills: { id: 'skills', name: 'Forge Terrace', tag: 'Skills', x: 160, z: -85, y: 7, r: 34, grass: '#a4d6b0', rock: '#b57b72', accent: '#ff7a66' },
  contact: { id: 'contact', name: 'Signal Dock', tag: 'Contact', x: 155, z: 125, y: -3, r: 32, grass: '#9ad9c5', rock: '#c0887a', accent: '#ff8fb1' },
  resume: { id: 'resume', name: 'Paper Mill', tag: 'Resume', x: -140, z: 130, y: 4, r: 30, grass: '#c7dc8a', rock: '#bd8670', accent: '#b69cff' },
  experience: { id: 'experience', name: 'Founders Grove', tag: 'Experience', x: -211, z: 19, y: 9, r: 32, grass: '#b8d880', rock: '#ba8268', accent: '#ff985a' },
  education: { id: 'education', name: 'Sunrise Campus', tag: 'Education', x: 219, z: 17, y: 5, r: 32, grass: '#a0dbac', rock: '#b88877', accent: '#77bcff' },
  secret: { id: 'secret', name: 'Starlit Observatory', tag: 'Secret', x: 5, z: 285, y: 12, r: 30, grass: '#9fb6e8', rock: '#8e7aa8', accent: '#9ff3ff' },
}

export const SECTION_ORDER: SectionId[] = ['projects', 'about', 'skills', 'education', 'contact', 'resume', 'experience']
export const ALL_ISLANDS = Object.values(ISLANDS)

export const GRAVITY = 38
export const STEP_UP = 1.6
export const FALL_Y = -70
export const CAR_RADIUS = 1.7

// Circuit world offset (a separate floating track)
export const CIRCUIT_ORIGIN = new THREE.Vector3(1200, 150, 0)
export const LAPS = 2

export const PALETTE = {
  peach: '#ffb199',
  coral: '#ff6f61',
  teal: '#2bb7b3',
  gold: '#ffd166',
  cream: '#fff1de',
  ink: '#2b2140',
  plum: '#5a3d73',
}
