'use client'
import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import Pipeline from '../components/Pipeline'
import Results from '../components/Results'

const ST = {
  running: ['Agents working', 'blue'], awaiting_approval: ['Needs approval', 'amber'], completed: ['Report ready', 'green'],
  failed: ['Failed', 'red'], declined: ['Declined', ''],
}
const EX = [
  ['Food rescue app', 'A mobile app that matches local restaurants with leftover food to nearby shelters and low-income families before closing time.'],
  ['MDCAT AI tutor', 'An AI tutor for Pakistani high-school students preparing for MDCAT, with Urdu explanations and weekly progress reports for parents.'],
  ['Solar rental kits', 'A subscription service that rents and maintains solar-plus-battery kits for small shops facing frequent power outages.'],
]
const ease = [0.22, 1, 0.36, 1]
const isTodo = (s) => s.status === 'running' || s.status === 'awaiting_approval'
const ago = (t) => { const m = (Date.now() / 1000 - t) / 60; return m < 1 ? 'now' : m < 60 ? Math.floor(m) + 'm' : m < 1440 ? Math.floor(m / 60) + 'h' : Math.floor(m / 1440) + 'd' }

async function api(path, body) {
  const r = await fetch('/api' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(typeof j.detail === 'string' ? j.detail : r.status >= 500 ? 'Cannot reach the backend. Is uvicorn running on port 8000?' : 'Check your input and try again.')
  return j
}

const Dot = ({ c }) => <i className={`dot ${c}`} />
const Logo = () => (
  <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
    <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f1dcae" /><stop offset="1" stopColor="#c9a463" /></linearGradient></defs>
    <path d="M13 2l9 6v10l-9 6-9-6V8z" fill="none" stroke="url(#lg)" strokeWidth="1.6" />
    <path d="M13 2v22M4 8l9 6 9-6" fill="none" stroke="url(#lg)" strokeWidth="1" opacity=".5" />
  </svg>
)

function Hero({ onStart }) {
  const [t, setT] = useState('')
  const wrap = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } }
  const item = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.65, ease } } }
  return (
    <motion.div className="hero" variants={wrap} initial="hidden" animate="show" exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}>
      <motion.h1 variants={item}>Turn an idea into a strategy investors can read</motion.h1>
      <motion.p variants={item} className="sub">Six AI agents validate your idea, size the market, study competitors, shape the business model, plan the finances and draft the pitch. Nothing is pitched until you approve.</motion.p>
      <motion.div variants={item} className="comp">
        <textarea rows={4} value={t} onChange={(e) => setT(e.target.value)} placeholder="Who is it for, and what problem does it solve?"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onStart(t) }} />
        <div className="cf"><span>Takes a few minutes</span><button className="btn gold" onClick={() => onStart(t)}>Run the advisor</button></div>
      </motion.div>
      <motion.div variants={item} className="chips">{EX.map(([l, x]) => <button key={l} onClick={() => setT(x)}>{l}</button>)}</motion.div>
      <motion.div variants={item} className="demo"><Pipeline demo /></motion.div>
    </motion.div>
  )
}

function Detail({ s, onClose, onApprove, onAsk, onExport, printAll, onRetry }) {
  if (!s) return <motion.div className="load" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>Loading session</motion.div>
  const [label, c] = ST[s.status] || [s.status, '']
  const awaiting = s.status === 'awaiting_approval'
  return (
    <motion.div className="detail" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }}>
      <header className="dhead">
        <div><span className={`chip ${c}`}><Dot c={c} />{label}</span><h1>{s.result?.validation?.refined_idea || s.idea}</h1></div>
        <div className="acts">
          {s.status === 'completed' && <button className="btn" onClick={onExport}>Export PDF</button>}
          <button className="btn" onClick={onClose}>Close</button>
        </div>
      </header>
      <section className="panel"><Pipeline steps={s.steps} awaiting={awaiting} /></section>
      <blockquote className="idea">{s.idea}</blockquote>
      {s.error && <div className="err">{s.error}<br /><button className="btn" onClick={() => onRetry(s.idea)}>Run this idea again</button></div>}
      <AnimatePresence>
        {awaiting && (
          <motion.div className="appr" initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
            <div><b>Review before the pitch is written</b><p>The analysis and financial plan are ready below. Approve to let the Investor Pitch Agent draft the funding ask, go-to-market plan and deck outline.</p></div>
            <div className="acts"><button className="btn" onClick={() => onApprove(false)}>Decline</button><button className="btn gold" onClick={() => onApprove(true)}>Approve</button></div>
          </motion.div>
        )}
      </AnimatePresence>
      <Results s={s} onAsk={onAsk} all={printAll} />
    </motion.div>
  )
}

function Info({ s }) {
  const [label, c] = ST[s.status] || [s.status, '']
  const st = Object.values(s.steps), v = s.result?.validation
  return (
    <>
      <h4>Details</h4>
      <dl>
        <dt>Status</dt><dd><Dot c={c} />{label}</dd>
        <dt>Feasibility</dt><dd>{v ? `${v.feasibility_score}/10` : 'Pending'}</dd>
        <dt>Progress</dt><dd>{st.filter((x) => x.status === 'done').length} of {st.length} steps</dd>
        <dt>Created</dt><dd>{new Date(s.created * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</dd>
      </dl>
      <h4>Activity</h4>
      {s.logs.length ? <ul className="log">{s.logs.map((l, i) => <motion.li key={i} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>{l}</motion.li>)}</ul> : <p className="mute">No activity yet.</p>}
    </>
  )
}

export default function Page() {
  const [L, setL] = useState([])
  const [cur, setCur] = useState(null)
  const [S, setS] = useState(null)
  const [flt, setFlt] = useState('todo')
  const [nonce, setNonce] = useState(0)
  const [toast, setToast] = useState('')
  const [printAll, setPrintAll] = useState(false)

  const notify = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 4500) }, [])
  const refreshList = useCallback(() => api('/sessions').then(setL).catch(() => {}), [])
  useEffect(() => { refreshList() }, [refreshList])

  useEffect(() => {
    if (!cur) return
    let t, dead = false
    const tick = async () => {
      try {
        const s = await api('/sessions/' + cur)
        if (dead) return
        setS(s); refreshList()
        if (s.status === 'running') t = setTimeout(tick, 1500)
      } catch (e) { if (!dead) notify(e.message) }
    }
    tick()
    return () => { dead = true; clearTimeout(t) }
  }, [cur, nonce, refreshList, notify])

  const open = (id) => { if (id !== cur) { setS(null); setCur(id) } }
  const close = () => { setCur(null); setS(null) }
  async function start(text) {
    if (text.trim().length < 15) return notify('Add a few more details so the agents have something to work with.')
    try { const s = await api('/sessions', { idea: text.trim() }); setS(null); setCur(s.id); refreshList() } catch (e) { notify(e.message) }
  }
  async function approve(ok) { try { await api(`/sessions/${cur}/approve`, { approve: ok }); setNonce((n) => n + 1) } catch (e) { notify(e.message) } }
  async function ask(q) { try { await api(`/sessions/${cur}/ask`, { question: q }); setNonce((n) => n + 1); return true } catch (e) { notify(e.message); return false } }
  function exportPdf() { setPrintAll(true); setTimeout(() => { window.print(); setPrintAll(false) }, 400) }

  const todo = L.filter(isTodo).length
  const rows = L.filter((s) => flt === 'all' || isTodo(s))

  return (
    <MotionConfig reducedMotion="user">
      <div className={`app ${cur ? 'has-info' : ''}`}>
        <aside className="side">
          <div className="brand"><Logo />Foundry</div>
          <button className="btn gold wide" onClick={close}>New idea</button>
          <div className="seg">
            <button className={flt === 'todo' ? 'on' : ''} onClick={() => setFlt('todo')}>Todo{todo > 0 && <em>{todo}</em>}</button>
            <button className={flt === 'all' ? 'on' : ''} onClick={() => setFlt('all')}>All</button>
          </div>
          <div className="rows">
            <AnimatePresence initial={false}>
              {rows.map((s) => {
                const [label, c] = ST[s.status] || [s.status, '']
                return (
                  <motion.button layout="position" key={s.id} className={`row ${cur === s.id ? 'on' : ''}`} onClick={() => open(s.id)}
                    initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    {cur === s.id && <motion.span layoutId="sel" className="sel" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                    <span className="av">{(s.idea[0] || '?').toUpperCase()}</span>
                    <span className="rt">
                      <span className="rn"><b className={s.status === 'awaiting_approval' ? 'new' : ''}>{s.idea}</b><time>{ago(s.created)}</time></span>
                      <span className="rs"><Dot c={c} />{label}</span>
                    </span>
                  </motion.button>
                )
              })}
            </AnimatePresence>
            {!rows.length && <p className="empty">{flt === 'todo' ? 'Nothing needs your attention.' : 'Your ideas will show up here.'}</p>}
          </div>
          <a className="doclink" href="http://127.0.0.1:8000/docs" target="_blank" rel="noopener noreferrer">API documentation</a>
        </aside>

        <main className="main">
          <AnimatePresence mode="wait">
            {!cur
              ? <Hero key="hero" onStart={start} />
              : <Detail key={cur} s={S} onClose={close} onApprove={approve} onAsk={ask} onExport={exportPdf} printAll={printAll} onRetry={start} />}
          </AnimatePresence>
        </main>

        {cur && S && <aside className="info"><Info s={S} /></aside>}
      </div>
      <AnimatePresence>
        {toast && <motion.div className="toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>{toast}</motion.div>}
      </AnimatePresence>
    </MotionConfig>
  )
}
