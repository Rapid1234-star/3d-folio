import type { SectionId } from './game/config'

/** All portfolio copy lives here. Edit freely. */

export const LINKS = {
  github: 'https://github.com/Rapid1234-star',
  linkedin: 'https://www.linkedin.com/in/aayan-desai/',
  email: 'aayanirshad99@gmail.com',
  resume: '/resume.pdf',
}

export interface Block {
  title: string
  sub?: string
  href?: string
  items?: string[]
  tags?: string[]
}

export interface Section {
  id: SectionId
  title: string
  kicker: string
  lede: string
  blocks: Block[]
  links?: [string, string][]
  keeper: { name: string; lines: string[] }
}

export const SECTIONS: Record<SectionId, Section> = {
  projects: {
    id: 'projects',
    title: 'Workshop Reef',
    kicker: 'Projects',
    lede: 'Five builds from the bench. Pick a pod, read the story, open the code.',
    keeper: {
      name: 'Tamsin',
      lines: ['Welcome to the Reef! Every pod is something Aayan shipped.', 'Careful with the ramps. I rebuilt that fence twice.'],
    },
    blocks: [
      { title: '01 · Internship Management System', sub: 'Node.js · HTML · CSS · JavaScript', href: 'https://github.com/Rapid1234-star/Internship-management-site', items: ['A full-stack portal with role-based access and secure sign-in, with queries tuned for applications and placements.'] },
      { title: '02 · AI Resume Analyzer', sub: 'TypeScript · JavaScript · AI', href: 'https://github.com/Rapid1234-star/ai-resume-analyser', items: ['Parses, evaluates and scores resume content. A tuned scoring pass lifted accuracy by about 30%.'] },
      { title: '03 · Voice Scam Shield', sub: 'TypeScript · JavaScript · AI', href: 'https://github.com/Rapid1234-star/Voice_Scam_Shield', items: ['A prototype that rates a call as Safe, Suspicious or Scam from scripted example lines.'] },
      { title: '04 · AI Face & Object Detection', sub: 'Python · OpenCV · COCO-SSD', href: 'https://github.com/Rapid1234-star/AI-Object-Detection', items: ['Face recognition with roughly 20% better accuracy, plus an in-browser object detector.'] },
      { title: '05 · Hand Snake', sub: 'React · TypeScript · MediaPipe · Python', href: 'https://github.com/Rapid1234-star/Gesture-Snake-game', items: ['A snake game you steer with your hand, using MediaPipe in the browser and a Python reference engine.'] },
    ],
    links: [['All code on GitHub', LINKS.github]],
  },
  about: {
    id: 'about',
    title: 'Lantern Hill',
    kicker: 'About',
    lede: 'QA automation engineer and full-stack developer, studying cybersecurity in Dubai.',
    keeper: {
      name: 'Old Brass',
      lines: ['This lantern has been lit since the grid went dark.', 'Aayan tests things until they break, then builds them back stronger.'],
    },
    blocks: [
      { title: 'Aayan Irshad Desai', sub: 'Sharjah, UAE', items: ['Cybersecurity-focused computer science student and QA automation engineer.', 'I build large Playwright suites, production web apps and AI-driven automation pipelines, sitting between secure development and shipping.'] },
      { title: 'Education', sub: 'University of Wollongong in Dubai · 2025 – 2028', items: ['Bachelor of Computer Science, Cybersecurity.', 'Google Cybersecurity, Meta Front-End Developer and Microsoft Python Development professional certificates.'] },
      { title: 'Patchifi · QA & Automation Intern', sub: 'Apr – Sept 2026 · Remote', items: ['840+ Playwright tests across 8 modules, with 800+ running on one reused OTP session.', 'Validated 22 endpoint remediation scripts on Azure Bastion and built an n8n + AI publishing pipeline.'] },
      { title: 'Appify Brands · Web Developer', sub: 'Sept 2026 · Freelance', items: ['Designed and shipped two responsive landing pages with React, Next.js, Three.js, Framer Motion and GSAP.'] },
    ],
    links: [['LinkedIn', LINKS.linkedin], ['GitHub', LINKS.github]],
  },
  skills: {
    id: 'skills',
    title: 'Forge Terrace',
    kicker: 'Skills',
    lede: 'Four pylons, one toolbox. Languages, frameworks, QA and systems.',
    keeper: {
      name: 'Rook',
      lines: ['Four pylons, four crafts. Drive through the glow to feel the heat.', 'That ramp out back? Hit it fast and you can reach the ring platform.'],
    },
    blocks: [
      { title: 'Languages', tags: ['Python', 'JavaScript', 'TypeScript', 'C++', 'SQL'] },
      { title: 'Frameworks & tools', tags: ['React', 'Next.js', 'Node.js', 'Tailwind CSS', 'Playwright', 'OpenCV', 'Git / GitHub', 'n8n', 'Azure Bastion', 'Three.js'] },
      { title: 'QA & automation', tags: ['Test design', 'Test automation', 'Regression testing', 'Defect tracking', 'Test reporting'] },
      { title: 'Systems & security', tags: ['Windows Registry & Services', 'Endpoint remediation', 'Security fundamentals', 'Agile workflows'] },
    ],
  },
  contact: {
    id: 'contact',
    title: 'Signal Dock',
    kicker: 'Contact',
    lede: 'The mast is up and the line is open. Send a message.',
    keeper: {
      name: 'Pip',
      lines: ['Signal is strong today. Say hello!', 'Email is quickest. LinkedIn works too.'],
    },
    blocks: [
      { title: 'Email', sub: LINKS.email, href: `mailto:${LINKS.email}` },
      { title: 'GitHub', sub: 'Rapid1234-star', href: LINKS.github },
      { title: 'LinkedIn', sub: 'aayan-desai', href: LINKS.linkedin },
    ],
    links: [['Write an email', `mailto:${LINKS.email}`]],
  },
  resume: {
    id: 'resume',
    title: 'Paper Mill',
    kicker: 'Resume',
    lede: 'One page, freshly pressed. Take a copy.',
    keeper: {
      name: 'Marlow',
      lines: ['Fresh off the press! The newest copy is on the desk.', 'Take it, print it, pin it.'],
    },
    blocks: [
      { title: 'Highlights', items: ['840+ automated Playwright tests across 8 modules', '22 endpoint remediation scripts validated', 'Two production landing pages shipped', 'BCS Cybersecurity, 2025 – 2028'] },
    ],
    links: [['Download resume (PDF)', LINKS.resume]],
  },
  secret: {
    id: 'secret',
    title: 'Starlit Observatory',
    kicker: 'Secret island',
    lede: 'You lit the whole grid. Here is the behind-the-scenes.',
    keeper: {
      name: 'Nova',
      lines: ['You found the last island! Few couriers make it here.', 'Look up. The beacon is yours now.'],
    },
    blocks: [
      { title: 'About this site', items: ['Built from scratch with React, Three.js and react-three-fiber.', 'Every model is generated in code. Every sound is synthesised live in your browser.'] },
      { title: 'Courier credits', items: ['World, lore, buggy, circuit and audio: original to this project.'] },
    ],
    links: [['See the source on GitHub', LINKS.github]],
  },
}

export const LORE_INTRO = [
  'The sky-grid went dark, and the islands drifted apart.',
  'You are the last Sky Courier. Carry a spark to each island and light the grid again.',
  'Deliver all five sparks and the Dawn Beacon will wake.',
]

export const HUB_LINES = [
  'I am Juno, keeper of the Dawn Plaza. Follow the signs to the five islands.',
  'Drop a spark on each delivery ring. When all five glow, the beacon wakes.',
  'The Time Trial gate is behind me. The Garage is on the left.',
]
