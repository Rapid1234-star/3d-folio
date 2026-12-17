import { useEffect, useRef, type ReactNode } from 'react'
import { ACHIEVEMENTS, useStore, type Decal, type WheelStyle } from '../store'
import { SECTIONS, LORE_INTRO } from '../content'
import { ISLANDS, SECTION_ORDER } from '../game/config'
import { fmt, exitRace, startRace } from '../game/raceControl'
import { initAudio, setMuted } from '../audio'
import { isTouchDevice } from './hooks'
import { Icon } from './Icon'

function Panel({ label, close, children, position = 'modal' }: {
  label: string; close?: () => void; children: ReactNode; position?: 'modal' | 'garage' | 'overlay'
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog className={position} aria-label={label} ref={ref}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => { e.preventDefault(); close?.() }}
      onClick={(e) => { if (e.target === e.currentTarget) close?.() }}>
      <div className={position === 'overlay' ? 'card' : 'card narrow'}>
        {close && <button className="x" onClick={close} aria-label="Close"><Icon name="close" /></button>}
        {children}
      </div>
    </dialog>
  )
}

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
    <div className="start" onKeyDown={(e) => e.stopPropagation()}>
      <div className="start-card">
        <p className="eyebrow"><Icon name="spark" size={16} /> Aayan Desai · Portfolio</p>
        <h1>Sky Courier</h1>
        <p className="role">QA automation · Full-stack development</p>
        <div className="lore">{LORE_INTRO.map((l) => <p key={l}>{l}</p>)}</div>
        <button className="cta" onClick={go} autoFocus><Icon name="route" />{progress > 0 ? `Continue · ${progress}/${SECTION_ORDER.length} lit` : 'Start driving'}<Icon name="arrow" /></button>
        <div className="start-row">
          <button className="ghost" onClick={() => setFastNav(true)}>Browse without driving</button>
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
            ? 'Steer on the left. Use gas, brake, jump and turbo on the right. Turbo recharges automatically.'
            : 'WASD or arrows to drive · Hold Shift for reusable turbo · Space to jump · R to reset · T for time of day · Y for rain'}
        </p>
      </div>
    </div>
  )
}

export function SectionOverlay() {
  const id = useStore((s) => s.overlay)
  const open = useStore((s) => s.openOverlay)
  const started = useStore((s) => s.started)
  const nav = useStore((s) => s.setFastNav)
  if (!id) return null
  const state = useStore.getState()
  const s = SECTIONS[id]
  const isSkills = id === 'skills'
  return (
    <Panel position={started ? 'overlay' : 'modal'} label={s.kicker} close={() => started ? open(null) : nav(true)}>
        <p className="eyebrow">{s.title}</p>
        <h2>{s.kicker}</h2>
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
                <span>{Math.round(state.driftTime)}s skidding</span>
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
        <button className="ghost back" onClick={() => nav(true)}>All sections</button>
    </Panel>
  )
}

export function FastNav({ fallback = false }: { fallback?: boolean }) {
  const open = useStore((s) => s.fastNav)
  const set = useStore((s) => s.setFastNav)
  const ov = useStore((s) => s.openOverlay)
  const visited = useStore((s) => s.visited)
  const overlay = useStore((s) => s.overlay)
  if (fallback ? overlay !== null : !open) return null
  return (
    <Panel label="All sections" close={fallback ? undefined : () => set(false)}>
        <p className="eyebrow">Aayan Desai · Portfolio</p>
        <h2>All sections</h2>
        {fallback && <p>WebGL 2 is unavailable. Browse the full portfolio here without driving.</p>}
        <ul className="navlist">
          {SECTION_ORDER.map((id) => (
            <li key={id}>
              <button onClick={() => ov(id)} style={{ borderLeftColor: ISLANDS[id].accent }}>
                <b>{SECTIONS[id].kicker} {visited.includes(id) && <em>Delivered</em>}</b>
                <span>{SECTIONS[id].lede}</span>
                <Icon name="arrow" size={18} />
              </button>
            </li>
          ))}
        </ul>
    </Panel>
  )
}

export function Garage() {
  const open = useStore((s) => s.garage)
  const set = useStore((s) => s.setGarage)
  const c = useStore((s) => s.custom)
  const setCustom = useStore((s) => s.setCustom)
  if (!open) return null
  const wheels: WheelStyle[] = ['classic', 'spoked', 'chunky']
  const decals: Decal[] = ['none', 'stripe', 'dots', 'star']
  return (
    <Panel position="garage" label="Garage" close={() => set(false)}>
        <p className="eyebrow">Garage</p>
        <h2>Customize your car</h2>
        <h3>Body</h3>
        <div className="swatches">{BODY.map((k) => <button key={k} aria-pressed={c.body === k} className={c.body === k ? 'on' : ''} style={{ background: k }} onClick={() => setCustom({ body: k })} aria-label={`Body ${k}`} />)}</div>
        <h3>Accent</h3>
        <div className="swatches">{ACCENT.map((k) => <button key={k} aria-pressed={c.accent === k} className={c.accent === k ? 'on' : ''} style={{ background: k }} onClick={() => setCustom({ accent: k })} aria-label={`Accent ${k}`} />)}</div>
        <h3>Wheels</h3>
        <div className="seg">{wheels.map((w) => <button key={w} aria-pressed={c.wheels === w} className={c.wheels === w ? 'on' : ''} onClick={() => setCustom({ wheels: w })}>{w}</button>)}</div>
        <h3>Decal</h3>
        <div className="seg">{decals.map((d) => <button key={d} aria-pressed={c.decal === d} className={c.decal === d ? 'on' : ''} onClick={() => setCustom({ decal: d })}>{d}</button>)}</div>
        <button className="cta small" onClick={() => set(false)}>Done</button>
    </Panel>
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
    <Panel label="Achievements" close={() => set(false)}>
        <p className="eyebrow">{got.length}/{ACHIEVEMENTS.length} unlocked · {sparks} sparks</p>
        <h2>Achievements</h2>
        <ul className="ach">
          {ACHIEVEMENTS.map((a) => (
            <li key={a.id} className={got.includes(a.id) ? 'on' : ''}>
              <b>{a.title} {got.includes(a.id) && <small>· Unlocked</small>}</b><span>{a.desc}</span>
            </li>
          ))}
        </ul>
        <h3>Time trial records</h3>
        {best.length === 0 ? <p className="sub">Light all seven districts, then take the Sky Lift to Skyline Circuit.</p> : (
          <ol className="board">{best.map((t, i) => <li key={i}>{fmt(t)}</li>)}</ol>
        )}
        {bestLap !== null && <p className="sub">Best lap {fmt(bestLap)}</p>}
        <button className="ghost danger" onClick={() => { if (confirm('Reset all progress?')) reset() }}>Reset progress</button>
    </Panel>
  )
}

export function RaceResults() {
  const race = useStore((s) => s.race)
  const best = useStore((s) => s.best)
  const mode = useStore((s) => s.mode)
  if (mode !== 'circuit' || race.phase !== 'finished') return null
  return (
    <Panel label="Race results">
        <p className="eyebrow">Skyline Circuit · {race.newBest ? 'New best lap!' : 'Finished'}</p>
        <h2>{fmt(race.total)}</h2>
        <ul className="ach">
          {race.lapTimes.map((t, i) => <li key={i} className="on"><b>Lap {i + 1}</b><span>{fmt(t)}</span></li>)}
        </ul>
        <h3>Top times</h3>
        <ol className="board">{best.map((t, i) => <li key={i} className={Math.abs(t - race.total) < 1 ? 'me' : ''}>{fmt(t)}</li>)}</ol>
        <div className="links">
          <button className="cta small" onClick={() => startRace()}>Race again</button>
          <button className="ghost" onClick={() => exitRace()}>Return to valley</button>
        </div>
    </Panel>
  )
}
