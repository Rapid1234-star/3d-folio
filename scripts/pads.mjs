import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ channel: 'msedge', headless: false,
  args: ['--mute-audio', '--enable-gpu', '--disable-backgrounding-occluded-windows'] })
const errors = [], shots = []
const dir = 'qa/pads'
await mkdir(dir, { recursive: true })
async function shot(page, name) {
  const data = await page.screenshot({ path: `${dir}/${name}.png` })
  shots.push([name, data.toString('base64')])
}

async function launch(mobile = false) {
  const page = await browser.newPage({
    isMobile: mobile, hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference',
    viewport: mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 },
  })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.addInitScript(() => performance.setResourceTimingBufferSize(3000))
  await page.goto(process.env.PERF_URL || 'http://127.0.0.1:5173/')
  await page.waitForFunction(() => window.__sc?.store.getState().boot === 'ready' && window.__perf?.fps, null, { timeout: 90000 })
  await page.evaluate(async mobile => {
    const paths = new Map(performance.getEntriesByType('resource').map(e => [new URL(e.name).pathname, e.name]))
    const [{ PADS }, { placeCar }, { snapCamera }, { currentUi }] = await Promise.all([
      'game/worldData.ts', 'game/carPhysics.ts', 'game/CameraRig.tsx', 'store.ts',
    ].map(path => import(paths.get(`/src/${path}`))))
    const { live, store } = window.__sc
    window.ui = currentUi
    window.state = store.getState
    store.setState({ muted: true })
    state().setQuality(mobile ? 'low' : 'medium')
    window.move = (id, distance) => {
      const p = PADS.find(p => p.id === id)
      const h = id === 'race' ? Math.PI : Math.atan2(p.x, p.z)
      placeCar(p.x - Math.sin(h) * distance, p.y, p.z - Math.cos(h) * distance, h)
      snapCamera()
      live.hour = 16
    }
  }, mobile)
  await page.locator('.start .cta').click()
  return page
}

const go = (page, id, distance = 0) => page.evaluate(([id, d]) => move(id, d), [id, distance])
async function open(page, id) {
  await go(page, id)
  await page.waitForFunction(id => state().kiosk === id, id, { timeout: 9000 })
  await page.locator('.journal').waitFor()
  await page.waitForTimeout(280)
}

async function desktop() {
  const page = await launch()
  const key = k => page.keyboard.press(k)
  await go(page, 'race', 45)
  await page.waitForTimeout(550)
  await shot(page, 'lift-approach')
  await go(page, 'race')
  await page.waitForFunction(() => state().toasts[0]?.text.includes('unlock'))
  assert.equal(await page.evaluate(() => state().mode), 'hub')
  await go(page, 'garage')
  await page.locator('.opening').waitFor()
  assert.equal(await page.locator('dialog').count(), 0)
  await page.locator('dialog.garage').waitFor()
  await key('Escape')
  await go(page, 'projects', 30)
  await page.waitForTimeout(600)
  await shot(page, 'approach')
  const beam = () => page.evaluate(() => __sc.scene.getObjectByName('beam:projects').material.visible)
  assert.ok(await beam())
  await go(page, 'projects')
  await page.waitForFunction(() => __sc.live.pad.charge > .35)
  assert.ok(!await beam())
  await shot(page, 'on-pad')
  assert.equal(await page.evaluate(() => state().kiosk), null)
  await go(page, 'projects', 9)
  await page.waitForFunction(() => __sc.live.pad.charge === 0)
  // Driver's sightline over the hood, on the live pad before delivery.
  await go(page, 'projects')
  await page.evaluate(() => {
    const { scene, car } = __sc
    window.restoreCamera = scene.onBeforeRender
    scene.onBeforeRender = (_, __, camera) => {
      const x = Math.sin(car.h), z = Math.cos(car.h)
      camera.position.set(car.x + .7 * x, car.y + 1.69, car.z + .7 * z)
      camera.lookAt(car.x + 11 * x, car.y + 1.28, car.z + 11 * z)
      camera.updateMatrixWorld()
    }
  })
  await page.waitForFunction(() => __sc.live.pad.charge > .23)
  await shot(page, 'driver-view')
  await page.evaluate(() => { __sc.scene.onBeforeRender = window.restoreCamera })
  await open(page, 'projects')
  await shot(page, 'projects')
  assert.equal(await page.locator('.toast').count(), 1)
  const first = await page.locator('.toast').textContent()
  const covers = new Set()
  for (let i = 0; i < 5; i++) {
    covers.add(await page.locator('.cover img').evaluate(async img => { await img.decode(); return img.src }))
    await page.locator('[aria-label="Next project"]').click()
  }
  assert.equal(covers.size, 5)
  await page.waitForFunction(first => document.querySelector('.toast')?.textContent !== first && document.querySelector('.toast'), first)
  await page.getByText('Expand', { exact: true }).click()
  await page.locator('dialog.overlay').waitFor()
  const pose = () => page.evaluate(() => [__sc.car.x, __sc.car.z, __sc.live.hour])
  const frozen = await pose()
  await page.keyboard.down('w')
  await page.waitForTimeout(330)
  await page.keyboard.up('w')
  assert.deepEqual(await pose(), frozen)
  await key('Escape')
  await page.waitForFunction(() => ui().mode === 'kiosk')
  await page.getByText('Expand', { exact: true }).click()
  await page.mouse.click(12, 300)
  await page.waitForFunction(() => ui().mode === 'kiosk')
  await page.keyboard.down('s')
  await page.waitForFunction(() => Math.abs(__sc.car.speed) > 1 && state().kiosk)
  await page.waitForFunction(() => !state().kiosk, null, { timeout: 5000 })
  await page.keyboard.up('s')
  await go(page, 'projects', 24)
  await page.waitForTimeout(500)
  assert.ok(!await beam())
  await shot(page, 'delivered')
  await open(page, 'projects')
  await page.locator('[aria-label="Close journal"]').click()
  await page.waitForTimeout(2150)
  assert.equal(await page.evaluate(() => state().kiosk), null)
  for (const id of ['about', 'experience', 'education', 'resume', 'contact', 'skills']) {
    await open(page, id)
    await shot(page, id)
    if (id === 'contact') assert.equal(await page.locator('.journal a[href^="mailto:"]').count(), 2)
    if (id === 'resume') assert.equal(await page.locator('.journal a[download]').getAttribute('href'), '/resume.pdf')
    await key('Escape')
    await page.waitForFunction(() => !state().kiosk)
  }
  await page.waitForFunction(() => !state().celebrate && !__sc.live.cine)
  await open(page, 'secret')
  await shot(page, 'observatory')
  await go(page, 'race')
  await page.waitForFunction(() => state().race.phase === 'running')
  await page.getByText('Exit', { exact: true }).click()
  await page.waitForFunction(() => ui().mode === 'playing')
  await page.close()
  console.log('Desktop: delivery, rearm, drive-away, carousel, expand, queue, garage, lift and return passed')
}

async function mobile() {
  const page = await launch(true)
  await page.addStyleTag({ content: ':root { --left: 38px; --right: 38px; --bottom: 20px; --top: 15px }' })
  await open(page, 'projects')
  for (const [width, height] of [[844, 390], [740, 360], [932, 430]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(200)
    await shot(page, `mobile-${width}`)
    const overlaps = await page.evaluate(() => {
      const boxes = ['.journal', '.stick', '.tbtns', '.toast', '.hud-row', '.minimap'].map(s =>
        [s, document.querySelector(s)?.getBoundingClientRect()])
      return boxes.flatMap(([a, r], i) => boxes.slice(i + 1).filter(([, t]) => t && r &&
        r.x < t.right && r.right > t.x && r.y < t.bottom && r.bottom > t.y).map(([b]) => `${a}/${b}`))
    })
    assert.deepEqual(overlaps, [])
  }
  await page.locator('[aria-label="Next project"]').tap()
  await page.getByText('Expand', { exact: true }).tap()
  await page.locator('dialog .x').tap()
  await page.locator('[aria-label="Close journal"]').tap()
  await page.close()
  console.log('Mobile: three landscape layouts and touch paths passed')
}

try {
  await desktop()
  await mobile()
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) console.error(errors)
  if (shots.length) {
    const sheet = await browser.newPage({ viewport: { width: 1440, height: 310 * Math.ceil(shots.length / 3) } })
    await sheet.setContent(`<style>body{margin:0;background:#271d37;color:#fff;display:grid;grid-template-columns:repeat(3,1fr);font:16px system-ui}div{padding:8px;height:294px}img{width:100%;display:block;margin-bottom:6px}</style>` +
      shots.map(([name, data]) => `<div><img src="data:image/png;base64,${data}">${name}</div>`).join(''))
    await sheet.screenshot({ path: `${dir}/contact-sheet.png` })
  }
  await browser.close()
}
