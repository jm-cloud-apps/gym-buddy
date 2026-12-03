// Pure helpers: no DOM, no storage. Everything here is covered by
// tests/logic.test.mjs (`npm test`).
//
// A session looks like:
//   { id, dayId, startedAt, finishedAt, unit: 'lb'|'kg', warmup: [bool],
//     steps: { [stepId]: { parts: [ { ex, sets: [ { w, r, done } ] } ] } } }
// w and r are kept as the strings typed, so "22.5" round-trips exactly.

import { PROGRAM } from './program.js'

const isWarmup = step => step.kind === 'warmup'

// A step's exercise slots: one slot (with its swap options) for a normal
// step, one slot per exercise for a superset.
export const partsOf = step => (step.superset ? step.superset.map(o => [o]) : [step.options])

export const workSteps = day => day.steps.filter(s => !isWarmup(s))

export const optionFor = (step, p, ex) => partsOf(step)[p].find(o => o.ex === ex) || partsOf(step)[p][0]

const emptySets = n => Array.from({ length: n }, () => ({ w: '', r: '', done: false }))

// Finished sessions, newest first.
export const newestFirst = sessions =>
  sessions.filter(s => s.finishedAt).sort((a, b) => b.finishedAt - a.finishedAt)

// Alternate days: after Day 1 comes Day 2, then back to Day 1.
export function nextDayId(sessions, days = PROGRAM) {
  const last = newestFirst(sessions)[0]
  if (!last) return days[0].id
  const i = days.findIndex(d => d.id === last.dayId)
  return days[(i + 1) % days.length].id
}

// Start a session. Each step starts on the swap you used last time.
export function newDraft(day, sessions, unit, now) {
  const past = newestFirst(sessions)
  const steps = {}
  for (const step of workSteps(day)) {
    const prev = past.find(s => s.steps[step.id])?.steps[step.id]
    steps[step.id] = {
      parts: partsOf(step).map((opts, p) => {
        const prevEx = prev?.parts?.[p]?.ex
        return { ex: opts.some(o => o.ex === prevEx) ? prevEx : opts[0].ex, sets: emptySets(step.sets) }
      }),
    }
  }
  const warm = day.steps.find(isWarmup)
  return { id: `s${now}`, dayId: day.id, startedAt: now, finishedAt: null, unit, warmup: Array(warm ? warm.sets : 0).fill(false), steps }
}

// Make sure a draft has an entry for every step (the program may have been
// edited since the draft was started). Mutates and returns the entry.
export function ensureEntry(draft, step) {
  const parts = partsOf(step)
  let e = draft.steps[step.id]
  if (!e || !Array.isArray(e.parts) || e.parts.length !== parts.length) {
    e = draft.steps[step.id] = { parts: parts.map(opts => ({ ex: opts[0].ex, sets: emptySets(step.sets) })) }
  }
  e.parts.forEach((part, p) => {
    if (!parts[p].some(o => o.ex === part.ex)) part.ex = parts[p][0].ex
    while (part.sets.length < step.sets) part.sets.push({ w: '', r: '', done: false })
  })
  return e
}

// The most recent finished session that logged this exercise: its done sets.
export function lastFor(sessions, ex) {
  for (const s of newestFirst(sessions)) {
    for (const entry of Object.values(s.steps)) {
      for (const part of entry.parts) {
        if (part.ex !== ex) continue
        const sets = part.sets.filter(x => x.done)
        if (sets.length) return { at: s.finishedAt, unit: s.unit, sets }
      }
    }
  }
  return null
}

// Every finished session that logged this exercise, newest first.
export function historyFor(sessions, ex, limit = 8) {
  const out = []
  for (const s of newestFirst(sessions)) {
    for (const entry of Object.values(s.steps)) {
      for (const part of entry.parts) {
        if (part.ex !== ex) continue
        const sets = part.sets.filter(x => x.done)
        if (sets.length) out.push({ at: s.finishedAt, unit: s.unit, sets })
      }
    }
    if (out.length >= limit) break
  }
  return out.slice(0, limit)
}

const num = v => {
  const n = Number(String(v).replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : null
}

// Double progression: work in the rep range at one weight; once every set
// reaches the top of the range, go heavier.
export function hint(opt, step, last, unit) {
  if (!last) return null
  if (opt.unit === 'sec') {
    const best = Math.max(0, ...last.sets.map(s => num(s.r) || 0))
    return best ? { kind: 'same', text: `Beat ${best} s on your longest hold.` } : null
  }
  if (!opt.reps) return null
  const [lo, hi] = opt.reps
  const reps = last.sets.map(s => num(s.r)).filter(Boolean)
  if (reps.length < (step.minSets ?? step.sets)) return null
  if (reps.every(n => n >= hi)) {
    if (opt.weighted === false) return { kind: 'up', text: `Hit ${hi} on every set: add reps or slow the lowering.` }
    const jump = opt.cable ? 'one plate on the stack' : unit === 'kg' ? '+2.5 kg' : '+5 lb'
    return { kind: 'up', text: `Hit ${hi} on every set: go heavier (${jump}).` }
  }
  if (reps.some(n => n < lo)) return { kind: 'hold', text: `Under ${lo} last time: stay at this weight.` }
  return { kind: 'same', text: 'Same weight: beat last time’s reps.' }
}

// Suggested values for one set row: the last weight you typed this session, else last time's weight for this set; last time's reps.
export function placeholder(last, sets, s) {
  const prev = last?.sets
  const typed = sets.slice(0, s).map(x => x?.w).filter(Boolean).pop()
  const w = typed || prev?.[s]?.w || prev?.[prev.length - 1]?.w || ''
  const r = prev?.[s]?.r || ''
  return { w, r }
}

// The order sets are done in: straight sets, or A1 B1 A2 B2 … for a superset.
export function setOrder(day) {
  const out = []
  for (const step of workSteps(day)) {
    const n = partsOf(step).length
    for (let s = 0; s < step.sets; s++) for (let p = 0; p < n; p++) out.push({ stepId: step.id, p, s })
  }
  return out
}

// The next set still to do after the one just ticked (wrapping round to any
// skipped earlier), or null when everything is done.
export function nextUp(day, draft, at) {
  const order = setOrder(day)
  const done = x => draft.steps[x.stepId]?.parts[x.p]?.sets[x.s]?.done
  const i = order.findIndex(x => x.stepId === at.stepId && x.p === at.p && x.s === at.s)
  const hit = order.slice(i + 1).find(x => !done(x)) || order.slice(0, Math.max(i, 0)).find(x => !done(x))
  if (!hit) return null
  const step = day.steps.find(st => st.id === hit.stepId)
  const opt = optionFor(step, hit.p, draft.steps[hit.stepId].parts[hit.p].ex)
  return { ...hit, label: `${opt.short || opt.name} · set ${hit.s + 1}` }
}

// Rest after a set: none between the two halves of a superset.
export const restFor = (step, p) => (step.superset && p < step.superset.length - 1 ? 0 : step.rest)

// Sets done vs sets planned ("2–3 sets" counts as 2 planned).
export function progress(day, draft) {
  let done = 0, total = 0
  for (const step of workSteps(day)) {
    const parts = draft.steps[step.id]?.parts || []
    const need = step.minSets ?? step.sets
    total += need * partsOf(step).length
    for (const part of parts) done += Math.min(part.sets.filter(x => x.done).length, need)
  }
  return { done, total }
}

export const setsDone = session =>
  Object.values(session.steps).reduce((n, e) => n + e.parts.reduce((m, p) => m + p.sets.filter(x => x.done).length, 0), 0)

// "45 lb × 10, 10, 9" when the weight held, else "45×10 · 50×8 lb".
export function fmtSets(sets, opt, unit) {
  if (opt?.unit === 'sec') return sets.map(s => `${s.r || '?'} s`).join(' · ')
  if (opt?.weighted === false || sets.every(s => !s.w)) return `${sets.map(s => s.r || '?').join(', ')} reps`
  const ws = sets.map(s => s.w || '?')
  if (ws.every(w => w === ws[0])) return `${ws[0]} ${unit} × ${sets.map(s => s.r || '?').join(', ')}`
  return `${sets.map(s => `${s.w || '?'}×${s.r || '?'}`).join(' · ')} ${unit}`
}

export const fmtRest = sec => (sec >= 120 && sec % 60 === 0 ? `${sec / 60} min` : `${sec} s`)

export function fmtClock(totalSec) {
  const t = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  const ss = String(s).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export const dayMinutes = day => day.steps.reduce((n, s) => n + (s.est || 0), 0)

// Monday-start week containing `now`: one cell per day with the sessions in it.
export function weekCells(sessions, now) {
  const d = new Date(now)
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => {
    const from = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const to = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i + 1)
    return {
      from: from.getTime(),
      today: now >= from.getTime() && now < to.getTime(),
      days: sessions.filter(s => s.finishedAt >= from.getTime() && s.finishedAt < to.getTime()).map(s => s.dayId),
    }
  })
}

// ── Storage hygiene: anything read back from localStorage or an imported
// backup goes through here, so a bad file can't break the app.
const str = v => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 12) : '')

export function cleanSession(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.dayId !== 'string') return null
  const startedAt = Number(raw.startedAt)
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null
  const steps = {}
  const src = raw.steps && typeof raw.steps === 'object' ? raw.steps : {}
  for (const [k, v] of Object.entries(src)) {
    if (!v || !Array.isArray(v.parts)) continue
    steps[String(k).slice(0, 40)] = {
      parts: v.parts.filter(p => p && typeof p.ex === 'string').slice(0, 4).map(p => ({
        ex: p.ex.slice(0, 60),
        sets: (Array.isArray(p.sets) ? p.sets : []).slice(0, 12).map(x => ({ w: str(x?.w), r: str(x?.r), done: x?.done === true })),
      })),
    }
  }
  const finishedAt = Number(raw.finishedAt)
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 40) : `s${startedAt}`,
    dayId: raw.dayId.slice(0, 40),
    startedAt,
    finishedAt: Number.isFinite(finishedAt) && finishedAt > 0 ? finishedAt : null,
    unit: raw.unit === 'kg' ? 'kg' : 'lb',
    warmup: Array.isArray(raw.warmup) ? raw.warmup.slice(0, 6).map(x => x === true) : [],
    steps,
  }
}

// Merge a backup into what's on the phone; sessions already here win.
export function mergeSessions(existing, incoming) {
  const have = new Set(existing.map(s => s.id))
  const add = []
  for (const raw of incoming) {
    const s = cleanSession(raw)
    if (!s || !s.finishedAt || have.has(s.id)) continue
    have.add(s.id)
    add.push(s)
  }
  return { sessions: [...existing, ...add].sort((a, b) => a.finishedAt - b.finishedAt), added: add.length }
}
