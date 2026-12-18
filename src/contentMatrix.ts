import { SECTIONS } from './content'
import { SECTION_ORDER, type SectionId } from './game/config'

/** Keep the source structured so no copy or URLs need to be transcribed. */
export const kiosks = [...SECTION_ORDER, 'secret' as const].map(district => {
  const { title, kicker, lede, blocks, links } = SECTIONS[district]
  return {
    id: district, district, kind: 'kiosk', source: `SECTIONS.${district}`,
    text: { title, kicker, lede, blocks: district === 'secret' ? [] : blocks, links },
  } as const
})

const covers = ['internship', 'resume', 'shield', 'detection', 'snake']
export const projects = SECTIONS.projects.blocks.map((text, i) => ({
  id: `project-${covers[i]}`, district: 'projects', kind: 'project',
  source: `SECTIONS.projects.blocks.${i}`, text, cover: `/projects/${covers[i]}.svg`,
} as const))

export const contentMatrix = [...kiosks, ...projects]
export const journal = (id: SectionId) => kiosks.find(row => row.id === id)!.text
