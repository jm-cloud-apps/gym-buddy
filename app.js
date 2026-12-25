// Gym Buddy: screens, events and storage. Plain ES modules, no build step.
// The plan lives in program.js; the pure logic (tested) in logic.js.

import { PROGRAM, PER_WEEK, dayById } from './program.js'
import * as L from './logic.js'

const KEY = 'gym-buddy.v1'
const view = document.getElementById('view')
const restbar = document.getElementById('restbar')
const toastEl = document.getElementById('toast')

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const fmtDay = ms => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
const fmtTime = ms => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
const minutes = (a, b) => Math.max(1, Math.round((b - a) / 60000))
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'

// ── Storage ────────────────────────────────────────────────────────────────
function load() {
  const fresh = { unit: 'lb', awake: true, sessions: [], draft: null, rest: null, notes: {}, jumps: L.cleanJumps(null), maxDb: L.cleanMaxDb(null) }
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (!raw || typeof raw !== 'object') return fresh
    const rest = raw.rest && Number.isFinite(raw.rest.endsAt) ? { endsAt: raw.rest.endsAt, label: String(raw.rest.label || ''), beeped: !!raw.rest.beeped } : null
    return {
      unit: raw.unit === 'kg' ? 'kg' : 'lb',
      awake: raw.awake !== false,
      sessions: (Array.isArray(raw.sessions) ? raw.sessions : []).map(L.cleanSession).filter(s => s && s.finishedAt),
      draft: raw.draft ? L.cleanSession(raw.draft) : null,
      rest,
      notes: L.cleanNotes(raw.notes),
      jumps: L.cleanJumps(raw.jumps),
      maxDb: L.cleanMaxDb(raw.maxDb),
    }
  } catch {
    return fresh
  }
}

let state = load()

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { toast('Couldn’t save: phone storage is full?') }
}

// A draft with a finish time is a past workout being edited, not a new one.
const editing = () => !!state.draft?.finishedAt

// The sessions a workout is compared with: all of them, or when editing a
// past workout, only the ones before it.
const pastSessions = () => {
  const d = state.draft
  return d?.finishedAt ? state.sessions.filter(s => s.id !== d.id && s.finishedAt < d.finishedAt) : state.sessions
}

// Last time, the hint and the suggested bump for one exercise slot.
function coachFor(step, p, ex) {
  const opt = L.optionFor(step, p, ex)
  const last = L.lastFor(pastSessions(), opt.ex)
  return { opt, last, ...L.coach(opt, step, last, state.draft?.unit || state.unit, state.jumps, state.maxDb) }
}

// Ask the browser not to clear our storage under pressure (Safari 17+).
const askPersist = () => { try { navigator.storage?.persist?.().catch(() => {}) } catch {} }

// ── Routing ────────────────────────────────────────────────────────────────
const ROUTES = { home: renderHome, workout: renderWorkout, history: renderHistory, settings: renderSettings }
const routeName = () => {
  const r = location.hash.replace(/^#\/?/, '')
  return ROUTES[r] ? r : 'home'
}

function render() {
  let r = routeName()
  if (r === 'workout' && !state.draft) { history.replaceState(null, '', '#/'); r = 'home' }
  ROUTES[r]()
  document.body.dataset.route = r
  keepAwake(r === 'workout')
  showRest()
  runClock()
}

function go(r) {
  const h = r === 'home' ? '#/' : `#/${r}`
  if (location.hash === h || (r === 'home' && !location.hash)) { render(); window.scrollTo(0, 0) } else location.hash = h
}

window.addEventListener('hashchange', () => {
  render()
  if (routeName() === 'workout') scrollToCurrent()
  else window.scrollTo(0, 0)
})

// ── Home ───────────────────────────────────────────────────────────────────
function targetText(step, opt) {
  if (step.kind === 'warmup') return `${step.sets} light sets`
  const sets = step.minSets ? `${step.minSets}–${step.sets}` : `${step.sets}`
  if (opt.unit === 'sec') return `${sets} holds`
  const reps = opt.reps ? `${opt.reps[0]}–${opt.reps[1]}` : ''
  return `${sets} × ${reps}${opt.per ? ` / ${opt.per}` : ''}${step.superset ? ' each' : ''}`
}

const dayShort = id => PROGRAM.find(d => d.id === id)?.name.replace('Day ', 'D') ?? '•'

function renderHome() {
  const next = dayById(L.nextDayId(state.sessions))
  const others = PROGRAM.filter(d => d.id !== next.id)
  const replace = !state.draft ? '' : editing()
    ? ' data-confirm="Tap again to drop your unsaved edit"'
    : ' data-confirm="Tap again to replace the workout in progress"'
  view.innerHTML = `
    <header class="bar">
      <h1>Gym Buddy</h1>
      <nav class="nav"><a class="link" href="#/history">History</a><a class="link" href="#/settings">Settings</a></nav>
    </header>
    ${state.draft ? resumeCard(state.draft) : ''}
    <section class="card hero">
      <p class="eyebrow">${state.sessions.length ? 'Next up' : 'Start here'}</p>
      <h2 class="day-title">${esc(next.name)}</h2>
      <p class="focus">${esc(next.focus)}</p>
      <p class="meta">${L.workSteps(next).length} exercises + warm-up · about ${L.dayMinutes(next)} min</p>
      <button class="btn primary big" data-act="start" data-day="${next.id}"${replace}>Start ${esc(next.name)}</button>
      ${others.map(o => `<button class="btn quiet" data-act="start" data-day="${o.id}"${replace}>Do ${esc(o.name)} instead</button>`).join('')}
    </section>
    ${weekCard()}
    ${lastCard()}
    <h3 class="section">The plan</h3>
    ${PROGRAM.map(planCard).join('')}
  `
}

function resumeCard(d) {
  const day = dayById(d.dayId)
  const p = L.progress(day, d)
  if (d.finishedAt) {
    return `<section class="card resume">
      <div>
        <p class="eyebrow">Editing</p>
        <h2>${esc(day.name)} · ${fmtDay(d.finishedAt)}</h2>
        <p class="meta">Changes aren’t saved until you tap Save changes.</p>
      </div>
      <a class="btn primary" href="#/workout">Continue</a>
    </section>`
  }
  return `<section class="card resume">
    <div>
      <p class="eyebrow">In progress</p>
      <h2>${esc(day.name)} · ${p.done}/${p.total} sets</h2>
      <p class="meta">Started ${fmtTime(d.startedAt)}</p>
    </div>
    <a class="btn primary" href="#/workout">Resume</a>
  </section>`
}

function weekCard() {
  const cells = L.weekCells(state.sessions, Date.now())
  const n = cells.reduce((k, c) => k + c.days.length, 0)
  return `<section class="card week">
    <div class="row-between"><h3>This week</h3><span class="meta">${n >= PER_WEEK ? `${n} workouts ✓` : `${n} of ${PER_WEEK} workouts`}</span></div>
    <div class="week-strip">
      ${cells.map(c => `<div class="cell${c.today ? ' today' : ''}${c.days.length ? ' hit' : ''}">
        <span class="dow">${new Date(c.from).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
        <span class="dot">${c.days.map(dayShort).join(' ')}</span>
      </div>`).join('')}
    </div>
  </section>`
}

// Exercises where the last session hit the top of the range on every set.
function heavierNextTime(s) {
  const day = PROGRAM.find(d => d.id === s.dayId)
  const ups = []
  if (!day) return ups
  for (const step of L.workSteps(day)) {
    const e = s.steps[step.id]
    if (!e) continue
    e.parts.forEach((part, p) => {
      const opt = L.optionFor(step, p, part.ex)
      const h = L.hint(opt, step, L.lastFor(state.sessions, opt.ex), state.unit, state.jumps, state.maxDb)
      if (h?.kind === 'up') ups.push(opt.short || opt.name)
    })
  }
  return ups
}

function lastCard() {
  const s = L.newestFirst(state.sessions)[0]
  if (!s) return ''
  const ups = heavierNextTime(s)
  const bests = L.newBests(s, state.sessions)
  return `<section class="card">
    <p class="eyebrow">Last workout</p>
    <h3>${esc(PROGRAM.find(d => d.id === s.dayId)?.name || s.dayId)} · ${fmtDay(s.finishedAt)}</h3>
    <p class="meta">${minutes(s.startedAt, s.finishedAt)} min · ${L.setsDone(s)} sets</p>
    ${bests.length ? `<div class="bests"><p class="best-title">★ New best${bests.length === 1 ? '' : 's'}</p><ul>${bests.map(b => `<li>${esc(b.name)} <b>${esc(b.text)}</b></li>`).join('')}</ul></div>` : ''}
    ${ups.length ? `<p class="hint up">↑ Go heavier next time: ${esc(ups.join(', '))}</p>` : ''}
    <a class="link more" href="#/history">See history ›</a>
  </section>`
}

function planCard(day) {
  return `<details class="card plan">
    <summary><span><b>${esc(day.name)}</b> · ${esc(day.focus)}</span><span class="meta">~${L.dayMinutes(day)} min</span></summary>
    <ol class="plan-list">
      ${day.steps.map(step => {
        const parts = step.kind === 'warmup' ? [] : L.partsOf(step)
        const first = parts[0]?.[0]
        const name = step.kind === 'warmup' ? step.name
          : step.superset ? step.superset.map(o => o.name).join(' + ')
            : first.name
        const alts = !step.superset && parts[0]?.length > 1 ? ` <span class="alt">or ${esc(parts[0].slice(1).map(o => o.name).join(' or '))}</span>` : ''
        return `<li><span class="n">${esc(step.step)}</span><div>
          <b>${esc(name)}</b>${alts}
          <span class="meta">${esc(targetText(step, first || {}))} · rest ${L.fmtRest(step.rest)} · ~${step.est} min</span>
        </div></li>`
      }).join('')}
    </ol>
  </details>`
}

// ── Workout ────────────────────────────────────────────────────────────────
const openCards = new Map() // stepId → true/false when the user toggled a card

function renderWorkout() {
  const d = state.draft
  const day = dayById(d.dayId)
  const ed = editing()
  view.innerHTML = `
    <header class="wbar${ed ? ' editing' : ''}">
      <div class="row">
        <a class="link back" href="${ed ? '#/history' : '#/'}">‹ ${ed ? 'History' : 'Home'}</a>
        <div class="wtitle">${ed ? `<b>Editing ${esc(day.name)}</b> <span>${fmtDay(d.finishedAt)}</span>` : `<b>${esc(day.name)}</b> <span>${esc(day.focus)}</span>`}</div>
        <span class="clock" id="clock" aria-label="Time in workout">${ed ? '' : '0:00'}</span>
      </div>
      <div class="pbar" aria-hidden="true"><i id="pfill"></i></div>
      <p class="ptext" id="ptext"></p>
    </header>
    ${day.steps.map(step => stepCard(day, step)).join('')}
    <section class="finish">
      ${ed
        ? `<button class="btn primary big" data-act="finish">Save changes</button>
      <button class="btn quiet danger" data-act="discard" data-confirm="Tap again to drop your changes">Cancel edit</button>`
        : `<button class="btn primary big" data-act="finish" data-confirm="Tap again to finish">Finish workout</button>
      <button class="btn quiet danger" data-act="discard" data-confirm="Tap again to throw this workout away">Discard workout</button>`}
    </section>
  `
  updateProgress()
}

function stepCard(day, step) {
  if (step.kind === 'warmup') return warmCard(step)
  const e = L.ensureEntry(state.draft, step)
  const opts = e.parts.map((part, p) => L.optionFor(step, p, part.ex))
  const doneN = Math.min(...e.parts.map(part => part.sets.filter(x => x.done).length))
  const allDone = e.parts.every(part => part.sets.every(x => x.done))
  const open = openCards.has(step.id) ? openCards.get(step.id) : !allDone && !editing()
  const title = step.name || (step.superset ? opts.map(o => o.name).join(' + ') : opts[0].name)
  const kit = opts.some(o => o.cable) ? 'Cable' : opts.some(o => o.machine) ? 'Machine' : ''
  return `<section class="card step${allDone ? ' done' : ''}${open ? ' open' : ''}" id="card-${step.id}">
    <button class="step-head" data-act="toggle" data-step="${step.id}" aria-expanded="${open}">
      <span class="num">${allDone ? CHECK : esc(step.step)}</span>
      <span class="head-text">
        <span class="name">${esc(title)}</span>
        <span class="target"><b>${esc(targetText(step, opts[0]))}</b> · rest ${L.fmtRest(step.rest)}${step.superset ? ' <span class="tag">Superset</span>' : ''}${kit ? ` <span class="tag">${kit}</span>` : ''}</span>
      </span>
      <span class="count">${doneN}/${step.sets}</span>
    </button>
    ${open ? stepBody(step, e, opts) : ''}
  </section>`
}

function stepBody(step, e, opts) {
  const unit = state.draft.unit
  const parts = L.partsOf(step)
  const locked = e.parts[0].sets.some(x => x.done)
  const chips = !step.superset && parts[0].length > 1
    ? `<div class="chips" role="group" aria-label="Which exercise">${parts[0].map(o =>
        `<button class="chip${o.ex === e.parts[0].ex ? ' on' : ''}" data-act="pick" data-step="${step.id}" data-ex="${esc(o.ex)}"${locked ? ' disabled' : ''}>${esc(o.name)}</button>`).join('')}</div>`
    : ''
  const coached = e.parts.map((part, p) => coachFor(step, p, part.ex))
  const info = coached.map(({ opt, last, hint: h }, p) => {
    const who = step.superset ? `<b class="letter">${'AB'[p]}</b> ${esc(opt.name)}: ` : ''
    const line = last
      ? `${who}Last time (${fmtDay(last.at)}): <b>${esc(L.fmtSets(last.sets, opt, last.unit))}</b>`
      : `${who}<span class="faint">First time${opt.weighted === false ? '' : ': find a weight you can do for the whole range'}.</span>`
    return `<p class="last">${line}</p>${h ? `<p class="hint ${h.kind}">${h.kind === 'up' || h.kind === 'max' ? '↑ ' : ''}${esc(h.text)}</p>` : ''}`
  }).join('')
  const weighted = opts.filter(o => o.weighted !== false)
  const anyW = weighted.length > 0
  const wLabel = weighted.length && weighted.every(o => o.each) ? `${unit} each` : unit
  const repsLabel = opts[0].unit === 'sec' ? 'Sec' : opts[0].per ? `Reps/${opts[0].per}` : 'Reps'
  // The +/- buttons sit under the next set to do (or the row you tap into).
  const order = []
  for (let s = 0; s < step.sets; s++) for (let p = 0; p < e.parts.length; p++) order.push([p, s])
  const active = order.find(([p, s]) => !e.parts[p].sets[s].done)
  let rows = `<div class="set-row head${anyW ? '' : ' now'}"><span>Set</span>${anyW ? `<span>${wLabel}</span>` : ''}<span>${repsLabel}</span><span></span></div>`
  for (const [p, s] of order) {
    rows += setRow(step, e, opts, coached, p, s, anyW)
    if (active && active[0] === p && active[1] === s) rows += steppers(step, opts, p, s, anyW)
  }
  return `<div class="body">
    ${chips}
    <p class="tip">${esc(L.tipFor(step, opts))} <a class="how" href="${esc(L.howUrl(opts))}" target="_blank" rel="noopener">Watch how ↗</a></p>
    ${opts.map((o, p) => noteRow(step, o, step.superset ? 'AB'[p] : '')).join('')}
    ${info}
    <div class="sets">${rows}</div>
  </div>`
}

function steppers(step, opts, p, s, anyW) {
  const opt = opts[p]
  const unit = state.draft.unit
  const j = L.fmtNum(L.jumpFor(opt, unit, state.jumps))
  const rs = opt.unit === 'sec' ? 5 : 1
  const what = opt.unit === 'sec' ? 'seconds' : 'reps'
  const btns = (f, size, label) =>
    `<div class="stp"><button data-act="bump" data-f="${f}" data-d="-1" aria-label="${size} ${label} less">−${size}</button><button data-act="bump" data-f="${f}" data-d="1" aria-label="${size} ${label} more">+${size}</button></div>`
  const wCol = !anyW ? '' : opt.weighted === false ? '<span></span>' : btns('w', j, unit)
  return `<div class="stepper-row${anyW ? '' : ' now'}" data-step="${step.id}" data-part="${p}" data-set="${s}">
    <span></span>${wCol}${btns('r', rs, what)}<span></span>
  </div>`
}

// Machine settings and grip: one note per exercise, shown on its card.
let editingNote = null
function noteRow(step, opt, letter) {
  const note = state.notes[opt.ex] || ''
  const who = letter ? `<b class="letter">${letter}</b> ` : ''
  if (editingNote === opt.ex) {
    return `<form class="note-form" data-ex="${esc(opt.ex)}" data-step="${step.id}">
      <input class="note-input" name="note" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="Seat 4, pin 7, wide grip…" value="${esc(note)}" aria-label="Setup note for ${esc(opt.name)}">
      <button class="btn small" type="submit">Save</button>
    </form>`
  }
  return note
    ? `<button class="note" data-act="note" data-ex="${esc(opt.ex)}" data-step="${step.id}">${who}<span class="note-k">Setup</span> <span class="note-v">${esc(note)}</span> <span class="note-edit">Edit</span></button>`
    : `<button class="note add" data-act="note" data-ex="${esc(opt.ex)}" data-step="${step.id}">${who}+ Add a setup note</button>`
}

function setRow(step, e, opts, coached, p, s, anyW) {
  const set = e.parts[p].sets[s]
  const opt = opts[p]
  const ph = L.placeholder(coached[p].last, e.parts[p].sets, s, coached[p].bump)
  const optional = step.minSets && s >= step.minSets
  const label = `${s + 1}${step.superset ? `<small>${'AB'[p]}</small>` : ''}`
  const target = opt.reps ? `${opt.reps[0]}–${opt.reps[1]}` : opt.unit === 'sec' ? 'sec' : ''
  const unit = state.draft.unit
  const wCell = !anyW ? ''
    : opt.weighted === false ? '<span class="bw">body</span>'
      : `<input class="w" type="text" inputmode="decimal" autocomplete="off" aria-label="Set ${s + 1} weight in ${unit}" placeholder="${esc(ph.w || unit)}" value="${esc(set.w)}">`
  return `<div class="set-row${set.done ? ' done' : ''}${optional ? ' optional' : ''}${anyW ? '' : ' now'}" data-step="${step.id}" data-part="${p}" data-set="${s}">
    <span class="set-no">${label}</span>
    ${wCell}
    <input class="r" type="text" inputmode="numeric" autocomplete="off" aria-label="Set ${s + 1} ${opt.unit === 'sec' ? 'seconds' : 'reps'}" placeholder="${esc(ph.r || target)}" value="${esc(set.r)}">
    <button class="tick" data-act="tick" aria-pressed="${set.done}" aria-label="Set ${s + 1} done">${CHECK}</button>
  </div>`
}

function warmCard(step) {
  const w = state.draft.warmup
  while (w.length < step.sets) w.push(false)
  const done = w.slice(0, step.sets).filter(Boolean).length
  const allDone = done >= step.sets
  const open = openCards.has(step.id) ? openCards.get(step.id) : !allDone && !editing()
  return `<section class="card step warm${allDone ? ' done' : ''}${open ? ' open' : ''}" id="card-${step.id}">
    <button class="step-head" data-act="toggle" data-step="${step.id}" aria-expanded="${open}">
      <span class="num">${allDone ? CHECK : esc(step.step)}</span>
      <span class="head-text">
        <span class="name">${esc(step.name)}</span>
        <span class="target"><b>${step.sets} light sets</b> · rest ${L.fmtRest(step.rest)} · ~${step.est} min</span>
      </span>
      <span class="count">${done}/${step.sets}</span>
    </button>
    ${open ? `<div class="body">
      <ul class="drills">${step.drills.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="tip">${esc(step.tip)}</p>
      <div class="warm-sets">${w.slice(0, step.sets).map((on, i) =>
        `<button class="warm-tick${on ? ' on' : ''}" data-act="warm" data-i="${i}" aria-pressed="${on}">${CHECK}<span>Light set ${i + 1}</span></button>`).join('')}
      </div>
    </div>` : ''}
  </section>`
}

function redrawCard(stepId) {
  const day = dayById(state.draft.dayId)
  const step = day.steps.find(s => s.id === stepId)
  const old = document.getElementById(`card-${stepId}`)
  if (step && old) old.outerHTML = stepCard(day, step)
}

function updateProgress() {
  const d = state.draft
  if (!d) return
  const p = L.progress(dayById(d.dayId), d)
  const fill = document.getElementById('pfill')
  if (fill) fill.style.width = `${p.total ? Math.min(100, (p.done / p.total) * 100) : 0}%`
  const txt = document.getElementById('ptext')
  if (txt) txt.textContent = `${p.done} of ${p.total} sets done`
  const fin = view.querySelector('[data-act=finish]')
  if (fin && !editing()) fin.dataset.confirm = `Tap again to finish (${p.done}/${p.total} sets)`
}

// After coming back to a workout, jump to the first card that isn't done.
function scrollToCurrent() {
  const d = state.draft
  if (!d || !(L.setsDone(d) || d.warmup.some(Boolean))) return window.scrollTo(0, 0)
  const card = view.querySelector('.step.open:not(.done)')
  card ? card.scrollIntoView({ block: 'start' }) : window.scrollTo(0, 0)
}

function tickSet(stepId, p, s) {
  const d = state.draft
  const day = dayById(d.dayId)
  const step = day.steps.find(x => x.id === stepId)
  const e = L.ensureEntry(d, step)
  const set = e.parts[p].sets[s]
  if (set.done) {
    set.done = false
    save(); redrawCard(stepId); updateProgress()
    return
  }
  // One tap logs the suggested numbers when the boxes are left empty.
  const c = coachFor(step, p, e.parts[p].ex)
  const ph = L.placeholder(c.last, e.parts[p].sets, s, c.bump)
  if (!set.w && c.opt.weighted !== false && ph.w) set.w = ph.w
  if (!set.r && /^\d+$/.test(ph.r)) set.r = ph.r
  set.done = true

  if (editing()) {
    save(); redrawCard(stepId); updateProgress()
    return
  }
  unlockAudio()

  const next = L.nextUp(day, d, { stepId, p, s })
  const rest = L.restFor(step, p)
  if (!next) { state.rest = null; toast('All sets done. Tap Finish workout.') }
  else if (rest > 0) state.rest = { endsAt: Date.now() + rest * 1000, label: next.label, beeped: false }
  else { state.rest = null; toast(`Straight into: ${next.label}`) }
  save()

  const finished = e.parts.every(part => part.sets.every(x => x.done))
  if (finished) openCards.delete(stepId)
  redrawCard(stepId)
  updateProgress()
  showRest()
  if (finished && next && next.stepId !== stepId) {
    document.getElementById(`card-${next.stepId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

// When a weight is typed, later sets suggest the same weight.
function refreshPlaceholders(stepId, p) {
  const d = state.draft
  const part = d.steps[stepId].parts[p]
  const step = dayById(d.dayId).steps.find(x => x.id === stepId)
  const c = coachFor(step, p, part.ex)
  view.querySelectorAll(`.set-row[data-step="${stepId}"][data-part="${p}"] input.w`).forEach(inp => {
    const s = Number(inp.closest('.set-row').dataset.set)
    inp.placeholder = L.placeholder(c.last, part.sets, s, c.bump).w || d.unit
  })
}

// Move the +/- buttons under the set row you tapped into.
function moveSteppers(row) {
  const d = state.draft
  const card = row.closest('.step')
  if (!d || !card) return
  const bar = card.querySelector('.stepper-row')
  if (bar && bar.dataset.part === row.dataset.part && bar.dataset.set === row.dataset.set) return
  const step = dayById(d.dayId).steps.find(x => x.id === row.dataset.step)
  if (!step || step.kind === 'warmup') return
  const e = L.ensureEntry(d, step)
  const opts = e.parts.map((part, p) => L.optionFor(step, p, part.ex))
  bar?.remove()
  row.insertAdjacentHTML('afterend', steppers(step, opts, Number(row.dataset.part), Number(row.dataset.set), opts.some(o => o.weighted !== false)))
}

// +/- tapped: step the weight (by the jump) or the reps (by 1, holds by 5 s).
// From an empty box the first tap adjusts the suggestion shown in it.
function bumpSet(bar, f, dir) {
  const d = state.draft
  const stepId = bar.dataset.step
  const p = Number(bar.dataset.part)
  const s = Number(bar.dataset.set)
  const step = dayById(d.dayId).steps.find(x => x.id === stepId)
  const e = L.ensureEntry(d, step)
  const set = e.parts[p].sets[s]
  const opt = L.optionFor(step, p, e.parts[p].ex)
  const inp = view.querySelector(`.set-row[data-step="${stepId}"][data-part="${p}"][data-set="${s}"] input.${f}`)
  const size = f === 'w' ? L.jumpFor(opt, d.unit, state.jumps) : opt.unit === 'sec' ? 5 : 1
  const base = Number(String(set[f] || inp?.placeholder || '').replace(',', '.'))
  let next
  if (Number.isFinite(base) && base > 0) next = base + dir * size
  else next = f === 'r' && opt.reps ? opt.reps[0] : dir > 0 ? size : 0
  next = Math.min(next, f === 'w' ? 9999 : 999)
  const top = f === 'w' ? L.maxFor(opt, d.unit, state.maxDb) : null
  if (top && next > top) {
    if (base >= top) toast(`${L.fmtNum(top)} ${d.unit} is your heaviest dumbbell (Settings).`)
    next = Math.max(top, Number.isFinite(base) && base > top ? base : 0)
  }
  set[f] = next > 0 ? L.fmtNum(next) : ''
  if (inp) inp.value = set[f]
  save()
  if (f === 'w') refreshPlaceholders(stepId, p)
}

// ── Rest timer ─────────────────────────────────────────────────────────────
let restTimer = null
const GO_HOLD_MS = 20000 // how long the green "Go" bar stays up

function showRest() {
  const on = !!state.rest && !!state.draft && routeName() === 'workout'
  restbar.hidden = !on
  document.body.classList.toggle('resting', on)
  if (!on) { clearInterval(restTimer); restTimer = null; return }
  paintRest()
  if (!restTimer) restTimer = setInterval(paintRest, 250)
}

function paintRest() {
  const r = state.rest
  if (!r) return showRest()
  const msLeft = r.endsAt - Date.now()
  if (msLeft < -GO_HOLD_MS) { state.rest = null; save(); return showRest() }
  const go = msLeft <= 0
  restbar.classList.toggle('go', go)
  document.getElementById('rest-label').textContent = go ? 'Rest over' : 'Rest'
  document.getElementById('rest-clock').textContent = go ? 'Go' : L.fmtClock(Math.ceil(msLeft / 1000))
  document.getElementById('rest-next').innerHTML = `Next: <b>${esc(r.label)}</b>`
  document.getElementById('rest-add').hidden = go
  document.getElementById('rest-skip').textContent = go ? 'OK' : 'Skip'
  if (go && !r.beeped) {
    r.beeped = true
    save()
    if (msLeft > -3000) beep() // don't beep for a rest that ended while the phone was locked
  }
}

let audio = null
function unlockAudio() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)()
    if (audio.state === 'suspended') audio.resume()
  } catch { /* no sound, the bar still turns green */ }
}

function beep() {
  // Vibration only works after a tap (and not at all on iPhone); the green bar is the real signal.
  try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(300) } catch {}
  if (!audio) return
  const t = audio.currentTime
  for (const at of [0, 0.22, 0.44]) {
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, t + at)
    gain.gain.exponentialRampToValueAtTime(0.35, t + at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.16)
    osc.connect(gain).connect(audio.destination)
    osc.start(t + at)
    osc.stop(t + at + 0.18)
  }
}

// ── Workout clock and screen wake lock ─────────────────────────────────────
let clockTimer = null
function runClock() {
  clearInterval(clockTimer)
  clockTimer = null
  if (routeName() !== 'workout' || !state.draft || editing()) return
  const paint = () => {
    const el = document.getElementById('clock')
    if (el && state.draft) el.textContent = L.fmtClock((Date.now() - state.draft.startedAt) / 1000)
  }
  paint()
  clockTimer = setInterval(paint, 1000)
}

let wakeLock = null
async function keepAwake(on) {
  try {
    if (on && state.awake && !wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen')
      wakeLock.addEventListener('release', () => { wakeLock = null })
    } else if ((!on || !state.awake) && wakeLock) {
      await wakeLock.release()
      wakeLock = null
    }
  } catch { wakeLock = null }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  keepAwake(routeName() === 'workout')
  showRest()
})

// ── History ────────────────────────────────────────────────────────────────
let histTab = 'workouts'

function renderHistory() {
  view.innerHTML = `
    <header class="bar"><a class="link back" href="#/">‹ Home</a><h1>History</h1><span class="spacer"></span></header>
    <div class="seg" role="tablist">
      ${[['workouts', 'Workouts'], ['exercises', 'By exercise']].map(([k, label]) =>
        `<button class="seg-btn${histTab === k ? ' on' : ''}" role="tab" aria-selected="${histTab === k}" data-act="htab" data-tab="${k}">${label}</button>`).join('')}
    </div>
    ${histTab === 'workouts' ? workoutsList() : exercisesList()}
  `
}

function workoutsList() {
  const list = L.newestFirst(state.sessions)
  if (!list.length) return '<p class="empty">No workouts yet. Finish one and it shows up here.</p>'
  return list.map(s => {
    const day = PROGRAM.find(d => d.id === s.dayId)
    const bests = new Set(L.newBests(s, state.sessions).map(b => b.ex))
    const lines = !day ? '' : L.workSteps(day).map(step => (s.steps[step.id]?.parts || []).map((part, p) => {
      const done = part.sets.filter(x => x.done)
      if (!done.length) return ''
      const opt = L.optionFor(step, p, part.ex)
      const star = bests.has(part.ex) ? ' <em class="best">★ New best</em>' : ''
      return `<li><span>${esc(opt.name)}${star}</span><b>${esc(L.fmtSets(done, opt, s.unit))}</b></li>`
    }).join('')).join('')
    return `<details class="card hist">
      <summary>
        <span class="h-day">${esc(day?.name || s.dayId)}</span>
        <span class="h-date">${fmtDay(s.finishedAt)}</span>
        <span class="meta">${minutes(s.startedAt, s.finishedAt)} min · ${L.setsDone(s)} sets</span>
      </summary>
      <ul class="hist-lines">${lines || '<li class="faint">No sets logged.</li>'}</ul>
      <div class="hist-actions">
        <button class="btn small" data-act="edit" data-id="${esc(s.id)}">Edit</button>
        <button class="btn quiet danger small" data-act="del" data-id="${esc(s.id)}" data-confirm="Tap again to delete">Delete</button>
      </div>
    </details>`
  }).join('')
}

function exercisesList() {
  const cards = []
  const seen = new Set()
  for (const day of PROGRAM) {
    for (const step of L.workSteps(day)) {
      for (const opt of L.partsOf(step).flat()) {
        if (seen.has(opt.ex)) continue
        seen.add(opt.ex)
        const h = L.historyFor(state.sessions, opt.ex, 12)
        if (!h.length) continue
        const note = state.notes[opt.ex]
        cards.push(`<section class="card ex-hist">
          <h3>${esc(opt.name)}</h3>
          ${progressBlock(h, opt)}
          ${note ? `<p class="meta">Setup: ${esc(note)}</p>` : ''}
          <ol>${h.slice(0, 6).map(x => `<li><span class="h-date">${fmtDay(x.at)}</span><b>${esc(L.fmtSets(x.sets, opt, x.unit))}</b></li>`).join('')}</ol>
        </section>`)
      }
    }
  }
  return cards.join('') || '<p class="empty">Nothing logged yet.</p>'
}

// Best set ever, and a trend line of the best set per session: the change
// since the first session in view, and a sparkline when there are 2 or more.
function progressBlock(hist, opt) {
  const unit = state.unit
  const pts = L.trend(hist, opt, unit)
  const all = hist.flatMap(x => (opt.weighted === false || opt.unit === 'sec' || x.unit === unit ? x.sets : []))
  const best = L.bestSet(all, opt)
  const bestLine = best ? `<p class="meta">Best: <b class="ink">${esc(L.fmtBest(best.set, opt, unit))}</b></p>` : ''
  if (pts.length < 2) return bestLine
  const first = pts[0], last = pts[pts.length - 1]
  const since = new Date(first.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  // Say it in plain terms: the weight change, or at the same weight, the rep change.
  const reps = opt.unit === 'sec' ? 's' : 'reps'
  const dw = last.w != null ? last.w - first.w : 0
  const dr = last.r - first.r
  const [n, what] = dw ? [dw, unit] : [dr, last.w != null ? `${reps} at ${L.fmtNum(last.w)} ${unit}` : reps]
  const delta = n > 0
    ? `<p class="delta up">↑ ${L.fmtNum(n)} ${what} since ${since}</p>`
    : n < 0 ? `<p class="delta">↓ ${L.fmtNum(-n)} ${what} since ${since}</p>` : `<p class="delta">Same as ${since}</p>`
  return `<div class="trend">${sparkline(pts, opt)}<div>${delta}${bestLine}</div></div>`
}

// One series, so no legend: a quiet 2px line with the latest session marked.
// The dated list under it is the table view.
function sparkline(pts, opt) {
  const W = 120, H = 40, PX = 6, PY = 6
  const vs = pts.map(p => p.score)
  const lo = Math.min(...vs), hi = Math.max(...vs)
  const x = i => PX + (i * (W - 2 * PX)) / (pts.length - 1)
  const y = v => (hi === lo ? H / 2 : H - PY - ((v - lo) * (H - 2 * PY)) / (hi - lo))
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
  const say = p => (p.w != null ? `${L.fmtNum(p.w)} ${state.unit} × ${p.r}` : opt.unit === 'sec' ? `${p.r} s` : `${p.r} reps`)
  const end = pts[pts.length - 1]
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Best set over the last ${pts.length} sessions: ${say(pts[0])} to ${say(end)}">
    <polyline points="${line}" fill="none" stroke="var(--faint)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.score).toFixed(1)}" r="7" fill="transparent"><title>${fmtDay(p.at)}: ${say(p)}</title></circle>`).join('')}
    <circle cx="${x(pts.length - 1).toFixed(1)}" cy="${y(end.score).toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/>
  </svg>`
}

// ── Settings ───────────────────────────────────────────────────────────────
function renderSettings() {
  const n = state.sessions.length
  view.innerHTML = `
    <header class="bar"><a class="link back" href="#/">‹ Home</a><h1>Settings</h1><span class="spacer"></span></header>
    <section class="card">
      <h3>Weight unit</h3>
      <div class="seg">${['lb', 'kg'].map(u => `<button class="seg-btn${state.unit === u ? ' on' : ''}" data-act="unit" data-unit="${u}">${u}</button>`).join('')}</div>
      <p class="meta">Past workouts keep the unit they were logged in.</p>
    </section>
    <section class="card">
      <h3>Your gym</h3>
      <p class="meta">How much heavier “go heavier” means, what the +/− buttons add, and the heaviest dumbbell, which suggestions never go past.</p>
      ${jumpSeg('db', 'Dumbbells go up by')}
      <label class="label" for="maxdb">Heaviest dumbbell</label>
      <div class="max-row">
        <input id="maxdb" class="num-input" type="text" inputmode="decimal" autocomplete="off" placeholder="No limit" value="${esc(state.maxDb[state.unit] ?? '')}">
        <span class="meta">${state.unit} (leave empty for no limit)</span>
      </div>
      ${jumpSeg('stack', 'Cable stack goes up by')}
    </section>
    <section class="card">
      <label class="switch-row">
        <span><b>Keep the screen on</b><span class="meta block">During a workout, so the rest timer stays in view.</span></span>
        <input type="checkbox" data-act="awake"${state.awake ? ' checked' : ''}>
      </label>
    </section>
    <section class="card">
      <h3>Backup</h3>
      <p class="meta">Your log is saved on this phone only (${n} workout${n === 1 ? '' : 's'}). Save a backup now and then, e.g. to Files or iCloud Drive.</p>
      <button class="btn" data-act="export">Save a backup file</button>
      <label class="btn">Restore from a backup<input type="file" accept="application/json,.json" id="import" hidden></label>
    </section>
    <section class="card">
      <h3>Put it on your home screen</h3>
      <ol class="howto">
        <li>Open this page in <b>Safari</b>.</li>
        <li>Tap <b>Share</b>, then <b>Add to Home Screen</b>.</li>
        <li>Open Gym Buddy from that icon from now on.</li>
      </ol>
      <p class="meta">The icon and a Safari tab keep separate logs, so always use the icon.</p>
    </section>
    <section class="card">
      <button class="btn quiet danger" data-act="wipe" data-confirm="Tap again to erase every workout">Erase all data</button>
    </section>
  `
}

const jumpSeg = (k, label) => `
  <p class="label">${label}</p>
  <div class="seg">${L.JUMP_CHOICES[state.unit].map(v =>
    `<button class="seg-btn${state.jumps[state.unit][k] === v ? ' on' : ''}" data-act="jump" data-k="${k}" data-v="${v}">${v} ${state.unit}</button>`).join('')}</div>`

function localDate() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function exportBackup() {
  const body = JSON.stringify({ app: 'gym-buddy', version: 2, exportedAt: new Date().toISOString(), unit: state.unit, jumps: state.jumps, maxDb: state.maxDb, notes: state.notes, sessions: state.sessions }, null, 1)
  const name = `gym-buddy-${localDate()}.json`
  const file = new File([body], name, { type: 'application/json' })
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return }
  } catch (e) {
    if (e?.name === 'AbortError') return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

document.addEventListener('change', async ev => {
  if (ev.target.id === 'maxdb') {
    const v = Number(ev.target.value.replace(',', '.'))
    state.maxDb[state.unit] = v > 0 && v <= 500 ? Math.round(v * 100) / 100 : null
    ev.target.value = state.maxDb[state.unit] ?? ''
    save()
    return toast(state.maxDb[state.unit] ? `Heaviest dumbbell: ${state.maxDb[state.unit]} ${state.unit}.` : 'No dumbbell limit.')
  }
  if (ev.target.id !== 'import') return
  const file = ev.target.files?.[0]
  ev.target.value = ''
  if (!file) return
  try {
    const data = JSON.parse(await file.text())
    const incoming = Array.isArray(data) ? data : data?.sessions
    if (!Array.isArray(incoming)) throw new Error('not a Gym Buddy backup')
    const { sessions, added } = L.mergeSessions(state.sessions, incoming)
    state.sessions = sessions
    state.notes = { ...L.cleanNotes(data?.notes), ...state.notes } // notes already on the phone win
    if (data?.jumps && JSON.stringify(state.jumps) === JSON.stringify(L.cleanJumps(null))) state.jumps = L.cleanJumps(data.jumps)
    if (data?.maxDb && JSON.stringify(state.maxDb) === JSON.stringify(L.cleanMaxDb(null))) state.maxDb = L.cleanMaxDb(data.maxDb)
    save()
    render()
    toast(added ? `Restored ${added} workout${added === 1 ? '' : 's'}.` : 'Nothing new in that backup.')
  } catch (e) {
    toast(`Couldn’t read that file (${e.message}).`)
  }
})

// ── Events ─────────────────────────────────────────────────────────────────
// Buttons with data-confirm need a second tap within a few seconds.
function armed(btn) {
  if (btn.dataset.armed === '1') return true
  btn.dataset.armed = '1'
  btn.dataset.label = btn.textContent
  btn.textContent = btn.dataset.confirm
  btn.classList.add('armed')
  setTimeout(() => {
    if (!btn.isConnected || btn.dataset.armed !== '1') return
    btn.dataset.armed = ''
    btn.textContent = btn.dataset.label
    btn.classList.remove('armed')
  }, 3500)
  return false
}

const ACTIONS = {
  start(el) {
    state.draft = L.newDraft(dayById(el.dataset.day), state.sessions, state.unit, Date.now())
    state.rest = null
    openCards.clear()
    save()
    askPersist()
    go('workout')
  },
  toggle(el) {
    const id = el.dataset.step
    openCards.set(id, !document.getElementById(`card-${id}`).classList.contains('open'))
    redrawCard(id)
  },
  pick(el) {
    const e = state.draft.steps[el.dataset.step]
    if (e.parts[0].sets.some(x => x.done)) return
    e.parts[0].ex = el.dataset.ex
    save()
    redrawCard(el.dataset.step)
  },
  tick(el) {
    const row = el.closest('.set-row')
    tickSet(row.dataset.step, Number(row.dataset.part), Number(row.dataset.set))
  },
  warm(el) {
    const d = state.draft
    const i = Number(el.dataset.i)
    const day = dayById(d.dayId)
    const step = day.steps.find(s => s.kind === 'warmup')
    d.warmup[i] = !d.warmup[i]
    if (d.warmup[i]) {
      unlockAudio()
      const warm = d.warmup.slice(0, step.sets)
      const first = L.workSteps(day)[0]
      const firstOpt = L.optionFor(first, 0, L.ensureEntry(d, first).parts[0].ex)
      const label = warm.every(Boolean) ? `${firstOpt.short || firstOpt.name} · set 1` : `Light set ${warm.findIndex(x => !x) + 1}`
      state.rest = { endsAt: Date.now() + step.rest * 1000, label, beeped: false }
      if (warm.every(Boolean)) openCards.delete(step.id)
    }
    save()
    redrawCard(step.id)
    showRest()
  },
  finish() {
    const d = state.draft
    if (editing()) {
      if (!L.setsDone(d) && !d.warmup.some(Boolean)) return toast('Nothing is ticked. Tick a set, or delete this workout in History.')
      const i = state.sessions.findIndex(s => s.id === d.id)
      if (i >= 0) state.sessions[i] = d
      else state.sessions.push(d)
      state.draft = null
      state.rest = null
      save()
      toast('Changes saved.')
      return go('history')
    }
    state.draft = null
    state.rest = null
    if (!L.setsDone(d) && !d.warmup.some(Boolean)) {
      save()
      toast('Nothing was logged, so nothing was saved.')
    } else {
      d.finishedAt = Date.now()
      state.sessions.push(d)
      save()
      const n = L.newBests(d, state.sessions).length
      toast(`Saved: ${L.setsDone(d)} sets in ${minutes(d.startedAt, d.finishedAt)} min. ${n ? `${n} new best${n === 1 ? '' : 's'}!` : 'Nice work.'}`)
    }
    go('home')
  },
  discard() {
    const wasEdit = editing()
    state.draft = null
    state.rest = null
    save()
    go(wasEdit ? 'history' : 'home')
  },
  edit(el) {
    const s = state.sessions.find(x => x.id === el.dataset.id)
    if (!s) return
    if (state.draft && state.draft.id !== s.id) return toast(editing() ? 'Save or cancel the other edit first.' : 'Finish or discard the workout in progress first.')
    if (!state.draft) state.draft = JSON.parse(JSON.stringify(s))
    state.rest = null
    openCards.clear()
    save()
    go('workout')
  },
  bump(el) { bumpSet(el.closest('.stepper-row'), el.dataset.f, Number(el.dataset.d)) },
  note(el) {
    editingNote = el.dataset.ex
    redrawCard(el.dataset.step)
    const inp = view.querySelector('.note-form .note-input')
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length) }
  },
  jump(el) {
    state.jumps[state.unit][el.dataset.k] = Number(el.dataset.v)
    save()
    renderSettings()
  },
  'rest-add'() {
    if (!state.rest) return
    state.rest.endsAt += 15000
    save()
    paintRest()
  },
  'rest-skip'() {
    state.rest = null
    save()
    showRest()
  },
  htab(el) { histTab = el.dataset.tab; renderHistory() },
  del(el) {
    state.sessions = state.sessions.filter(s => s.id !== el.dataset.id)
    save()
    renderHistory()
    toast('Workout deleted.')
  },
  unit(el) {
    state.unit = el.dataset.unit
    if (state.draft && !editing()) state.draft.unit = state.unit
    save()
    renderSettings()
  },
  awake(el) { state.awake = el.checked; save() },
  export() { exportBackup() },
  wipe() {
    state = { unit: state.unit, awake: state.awake, sessions: [], draft: null, rest: null, notes: {}, jumps: state.jumps, maxDb: state.maxDb }
    save()
    renderSettings()
    toast('All data erased.')
  },
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]')
  if (!el || el.disabled) return
  if (el.dataset.confirm && !armed(el)) return
  ACTIONS[el.dataset.act]?.(el, ev)
})

document.addEventListener('input', ev => {
  const inp = ev.target
  if (!inp.matches?.('.set-row input')) return
  const row = inp.closest('.set-row')
  const isW = inp.classList.contains('w')
  const clean = isW
    ? inp.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 6)
    : inp.value.replace(/\D/g, '').slice(0, 4)
  if (clean !== inp.value) inp.value = clean
  const set = state.draft?.steps[row.dataset.step]?.parts[Number(row.dataset.part)]?.sets[Number(row.dataset.set)]
  if (!set) return
  set[isW ? 'w' : 'r'] = clean
  save()
  if (isW) refreshPlaceholders(row.dataset.step, Number(row.dataset.part))
})

document.addEventListener('focusin', ev => {
  if (ev.target.matches?.('.set-row input')) moveSteppers(ev.target.closest('.set-row'))
})

// Setup notes save on Enter/Save, or when you tap away.
function saveNote(form) {
  if (!form?.isConnected || editingNote !== form.dataset.ex) return
  const v = form.querySelector('.note-input').value.trim().slice(0, 80)
  if (v) state.notes[form.dataset.ex] = v
  else delete state.notes[form.dataset.ex]
  editingNote = null
  save()
  redrawCard(form.dataset.step)
}
document.addEventListener('submit', ev => {
  if (!ev.target.matches('.note-form')) return
  ev.preventDefault()
  saveNote(ev.target)
})
document.addEventListener('focusout', ev => {
  if (!ev.target.matches?.('.note-input')) return
  const form = ev.target.closest('.note-form')
  if (ev.relatedTarget && form.contains(ev.relatedTarget)) return // tapping Save: let submit handle it
  saveNote(form)
})

// ── Toast ──────────────────────────────────────────────────────────────────
let toastTimer = null
function toast(msg) {
  toastEl.textContent = msg
  toastEl.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastEl.hidden = true }, 2800)
}

// ── Start ──────────────────────────────────────────────────────────────────
render()
if (routeName() === 'workout') scrollToCurrent()

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
