'use client'
import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

const NODES = [
  ['validation_agent', 'Validation'], ['market_agent', 'Market'], ['competitors_agent', 'Competitors'],
  ['business_model_agent', 'Model'], ['financials_agent', 'Finance'], ['pitch_agent', 'Pitch'], ['compile_report', 'Report'],
]

const Check = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
      initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4 }} />
  </svg>
)
const Pause = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
    <rect x="3.5" y="3" width="3" height="10" rx="1" fill="currentColor" /><rect x="9.5" y="3" width="3" height="10" rx="1" fill="currentColor" />
  </svg>
)

// The signature element: a track that fills as each agent finishes. `demo` loops a preview on the home screen.
export default function Pipeline({ steps, awaiting = false, demo = false }) {
  const reduce = useReducedMotion()
  const [k, setK] = useState(0)
  useEffect(() => {
    if (!demo) return
    if (reduce) { setK(NODES.length); return }
    const t = setInterval(() => setK((x) => (x + 1) % (NODES.length + 2)), 1100)
    return () => clearInterval(t)
  }, [demo, reduce])

  const st = NODES.map(([id], i) => (demo ? (i < k ? 'done' : i === k ? 'running' : 'idle') : steps?.[id]?.status || 'idle'))
  const frac = Math.min(st.filter((x) => x === 'done').length, NODES.length - 1) / (NODES.length - 1)

  return (
    <div className={`pipe ${st.includes('running') ? 'live' : ''}`}>
      <div className="track">
        <motion.span className="fill" initial={false} animate={{ scaleX: frac }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      {NODES.map(([id, name], i) => {
        const gate = awaiting && id === 'pitch_agent'
        const s = st[i]
        return (
          <div key={id} className={`pn ${gate ? 'gate' : s}`}>
            <span className="orb">{s === 'done' && <Check />}{gate && <Pause />}{s === 'failed' && '!'}</span>
            <em>{gate ? 'Your approval' : name}</em>
          </div>
        )
      })}
    </div>
  )
}
