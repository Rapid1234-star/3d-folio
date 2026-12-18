// Original journal prints. Run `node scripts/covers.mjs` to regenerate the SVGs.
import { mkdir, writeFile } from 'node:fs/promises'

const prints = {
  internship: ['#125961', '#43d7c5', `<path fill="#ffbe64" d="M266 153V94a54 54 0 0 1 108 0v59h-26V94a28 28 0 1 0-56 0v59Z"/>
    <path d="M320 186V98m-25 25 25-25 25 25" stroke="#fff6d9" stroke-width="13" fill="none"/>`],
  resume: ['#594386', '#b99afa', `<g transform="rotate(-14 320 116)">
    <path fill="#fff6d9" d="M264 46h80l32 32v108H264Z"/><path fill="#f99783" d="M344 46v32h32Z"/>
    <path stroke="#594386" stroke-width="9" d="M284 92h40m-40 24h72m-72 24h52"/></g>
    <path fill="#ffbf59" d="m376 110 11 29 30 11-30 10-11 30-10-30-30-10 30-11Z"/>`],
  shield: ['#30264f', '#ff7f76', `<path fill="#ffcb7b" d="m320 42 70 26q0 91-70 121-70-30-70-121Z"/>
    <path fill="none" stroke="#492651" stroke-width="11" stroke-linecap="round" d="M280 104v10m20-25v40m20-58v76m20-54v32m20-21v10"/>`],
  detection: ['#174279', '#66c5fc', `<path fill="none" stroke="#fff6d9" stroke-width="9" d="M249 84V48h36m70 0h36v36m0 62v36h-36m-70 0h-36v-36"/>
    <path fill="#feaa71" d="m320 61 50 30v50l-50 30-50-30V91Z"/><path fill="#ffdc82" d="m320 61 50 30-50 29-50-29Z"/><path fill="#fa7570" d="M320 120v51l50-30V91Z"/>`],
  snake: ['#294334', '#98dd71', `<path fill="none" stroke="#ffdf77" stroke-width="28" stroke-linejoin="round" stroke-linecap="round" d="M231 162h105v-51h-62V65h105"/>
    <circle cx="377" cy="65" r="22" fill="#ffdf77"/><circle cx="384" cy="59" r="5" fill="#294334"/><circle cx="409" cy="135" r="15" fill="#ff8068"/>`],
}
await mkdir('public/projects', { recursive: true })
for (const [name, [ink, accent, motif]] of Object.entries(prints)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 230">
  <rect width="640" height="230" fill="${ink}"/>
  <circle cx="320" cy="115" r="104" fill="${accent}" opacity=".45"/>
  <g stroke="${accent}" fill="none" stroke-width="4">
    <ellipse cx="320" cy="115" rx="280" ry="65" transform="rotate(-13 320 115)"/>
    <circle cx="320" cy="115" r="128" stroke-dasharray="4 14"/>
    <path d="M0 203 134 69l51 51M640 36 500 176l-40-40"/>
  </g>
  <path fill="#fff6d9" d="m167 32 6 17 17 6-17 6-6 17-6-17-17-6 17-6Zm305 78 4 12 12 4-12 4-4 12-4-12-12-4 12-4Z"/>
  ${motif}
</svg>\n`
  await writeFile(`public/projects/${name}.svg`, svg)
}
