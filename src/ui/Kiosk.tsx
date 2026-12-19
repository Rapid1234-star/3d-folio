import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { journal, projects } from '../contentMatrix'
import { ISLANDS, type SectionId } from '../game/config'
import { currentUi, live, useStore } from '../store'
import { Icon } from './Icon'
import './kiosk.css'

function Pin() {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current!
    const line = svg.querySelector('line')!, dot = svg.querySelector('circle')!
    const attach = () => {
      const rect = svg.parentElement!.getBoundingClientRect()
      line.setAttribute('x2', String(rect.x + 10))
      line.setAttribute('y2', String(rect.y + 36))
    }
    attach()
    window.addEventListener('resize', attach)
    let frame = 0
    const update = () => {
      frame = requestAnimationFrame(update)
      const { x, y, visible } = live.pin
      svg.style.visibility = visible ? 'visible' : 'hidden'
      if (!visible) return
      const px = `${x * 100}%`, py = `${y * 100}%`
      line.setAttribute('x1', px)
      line.setAttribute('y1', py)
      dot.setAttribute('cx', px)
      dot.setAttribute('cy', py)
    }
    update()
    return () => {
      window.removeEventListener('resize', attach)
      cancelAnimationFrame(frame)
    }
  }, [])
  return <svg className="pin" ref={ref} aria-hidden="true">
    <line />
    <circle r="6" />
  </svg>
}

function Carousel() {
  const [index, select] = useState(0)
  const { text, cover } = projects[index]
  const step = (by: number) => select(i => (i + projects.length + by) % projects.length)
  return <section aria-label="Projects" aria-roledescription="carousel">
    <div className="cover">
      <img src={cover} alt="" />
      <button aria-label="Previous project" onClick={() => step(-1)}>‹</button>
      <button aria-label="Next project" onClick={() => step(1)}>›</button>
    </div>
    <div aria-live="polite">
      <h3><a href={text.href} target="_blank" rel="noreferrer">{text.title}&#160;↗</a></h3>
      <small>{text.sub}</small>
      <p>{text.items?.[0]}</p>
    </div>
  </section>
}

function Highlights({ id }: { id: SectionId }) {
  const sparks = useStore(s => s.sparks)
  const awards = useStore(s => s.achievements.length)
  const bestLap = useStore(s => s.bestLap)
  const bestAir = useStore(s => s.bestAir)
  if (id === 'secret') {
    return (
      <section>
        <h3>Valley stats</h3>
        <p>{sparks} sparks · {awards} achievements · Best air {bestAir.toFixed(1)}s{bestLap !== null ? ` · Best lap ${(bestLap / 1000).toFixed(2)}s` : ''}</p>
        <small>Built procedurally in React Three Fiber · Web Audio synth</small>
      </section>
    )
  }
  if (id === 'projects') return <Carousel />
  return journal(id).blocks.map(b => <section key={b.title}>
    <h3>{b.href ? <a href={b.href} target="_blank" rel="noreferrer">{b.title} ↗</a> : b.title}</h3>
    {b.sub && <small>{b.sub}</small>}
    {b.items && <p>{b.items.join(' · ')}</p>}
    {b.tags && <p>{b.tags.join(' · ')}</p>}
  </section>)
}

export function Kiosk() {
  const id = useStore(s => s.kiosk)
  const active = useStore(s => currentUi(s).mode === 'kiosk')
  const close = useStore(s => s.openKiosk)
  const expand = useStore(s => s.openOverlay)
  useEffect(() => {
    if (!id) return
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat && currentUi().escape === 'close-kiosk') close(null)
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [id, close])
  if (!id) return null
  const s = journal(id)
  return <aside key={id} className="journal" aria-label={`${s.kicker} journal`} inert={!active}
    style={{ '--district': ISLANDS[id].accent } as CSSProperties}>
    <Pin />
    <div className="paper">
      <header>
        <div><small>{s.title}</small><h2>{s.kicker}</h2></div>
        <button onClick={() => expand(id)}>Expand</button>
        <button onClick={() => close(null)} aria-label="Close journal"><Icon name="close" /></button>
      </header>
      <div className="entries" tabIndex={0}>
        <p>{s.lede}</p>
        <Highlights id={id} />
        <footer>{s.links?.map(([label, href]) =>
          <a key={href} href={href} target="_blank" rel="noreferrer"
            download={href.endsWith('.pdf') ? 'Aayan_Desai_Resume.pdf' : undefined}>{label} ↗</a>)}</footer>
      </div>
    </div>
  </aside>
}
