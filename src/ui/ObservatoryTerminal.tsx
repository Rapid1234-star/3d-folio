import { LINKS, SECTIONS } from '../content'
import { fmt } from '../game/raceControl'
import { ACHIEVEMENTS, UPGRADE_COSTS, useStore, type CircuitCondition, type UpgradeKey } from '../store'

const TRACKS: { key: UpgradeKey; label: string; desc: string }[] = [
  { key: 'turboSpeed', label: 'Turbo Speed', desc: '+4 / +8 m/s boost & stack cap' },
  { key: 'boostAccel', label: 'Boost Accel', desc: '+15% / +30% boost thrust' },
  { key: 'jumpPower', label: 'Jump Power', desc: '+1.6 / +3.2 m/s hop impulse' },
]

const CONDITIONS: { id: CircuitCondition; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'midnight', label: 'Midnight Neon' },
]

export function ObservatoryTerminal({ compact = false }: { compact?: boolean }) {
  const sparks = useStore(s => s.sparks)
  const spent = useStore(s => s.spentSparks)
  const upgrades = useStore(s => s.upgrades)
  const purchase = useStore(s => s.purchaseUpgrade)
  const raceSpec = useStore(s => s.raceSpec)
  const setRaceSpec = useStore(s => s.setRaceSpec)
  const condition = useStore(s => s.circuitCondition)
  const setCondition = useStore(s => s.setCircuitCondition)
  const phase = useStore(s => s.race.phase)
  const stockBest = useStore(s => s.records.bestLap)
  const openBest = useStore(s => s.openRecords.bestLap)
  const starUnlocked = useStore(s => s.achievements.includes('starCourier'))
  const awards = useStore(s => s.achievements.length)
  const locked = phase === 'countdown' || phase === 'running'
  const available = Math.max(0, sparks - spent)

  return (
    <div className="obs-term" style={{ display: 'grid', gap: compact ? 8 : 12 }}>
      <section className="blk" style={{ padding: compact ? '6px 0' : undefined }}>
        <h3>Spark Ledger</h3>
        <div className="tags big">
          <span><b>{available}</b> available</span>
          <span><b>{sparks}</b> lifetime (Spark Collector)</span>
          <span>{awards}/{ACHIEVEMENTS.length} awards</span>
          {starUnlocked && <span>Star Trail unlocked</span>}
        </div>
      </section>

      <section className="blk" style={{ padding: compact ? '6px 0' : undefined }}>
        <h3>Upgrades (Hub &amp; Open Spec)</h3>
        <div style={{ display: 'grid', gap: 6 }}>
          {TRACKS.map(({ key, label, desc }) => {
            const lv = upgrades[key]
            const maxed = lv === 2
            const cost = lv === 2 ? 0 : UPGRADE_COSTS[lv]
            const canBuy = !maxed && available >= cost
            return (
              <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <b>{label}</b> <small>Lv {lv}/2</small>
                  {!compact && <div className="sub" style={{ margin: 0 }}>{desc}</div>}
                </div>
                <button
                  type="button"
                  className={canBuy ? 'cta small' : 'ghost'}
                  disabled={!canBuy}
                  onClick={() => purchase(key)}
                  style={{ margin: 0, whiteSpace: 'nowrap' }}
                >
                  {maxed ? 'Maxed' : `${cost} sparks`}
                </button>
              </div>
            )
          })}
        </div>
      </section>

      <section className="blk" style={{ padding: compact ? '6px 0' : undefined }}>
        <h3>Race Spec {locked && <small>(locked during race)</small>}</h3>
        <div className="seg" role="group" aria-label="Race specification">
          <button type="button" disabled={locked} aria-pressed={raceSpec === 'stock'} className={raceSpec === 'stock' ? 'on' : ''} onClick={() => setRaceSpec('stock')}>
            Stock Spec{stockBest !== null ? ` · ${fmt(stockBest)}` : ''}
          </button>
          <button type="button" disabled={locked} aria-pressed={raceSpec === 'open'} className={raceSpec === 'open' ? 'on' : ''} onClick={() => setRaceSpec('open')}>
            Open Spec{openBest !== null ? ` · ${fmt(openBest)}` : ''}
          </button>
        </div>
        <h3 style={{ marginTop: 8 }}>Circuit Condition</h3>
        <div className="seg" role="group" aria-label="Circuit lighting condition">
          {CONDITIONS.map(c => (
            <button key={c.id} type="button" disabled={locked} aria-pressed={condition === c.id} className={condition === c.id ? 'on' : ''} onClick={() => setCondition(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </section>

      {!compact && (
        <section className="blk">
          <h3>Courier Dossier</h3>
          <p className="sub" style={{ marginTop: 0 }}>{SECTIONS.about.blocks[0]?.title} · {SECTIONS.about.blocks[0]?.sub}</p>
          <p style={{ margin: '0 0 8px' }}>{SECTIONS.about.blocks[0]?.items?.[0]}</p>
          <div className="links">
            <a className="cta small" href={LINKS.resume} target="_blank" rel="noreferrer" download="Aayan_Desai_Resume.pdf">
              Download Resume (PDF)
            </a>
            <small className="sub" style={{ margin: 0, alignSelf: 'center' }}>Also always available in About (no unlock required).</small>
          </div>
        </section>
      )}
    </div>
  )
}
