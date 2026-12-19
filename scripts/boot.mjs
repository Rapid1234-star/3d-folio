import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const dir = 'qa/boot'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: false,
  args: ['--mute-audio', '--enable-gpu', '--disable-backgrounding-occluded-windows'] })
const url = process.env.PERF_URL || 'http://127.0.0.1:5173/'
const errors = [], warnings = [], shots = []
async function shot(page, name) {
  const data = await page.screenshot({ path: `${dir}/${name}.png` })
  shots.push([name, data.toString('base64')])
}

async function launch(kind = 'desktop') {
  const mobile = kind === 'mobile'
  const p = await browser.newPage({ isMobile: mobile, hasTouch: mobile,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    reducedMotion: mobile ? 'reduce' : 'no-preference' })
  p.setDefaultTimeout(12000)
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning' && m.text().includes('warm-up frames')) warnings.push(kind)
  })
  await p.addInitScript(kind => {
    performance.setResourceTimingBufferSize(3000)
    if (kind === 'none') HTMLCanvasElement.prototype.getContext = () => null
    if (kind === 'mobile') {
      window.attempts = []
      Element.prototype.requestFullscreen = async () => { attempts.push('fullscreen'); throw Error() }
      screen.orientation.lock = async v => { attempts.push(v); throw Error() }
    }
    window.steps = []
    new MutationObserver(() => {
      const value = document.querySelector('.milestone progress')?.value
      if (value !== undefined && value !== steps.at(-1)?.value) steps.push({ value, time: performance.now() })
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['value'] })
  }, kind)
  if (['missing', 'reject', 'timeout'].includes(kind)) {
    await p.route(/\/src\/Scene\.tsx(?:\?.*)?$/, async route => {
      const response = await route.fetch()
      const override = { missing: 'delete gl.compileAsync', reject: 'gl.compileAsync = () => Promise.reject(Error())',
        timeout: 'gl.compileAsync = () => new Promise(() => {})' }[kind]
      const body = (await response.text()).replace('if (!gl.compileAsync)', `${override}; if (!gl.compileAsync)`)
      await route.fulfill({ response, body })
    })
  }
  await p.goto(url)
  return p
}

async function ready(p) {
  await p.locator('.start .cta:enabled').waitFor()
  const steps = await p.evaluate(() => window.steps)
  assert.equal(steps.at(-1).value, 100)
  assert.ok(steps.length >= 4 && steps.every((s, i) => !i || steps[i - 1].value < s.value))
  await p.evaluate(async () => {
    const paths = new Map(performance.getEntriesByType('resource').map(e => [new URL(e.name).pathname, e.name]))
    window.race = await import(paths.get('/src/game/raceControl.ts'))
    window.ui = (await import(paths.get('/src/store.ts'))).currentUi
    window.state = __sc.store.getState
    __sc.store.setState({ muted: true })
  })
  return steps
}
async function loss(p, restore = true) {
  const before = await p.evaluate(() => {
    window.ext = document.querySelector('.valley canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
    ext.loseContext()
    return [ui().mode, __sc.live.hour]
  })
  if (!restore) return
  await p.getByText('Graphics interrupted').waitFor()
  await p.waitForTimeout(300)
  assert.equal(await p.evaluate(() => __sc.live.hour), before[1])
  await shot(p, 'lost-' + before[0])
  await p.evaluate(() => ext.restoreContext())
  await p.waitForFunction(mode => ui().mode === mode, before[0])
}
async function desktop() {
  const p = await launch()
  const key = k => p.keyboard.press(k)
  await p.locator('.start .cta:disabled').waitFor()
  await shot(p, 'loader')
  await ready(p)
  await shot(p, 'ready')
  await p.getByText('Browse without driving').click()
  await p.locator('.navlist button').first().click()
  await key('Escape')
  await p.locator('.navlist').waitFor()
  await key('Escape')
  await p.locator('.start .cta').click()
  await p.evaluate(() => {
    state().deliver('projects')
    state().openKiosk('projects')
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }))
  })
  await p.locator('[aria-label="Paused"]').waitFor()
  await shot(p, 'pause')
  assert.ok(await p.locator('.journal').evaluate(el => el.inert))
  await p.locator('select').selectOption('medium')
  await key('p')
  await p.waitForFunction(() => !state().paused)
  await p.reload()
  const steps = await ready(p)
  const stall = Math.max(...steps.slice(1).map((s, i) => s.time - steps[i].time))
  const ms = await p.evaluate(() => state().benchmarkMs)
  console.log('Warm ready, longest stall, benchmark (ms)', Math.round(steps.at(-1).time), Math.round(stall), Math.round(ms))
  assert.ok(stall <= 2000 && ms <= 1500 && steps.at(-1).time <= 6000)
  assert.equal(await p.locator('select').inputValue(), 'medium')
  await p.getByText('Continue · 1/7 lit').click()
  await key('Escape')
  await p.locator('select').selectOption('auto')
  await p.getByText('Browse sections').click()
  await key('Escape')
  await p.getByText('Resume').click()
  await p.evaluate(() => state().openOverlay('projects'))
  await p.locator('dialog.overlay').waitFor()
  await loss(p)
  await key('Escape')
  await p.waitForFunction(() => ui().mode === 'playing')
  await p.evaluate(() => race.startRace())
  for (const phase of ['countdown', 'running']) {
    await p.waitForFunction(phase => state().race.phase === phase, phase)
    await p.waitForTimeout(250)
    await key('p')
    await p.locator('[aria-label="Paused"]').waitFor()
    const read = () => p.evaluate(() => [__sc.live.raceMs, __sc.live.lapMs, __sc.live.countdown, race.ghost.t])
    const frozen = await read()
    await p.waitForTimeout(700)
    assert.deepEqual(await read(), frozen)
    await key('Escape')
    await p.waitForFunction(() => !state().paused)
    await p.waitForTimeout(150)
    const elapsed = (await read())[0] - frozen[0]
    if (phase === 'running') assert.ok(elapsed > 0 && elapsed < 600)
  }
  for (const action of ['close', 'Escape', 'backdrop', 'Return to valley', 'Race again']) {
    await p.evaluate(() => {
      if (state().mode !== 'circuit') race.startRace()
      state().setRace({ lapTimes: [60000, 61000] })
      state().finishRace(121000, 60000)
    })
    await p.locator('[aria-label="Race results"]').waitFor()
    if (action === 'close') {
      await loss(p)
      await shot(p, 'results')
      await key('Tab')
      assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Race again')
      await p.locator('dialog .x').click()
    } else if (action === 'Escape') await key(action)
    else if (action === 'backdrop') await p.mouse.click(8, 200)
    else await p.getByText(action, { exact: true }).click()
    await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Pause')
    if (action === 'Race again') await p.waitForFunction(() => ui().mode === 'race-running')
    else assert.equal(await p.evaluate(() => ui().mode), 'playing')
    await p.keyboard.down('w')
    await p.waitForFunction(() => __sc.car.speed > 1)
    await p.keyboard.up('w')
  }
  await key('p')
  await p.evaluate(() => {
    race.ghost.data = [1]
    localStorage.setItem('sky-courier-ghost:skyline-v2', 'test')
    localStorage.setItem('sky-courier.bak', 'test')
  })
  await p.getByText('Reset progress').click()
  await p.getByText('Confirm reset').click()
  await p.waitForFunction(() => state().mode === 'hub' && !ui().inputLocked)
  assert.ok(await p.evaluate(() => !state().visited.length && !race.ghost.data.length && !state().bestLap &&
    !Object.keys(localStorage).some(k => k.startsWith('sky-courier'))))
  await loss(p, false)
  await p.locator('.navlist').waitFor()
  await key('Escape')
  await p.getByText('Reload valley').waitFor()
  await p.close()
}

async function mobile() {
  const p = await launch('mobile')
  await ready(p)
  await p.getByText('Rotate your device').waitFor()
  await shot(p, 'rotate')
  await p.getByText('Try fullscreen').tap()
  assert.deepEqual(await p.evaluate(() => attempts), ['fullscreen', 'landscape'])
  await p.setViewportSize({ width: 844, height: 390 })
  await p.addStyleTag({ content: ':root { --left:38px; --right:38px; --top:15px; --bottom:20px }' })
  assert.equal(await p.locator('.valley').evaluate(el => getComputedStyle(el).clipPath), 'none')
  await shot(p, 'mobile-ready')
  await p.locator('.start .cta').tap()
  await p.evaluate(() => race.startRace())
  await p.waitForFunction(() => __sc.live.raceMs > 950)
  await p.evaluate(() => state().toast('Achievement: Lap Legend'))
  for (const [width, height] of [[844,390], [740,360], [932,430]]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(200)
    await shot(p, `race-${width}`)
    assert.deepEqual(await p.evaluate(() => {
      const selectors = ['.racehud', '.toast', '.minimap', '.tbtns', '.stick', '.speedo']
      const boxes = selectors.map(s => document.querySelector(s).getBoundingClientRect())
      return selectors.filter((s,i) => {
        const a = boxes[i]
        return a.left < 37 || a.right > innerWidth - 37 || a.bottom > innerHeight - 19 ||
          boxes.slice(i+1).some(b => a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y)
      })
    }), [])
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.getByText('Rotate your device').waitFor()
  const before = await p.evaluate(() => __sc.live.raceMs)
  await p.waitForTimeout(300)
  assert.equal(before, await p.evaluate(() => __sc.live.raceMs))
  await p.close()
}

try {
  await desktop()
  await mobile()
  for (const kind of ['missing', 'reject', 'timeout']) {
    const p = await launch(kind)
    const steps = await ready(p)
    assert.ok(steps.some(s => s.value === 60) && warnings.includes(kind), kind)
    await p.close()
  }
  const p = await launch('none')
  await p.locator('.navlist').waitFor()
  await shot(p, 'fallback')
  await p.keyboard.press('Tab')
  await p.keyboard.press('Enter')
  await p.locator('.blocks').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.navlist').waitFor()
  await p.keyboard.press('Escape')
  await p.getByText('Browse sections').click()
  await p.locator('.navlist').waitFor()
  assert.deepEqual(errors, [])
  console.log('Boot, pause, resume, results, context recovery, landscape and failure checks passed')
} finally {
  if (errors.length) console.error(errors)
  if (shots.length) {
    const sheet = await browser.newPage({ viewport: { width: 1440, height: 310 * Math.ceil(shots.length / 3) } })
    await sheet.setContent(`<style>body{margin:0;background:#271d37;color:#fff;display:grid;grid-template-columns:repeat(3,1fr);font:16px system-ui}div{padding:8px;height:294px}img{width:100%;height:265px;object-fit:contain;display:block;margin-bottom:6px}</style>` +
      shots.map(([name, data]) => `<div><img src="data:image/png;base64,${data}">${name}</div>`).join(''))
    await sheet.screenshot({ path: `${dir}/contact-sheet.png` })
  }
  await browser.close()
}
