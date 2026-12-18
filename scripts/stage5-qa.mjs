import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({
  channel: 'msedge', headless: false,
  args: ['--mute-audio', '--enable-gpu', '--disable-backgrounding-occluded-windows'],
})
const errors = []
const dir = 'qa/rewards'
await mkdir(dir, { recursive: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
await page.goto('http://127.0.0.1:5173/')
await page.waitForFunction(() => window.__sc?.store.getState().boot === 'ready', null, { timeout: 90000 })
await page.evaluate(async () => {
  const paths = new Map(performance.getEntriesByType('resource').map((e) => [new URL(e.name).pathname, e.name]))
  const mods = await Promise.all(['game/carPhysics.ts', 'game/CameraRig.tsx'].map((path) => import(paths.get(`/src/${path}`))))
  window.placeCar = mods[0].placeCar
  window.snapCamera = mods[1].snapCamera
  window.__sc.store.setState({ muted: true })
  window.__sc.store.getState().setQuality('medium')
})
await page.locator('.start .cta').click()
await page.waitForTimeout(400)
await page.evaluate(() => {
  window.placeCar(4, 1.2, 2, 0)
  window.snapCamera()
  window.__sc.live.hour = 16
  window.__sc.live.weather = 0
})
await page.waitForTimeout(300)
await page.screenshot({ path: `${dir}/letters.png` })
await page.keyboard.down('KeyW')
await page.waitForTimeout(700)
await page.keyboard.up('KeyW')
await page.waitForTimeout(400)
await page.screenshot({ path: `${dir}/letters-hit.png` })
await page.evaluate(() => { window.__sc.live.weather = 1 })
await page.waitForTimeout(600)
await page.screenshot({ path: `${dir}/rain-day.png` })
await page.evaluate(() => { window.__sc.live.hour = 22 })
await page.waitForTimeout(400)
await page.screenshot({ path: `${dir}/rain-night.png` })
await page.evaluate(() => { window.__sc.live.hour = 2; window.__sc.live.weather = 0 })
await page.waitForTimeout(400)
await page.screenshot({ path: `${dir}/night.png` })
console.log(JSON.stringify({ errors }, null, 2))
await browser.close()
if (errors.length) process.exit(1)
