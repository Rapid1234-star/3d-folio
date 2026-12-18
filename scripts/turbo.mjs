import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const dir = 'qa/turbo'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: false, args: ['--mute-audio', '--enable-gpu'] })
const errors = []
async function boot(mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile,
  })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000))
  await page.goto(process.env.PERF_URL || 'http://127.0.0.1:5173/')
  await page.waitForSelector('.start button.cta:enabled')
  await page.evaluate(async mobile => {
    const modules = new Map(performance.getEntriesByType('resource').map(e => [new URL(e.name).pathname, e.name]))
    const load = name => import(modules.get('/src/game/' + name))
    window.race = await load('raceControl.ts')
    window.ribbon = __sc.scene.getObjectByName('Four rear ribbons')
    window.buffer = ribbon.geometry.attributes.position.array
    __sc.store.getState().setQuality(mobile ? 'low' : 'medium')
  }, mobile)
  await page.click('.start button.cta')
  await page.waitForSelector('.speedo')
  return page
}

try {
  const page = await boot()
  const shot = name => page.screenshot({ path: `${dir}/${name}.png` })
  const kind = value => page.waitForFunction(v => __sc.car.boostKind === v && ribbon.visible &&
    document.querySelector('.speedo.' + v), value, { timeout: 5000 })
  await page.evaluate(() => race.startRace())
  await page.waitForFunction(() => __sc.store.getState().race.phase === 'running')
  await page.keyboard.down('Shift')
  await kind('turbo')
  await page.waitForSelector('.speed-lines')
  await shot('turbo')
  await kind('stack')
  await page.waitForSelector('.stack-burst')
  await shot('stack')
  await page.keyboard.up('Shift')
  await kind('pad')
  await shot('pad')
  await page.waitForFunction(() => !__sc.car.boostKind && !ribbon.visible)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => {
    window.rb = true
    navigator.getGamepads = () => [{ axes: [], buttons: { 5: { pressed: rb } } }]
  })
  await kind('turbo')
  await page.waitForTimeout(250)
  assert.equal(await page.locator('.speed-lines').isVisible(), false)
  await shot('reduced')
  await page.evaluate(() => { window.rb = false })
  await page.waitForFunction(() => !__sc.car.boostKind)
  assert.ok(await page.evaluate(() => ribbon.geometry.attributes.position.array === buffer &&
    ribbon.geometry.index.count === 4 * 23 * 6 && buffer.every(Number.isFinite)))
  await page.close()

  const mobile = await boot(true)
  const button = mobile.locator('.tbtn.turbo')
  const rect = await button.boundingBox()
  const cdp = await mobile.context().newCDPSession(mobile)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }],
  })
  await mobile.waitForSelector('.speedo.turbo')
  await mobile.waitForFunction(() => __sc.car.speed > 19 && ribbon.visible)
  assert.equal(await mobile.locator('.speed-lines').count(), 0)
  await mobile.screenshot({ path: `${dir}/touch.png` })
  await mobile.waitForTimeout(1250)
  assert.ok(await mobile.locator('.speedo.turbo').isVisible())
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await mobile.waitForFunction(() => !__sc.car.boostKind)
  assert.deepEqual(errors, [])
  console.log('Turbo, stack, pad expiry, reduced motion, gamepad, touch layout and Low passed:', dir)
} finally {
  await browser.close()
}
