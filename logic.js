// Pure helpers: no DOM, no storage. Everything here is covered by
// tests/logic.test.mjs (`npm test`).
//
// A session looks like:
//   { id, dayId, startedAt, finishedAt, unit: 'lb'|'kg', warmup: [bool],
//     steps: { [stepId]: { parts: [ { ex, sets: [ { w, r, done } ] } ] } } }
// w and r are kept as the strings typed, so "22.5" round-trips exactly.

import { PROGRAM, optionByEx } from './program.js'

const isWarmup = step => step.kind === 'warmup'

// A step's exercise slots: one slot (with its swap options) for a normal
// step, one slot per exercise for a superset.
export const partsOf = step => (step.superset ? step.superset.map(o => [o]) : [step.options])

export const workSteps = day => day.steps.filter(s => !isWarmup(s))

export const optionFor = (step, p, ex) => partsOf(step)[p].find(o => o.ex === ex) || partsOf(step)[p][0]

// The instructions for what's picked: a swap's own tip, else the step's.
// A superset's tip covers both exercises, so it stays the step's.
export const tipFor = (step, opts) => (step.superset ? step.tip : opts[0]?.tip || step.tip) || ''

// A form-video search for the exercise(s) on the card (opens outside the app).
export const howUrl = opts =>
  'https://www.youtube.com/results?search_query=' + encodeURIComponent(opts.map(o => o.name).join(' + ') + ' proper form')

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

// "22.5", "45": weights are kept as the strings typed, so print numbers the same way.
export const fmtNum = n => String(Math.round(n * 100) / 100)

// The weight jump when you go heavier: dumbbells move in rack steps, cables
// and machines in stack steps. Both can be changed in Settings.
export const DEFAULT_JUMPS = { lb: { db: 5, stack: 5 }, kg: { db: 2.5, stack: 2.5 } }
export const JUMP_CHOICES = { lb: [2.5, 5, 10], kg: [1, 2, 2.5, 5] }

export function jumpFor(opt, unit, jumps = DEFAULT_JUMPS) {
  const j = jumps?.[unit] || DEFAULT_JUMPS[unit] || DEFAULT_JUMPS.lb
  return opt.cable || opt.machine ? j.stack : j.db
}

// The heaviest dumbbell on the rack (a setting): suggestions never go past it.
export const DEFAULT_MAX_DB = { lb: 50, kg: 22.5 }
const isDumbbell = opt => opt.weighted !== false && opt.unit !== 'sec' && !opt.cable && !opt.machine
export function maxFor(opt, unit, maxDb = DEFAULT_MAX_DB) {
  if (!isDumbbell(opt)) return null
  const m = Number(maxDb?.[unit])
  return m > 0 ? m : null
}

// "40" + 5 → "45", never past `max`. Anything that isn't a weight is returned as is.
export function addWeight(w, add, max = null) {
  const n = num(w)
  if (n == null) return w
  const next = Math.max(0, n + add)
  return fmtNum(max ? Math.min(next, Math.max(n, max)) : next)
}

// Double progression: work in the rep range at one weight; once every set
// reaches the top of the range, go heavier. At the heaviest dumbbell, keep
// progressing with reps (and slower lowering) instead.
export function hint(opt, step, last, unit, jumps = DEFAULT_JUMPS, maxDb = DEFAULT_MAX_DB) {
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
    const each = opt.each ? ' per hand' : ''
    const top = maxFor(opt, unit, maxDb)
    const w = Math.max(0, ...last.sets.map(x => num(x.w) || 0))
    if (top && w >= top) {
      const low = Math.min(...reps)
      if (low >= hi + 5) return { kind: 'max', text: `${low}+ reps with the heaviest dumbbell (${fmtNum(top)} ${unit}): make it harder with a 2-second pause at the bottom or a 4-second lowering.` }
      return { kind: 'max', text: `Heaviest dumbbell (${fmtNum(top)} ${unit}): aim for ${low + 1} reps per set, lowering slowly.` }
    }
    const jump = jumpFor(opt, unit, jumps)
    if (top && w + jump > top) return { kind: 'up', text: `Hit ${hi} on every set: go up to ${fmtNum(top)} ${unit}${each}, the heaviest dumbbell.` }
    return { kind: 'up', text: `Hit ${hi} on every set: go heavier (+${fmtNum(jump)} ${unit}${each}).` }
  }
  if (reps.some(n => n < lo)) return { kind: 'hold', text: `Under ${lo} last time: stay at this weight.` }
  return { kind: 'same', text: 'Same weight: beat last time’s reps.' }
}

// Today's advice for one exercise: the hint, plus the bump the set boxes
// should suggest when the hint says go heavier (the next weight up, aiming
// for the bottom of the rep range).
export function coach(opt, step, last, unit, jumps = DEFAULT_JUMPS, maxDb = DEFAULT_MAX_DB) {
  const h = hint(opt, step, last, unit, jumps, maxDb)
  let bump = null
  if (h && opt.weighted !== false && opt.unit !== 'sec' && opt.reps && (last.unit || unit) === unit) {
    const max = maxFor(opt, unit, maxDb)
    if (h.kind === 'up') bump = { add: jumpFor(opt, unit, jumps), reps: opt.reps[0], max }
    if (h.kind === 'max') {
      const low = Math.min(...last.sets.map(x => num(x.r)).filter(Boolean))
      bump = { add: 0, reps: Math.min(low + 1, opt.reps[1] + 5), max }
    }
  }
  return { hint: h, bump }
}

// Suggested values for one set row: the last weight you typed this session,
// else last time's weight for this set (plus the bump, if it's time to go
// heavier); last time's reps, or the bottom of the range after a bump.
export function placeholder(last, sets, s, bump = null) {
  const prev = last?.sets
  const typed = sets.slice(0, s).map(x => x?.w).filter(Boolean).pop()
  const lastW = prev?.[s]?.w || prev?.[prev.length - 1]?.w || ''
  const w = typed || (bump && lastW ? addWeight(lastW, bump.add, bump.max) : lastW)
  const r = bump ? String(bump.reps) : prev?.[s]?.r || ''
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
// Two-dumbbell moves say "each": the weight is per hand.
export function fmtSets(sets, opt, unit) {
  if (opt?.unit === 'sec') return sets.map(s => `${s.r || '?'} s`).join(' · ')
  if (opt?.weighted === false || sets.every(s => !s.w)) return `${sets.map(s => s.r || '?').join(', ')} reps`
  const u = opt?.each ? `${unit} each` : unit
  const ws = sets.map(s => s.w || '?')
  if (ws.every(w => w === ws[0])) return `${ws[0]} ${u} × ${sets.map(s => s.r || '?').join(', ')}`
  return `${sets.map(s => `${s.w || '?'}×${s.r || '?'}`).join(' · ')} ${u}`
}

// ── Bests and trends ───────────────────────────────────────────────────────
// A set's rank: heavier wins, then more reps. Bodyweight moves rank by reps,
// timed holds by seconds. null when there's nothing to rank.
function rankOf(set, opt) {
  const r = num(set.r) || 0
  if (opt.unit === 'sec' || opt.weighted === false) return r ? [r, 0] : null
  const w = num(set.w)
  return w ? [w, r] : null
}
const beats = (a, b) => !b || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])

// The best done set in a list, with its rank.
export function bestSet(sets, opt) {
  let rank = null, set = null
  for (const x of sets) {
    if (!x?.done) continue
    const k = rankOf(x, opt)
    if (k && beats(k, rank)) { rank = k; set = x }
  }
  return set && { set, rank }
}

export function fmtBest(set, opt, unit) {
  if (opt.unit === 'sec') return `${set.r} s`
  if (opt.weighted === false) return `${set.r} reps`
  return `${set.w} ${unit}${opt.each ? ' each' : ''} × ${set.r || '?'}`
}

// Exercises where this session beat every earlier one (in the same unit).
// The first time you log an exercise isn't a best: there's nothing to beat.
export function newBests(session, sessions) {
  const earlier = sessions.filter(s => s.finishedAt && s.id !== session.id && s.finishedAt < session.finishedAt && s.unit === session.unit)
  const out = []
  for (const entry of Object.values(session.steps)) {
    for (const part of entry.parts) {
      const opt = optionByEx(part.ex)
      const mine = opt && bestSet(part.sets, opt)
      if (!mine) continue
      let prev = null
      for (const s of earlier) {
        for (const e of Object.values(s.steps)) {
          for (const q of e.parts) {
            if (q.ex !== part.ex) continue
            const b = bestSet(q.sets, opt)
            if (b && beats(b.rank, prev)) prev = b.rank
          }
        }
      }
      if (prev && beats(mine.rank, prev)) out.push({ ex: part.ex, name: opt.short || opt.name, text: fmtBest(mine.set, opt, session.unit) })
    }
  }
  return out
}

// Best set per session, oldest first, for the trend line (sessions in the
// current unit only, for weighted moves). w is its weight, r its reps (or
// seconds); score puts weight and reps on one scale (estimated one-rep max),
// so more reps at the heaviest dumbbell still shows as progress.
export function trend(hist, opt, unit) {
  const weighted = opt.unit !== 'sec' && opt.weighted !== false
  return hist
    .filter(h => !weighted || h.unit === unit)
    .map(h => {
      const b = bestSet(h.sets, opt)
      if (!b) return null
      const [a, c] = b.rank
      return weighted ? { at: h.at, w: a, r: c, score: a * (1 + c / 30) } : { at: h.at, w: null, r: a, score: a }
    })
    .filter(Boolean)
    .reverse()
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

// Setup notes ("seat 4, pin 7"), kept per exercise id.
export function cleanNotes(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw).slice(0, 200)) {
    if (typeof v === 'string' && v.trim()) out[String(k).slice(0, 60)] = v.trim().slice(0, 80)
  }
  return out
}

export function cleanJumps(raw) {
  const out = JSON.parse(JSON.stringify(DEFAULT_JUMPS))
  for (const u of ['lb', 'kg']) {
    for (const k of ['db', 'stack']) {
      const v = Number(raw?.[u]?.[k])
      if (JUMP_CHOICES[u].includes(v)) out[u][k] = v
    }
  }
  return out
}

export function cleanMaxDb(raw) {
  const out = { ...DEFAULT_MAX_DB }
  for (const u of ['lb', 'kg']) {
    if (raw?.[u] === null) out[u] = null // no limit
    const v = Number(raw?.[u])
    if (raw?.[u] != null && v > 0 && v <= 500) out[u] = Math.round(v * 100) / 100
  }
  return out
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
