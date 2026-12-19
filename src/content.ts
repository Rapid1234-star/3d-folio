import { ISLANDS, type SectionId } from './game/config'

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
    title: ISLANDS.projects.name,
    kicker: 'Projects',
    lede: 'Five projects, from an internship portal to a game you steer by hand. Open a title to see the code.',
    keeper: {
      name: 'Tamsin',
      lines: ['Welcome to the workshop! Try Hand Snake if you like games.', 'Careful with the ramps. I rebuilt that fence twice.'],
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
    title: ISLANDS.about.name,
    kicker: 'About',
    lede: 'QA automation engineer and full-stack developer, studying cybersecurity in Dubai.',
    keeper: {
      name: 'Old Brass',
      lines: ['This lantern has been lit since the grid went dark.', 'Aayan tests things until they break, then builds them back stronger.'],
    },
    blocks: [
      { title: 'Aayan Irshad Desai', sub: 'Sharjah, UAE', items: ['I build web apps and the Playwright tests that check how they behave. I also use n8n and AI to automate publishing workflows.'] },
    ],
    links: [['Download Resume (PDF)', LINKS.resume], ['LinkedIn', LINKS.linkedin], ['GitHub', LINKS.github]],
  },
  education: {
    id: 'education',
    title: ISLANDS.education.name,
    kicker: 'Education',
    lede: 'Computer science in Dubai, with a focus on cybersecurity.',
    keeper: {
      name: 'Iris',
      lines: ['Welcome to campus. The course list is on the delivery pad.', 'Aayan studies cybersecurity here in Dubai.'],
    },
    blocks: [
      { title: 'University of Wollongong in Dubai', sub: '2025 – 2028', items: ['Bachelor of Computer Science, Cybersecurity.'] },
      { title: 'Professional certificates', items: ['Google Cybersecurity', 'Meta Front-End Developer', 'Microsoft Python Development'] },
    ],
  },
  experience: {
    id: 'experience',
    title: ISLANDS.experience.name,
    kicker: 'Experience',
    lede: 'QA automation at Patchifi and freelance web development for Appify Brands.',
    keeper: {
      name: 'Kit',
      lines: ['Eight modules and over 840 tests. That’s quite a checklist!', 'Pull in for Aayan’s work history.'],
    },
    blocks: [
      { title: 'Patchifi · QA & Automation Intern', sub: 'Apr – Sept 2026 · Remote', items: ['840+ Playwright tests across 8 modules, with 800+ running on one reused OTP session.', 'Validated 22 endpoint remediation scripts on Azure Bastion and built an n8n + AI publishing pipeline.'] },
      { title: 'Appify Brands · Web Developer', sub: 'Sept 2026 · Freelance', items: ['Designed and shipped two responsive landing pages with React, Next.js, Three.js, Framer Motion and GSAP.'] },
    ],
    links: [['LinkedIn', LINKS.linkedin], ['GitHub', LINKS.github]],
  },
  skills: {
    id: 'skills',
    title: ISLANDS.skills.name,
    kicker: 'Skills',
    lede: 'The tools I use to build, test and automate software.',
    keeper: {
      name: 'Rook',
      lines: ['The forge is warm. Come see what’s in the toolbox.', 'Hold turbo over a cyan circuit pad for a pink speed stack!'],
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
    title: ISLANDS.contact.name,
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
    title: ISLANDS.resume.name,
    kicker: 'Resume',
    lede: 'Download my resume as a PDF.',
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
    title: ISLANDS.secret.name,
    kicker: 'Hidden lookout',
    lede: 'All seven districts are lit. Take a look behind the scenes.',
    keeper: {
      name: 'Nova',
      lines: ['You found the observatory! Few couriers make it here.', 'Look up. The beacon is yours now.'],
    },
    blocks: [
      { title: 'About this site', items: ['React Three Fiber connects the portfolio to a Three.js world. Your browser synthesises the sounds as you drive.'] },
      { title: 'Next stop: Skyline Circuit', items: ['Drive onto the Sky Lift for a time trial above Lantern Valley.'] },
    ],
    links: [['Explore my GitHub', LINKS.github]],
  },
}

export const LORE_INTRO = [
  'Explore my portfolio by car. Stay on each delivery pad for two seconds to light a district and open its story.',
  'Light all seven districts in Lantern Valley to unlock the Sky Lift and race above the clouds.',
]

export const HUB_LINES = [
  'I’m Juno. Welcome to Lantern Valley! Follow the roads to seven districts.',
  'Stay on a delivery pad for two seconds to leave a spark and open a portfolio section.',
  'Light all seven to wake the Dawn Beacon and open the Sky Lift.',
]
