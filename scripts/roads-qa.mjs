import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({
  channel: 'msedge', headless: false,
  args: ['--mute-audio', '--enable-gpu', '--disable-backgrounding-occluded-windows'],
})
const errors = []
const dir = 'qa/roads'
await mkdir(dir, { recursive: true })

const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto('http://127.0.0.1:5173/')
await page.waitForFunction(() => window.__sc?.store.getState().boot === 'ready', null, { timeout: 90000 })
await page.evaluate(async () => {
  const paths = new Map(performance.getEntriesByType('resource').map((e) => [new URL(e.name).pathname, e.name]))
  const mods = await Promise.all(['game/carPhysics.ts', 'game/CameraRig.tsx', 'game/roads.ts', 'game/terrainData.ts'].map((path) => import(paths.get(`/src/${path}`))))
  window.placeCar = mods[0].placeCar
  window.snapCamera = mods[1].snapCamera
  window.roads = mods[2]
  window.terrainHeight = mods[3].terrainHeight
  window.__sc.store.setState({ muted: true })
  window.__sc.store.getState().setQuality('medium')
  window.__sc.live.hour = 16
})
await page.locator('.start .cta').click()
await page.waitForTimeout(400)

async function look(x, z, h, name) {
  await page.evaluate(([x, z, h]) => {
    const y = window.terrainHeight(x, z)
    window.placeCar(x, y + 0.4, z, h)
    window.snapCamera()
  }, [x, z, h])
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${dir}/${name}.png` })
}

const spots = await page.evaluate(() => {
  const ring = window.roads.ROADS.find((r) => r.id === 'ring-contact-resume')
  const about = window.roads.ROADS.find((r) => r.id === 'spoke-about')
  const decks = window.roads.deckSpans()
  const mid = (road, t) => ({
    x: road.ax + (road.bx - road.ax) * t,
    z: road.az + (road.bz - road.az) * t,
    h: Math.atan2(road.bx - road.ax, road.bz - road.az),
  })
  let grass = null
  for (let n = 0; n < 400 && !grass; n++) {
    const x = ((n * 47) % 280) - 140
    const z = ((n * 91) % 280) - 40
    if (window.roads.roadClearance(x, z) > 14 && window.terrainHeight(x, z) > 0) grass = { x, z }
  }
  return { ring: mid(ring, 0.5), about: mid(about, 0.45), deck: decks[0] ?? null, grass, decks: decks.map((d) => d.id) }
})

await look(spots.ring.x, spots.ring.z, spots.ring.h, 'south-ring')
await look(spots.about.x, spots.about.z, spots.about.h, 'about-climb')
if (spots.deck) {
  const h = Math.atan2(spots.deck.bx - spots.deck.ax, spots.deck.bz - spots.deck.az)
  await look((spots.deck.ax + spots.deck.bx) / 2, (spots.deck.az + spots.deck.bz) / 2, h, 'bridge')
}
if (spots.grass) {
  await look(spots.grass.x, spots.grass.z, 0.4, 'grass-before')
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(1400)
  await page.keyboard.up('KeyW')
  await page.screenshot({ path: `${dir}/grass-trail.png` })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${dir}/grass-recover.png` })
}
await page.keyboard.press('KeyM')
await page.waitForTimeout(300)
await page.screenshot({ path: `${dir}/map.png` })
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
const mapClosed = await page.evaluate(() => window.__sc.store.getState().map === false)
console.log(JSON.stringify({ spots, mapClosed, errors }, null, 2))
await browser.close()
if (errors.length || !mapClosed) process.exit(1)
