import { useEffect } from 'react'
import { ACHIEVEMENTS, live, useStore, type Decal, type WheelStyle } from '../store'
import { SECTIONS, LORE_INTRO } from '../content'
import { SECTION_ORDER, type SectionId } from '../game/config'
import { fmt, exitRace, startRace } from '../game/raceControl'
import { initAudio, setMuted } from '../audio'
import { isTouchDevice } from './hooks'

const BODY = ['#ff6f61', '#ffb199', '#2bb7b3', '#b69cff', '#ffd166', '#8fd3a6', '#5aa0e8', '#ff8fb1']
const ACCENT = ['#ffd166', '#fff1de', '#2b2140', '#2bb7b3', '#ff6f61', '#b69cff', '#9ff3ff', '#ff8fb1']

export function StartScreen() {
  const started = useStore((s) => s.started)
  const start = useStore((s) => s.start)
  const quality = useStore((s) => s.quality)
  const setQuality = useStore((s) => s.setQuality)
  const progress = useStore((s) => SECTION_ORDER.filter((k) => s.visited.includes(k)).length)
  const setFastNav = useStore((s) => s.setFastNav)
  const muted = useStore((s) => s.muted)
  const touch = isTouchDevice()
  useEffect(() => { setMuted(muted) }, [muted])
  if (started) return null
  const go = () => { initAudio(); setMuted(muted); start() }
  return (
    <div className="start">
      <div className="start-card">
        <p className="eyebrow">Aayan Desai · portfolio</p>
        <h1>Sky<br />Courier</h1>
        <div className="lore">{LORE_INTRO.map((l) => <p key={l}>{l}</p>)}</div>
        <button className="cta" onClick={go} autoFocus>{progress > 0 ? 'Continue the route' : 'Start driving'}</button>
        <div className="start-row">
          <button className="ghost" onClick={() => setFastNav(true)}>Skip to plain sections</button>
          <label className="sel">
            Graphics
            <select value={quality} onChange={(e) => setQuality(e.target.value as 'low' | 'medium' | 'high')}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
        </div>
        <p className="hint">
          {touch
            ? 'Steer with the left stick. GAS, BRAKE, DRIFT and TURBO are on the right.'
            : 'W A S D / arrows to drive · Shift to drift · Space for turbo · R to reset · T skips time · Esc closes panels'}
        </p>
      </div>
    </div>
  )
}

export function SectionOverlay() {
  const id = useStore((s) => s.overlay)
  const open = useStore((s) => s.openOverlay)
  const state = useStore()
  useEffect(() => {
    if (!id) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') open(null) }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [id, open])
  if (!id) return null
  const s = SECTIONS[id]
  const isSkills = id === 'skills'
  return (
    <aside className="overlay" role="dialog" aria-label={s.title}>
      <div className="card">
        <button className="x" onClick={() => open(null)} aria-label="Close">×</button>
        <p className="eyebrow">{s.kicker}</p>
        <h2>{s.title}</h2>
        <p className="lede">{s.lede}</p>
        <div className="blocks">
          {s.blocks.map((b) => (
            <section key={b.title} className="blk">
              <h3>{b.href ? <a href={b.href} target="_blank" rel="noreferrer">{b.title} ↗</a> : b.title}</h3>
              {b.sub && <p className="sub">{b.sub}</p>}
              {b.items?.map((t) => <p key={t}>{t}</p>)}
              {b.tags && <div className={isSkills ? 'tags big' : 'tags'}>{b.tags.map((t) => <span key={t}>{t}</span>)}</div>}
            </section>
          ))}
          {id === 'secret' && (
            <section className="blk">
              <h3>Your run</h3>
              <div className="tags big">
                <span>{state.sparks} sparks collected</span>
                <span>{Math.round(state.driftTime)}s drifted</span>
                <span>{state.bestAir.toFixed(1)}s best air</span>
                <span>{state.achievements.length}/{ACHIEVEMENTS.length} achievements</span>
              </div>
            </section>
          )}
        </div>
        {s.links && (
          <div className="links">
            {s.links.map(([label, href]) => (
              <a key={label} className="cta small" href={href} target={href.startsWith('mailto') ? undefined : '_blank'} rel="noreferrer" download={href.endsWith('.pdf') ? 'Aayan_Desai_Resume.pdf' : undefined}>{label}</a>
            ))}
          </div>
        )}
        <p className="foot">Press Esc or drive on to keep exploring.</p>
      </div>
    </aside>
  )
}

export function FastNav() {
  const open = useStore((s) => s.fastNav)
  const set = useStore((s) => s.setFastNav)
  const ov = useStore((s) => s.openOverlay)
  const visited = useStore((s) => s.visited)
  if (!open) return null
  const ids: SectionId[] = ['about', 'projects', 'skills', 'resume', 'contact']
  return (
    <div className="modal" role="dialog" aria-label="Sections">
      <div className="card narrow">
        <button className="x" onClick={() => set(false)} aria-label="Close">×</button>
        <p className="eyebrow">No driving needed</p>
        <h2>All sections</h2>
        <ul className="navlist">
          {ids.map((id) => (
            <li key={id}>
              <button onClick={() => { set(false); ov(id) }}>
                <b>{SECTIONS[id].kicker}</b>
                <span>{SECTIONS[id].lede}</span>
                {visited.includes(id) && <em>delivered</em>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function Garage() {
  const open = useStore((s) => s.garage)
  const set = useStore((s) => s.setGarage)
  const c = useStore((s) => s.custom)
  const setCustom = useStore((s) => s.setCustom)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') set(false) }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [open, set])
  if (!open) return null
  const wheels: WheelStyle[] = ['classic', 'spoked', 'chunky']
  const decals: Decal[] = ['none', 'stripe', 'dots', 'star']
  return (
    <aside className="garage" role="dialog" aria-label="Garage">
      <div className="card narrow">
        <button className="x" onClick={() => set(false)} aria-label="Close">×</button>
        <p className="eyebrow">Garage</p>
        <h2>Customize your buggy</h2>
        <h3>Body</h3>
        <div className="swatches">{BODY.map((k) => <button key={k} className={c.body === k ? 'on' : ''} style={{ background: k }} onClick={() => setCustom({ body: k })} aria-label={`Body ${k}`} />)}</div>
        <h3>Accent</h3>
        <div className="swatches">{ACCENT.map((k) => <button key={k} className={c.accent === k ? 'on' : ''} style={{ background: k }} onClick={() => setCustom({ accent: k })} aria-label={`Accent ${k}`} />)}</div>
        <h3>Wheels</h3>
        <div className="seg">{wheels.map((w) => <button key={w} className={c.wheels === w ? 'on' : ''} onClick={() => setCustom({ wheels: w })}>{w}</button>)}</div>
        <h3>Decal</h3>
        <div className="seg">{decals.map((d) => <button key={d} className={c.decal === d ? 'on' : ''} onClick={() => setCustom({ decal: d })}>{d}</button>)}</div>
        <button className="cta small" onClick={() => set(false)}>Done</button>
      </div>
    </aside>
  )
}

export function Achievements() {
  const open = useStore((s) => s.achievementsOpen)
  const set = useStore((s) => s.setAchievementsOpen)
  const got = useStore((s) => s.achievements)
  const sparks = useStore((s) => s.sparks)
  const reset = useStore((s) => s.resetProgress)
  const best = useStore((s) => s.best)
  const bestLap = useStore((s) => s.bestLap)
  if (!open) return null
  return (
    <div className="modal" role="dialog" aria-label="Achievements">
      <div className="card narrow">
        <button className="x" onClick={() => set(false)} aria-label="Close">×</button>
        <p className="eyebrow">{got.length}/{ACHIEVEMENTS.length} unlocked · {sparks} sparks</p>
        <h2>Achievements</h2>
        <ul className="ach">
          {ACHIEVEMENTS.map((a) => (
            <li key={a.id} className={got.includes(a.id) ? 'on' : ''}>
              <b>{a.title}</b><span>{a.desc}</span>
            </li>
          ))}
        </ul>
        <h3>Time trial records</h3>
        {best.length === 0 ? <p className="sub">No races yet. Drive through the Time Trial gate on the plaza.</p> : (
          <ol className="board">{best.map((t, i) => <li key={i}>{fmt(t)}</li>)}</ol>
        )}
        {bestLap !== null && <p className="sub">Best lap {fmt(bestLap)}</p>}
        <button className="ghost danger" onClick={() => { if (confirm('Reset all progress?')) reset() }}>Reset progress</button>
      </div>
    </div>
  )
}

export function RaceResults() {
  const race = useStore((s) => s.race)
  const best = useStore((s) => s.best)
  const mode = useStore((s) => s.mode)
  if (mode !== 'circuit' || race.phase !== 'finished') return null
  return (
    <div className="modal">
      <div className="card narrow">
        <p className="eyebrow">{race.newBest ? 'New best lap!' : 'Finished'}</p>
        <h2>{fmt(race.total)}</h2>
        <ul className="ach">
          {race.lapTimes.map((t, i) => <li key={i} className="on"><b>Lap {i + 1}</b><span>{fmt(t)}</span></li>)}
        </ul>
        <h3>Top times</h3>
        <ol className="board">{best.map((t, i) => <li key={i} className={Math.abs(t - race.total) < 1 ? 'me' : ''}>{fmt(t)}</li>)}</ol>
        <div className="links">
          <button className="cta small" onClick={() => startRace()}>Race again</button>
          <button className="ghost" onClick={() => exitRace()}>Back to the islands</button>
        </div>
      </div>
    </div>
  )
}

void live
