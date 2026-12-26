// Goals, time estimates and statistics. No screen code here, so it can be tested.
import {DAYS, LIFTS} from './plan.js';
import {isDone, trained, isExtra, mainExercises, stepOf, defaultLift, history, suggest, comebackNumber} from './logic.js';

const DAY_MS = 864e5, PER_WEEK = 2;
export const GROUPS = {
  Arms: ['A7a', 'A7b', 'B5a', 'B5b', 'B6'], 'Chest and shoulders': ['A3', 'B2', 'B4a', 'B4b'],
  Back: ['A4', 'A5', 'B3'], Legs: ['A1', 'A2', 'A6a', 'A6b', 'B1'],
};
// ids = the exercises whose weights count towards the goal
export const GOALS = [
  {id: 'arms', title: 'Bigger arms', ids: ['A7a', 'A7b'], arm: true, want: 'Bigger, stronger arms.', focus: 'Biceps curl and triceps pushdown, on both days.',
    takes: 'One step up whenever you hit top reps on all sets, and enough protein to grow.'},
  {id: 'upper', title: 'Wider upper body', ids: ['B2', 'A4', 'B4a', 'B4b'], want: 'A wider chest, shoulders and upper back.', focus: 'Incline press, pulldown, lateral raise and rear shoulders.',
    takes: "Most of these are on Day B, so don't skip it."},
  {id: 'back', title: 'Stronger back', ids: ['B3', 'A4'], want: 'A stronger, steadier back.', focus: 'Row and pulldown. Face pull, plank and dead bug support them.',
    takes: 'Slow, steady steps. Take the lighter option when your back feels off.'},
  {id: 'legs', title: 'Legs in proportion', kind: 'legs', want: 'Legs that keep up with the upper body.', focus: 'All leg exercises, on both days.', takes: 'At least 80% of your planned leg sets, over 4 weeks.'},
  {id: 'strength', title: 'Old strength back', kind: 'old', want: 'The weights you lifted before the break.', focus: 'Every exercise with an old weight in Settings.', takes: 'An easy restart, then one step at a time.'},
  {id: 'steady', title: 'Train consistently', kind: 'steady', want: 'Training as a habit.', focus: '2 workouts a week, and never two empty weeks in a row.', takes: '24 workouts in 12 weeks.'},
];

// ---------- Attendance ----------
export const attendance = state => [...state.sessions.filter(trained).map(s => s.start), ...state.past.map(p => p.at)].sort((a, b) => a - b);
export function weekStart(t, shift = 0) { // weeks run Sunday to Saturday
  const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay() + shift * 7); return d.getTime();
}
export function weeks(state, now, n) {
  const all = attendance(state);
  return Array.from({length: n}, (_, i) => {
    const start = weekStart(now, i - n + 1), end = weekStart(now, i - n + 2);
    return {start, count: all.filter(t => t >= start && t < end).length, before: !all.length || end <= all[0]};
  });
}
export function streak(state, now) {
  const w = weeks(state, now, 260).reverse();
  if (!w[0].count) w.shift(); // this week can still happen
  const stop = w.findIndex(x => !x.count);
  return stop < 0 ? w.length : stop;
}
// Workouts per week over the last 4 weeks (or since the first one, if that is shorter)
export function pace(state, now) {
  const all = attendance(state).filter(t => t <= now);
  if (!all.length) return 0;
  const span = Math.min(4, Math.max(1, (now - all[0]) / DAY_MS / 7));
  return all.filter(t => now - t < 28 * DAY_MS).length / span;
}

// ---------- Estimates ----------
export const doneHistory = (state, lift) => history(state, lift).filter(e => isDone(e) && e.kg != null);
// On how many of the two days this lift is done
const share = (state, lift) => ['A', 'B'].filter(d => DAYS[d].exercises.some(e => !e.optional && defaultLift(state, e) === lift)).length / 2 || .5;

export function estimate(state, lift, target, now) {
  const h = doneHistory(state, lift), last = h.at(-1);
  if (!target) return {kind: 'no-target'};
  if (!last) return {kind: 'no-data'};
  const step = stepOf(state, lift), steps = Math.max(0, Math.ceil((target - last.kg) / step - 1e-9));
  if (!steps) return {kind: 'reached', steps};
  if (h.length >= 6 && h.at(-6).kg >= last.kg) return {kind: 'stalled', steps};
  // Starting assumption: 3 workouts per step up to the old weight, 5 beyond it. Back-care lifts always 5.
  const old = state.settings.old[lift] ?? 0, care = LIFTS[lift].care && !state.settings.physio[lift];
  const easy = care ? 0 : Math.min(steps, Math.max(0, Math.ceil((old - last.kg) / step - 1e-9)));
  let workouts = easy * 3 + (steps - easy) * 5, own = false;
  const recent = h.slice(-12), gained = (last.kg - recent[0].kg) / step;
  if (h.length >= 4 && last.at - h[0].at >= 21 * DAY_MS && gained > 0) {
    own = true; workouts = steps * Math.max(1, (recent.length - 1) / gained);
  }
  const range = perWeek => { const w = workouts / (perWeek * share(state, lift)); return {low: Math.ceil(w * .75 - 1e-9), high: Math.ceil(w * 1.5 - 1e-9)}; };
  const p = pace(state, now);
  return {kind: p ? 'ok' : 'idle', steps, own, pace: p, ...(p ? range(p) : {}), atGoal: range(PER_WEEK)};
}

// ---------- Goals ----------
export const targetOf = (state, lift) => state.targets[lift] ?? state.settings.old[lift] ?? null;
const exOf = id => DAYS[id[0]].exercises.find(e => e.id === id);
const clamp = x => Math.min(1, Math.max(0, x));
const between = (from, to, x) => x >= to ? 1 : to <= from ? 0 : clamp((x - from) / (to - from));
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;

export function goalStatus(state, goal, now) {
  if (goal.kind === 'steady') {
    const all = attendance(state), n = all.filter(t => now - t < 84 * DAY_MS).length, w = weeks(state, now, 12);
    const gap = w.some((x, i) => i && i < 11 && !x.count && !w[i - 1].count && !w[i - 1].before);
    const left = PER_WEEK - w[11].count;
    const next = left <= 0 ? 'This week is done' : !w[11].count && !w[10].count && all.length ? "Go this week, so it isn't two empty weeks in a row" : `${left} more this week`;
    return {pct: clamp(n / 24), reached: n >= 24 && !gap, detail: `${n} of 24 workouts in the last 12 weeks`, next, items: []};
  }
  if (goal.kind === 'legs') {
    const b = balance(state, now).find(g => g.name === 'Legs');
    if (!b.planned) return {pct: 0, detail: 'No workouts in the last 4 weeks', next: 'Do your next workout', items: []};
    return {pct: clamp(b.share / .8), reached: b.share >= .8, detail: `${Math.round(b.share * 100)}% of leg sets done in 4 weeks`, next: b.share >= .8 ? 'Keep it up' : 'Do every leg exercise next time', items: []};
  }
  const lifts = goal.kind === 'old' ? Object.keys(LIFTS).filter(l => state.settings.old[l]) : goal.ids.map(id => defaultLift(state, exOf(id)));
  const items = lifts.map(lift => {
    const h = doneHistory(state, lift), target = goal.kind === 'old' ? state.settings.old[lift] : targetOf(state, lift);
    return {lift, target, kg: h.at(-1)?.kg ?? null, est: estimate(state, lift, target, now),
      pct: target && h.length ? between(h[0].kg, target, h.at(-1).kg) : 0};
  });
  const set = items.filter(i => i.target), parts = set.map(i => i.pct);
  let armOk = true;
  if (goal.arm && state.armTarget) {
    const m = measures(state, 'arm');
    parts.push(m.length ? between(m[0].v, state.armTarget, m.at(-1).v) : 0);
    armOk = m.length > 0 && m.at(-1).v >= state.armTarget;
  }
  const out = {pct: mean(parts), items, reached: set.length > 0 && set.length === items.length && set.every(i => i.est.kind === 'reached') && armOk};
  const open = set.filter(i => i.est.kind !== 'reached');
  if (open.length && open.every(i => i.est.kind === 'ok'))
    out.est = {low: Math.max(...open.map(i => i.est.low)), high: Math.max(...open.map(i => i.est.high)), pace: open[0].est.pace,
      atGoal: {low: Math.max(...open.map(i => i.est.atGoal.low)), high: Math.max(...open.map(i => i.est.atGoal.high))}};
  const name = i => LIFTS[i.lift].name, noTarget = items.find(i => !i.target), fresh = open.find(i => i.est.kind === 'no-data'),
    stuck = open.find(i => i.est.kind === 'stalled'), near = open.filter(i => i.est.steps).sort((a, b) => a.est.steps - b.est.steps)[0];
  out.next = !items.length ? 'Add your old weights in Settings' : out.reached ? 'Reached. Set a higher target?' : noTarget ? `Set a target for ${name(noTarget)}` : fresh ? `Log ${name(fresh)} once` :
    stuck ? `${name(stuck)} has stalled` : near ? `${name(near)}: ${near.est.steps} step${near.est.steps === 1 ? '' : 's'} to go` : 'Weights reached. Arm size is next';
  return out;
}

// ---------- When to increase ----------
export function increaseStatus(state, now) {
  const n = comebackNumber(state), p = pace(state, now);
  if (n <= 4) return {comeback: n, left: 5 - n, weeks: p ? Math.ceil((5 - n) / p - 1e-9) : null};
  const lifts = [...new Set(['A', 'B'].flatMap(d => mainExercises(state, d).map(e => `${d}|${defaultLift(state, e)}`)))];
  const up = new Map(lifts.map(x => x.split('|')).map(([d, l]) => [l, suggest(state, d, l, now)]).filter(([, s]) => s.up));
  return {ready: [...up].map(([lift, s]) => ({lift, kg: s.kg}))};
}

// ---------- Statistics ----------
export function balance(state, now) {
  const recent = state.sessions.filter(s => trained(s) && now - s.start < 28 * DAY_MS);
  return Object.entries(GROUPS).map(([name, ids]) => {
    let planned = 0, done = 0;
    for (const s of recent) for (const e of DAYS[s.day].exercises)
      if (ids.includes(e.id) && !isExtra(state, e)) { planned += e.sets; if (isDone(s.entries[e.id])) done += e.sets; }
    return {name, planned, done, share: planned ? done / planned : 0};
  });
}
export function increases(state, n = 5) {
  return Object.keys(LIFTS).flatMap(lift => {
    const h = doneHistory(state, lift);
    return h.flatMap((e, i) => i && e.kg > h[i - 1].kg ? [{lift, by: +(e.kg - h[i - 1].kg).toFixed(2), kg: e.kg, at: e.at}] : []);
  }).sort((a, b) => b.at - a.at).slice(0, n);
}
export const measures = (state, key) => state.body.filter(b => b[key]).map(b => ({at: b.at, v: b[key]}));
// Change per 30 days, from 3 measurements on
export function trend(points) {
  if (points.length < 3) return null;
  const x = points.map(p => p.at / DAY_MS / 30), y = points.map(p => p.v), mx = mean(x), my = mean(y);
  const d = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  return d ? x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / d : null;
}
