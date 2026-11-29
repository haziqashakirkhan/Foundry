'use client'
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

export const usd = (n) => {
  n = +n || 0
  const a = Math.abs(n), s = n < 0 ? '-' : ''
  return s + '$' + (a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K' : Math.round(a))
}
const TABS = { idea: 'Idea', market: 'Market', competitors: 'Competitors', model: 'Business model', financials: 'Financials', pitch: 'Pitch', ask: 'Ask' }
const ease = [0.22, 1, 0.36, 1]

const L = ({ items }) => <ul>{(items || []).map((x, i) => <li key={i}>{x}</li>)}</ul>
const Bar = ({ pct, delay = 0 }) => (
  <div className="bar"><motion.b initial={{ width: 0 }} animate={{ width: `${Math.min(100, Math.max(2, pct))}%` }} transition={{ duration: 0.9, delay, ease }} /></div>
)
const Costs = ({ rows }) => <table><tbody>{rows.map((x, i) => <tr key={i}><td>{x.item}</td><td className="num">{usd(x.usd)}</td></tr>)}</tbody></table>

function Chart({ f }) {
  const W = 640, H = 200, P = 30, mx = Math.max(...f.flatMap((r) => [r.revenue, r.expenses]), 1)
  const X = (i) => P + (i * (W - 2 * P)) / (f.length - 1), Y = (v) => H - P - (v / mx) * (H - 2 * P)
  const pts = (k) => f.map((r, i) => `${X(i).toFixed(1)},${Y(r[k]).toFixed(1)}`).join(' ')
  const line = (k, c, d) => (
    <motion.polyline fill="none" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" style={{ stroke: `var(--${c})` }} points={pts(k)}
      initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: d, ease: 'easeInOut' }} />
  )
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Monthly revenue and expenses over 24 months">
      {[0, 0.5, 1].map((t) => <line key={t} x1={P} x2={W - P} y1={Y(mx * t)} y2={Y(mx * t)} style={{ stroke: 'var(--line)' }} />)}
      <text x={P} y="14" fontSize="11" style={{ fill: 'var(--mute)' }}>{usd(mx)}</text>
      <text x={P} y={H - 8} fontSize="11" style={{ fill: 'var(--mute)' }}>Month 1</text>
      <text x={W - P} y={H - 8} fontSize="11" textAnchor="end" style={{ fill: 'var(--mute)' }}>Month {f.length}</text>
      {line('expenses', 'red', 0)}{line('revenue', 'green', 0.2)}
    </svg>
  )
}

function Ask({ s, onAsk }) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  async function go(e) {
    e.preventDefault()
    const t = q.trim()
    if (!t || busy) return
    setBusy(true)
    const ok = await onAsk(t)
    setBusy(false)
    if (ok) setQ('')
  }
  return (
    <div className="chat">
      {(s.chat || []).map((m, i) => <motion.p key={i} className={`bub ${m.role}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{m.text}</motion.p>)}
      {!s.chat?.length && <p className="mute">Ask a follow-up about the report, for example what to build first.</p>}
      {busy && <p className="bub ai typing"><i /><i /><i /></p>}
      <form className="askrow" onSubmit={go}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the advisor" disabled={busy} />
        <button className="btn gold" disabled={busy}>Ask</button>
      </form>
    </div>
  )
}

const SEC = {
  idea: (s) => { const v = s.result.validation; return <>
    <p className="lead">{v.problem_statement}</p>
    <h3>Target audience</h3><div className="tags">{v.target_audience.map((x, i) => <span key={i}>{x}</span>)}</div>
    <h3>Feasibility</h3><Bar pct={v.feasibility_score * 10} /><p className="mute" style={{ marginTop: 8 }}>{v.feasibility_score}/10. {v.feasibility_reasoning}</p>
    <h3>Suggested improvements</h3><L items={v.improvements} /><h3>Key risks</h3><L items={v.risks} /></> },
  market: (s) => { const m = s.result.market; return <>
    {[['TAM', m.tam_usd], ['SAM', m.sam_usd], ['SOM', m.som_usd]].map(([k, x], i) => (
      <div className="mrow" key={k}><span>{k}</span><Bar pct={(x / m.tam_usd) * 100} delay={i * 0.15} /><em>{usd(x)}</em></div>))}
    <p className="mute">{m.sizing_assumptions}</p>
    <h3>Trends</h3><L items={m.trends} /><h3>Customer needs</h3><L items={m.customer_needs} /><h3>Opportunities</h3><L items={m.opportunities} /></> },
  competitors: (s) => { const c = s.result.competitors; return <>
    <div className="scroll"><table><thead><tr><th>Competitor</th><th>Type</th><th>Strengths</th><th>Weaknesses</th></tr></thead><tbody>
      {c.competitors.map((x, i) => <tr key={i}><td><b>{x.name}</b></td><td>{x.kind}</td><td><L items={x.strengths} /></td><td><L items={x.weaknesses} /></td></tr>)}</tbody></table></div>
    <h3>Feature comparison</h3>
    <div className="scroll"><table><thead><tr><th>Feature</th><th>Our product</th><th>Typical competitor</th></tr></thead><tbody>
      {c.feature_comparison.map((x, i) => <tr key={i}><td>{x.feature}</td><td>{x.our_product}</td><td>{x.competitors_typical}</td></tr>)}</tbody></table></div>
    <h3>How to stand out</h3><L items={c.differentiation} /></> },
  model: (s) => { const b = s.result.business_model; return <>
    <p className="lead"><b>{b.model}.</b> {b.rationale}</p>
    <h3>Pricing</h3><div className="grid g-tier">{b.pricing.map((t, i) => <div className="cell" key={i}><b>{t.name}</b><span className="pr">{usd(t.price_usd_month)}/mo</span><L items={t.features} /></div>)}</div>
    <h3>Revenue streams</h3><L items={b.revenue_streams} /><h3>Acquisition channels</h3><L items={b.acquisition_channels} />
    <h3>Business model canvas</h3><div className="grid g-3">{Object.entries(b.canvas).map(([k, x]) => <div className="cell" key={k}><b>{k.replace(/_/g, ' ')}</b><L items={x} /></div>)}</div>
    <h3>SWOT</h3><div className="grid g-2">{Object.entries(b.swot).map(([k, x]) => <div className="cell" key={k}><b>{k}</b><L items={x} /></div>)}</div></> },
  financials: (s) => { const f = s.result.financials; return <>
    <div className="stats">
      <div className="stat"><span>Startup cost</span><b>{usd(f.total_startup_cost)}</b></div>
      <div className="stat"><span>Fixed costs per month</span><b>{usd(f.monthly_fixed_costs_total)}</b></div>
      <div className="stat"><span>Monthly break-even</span><b>{f.breakeven_month ? `Month ${f.breakeven_month}` : 'After month 24'}</b></div>
      <div className="stat"><span>Customers to break even</span><b>{f.breakeven_customers ?? 'n/a'}</b></div></div>
    <Chart f={f.forecast} />
    <p className="legend"><i style={{ background: 'var(--green)' }} />Revenue<i style={{ background: 'var(--red)' }} />Expenses, 24 months</p>
    <h3>Startup costs</h3><Costs rows={f.startup_costs} /><h3>Monthly fixed costs</h3><Costs rows={f.monthly_fixed_costs} />
    <p className="mute" style={{ marginTop: 14 }}>Assumptions: {usd(f.price_per_customer_month)} per customer per month, {usd(f.variable_cost_per_customer)} variable cost, {f.starting_customers} starting customers, {f.monthly_growth_pct}% monthly growth. {f.notes}</p></> },
  pitch: (s) => { const p = s.result.pitch; return <>
    <h3>Executive summary</h3><p>{p.executive_summary}</p><h3>Value proposition</h3><p>{p.value_proposition}</p><h3>Business strategy</h3><p>{p.business_strategy}</p>
    <h3>Go-to-market</h3><L items={p.go_to_market} />
    <h3>Funding</h3><p><b>{usd(p.funding_ask_usd)}.</b> {p.funding_recommendation}</p><L items={p.funding_use} />
    <h3>Pitch deck outline</h3><div className="grid g-3">{p.deck.map((x, i) => <div className="cell" key={i}><b style={{ textTransform: 'none' }}>{i + 1}. {x.title}</b><L items={x.bullets} /></div>)}</div></> },
  ask: (s, p) => <Ask s={s} onAsk={p.onAsk} />,
}

export const tabsFor = (s) => {
  const r = s.result || {}
  return [r.validation && 'idea', r.market && 'market', r.competitors && 'competitors', r.business_model && 'model', r.financials && 'financials', r.pitch && 'pitch', s.status === 'completed' && 'ask'].filter(Boolean)
}

export default function Results({ s, onAsk, all }) {
  const keys = tabsFor(s)
  const [tab, setTab] = useState(null)
  if (!keys.length) return null
  const cur = keys.includes(tab) ? tab : keys[0]

  if (all) return <div className="results">{keys.filter((k) => k !== 'ask').map((k) => <section key={k}><h2>{TABS[k]}</h2>{SEC[k](s, { onAsk })}</section>)}</div>
  return (
    <div className="results">
      <nav className="tabs">
        {keys.map((k) => (
          <button key={k} className={k === cur ? 'on' : ''} onClick={() => setTab(k)}>
            {k === cur && <motion.span layoutId="tabline" className="tabline" />}{TABS[k]}
          </button>
        ))}
      </nav>
      <AnimatePresence mode="wait">
        <motion.div key={cur} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
          {SEC[cur](s, { onAsk })}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
