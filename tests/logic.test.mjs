// node --test   (no dependencies)
import test from 'node:test'
import assert from 'node:assert/strict'

import { PROGRAM, dayById, optionByEx } from '../program.js'
import * as L from '../logic.js'

const day1 = dayById('day1')
const day2 = dayById('day2')
const step = id => [...day1.steps, ...day2.steps].find(s => s.id === id)

// A finished session with every set of every step done at the given reps.
function finished(day, { at, reps = r => r[1], w = '40', pick = {} } = {}) {
  const d = L.newDraft(day, [], 'lb', at - 3_000_000)
  for (const st of L.workSteps(day)) {
    d.steps[st.id].parts.forEach((part, p) => {
      if (pick[st.id]) part.ex = pick[st.id]
      const opt = L.optionFor(st, p, part.ex)
      part.sets.forEach(x => { x.done = true; x.w = opt.weighted === false ? '' : w; x.r = String(opt.reps ? reps(opt.reps) : 45) })
    })
  }
  d.finishedAt = at
  return d
}

test('the program matches the two days as written', () => {
  assert.equal(PROGRAM.length, 2)
  assert.equal(day1.steps.length, 7)
  assert.equal(day2.steps.length, 7)
  assert.equal(L.dayMinutes(day1), 51)
  assert.equal(L.dayMinutes(day2), 51)
  assert.deepEqual(step('d1-squat').options.map(o => o.name), ['Dumbbell Goblet Squat', 'Leg Press'])
  assert.equal(step('d1-split').minSets, 2)
  assert.deepEqual(step('d2-arms').superset.map(o => o.short), ['Pushdown', 'Curl'])
  assert.equal(step('d2-arms').name, 'Tricep Pushdown + Bicep Curl')
  // Exercise ids are history keys: they must be unique across the program.
  const ids = PROGRAM.flatMap(d => d.steps.flatMap(s => (s.options || s.superset || []).map(o => o.ex)))
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(optionByEx('face-pull').name, 'Cable Face Pulls')
})

test('days alternate, starting with Day 1', () => {
  assert.equal(L.nextDayId([]), 'day1')
  const a = finished(day1, { at: 1_000_000_000_000 })
  assert.equal(L.nextDayId([a]), 'day2')
  const b = finished(day2, { at: 1_000_100_000_000 })
  assert.equal(L.nextDayId([a, b]), 'day1')
  assert.equal(L.nextDayId([b, a]), 'day1', 'goes by finish time, not array order')
})

test('a new session starts on the swap used last time', () => {
  const prev = finished(day1, { at: 1_000_000_000_000, pick: { 'd1-squat': 'leg-press' } })
  const d = L.newDraft(day1, [prev], 'kg', 1_000_200_000_000)
  assert.equal(d.steps['d1-squat'].parts[0].ex, 'leg-press')
  assert.equal(d.steps['d1-bench'].parts[0].ex, 'db-bench')
  assert.equal(d.unit, 'kg')
  assert.deepEqual(d.warmup, [false, false])
  assert.equal(d.steps['d1-split'].parts[0].sets.length, 3)
  assert.equal(d.steps['d1-warmup'], undefined)
})

test('last time is kept per exercise, so swaps never mix', () => {
  const s1 = finished(day1, { at: 1_000_000_000_000, w: '50' })
  const s2 = finished(day1, { at: 1_000_100_000_000, w: '200', pick: { 'd1-squat': 'leg-press' } })
  assert.equal(L.lastFor([s1, s2], 'goblet-squat').sets[0].w, '50')
  assert.equal(L.lastFor([s1, s2], 'leg-press').sets[0].w, '200')
  assert.equal(L.lastFor([s1, s2], 'db-rdl'), null)
  assert.equal(L.historyFor([s1, s2], 'db-bench').length, 2)
  assert.equal(L.historyFor([s1, s2], 'db-bench')[0].sets[0].w, '200', 'newest first')
})

test('progression hint: top of the range on every set means go heavier', () => {
  const squat = step('d1-squat')
  const opt = squat.options[0]
  const at = (...r) => ({ sets: r.map(x => ({ w: '40', r: String(x), done: true })) })
  assert.equal(L.hint(opt, squat, null, 'lb'), null)
  assert.equal(L.hint(opt, squat, at(10, 10, 10), 'lb').kind, 'up')
  assert.match(L.hint(opt, squat, at(10, 10, 10), 'lb').text, /\+5 lb/)
  assert.match(L.hint(opt, squat, at(10, 10, 10), 'kg').text, /\+2\.5 kg/)
  assert.equal(L.hint(opt, squat, at(10, 9, 8), 'lb').kind, 'same')
  assert.equal(L.hint(opt, squat, at(9, 7, 6), 'lb').kind, 'hold')
  assert.equal(L.hint(opt, squat, at(10, 10), 'lb'), null, 'not enough sets to judge')
  // Cable moves go up a plate, bodyweight moves add reps.
  const row = step('d1-row')
  assert.match(L.hint(row.options[0], row, at(12, 12, 12), 'lb').text, /plate/)
  const rear = step('d2-rear')
  assert.match(L.hint(rear.options[1], rear, at(15, 15, 15), 'lb').text, /add reps/)
  // "2–3 sets": two sets at the top is enough.
  const split = step('d1-split')
  assert.equal(L.hint(split.options[0], split, at(10, 10), 'lb').kind, 'up')
  // Plank is timed.
  const core = step('d1-core')
  assert.match(L.hint(core.options[1], core, at(40, 55, 30), 'lb').text, /55 s/)
})

test('placeholders follow the weight typed this session, then last time', () => {
  const last = { sets: [{ w: '40', r: '10' }, { w: '45', r: '9' }] }
  const sets = [{ w: '50', r: '', done: false }, { w: '', r: '', done: false }, { w: '', r: '', done: false }]
  assert.deepEqual(L.placeholder(last, sets, 0), { w: '40', r: '10' })
  assert.deepEqual(L.placeholder(last, sets, 1), { w: '50', r: '9' })
  assert.deepEqual(L.placeholder(last, sets, 2), { w: '50', r: '' }, 'carries forward past an untyped set')
  assert.deepEqual(L.placeholder(null, [{ w: '' }, { w: '' }], 1), { w: '', r: '' })
  assert.deepEqual(L.placeholder({ sets: [{ w: '30', r: '8' }] }, [{ w: '' }, { w: '' }, { w: '' }], 2), { w: '30', r: '' })
})

test('superset sets alternate A then B, with no rest between them', () => {
  const arms = step('d2-arms')
  const order = L.setOrder(day2).filter(x => x.stepId === 'd2-arms').map(x => `${x.s + 1}${'AB'[x.p]}`)
  assert.deepEqual(order, ['1A', '1B', '2A', '2B', '3A', '3B'])
  assert.equal(L.restFor(arms, 0), 0)
  assert.equal(L.restFor(arms, 1), 60)
  assert.equal(L.restFor(step('d2-rdl'), 0), 120)
})

test('next up moves through the sets and wraps to anything skipped', () => {
  const d = L.newDraft(day1, [], 'lb', 1)
  let n = L.nextUp(day1, d, { stepId: 'd1-squat', p: 0, s: 0 })
  assert.equal(n.label, 'Goblet squat · set 2')
  d.steps['d1-squat'].parts[0].sets.forEach(x => { x.done = true })
  n = L.nextUp(day1, d, { stepId: 'd1-squat', p: 0, s: 2 })
  assert.equal(n.stepId, 'd1-bench')
  // Everything after core done, the squat's last set skipped: wrap back to it.
  for (const st of L.workSteps(day1)) d.steps[st.id].parts[0].sets.forEach(x => { x.done = true })
  d.steps['d1-squat'].parts[0].sets[2].done = false
  n = L.nextUp(day1, d, { stepId: 'd1-core', p: 0, s: 2 })
  assert.deepEqual([n.stepId, n.s], ['d1-squat', 2])
  d.steps['d1-squat'].parts[0].sets[2].done = true
  assert.equal(L.nextUp(day1, d, { stepId: 'd1-core', p: 0, s: 2 }), null)
})

test('progress counts "2–3 sets" as 2 planned', () => {
  const d = L.newDraft(day1, [], 'lb', 1)
  assert.deepEqual(L.progress(day1, d), { done: 0, total: 17 })
  d.steps['d1-split'].parts[0].sets.forEach(x => { x.done = true })
  assert.deepEqual(L.progress(day1, d), { done: 2, total: 17 })
  const d2 = L.newDraft(day2, [], 'lb', 1)
  assert.equal(L.progress(day2, d2).total, 21, 'superset counts both exercises: 3+3+3+3+6+3')
})

test('formatting reads naturally', () => {
  const squat = step('d1-squat').options[0]
  assert.equal(L.fmtSets([{ w: '45', r: '10' }, { w: '45', r: '10' }, { w: '45', r: '9' }], squat, 'lb'), '45 lb × 10, 10, 9')
  assert.equal(L.fmtSets([{ w: '45', r: '10' }, { w: '50', r: '8' }], squat, 'kg'), '45×10 · 50×8 kg')
  assert.equal(L.fmtSets([{ w: '', r: '15' }, { w: '', r: '12' }], step('d2-rear').options[1], 'lb'), '15, 12 reps')
  assert.equal(L.fmtSets([{ w: '', r: '45' }], step('d1-core').options[1], 'lb'), '45 s')
  assert.equal(L.fmtRest(120), '2 min')
  assert.equal(L.fmtRest(90), '90 s')
  assert.equal(L.fmtRest(45), '45 s')
  assert.equal(L.fmtClock(0), '0:00')
  assert.equal(L.fmtClock(125), '2:05')
  assert.equal(L.fmtClock(3725), '1:02:05')
})

test('week strip starts Monday and drops sessions into their day', () => {
  const wed = new Date(2026, 11, 2, 18, 0).getTime() // Wed 2 Dec 2026, 6 pm local
  const mon = new Date(2026, 10, 30, 7, 0).getTime()
  const sun = new Date(2026, 10, 29, 9, 0).getTime() // previous week
  const cells = L.weekCells([{ dayId: 'day1', finishedAt: mon }, { dayId: 'day2', finishedAt: wed }, { dayId: 'day1', finishedAt: sun }], wed)
  assert.equal(cells.length, 7)
  assert.equal(new Date(cells[0].from).getDay(), 1)
  assert.deepEqual(cells.map(c => c.days.join()), ['day1', '', 'day2', '', '', '', ''])
  assert.deepEqual(cells.map(c => c.today), [false, false, true, false, false, false, false])
})

test('bad saved data or a bad backup file is cleaned, not trusted', () => {
  assert.equal(L.cleanSession(null), null)
  assert.equal(L.cleanSession({ dayId: 'day1' }), null)
  const s = L.cleanSession({
    dayId: 'day1', startedAt: 5, finishedAt: 9, unit: 'stone', warmup: [true, 'yes'],
    steps: { 'd1-bench': { parts: [{ ex: 'db-bench', sets: [{ w: '<b>40</b>', r: 10, done: 1 }, null] }, { nope: 1 }] }, bad: 3 },
  })
  assert.equal(s.unit, 'lb')
  assert.deepEqual(s.warmup, [true, false])
  assert.deepEqual(Object.keys(s.steps), ['d1-bench'])
  // Strings are kept (the page escapes them when drawing); only `true` counts as done.
  assert.deepEqual(s.steps['d1-bench'].parts[0].sets, [{ w: '<b>40</b>', r: '10', done: false }, { w: '', r: '', done: false }])
  assert.equal(s.steps['d1-bench'].parts.length, 1)
})

test('restoring a backup adds only workouts that are new', () => {
  const a = finished(day1, { at: 1_000_000_000_000 })
  const b = finished(day2, { at: 1_000_100_000_000 })
  const { sessions, added } = L.mergeSessions([a], [a, b, b, { junk: true }, { ...b, id: 'unfinished', finishedAt: null }])
  assert.equal(added, 1)
  assert.deepEqual(sessions.map(s => s.dayId), ['day1', 'day2'])
})

test('ensureEntry repairs a draft started before the program changed', () => {
  const d = L.newDraft(day1, [], 'lb', 1)
  delete d.steps['d1-row']
  d.steps['d1-squat'].parts[0].ex = 'deleted-exercise'
  d.steps['d1-bench'].parts[0].sets.length = 1
  assert.equal(L.ensureEntry(d, step('d1-row')).parts[0].sets.length, 3)
  assert.equal(L.ensureEntry(d, step('d1-squat')).parts[0].ex, 'goblet-squat')
  assert.equal(L.ensureEntry(d, step('d1-bench')).parts[0].sets.length, 3)
})
