// node --test   (no dependencies)
import test from 'node:test'
import assert from 'node:assert/strict'

import { PROGRAM, PER_WEEK, dayById, optionByEx } from '../program.js'
import * as L from '../logic.js'

const day1 = dayById('day1')
const day2 = dayById('day2')
const day3 = dayById('day3')
const step = id => PROGRAM.flatMap(d => d.steps).find(s => s.id === id)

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

test('the program matches the three days as written', () => {
  assert.equal(PROGRAM.length, 3)
  assert.equal(PER_WEEK, 3)
  assert.equal(day3.id, 'day3')
  for (const d of PROGRAM) assert.equal(d.steps.length, 7, d.id)
  assert.deepEqual(PROGRAM.map(L.dayMinutes), [51, 51, 52])
  assert.deepEqual(step('d1-squat').options.map(o => o.name), ['Dumbbell Goblet Squat', 'Dumbbell Front Squat'])
  assert.equal(step('d1-split').minSets, 2)
  assert.deepEqual(step('d2-arms').superset.map(o => o.short), ['Pushdown', 'Curl'])
  assert.equal(step('d2-arms').name, 'Tricep Pushdown + Bicep Curl')
  // Exercise ids are history keys: an id used on two days must be the very
  // same exercise (one shared constant), or two moves would share a history.
  const byId = new Map()
  for (const o of PROGRAM.flatMap(d => d.steps.flatMap(s => s.options || s.superset || []))) {
    if (byId.has(o.ex)) assert.deepEqual(o, byId.get(o.ex), `${o.ex} is defined twice, differently`)
    byId.set(o.ex, o)
  }
  assert.deepEqual(step('d3-legs').options.map(o => o.ex), ['db-reverse-lunge', 'db-step-up'])
  // No machines: every weighted move is a dumbbell or the cable; the rest are bodyweight.
  const all = [...byId.values()]
  assert.ok(all.every(o => !o.machine), 'no machine exercises')
  assert.ok(!all.some(o => /press|curl/i.test(o.name) && /machine|leg press|seated leg curl/i.test(o.name)))
  assert.ok(all.every(o => o.cable || o.weighted === false || /dumbbell/i.test(o.name)), all.filter(o => !(o.cable || o.weighted === false || /dumbbell/i.test(o.name))).map(o => o.name).join())
  assert.equal(optionByEx('face-pull').name, 'Cable Face Pulls')
  // Two-dumbbell moves are logged per hand; one-dumbbell and stack moves aren't.
  assert.equal(optionByEx('db-bench').each, true)
  assert.equal(optionByEx('goblet-squat').each, undefined)
  assert.equal(optionByEx('db-row').each, undefined)
  assert.equal(optionByEx('db-front-squat').each, true)
})

test('days rotate 1, 2, 3, starting with Day 1', () => {
  assert.equal(L.nextDayId([]), 'day1')
  const a = finished(day1, { at: 1_000_000_000_000 })
  assert.equal(L.nextDayId([a]), 'day2')
  const b = finished(day2, { at: 1_000_100_000_000 })
  assert.equal(L.nextDayId([a, b]), 'day3')
  assert.equal(L.nextDayId([b, a]), 'day3', 'goes by finish time, not array order')
  const c = finished(day3, { at: 1_000_200_000_000 })
  assert.equal(L.nextDayId([a, b, c]), 'day1')
})

test('a new session starts on the swap used last time', () => {
  const prev = finished(day1, { at: 1_000_000_000_000, pick: { 'd1-squat': 'db-front-squat' } })
  const d = L.newDraft(day1, [prev], 'kg', 1_000_200_000_000)
  assert.equal(d.steps['d1-squat'].parts[0].ex, 'db-front-squat')
  assert.equal(d.steps['d1-bench'].parts[0].ex, 'db-bench')
  assert.equal(d.unit, 'kg')
  assert.deepEqual(d.warmup, [false, false])
  assert.equal(d.steps['d1-split'].parts[0].sets.length, 3)
  assert.equal(d.steps['d1-warmup'], undefined)
})

test('last time is kept per exercise, so swaps never mix', () => {
  const s1 = finished(day1, { at: 1_000_000_000_000, w: '50' })
  const s2 = finished(day1, { at: 1_000_100_000_000, w: '200', pick: { 'd1-squat': 'db-front-squat' } })
  assert.equal(L.lastFor([s1, s2], 'goblet-squat').sets[0].w, '50')
  assert.equal(L.lastFor([s1, s2], 'db-front-squat').sets[0].w, '200')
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
  assert.match(L.hint(opt, squat, at(10, 10, 10), 'kg', undefined, { kg: 50 }).text, /\+2\.5 kg/)
  assert.equal(L.hint(opt, squat, at(10, 9, 8), 'lb').kind, 'same')
  assert.equal(L.hint(opt, squat, at(9, 7, 6), 'lb').kind, 'hold')
  assert.equal(L.hint(opt, squat, at(10, 10), 'lb'), null, 'not enough sets to judge')
  // Cable and machine moves use the stack jump, dumbbell pairs say per hand,
  // bodyweight moves add reps.
  const row = step('d1-row')
  const jumps = { lb: { db: 5, stack: 10 }, kg: { db: 2, stack: 5 } }
  assert.match(L.hint(row.options[0], row, at(12, 12, 12), 'lb', jumps).text, /\(\+10 lb\)/)
  assert.match(L.hint(squat.options[0], squat, at(10, 10, 10), 'kg', jumps, { kg: 50 }).text, /\(\+2 kg\)/)
  const bench = step('d1-bench')
  assert.match(L.hint(bench.options[0], bench, at(10, 10, 10), 'lb').text, /\+5 lb per hand/)
  const hinge = step('d3-hinge')
  assert.match(L.hint(hinge.options[1], hinge, at(15, 15, 15), 'lb', jumps).text, /\+10 lb/, 'pull-through uses the stack jump')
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

test('when it is time to go heavier, the boxes suggest the heavier weight', () => {
  const squat = step('d1-squat')
  const opt = squat.options[0]
  const last = { unit: 'lb', sets: [10, 10, 10].map(r => ({ w: '40', r: String(r), done: true })) }
  const c = L.coach(opt, squat, last, 'lb')
  assert.equal(c.hint.kind, 'up')
  assert.deepEqual(c.bump, { add: 5, reps: 8, max: 50 })
  const sets = [{ w: '', r: '' }, { w: '', r: '' }, { w: '', r: '' }]
  assert.deepEqual(L.placeholder(last, sets, 0, c.bump), { w: '45', r: '8' })
  // A weight you type still carries forward, unbumped.
  assert.deepEqual(L.placeholder(last, [{ w: '50' }, { w: '' }], 1, c.bump), { w: '50', r: '8' })
  // Not yet at the top: same weight, last time's reps.
  const mid = { unit: 'lb', sets: [10, 9, 8].map(r => ({ w: '40', r: String(r), done: true })) }
  const c2 = L.coach(opt, squat, mid, 'lb')
  assert.equal(c2.bump, null)
  assert.deepEqual(L.placeholder(mid, sets, 1, c2.bump), { w: '40', r: '9' })
  // Bodyweight moves and timed holds never get a weight bump.
  const rear = step('d2-rear')
  assert.equal(L.coach(rear.options[1], rear, { unit: 'lb', sets: [15, 15, 15].map(r => ({ w: '', r: String(r) })) }, 'lb').bump, null)
  // A different unit last time: no bump (the numbers aren't comparable).
  assert.equal(L.coach(opt, squat, { ...last, unit: 'kg' }, 'lb').bump, null)
  assert.equal(L.addWeight('22.5', 2.5), '25')
  assert.equal(L.addWeight('17,5', 2.5), '20')
  assert.equal(L.addWeight('', 5), '')
})

test('the heaviest dumbbell caps every suggestion; past it, progress with reps', () => {
  const squat = step('d1-squat')
  const opt = squat.options[0]
  const sets = (w, ...r) => ({ unit: 'lb', sets: r.map(x => ({ w, r: String(x), done: true })) })
  // 45 → 50 is fine; 45 with a 10 lb jump stops at 50.
  assert.deepEqual(L.coach(opt, squat, sets('45', 10, 10, 10), 'lb').bump, { add: 5, reps: 8, max: 50 })
  const big = { lb: { db: 10, stack: 5 }, kg: { db: 2.5, stack: 2.5 } }
  const near = L.coach(opt, squat, sets('45', 10, 10, 10), 'lb', big)
  assert.match(near.hint.text, /go up to 50 lb, the heaviest dumbbell/)
  assert.equal(L.placeholder(sets('45', 10, 10, 10), [{ w: '' }], 0, near.bump).w, '50')
  // At 50 with the top of the range hit: no heavier weight, one more rep.
  const at50 = L.coach(opt, squat, sets('50', 10, 10, 11), 'lb')
  assert.equal(at50.hint.kind, 'max')
  assert.match(at50.hint.text, /Heaviest dumbbell \(50 lb\): aim for 11 reps/)
  assert.deepEqual(L.placeholder(sets('50', 10, 10, 11), [{ w: '' }, { w: '' }], 1, at50.bump), { w: '50', r: '11' })
  // Way past the range: make it harder with tempo instead.
  assert.match(L.coach(opt, squat, sets('50', 15, 15, 16), 'lb').hint.text, /15\+ reps .* 2-second pause/)
  assert.equal(L.coach(opt, squat, sets('50', 15, 15, 16), 'lb').bump.reps, 15)
  // Under the top of the range at 50: the usual advice.
  assert.equal(L.coach(opt, squat, sets('50', 10, 9, 8), 'lb').hint.kind, 'same')
  // The cable stack has no dumbbell limit; neither does a lifted limit.
  const row = step('d1-row')
  assert.equal(L.maxFor(row.options[0], 'lb'), null)
  assert.equal(L.coach(row.options[0], row, sets('60', 12, 12, 12), 'lb').bump.add, 5)
  assert.equal(L.coach(opt, squat, sets('50', 10, 10, 10), 'lb', undefined, { lb: null, kg: null }).hint.kind, 'up')
  assert.equal(L.addWeight('50', 5, 50), '50')
  assert.equal(L.addWeight('55', 5, 50), '55', 'never drags a heavier logged weight down')
  assert.deepEqual(L.cleanMaxDb(null), { lb: 50, kg: 22.5 })
  assert.deepEqual(L.cleanMaxDb({ lb: 40, kg: 'x' }), { lb: 40, kg: 22.5 })
  assert.deepEqual(L.cleanMaxDb({ lb: null, kg: 9999 }), { lb: null, kg: 22.5 })
})

test('new bests: heavier, or more reps at the same weight, than every earlier session', () => {
  const at = 1_000_000_000_000
  const a = finished(day1, { at, w: '40' })
  const b = finished(day1, { at: at + 1e8, w: '45', reps: r => r[0] })
  const c = finished(day1, { at: at + 2e8, w: '45', reps: r => r[0] })
  assert.deepEqual(L.newBests(a, [a]), [], 'the first time is not a best')
  const bests = L.newBests(b, [a, b, c])
  assert.ok(bests.some(x => x.ex === 'goblet-squat' && x.text === '45 lb × 8'))
  assert.ok(bests.some(x => x.ex === 'db-bench' && x.text === '45 lb each × 8'))
  assert.deepEqual(L.newBests(c, [a, b, c]), [], 'matching your best is not a new one')
  const d = finished(day1, { at: at + 3e8, w: '45', reps: r => r[0] + 1 })
  assert.ok(L.newBests(d, [a, b, c, d]).some(x => x.ex === 'goblet-squat' && x.text === '45 lb × 9'))
  // Sessions in another unit don't count.
  const kg = { ...finished(day1, { at: at + 4e8, w: '30' }), unit: 'kg' }
  assert.deepEqual(L.newBests(kg, [a, b, c, d, kg]), [])
})

test('trend: best set per session, oldest first, in the current unit', () => {
  const opt = optionByEx('goblet-squat')
  const hist = [
    { at: 3, unit: 'lb', sets: [{ w: '50', r: '8', done: true }, { w: '45', r: '10', done: true }] },
    { at: 2, unit: 'kg', sets: [{ w: '20', r: '10', done: true }] },
    { at: 1, unit: 'lb', sets: [{ w: '40', r: '10', done: true }] },
  ]
  const t = L.trend(hist, opt, 'lb')
  assert.deepEqual(t.map(p => [p.at, p.w, p.r]), [[1, 40, 10], [3, 50, 8]])
  // More reps at the same weight still rises (estimated one-rep max).
  const same = L.trend([{ at: 2, unit: 'lb', sets: [{ w: '50', r: '12', done: true }] }, { at: 1, unit: 'lb', sets: [{ w: '50', r: '10', done: true }] }], opt, 'lb')
  assert.ok(same[1].score > same[0].score)
  const plank = optionByEx('plank')
  assert.deepEqual(L.trend([{ at: 2, unit: 'kg', sets: [{ w: '', r: '60', done: true }] }, { at: 1, unit: 'lb', sets: [{ w: '', r: '45', done: true }] }], plank, 'lb').map(p => p.r), [45, 60])
  assert.equal(L.fmtBest(L.bestSet(hist[0].sets, opt).set, opt, 'lb'), '50 lb × 8')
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
  assert.equal(L.progress(day3, L.newDraft(day3, [], 'lb', 1)).total, 21, '3+3+3+3+3+6')
})

test('formatting reads naturally', () => {
  const squat = step('d1-squat').options[0]
  assert.equal(L.fmtSets([{ w: '45', r: '10' }, { w: '45', r: '10' }, { w: '45', r: '9' }], squat, 'lb'), '45 lb × 10, 10, 9')
  assert.equal(L.fmtSets([{ w: '45', r: '10' }, { w: '50', r: '8' }], squat, 'kg'), '45×10 · 50×8 kg')
  const bench = step('d1-bench').options[0]
  assert.equal(L.fmtSets([{ w: '40', r: '10' }, { w: '40', r: '9' }], bench, 'lb'), '40 lb each × 10, 9')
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

test('notes and weight jumps from storage or a backup are cleaned', () => {
  assert.deepEqual(L.cleanNotes({ 'cable-row': '  seat 4  ', x: 5, y: '', z: 'a'.repeat(200) }), { 'cable-row': 'seat 4', z: 'a'.repeat(80) })
  assert.deepEqual(L.cleanNotes('nope'), {})
  assert.deepEqual(L.cleanJumps(null), L.DEFAULT_JUMPS)
  assert.deepEqual(L.cleanJumps({ lb: { db: 10, stack: 7 }, kg: { db: 2 } }), { lb: { db: 10, stack: 5 }, kg: { db: 2, stack: 2.5 } })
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

test('switching exercise switches the instructions', () => {
  for (const day of PROGRAM) for (const step of day.steps) {
    const opts = step.options || []
    if (opts.length < 2) continue
    const tips = opts.map(o => L.tipFor(step, [o]))
    for (const [i, t] of tips.entries()) assert.ok(t, `${step.id}: ${opts[i].ex} has no tip`)
    assert.equal(new Set(tips).size, tips.length, `${step.id}: swaps share a tip`)
  }
  const sup = PROGRAM[1].steps.find(s => s.superset)
  assert.equal(L.tipFor(sup, sup.superset), sup.tip)
  assert.match(L.howUrl([{ name: 'Plank' }]), /search_query=Plank%20proper%20form$/)
})

test('one pulley: no cable move needs two stacks', () => {
  assert.equal(optionByEx('cable-fly').per, 'arm')
})
