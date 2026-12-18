// Run against Vite dev: npm run perf -- 0 [--quick] [--mobile] [--soak]
import { chromium } from 'playwright-core'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { quick: { type: 'boolean' }, mobile: { type: 'boolean' }, soak: { type: 'boolean' } },
})
if (positionals.length > 1 || !/^[0-7]$/.test(positionals[0] ?? '0')) throw Error('Expected stage 0–7')
const stage = Number(positionals[0] ?? 0)
const quick = !!values.quick
const soak = !!values.soak || stage === 7
const url = process.env.PERF_URL || 'http://127.0.0.1:5173/'
const suffix = `${values.mobile ? '-mobile' : ''}${quick ? '-quick' : ''}${values.soak && stage !== 7 ? '-soak' : ''}`
const path = n => `qa/perf-${n}${suffix}.json`

// Three uses immutable storage for normal WebGL2 textures, including shadow maps.
// Estimate payload, not driver overhead. Never count source images that weren't uploaded.
function trackTextures() {
  performance.setResourceTimingBufferSize(3000)
  const proto = WebGL2RenderingContext.prototype
  const { texStorage2D, deleteTexture } = proto
  const sizes = new Map()
  window.textureBytes = 0
  proto.deleteTexture = function (texture) {
    window.textureBytes -= sizes.get(texture) || 0
    sizes.delete(texture)
    return deleteTexture.call(this, texture)
  }
  proto.texStorage2D = function (target, levels, format, w, h) {
    texStorage2D.call(this, target, levels, format, w, h)
    const cube = target === this.TEXTURE_CUBE_MAP
    const texture = this.getParameter(cube ? this.TEXTURE_BINDING_CUBE_MAP : this.TEXTURE_BINDING_2D)
    const bpp = format === this.RGBA32F ? 16 : format === this.RGBA16F ? 8 :
      format === this.R8 ? 1 : [this.RG8, this.R16F, this.DEPTH_COMPONENT16].includes(format) ? 2 : 4
    let bytes = 0
    for (let i = 0; i < levels; i++) bytes += Math.max(1, w >> i) * Math.max(1, h >> i) * bpp * (cube ? 6 : 1)
    window.textureBytes += bytes - (sizes.get(texture) || 0)
    sizes.set(texture, bytes)
  }
}

async function setup(tier) {
  // After an HMR update Vite imports e.g. store.ts?t=... . Importing the bare
  // path would create a second store disconnected from the running scene.
  const modules = new Map(performance.getEntriesByType('resource').map(e => [new URL(e.name).pathname, e.name]))
  const [{ useStore, live }, world, physics, camera, circuit, race, terrain] = await Promise.all([
    '/src/store.ts', '/src/game/worldData.ts', '/src/game/carPhysics.ts', '/src/game/CameraRig.tsx',
    '/src/game/circuitData.ts', '/src/game/raceControl.ts', '/src/game/terrainData.ts',
  ].map(src => {
    if (!modules.has(src)) throw Error(`Scene did not load ${src}`)
    return import(modules.get(src))
  }))
  useStore.setState({ muted: true })
  useStore.getState().setQuality(tier)
  camera.snapCamera()
  window.route = { useStore, live, world, physics, camera, circuit, race, terrain, tier }
}

// Deterministic pose replay, not a steering test. Physics, cameras, HUD and rendering stay live.
async function sample({ name, duration, settle }) {
  const { live, world, physics, camera, circuit, terrain, tier, useStore } = window.route
  const { car, placeCar } = physics
  const { SPAWN, PADS } = world
  const pad = PADS.find(p => p.id === name)
  const lap = name === 'circuit'
  const drive = name === 'drive'
  function pose(t) {
    live.hour = name === 'night' ? 22 : 16
    let { x, y, z, h } = SPAWN
    let speed = 0
    if (lap) {
      const i = t * circuit.CIRCUIT_N
      const a = circuit.ptAt(Math.floor(i)), b = circuit.ptAt(Math.floor(i) + 1)
      const f = i % 1
      x = a.x + f * (b.x - a.x)
      z = a.z + f * (b.z - a.z)
      h = a.h + f * Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h))
      y = circuit.TRACK_Y
      speed = 40
    } else if (pad) {
      h = Math.atan2(pad.x, pad.z)
      x = pad.x - Math.sin(h) * (56 - 47 * t)
      z = pad.z - Math.cos(h) * (56 - 47 * t)
      y = terrain.terrainHeight(x, z)
      speed = 16
    } else if (drive) {
      x = -23 + 46 * t
      z = 16
      h = Math.PI / 2
      speed = 16
    }
    Object.assign(car, { x, y, z, h, speed, vx: speed * Math.sin(h), vz: speed * Math.cos(h), vy: 0 })
  }
  placeCar(SPAWN.x, SPAWN.y, SPAWN.z, SPAWN.h)
  pose(0)
  camera.snapCamera()
  const deltas = []
  const peaks = { drawCalls: 0, triangles: 0, geometries: 0, textures: 0, meshes: 0, textureBytes: 0, heapBytes: 0 }
  const next = () => new Promise(resolve => requestAnimationFrame(resolve))
  const readyAt = await next() + settle
  let start, prev, frame
  for (;;) {
    const now = await next()
    const perf = window.__perf
    if (!perf || document.hidden || useStore.getState().quality !== tier) throw Error('Render interrupted or tier changed')
    // A first-use shader compile can take longer than an entire quick sample.
    // Begin the route clock on the first rendered frame *after* settling.
    if (now >= readyAt) start ??= now
    const t = start === undefined ? 0 : Math.min(1, (now - start) / duration)
    pose(t)
    if (start === undefined || frame === perf.frame) continue
    if (prev !== undefined) deltas.push(now - prev)
    prev = now
    frame = perf.frame
    for (const key of ['drawCalls', 'triangles', 'geometries', 'textures', 'meshes']) {
      peaks[key] = Math.max(peaks[key], perf[key])
    }
    peaks.textureBytes = Math.max(peaks.textureBytes, window.textureBytes)
    peaks.heapBytes = Math.max(peaks.heapBytes, performance.memory.usedJSHeapSize)
    if (t === 1) break
  }
  if (!deltas.length || !peaks.drawCalls) throw Error(`No rendered frames: ${name}`)
  return { name, deltas, ...peaks }
}

function stats(deltas) {
  const times = [...deltas].sort((a, b) => a - b)
  const fps = p => +(1000 / times[Math.ceil(times.length * p) - 1]).toFixed(2)
  return { frames: times.length, p50: fps(.5), p5: fps(.95), worstMs: +times.at(-1).toFixed(2) }
}

async function run(browser, mobile) {
  const tier = mobile ? 'low' : 'medium'
  const viewport = mobile ? { width: 844, height: 390 } : { width: 1280, height: 720 }
  const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile })
  const cdp = await page.context().newCDPSession(page)
  if (mobile) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  page.on('pageerror', err => console.error(err.message))
  await page.addInitScript(trackTextures)
  const ready = () => page.waitForFunction(() =>
    window.__perf?.fps && window.__perf.triangles > 0 && document.querySelector('.start button.cta:enabled'),
    null, { timeout: 90000 })
  await page.goto(url)
  await ready()
  const renderer = await page.evaluate(() => window.__perf.renderer)
  console.log(tier, renderer)
  if (!renderer || /swiftshader|llvmpipe|software|basic render|unavailable/i.test(renderer)) throw Error('Hardware GPU required')
  await page.evaluate(tier => window.__sc.store.getState().setQuality(tier), tier)
  await page.reload()
  await ready()
  const warmRenderMs = await page.evaluate(() => Math.round(performance.now()))
  const benchmarkMs = await page.evaluate(() => window.__sc.store.getState().benchmarkMs)
  await page.evaluate(setup, tier)
  await page.locator('.start button.cta').click()
  const shots = []
  const measure = async (name, duration) => {
    const result = await page.evaluate(sample, { name, duration, settle: quick ? 400 : 1500 })
    console.log(name, stats(result.deltas), result.drawCalls, result.triangles)
    return result
  }
  for (const name of ['idle', 'drive', 'projects', 'about', 'skills', 'night']) {
    shots.push(await measure(name, quick ? 900 : 4000))
  }
  const failures = []
  if (!mobile && stage >= 2 && benchmarkMs > 1500) failures.push('benchmark >1.5s')
  if (!mobile && stage >= 2 && warmRenderMs > 6000) failures.push('warm interactive >6s')
  let endurance
  if (soak) {
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage')
      return (await cdp.send('Runtime.getHeapUsage')).usedSize
    }
    const initial = await heap()
    const rounds = []
    for (let i = 0; i < 10; i++) {
      const result = await measure('drive', quick ? 1000 : 60000)
      rounds.push({ ...stats(result.deltas), heapBytes: await heap() })
    }
    endurance = { initial, rounds }
    if (rounds.at(-1).heapBytes > initial * 1.25) failures.push('heap growth >25%')
    if (rounds.at(-1).p50 < rounds[0].p50) failures.push('soak median FPS decay')
  }
  await page.evaluate(() => { window.route.race.startRace() })
  await page.waitForFunction(() => window.route.useStore.getState().race.phase === 'running')
  shots.push(await measure('circuit', quick ? 3000 : 36000))
  const dpr = await page.evaluate(() => window.__perf.dpr)
  await page.close()
  const totals = stats(shots.flatMap(s => s.deltas))
  const segments = shots.map(({ deltas, ...rest }) => ({ ...rest, ...stats(deltas) }))
  for (const k of ['drawCalls', 'triangles', 'geometries', 'textures', 'meshes', 'textureBytes', 'heapBytes']) {
    totals[k] = Math.max(...segments.map(s => s[k]))
  }
  const limits = mobile ? { p5: 30, drawCalls: 140, triangles: 450000 } :
    stage >= 6 ? { p5: 55, drawCalls: 260, triangles: 1200000, textureBytes: 48 * 1024 ** 2 } :
      { p5: 50, drawCalls: 220, triangles: 900000, textures: 12, textureBytes: 24 * 1024 ** 2 }
  if (stage && (!mobile || stage >= 6)) {
    for (const [key, limit] of Object.entries(limits)) {
      if (key === 'p5' ? totals[key] < limit : totals[key] > limit) failures.push(`${key}: ${totals[key]} (limit ${limit})`)
    }
    if (!mobile && stage >= 6 && totals.geometries + totals.meshes > 2500) failures.push('geometries + meshes >2500')
    if (!mobile && [1, 3, 4].includes(stage)) {
      const previousPath = `qa/perf-${stage - 1}.json`
      try {
        const previous = JSON.parse(await readFile(previousPath, 'utf8')).runs[0].totals
        if (stage === 1 && totals.drawCalls > previous.drawCalls + 10) failures.push('draw calls increased by >10')
        if (stage === 3 && (totals.drawCalls > previous.drawCalls + 8 || totals.triangles > previous.triangles + 20000)) failures.push('turbo delta')
        if (stage === 4 && totals.triangles > previous.triangles * 1.15) failures.push('triangles increased by >15%')
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
        failures.push(`Missing comparison: ${previousPath}`)
      }
    }
  }
  const summary = `${tier} p50/p5 ${totals.p50}/${totals.p5} FPS, ${totals.drawCalls} calls, ${totals.triangles} tris, ${totals.geometries} geometries, ${totals.textures} textures, ${(totals.heapBytes / 1048576).toFixed(1)} MiB heap`
  return { summary, tier, viewport, dpr, cpuThrottle: mobile ? 4 : 1, renderer, warmRenderMs, benchmarkMs, totals, segments, endurance, limits, failures }
}

const browser = await chromium.launch({
  channel: 'msedge', headless: false,
  args: ['--mute-audio', '--enable-gpu', '--enable-precise-memory-info', '--disable-backgrounding-occluded-windows'],
})
try {
  const runs = []
  for (const mobile of values.mobile ? [true] : stage >= 6 ? [false, true] : [false]) runs.push(await run(browser, mobile))
  const summary = runs.map(run => run.summary).join('; ')
  await mkdir('qa', { recursive: true })
  await writeFile(path(stage), JSON.stringify({ summary, stage, quick, edge: browser.version(), runs }, null, 2) + '\n')
  console.log(path(stage), summary)
  for (const run of runs) if (run.failures.length) {
    console.error(run.tier, run.failures)
    process.exitCode = 1
  }
} finally {
  await browser.close()
}
