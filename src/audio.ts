/** All sound is synthesised with the Web Audio API. No audio files are used. */

let ctx: AudioContext | null = null
let master: GainNode | null = null
let engineOsc: OscillatorNode | null = null
let engineOsc2: OscillatorNode | null = null
let engineGain: GainNode | null = null
let engineFilter: BiquadFilterNode | null = null
let musicGain: GainNode | null = null
let noiseBuf: AudioBuffer | null = null
let muted = false

export function initAudio() {
  if (ctx) {
    void ctx.resume()
    return
  }
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = muted ? 0 : 0.8
  master.connect(ctx.destination)

  // engine
  engineFilter = ctx.createBiquadFilter()
  engineFilter.type = 'lowpass'
  engineFilter.frequency.value = 400
  engineGain = ctx.createGain()
  engineGain.gain.value = 0
  engineOsc = ctx.createOscillator()
  engineOsc.type = 'sawtooth'
  engineOsc2 = ctx.createOscillator()
  engineOsc2.type = 'square'
  const g2 = ctx.createGain()
  g2.gain.value = 0.35
  engineOsc.connect(engineFilter)
  engineOsc2.connect(g2).connect(engineFilter)
  engineFilter.connect(engineGain).connect(master)
  engineOsc.start()
  engineOsc2.start()

  musicGain = ctx.createGain()
  musicGain.gain.value = 0.5
  musicGain.connect(master)

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1

  startMusic()
}

export function setMuted(m: boolean) {
  muted = m
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05)
}

export function updateEngine(speed: number, throttle: number, boosting: boolean, active: boolean) {
  if (!ctx || !engineOsc || !engineOsc2 || !engineGain || !engineFilter) return
  const t = ctx.currentTime
  const f = 55 + Math.min(Math.abs(speed), 60) * 3.1 + (boosting ? 40 : 0)
  engineOsc.frequency.setTargetAtTime(f, t, 0.05)
  engineOsc2.frequency.setTargetAtTime(f * 0.5, t, 0.05)
  engineFilter.frequency.setTargetAtTime(300 + Math.abs(speed) * 22 + Math.abs(throttle) * 200, t, 0.08)
  const vol = active ? 0.05 + Math.min(Math.abs(speed) / 60, 1) * 0.07 + (boosting ? 0.03 : 0) : 0
  engineGain.gain.setTargetAtTime(vol, t, 0.08)
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, dest?: AudioNode, slideTo?: number) {
  if (!ctx || !master) return
  const t = ctx.currentTime + when
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(dest ?? master)
  o.start(t)
  o.stop(t + dur + 0.05)
}

function noise(dur: number, vol: number, freq: number, when = 0) {
  if (!ctx || !master || !noiseBuf) return
  const t = ctx.currentTime + when
  const s = ctx.createBufferSource()
  s.buffer = noiseBuf
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.setValueAtTime(freq, t)
  f.frequency.exponentialRampToValueAtTime(freq * 3, t + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(f).connect(g).connect(master)
  s.start(t)
  s.stop(t + dur + 0.05)
}

export const sfx = {
  charge(step: number) { tone(330 * 2 ** (step / 8), .095, 'sine', .09) },
  collect() { tone(880, 0.12, 'triangle', 0.18); tone(1320, 0.18, 'triangle', 0.14, 0.07) },
  deliver() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.2, i * 0.09)) },
  turbo() { noise(0.7, 0.25, 500); tone(160, 0.5, 'sawtooth', 0.08, 0, undefined, 520) },
  bump() { tone(110, 0.15, 'square', 0.12, 0, undefined, 60) },
  ring() { tone(988, 0.2, 'sine', 0.2); tone(1480, 0.3, 'sine', 0.16, 0.08) },
  beep(high = false) { tone(high ? 880 : 440, high ? 0.5 : 0.15, 'square', 0.12) },
  ach() { [660, 880, 1320].forEach((f, i) => tone(f, 0.25, 'sine', 0.16, i * 0.08)) },
  respawn() { tone(600, 0.35, 'sine', 0.14, 0, undefined, 200) },
  beacon() {
    noise(2.4, 0.3, 200)
    ;[110, 165, 220, 330, 440].forEach((f, i) => tone(f, 2.5, 'sawtooth', 0.06, i * 0.2))
  },
  reveal() {
    noise(1.15, 0.16, 180)
    tone(140, 0.9, 'sine', 0.12, 0, undefined, 420)
    tone(523, 0.75, 'triangle', 0.08, 0.12, undefined, 784)
  },
}

// ---- adaptive music -------------------------------------------------------
const musicState = { intensity: 0, night: 0, running: false }
export function setMusic(intensity: number, night: number) {
  musicState.intensity = intensity
  musicState.night = night
}

const DAY = [0, 2, 4, 7, 9, 12, 9, 7] // major pentatonic-ish
const NIGHT = [0, 3, 5, 7, 10, 12, 10, 7] // minor pentatonic
const ROOTS = [196, 220, 175, 165] // chord roots

function startMusic() {
  if (musicState.running || !ctx || !musicGain) return
  musicState.running = true
  let step = 0
  let next = ctx.currentTime + 0.2
  const sched = () => {
    if (!ctx || !musicGain) return
    const tempo = 84 + musicState.intensity * 40
    const stepDur = 60 / tempo / 2
    while (next < ctx.currentTime + 0.4) {
      const bar = Math.floor(step / 8) % ROOTS.length
      const scale = musicState.night > 0.5 ? NIGHT : DAY
      const root = ROOTS[bar]
      const s = step % 8
      const note = root * Math.pow(2, scale[(s * 3 + bar) % scale.length] / 12)
      const when = next - ctx.currentTime
      if (s % 2 === 0 || musicState.intensity > 0.4) tone(note, stepDur * 1.6, 'triangle', 0.05 + musicState.intensity * 0.03, when, musicGain)
      if (s === 0) tone(root / 2, stepDur * 7, 'sine', 0.09, when, musicGain)
      if (s % 4 === 0) tone(root / 4, 0.18, 'sine', 0.12, when, musicGain, root / 8)
      if (musicState.intensity > 0.55 && s % 2 === 1) noise(0.05, 0.05, 6000, when)
      next += stepDur
      step++
    }
  }
  setInterval(sched, 120)
}
