// The rules: which day is next and what weight to suggest. No screen code here, so it can be tested.
import {DAYS, LIFTS} from './plan.js';

const DAY_MS = 864e5;

export const newState = () => ({
  v: 1, sessions: [], active: null, lastExport: null, nextDay: null,
  past: [], targets: {}, armTarget: null, body: [], dream: '',
  settings: {steps: {}, old: {}, physio: {}, overhead: false},
});

export const isDone = e => !!e && !e.skipped;
export const trained = s => Object.values(s.entries).some(isDone);
export const isOff = (state, ex) => !!ex.overhead && !state.settings.overhead;
export const isExtra = (state, ex) => !!ex.optional || isOff(state, ex);
export const mainExercises = (state, day) => DAYS[day].exercises.filter(e => !isExtra(state, e));
export const stepOf = (state, lift) => state.settings.steps[lift] ?? LIFTS[lift].step;

// The starting day is asked once. After that the days simply alternate.
export const mustAskDay = state => !state.active && !state.nextDay && !state.sessions.some(trained);
export function nextDay(state) {
  if (state.nextDay) return state.nextDay;
  const last = state.sessions.filter(trained).at(-1);
  return last?.day === 'A' ? 'B' : 'A';
}

// W2: the first two sessions of each day hold the weight steady.
const dayCount = (state, day) => state.sessions.filter(s => s.day === day && trained(s)).length;
export const inComeback = (state, day) => dayCount(state, day) < 2;
export const comebackNumber = state => Math.min(dayCount(state, 'A'), 2) + Math.min(dayCount(state, 'B'), 2) + 1;

export function history(state, lift) {
  return state.sessions.flatMap(s =>
    Object.values(s.entries).filter(e => e.lift === lift).map(e => ({...e, at: s.start})));
}

export function defaultLift(state, ex) {
  const slot = ex.slot || ex.id;
  for (const s of [...state.sessions].reverse())
    for (const e of DAYS[s.day].exercises)
      if ((e.slot || e.id) === slot && s.entries[e.id] && ex.lifts.includes(s.entries[e.id].lift))
        return s.entries[e.id].lift;
  return ex.lifts[0];
}

const down = (kg, step) => Math.max(step, Math.floor(kg / step + 1e-9) * step);

// W5: was there a gap of 3 weeks or more since this lift was last done?
function hadBreak(state, since, now) {
  const times = [...state.sessions.map(s => s.start).filter(t => t >= since), now];
  return times.some((t, i) => i > 0 && t - times[i - 1] >= 21 * DAY_MS);
}

export function suggest(state, day, lift, now = Date.now()) {
  const L = LIFTS[lift], step = stepOf(state, lift), all = history(state, lift);
  const warn = all.length > 1 && all.slice(-2).every(e => e.back);
  if (L.kind !== 'weight') return {kg: null, why: '', warn};

  const h = all.filter(e => e.kg != null), last = h.at(-1), prev = h.at(-2);
  const care = !!L.care && !state.settings.physio[lift];
  if (!last) {
    const old = state.settings.old[lift];
    if (old) {
      const pct = care ? 60 : 65;
      return {kg: down(old * pct / 100, step), why: `Restart at about ${pct}% of your old ${old} kg`, warn};
    }
    if (L.start) return {kg: L.start, why: 'Rough start from your plan, check it', warn};
    return {kg: null, why: 'Leave 2–3 reps in the tank', warn};
  }

  const lighter = Math.max(Math.min(step, last.kg), +(last.kg - step).toFixed(2));
  if (hadBreak(state, last.at, now)) {
    const kg = Math.min(down(last.kg * 0.9, step), last.kg);
    return {kg: last.back ? Math.min(kg, lighter) : kg, why: 'Lighter after your break', warn};
  }
  if (last.back) return {kg: lighter, why: 'Lighter, your back felt off last time', warn};
  if (inComeback(state, day)) return {kg: last.kg, why: 'Comeback: same as last time', warn};
  if (last.top) {
    const ready = !care || (prev && prev.top && !prev.back && prev.kg === last.kg);
    if (ready) return {kg: +(last.kg + step).toFixed(2), why: `Up ${step} kg from last time`, up: true, warn};
    return {kg: last.kg, why: 'Top reps once more, then up', warn};
  }
  return {kg: last.kg, why: 'Same as last time', warn};
}

// Next exercise to do: first the ones after the current one, then anything left earlier.
export function nextExercise(state, day, entries, afterId) {
  const list = mainExercises(state, day), i = list.findIndex(e => e.id === afterId);
  return [...list.slice(i + 1), ...list.slice(0, i + 1)].find(e => !isDone(entries[e.id]))?.id ?? null;
}

export const fmtDate = t => new Date(t).toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'});
export const unit = lift => LIFTS[lift].each ? 'kg each' : 'kg';

export function summary(state, s) {
  const all = DAYS[s.day].exercises, lines = [`${fmtDate(s.start)}, Day ${s.day}`];
  for (const e of all) {
    const x = s.entries[e.id];
    if (!isDone(x)) continue;
    lines.push(`${LIFTS[x.lift].name}: ` + [x.kg != null && `${x.kg} ${unit(x.lift)}`, `${e.sets} x ${e.reps}`,
      x.top && 'top reps', x.back && 'back felt off'].filter(Boolean).join(', '));
  }
  const missed = notDone(state, s);
  if (missed.length) lines.push('Not done: ' + missed.map(m => m.name + (m.back ? ' (back felt off)' : '')).join(', '));
  return lines.join('\n');
}

export function notDone(state, s) {
  return DAYS[s.day].exercises.filter(e => !isDone(s.entries[e.id]) && (!isExtra(state, e) || s.entries[e.id]))
    .map(e => ({name: LIFTS[s.entries[e.id]?.lift ?? defaultLift(state, e)].name, back: !!s.entries[e.id]?.back}));
}

// Checks a backup file and keeps only what the app understands. Throws if it isn't a backup.
export function cleanImport(raw) {
  if (!raw || raw.v !== 1 || !Array.isArray(raw.sessions)) throw new Error('This is not a gym backup file.');
  const num = (x, max = 1000) => typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= max ? x : null;
  const time = x => typeof x === 'number' && x > 0 && x < 8.64e15 ? x : null;
  const entriesOf = (day, from) => Object.fromEntries(DAYS[day].exercises.flatMap(ex => {
    const e = from?.[ex.id];
    if (!e || !ex.lifts.includes(e.lift)) return [];
    return [[ex.id, {lift: e.lift, kg: num(e.kg), top: !!e.top, back: !!e.back, ...(e.skipped ? {skipped: true} : {})}]];
  }));
  const sessionOf = s => {
    if (!s || !Object.hasOwn(DAYS, s.day) || !time(s.start)) throw new Error('This backup has a damaged workout in it.');
    return {day: s.day, start: s.start, end: time(s.end) ?? s.start, entries: entriesOf(s.day, s.entries)};
  };
  const out = newState();
  out.sessions = raw.sessions.map(sessionOf).sort((a, b) => a.start - b.start);
  if (raw.active) {
    const s = sessionOf(raw.active);
    out.active = {day: s.day, start: s.start, touched: time(raw.active.touched) ?? s.start, entries: s.entries,
      drafts: {}, undo: [], timer: null, current: nextExercise(out, s.day, s.entries)};
  }
  out.lastExport = time(raw.lastExport);
  if (raw.nextDay === 'A' || raw.nextDay === 'B') out.nextDay = raw.nextDay;
  // Goals and measurements
  const list = x => Array.isArray(x) ? x : [];
  out.past = list(raw.past).filter(p => p && Object.hasOwn(DAYS, p.day) && time(p.at)).map(p => ({day: p.day, at: p.at})).sort((a, b) => a.at - b.at);
  out.body = list(raw.body).filter(b => b && time(b.at) && (num(b.arm) || num(b.kg)))
    .map(b => ({at: b.at, ...(num(b.arm) && {arm: b.arm}), ...(num(b.kg) && {kg: b.kg})})).sort((a, b) => a.at - b.at);
  out.armTarget = num(raw.armTarget);
  if (typeof raw.dream === 'string') out.dream = raw.dream.slice(0, 80);
  for (const k of Object.keys(LIFTS)) if (num(raw.targets?.[k])) out.targets[k] = raw.targets[k];
  const set = raw.settings || {};
  out.settings.overhead = !!set.overhead;
  for (const k of Object.keys(LIFTS)) {
    if (num(set.steps?.[k], 50)) out.settings.steps[k] = set.steps[k];
    if (num(set.old?.[k])) out.settings.old[k] = set.old[k];
    if (set.physio?.[k]) out.settings.physio[k] = true;
  }
  return out;
}
