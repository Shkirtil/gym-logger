// The screens and buttons. The rules live in logic.js, the plan in plan.js.
import {DAYS, LIFTS, picOf} from './plan.js';
import {newState, isDone, isExtra, isOff, mainExercises, stepOf, nextDay, mustAskDay, trained, inComeback, comebackNumber, defaultLift,
  suggest, nextExercise, fmtDate, unit, summary, notDone, cleanImport} from './logic.js';

import {homeCard, progressScreen, wireProgress} from './progress-view.js';
import {targetOf} from './progress.js';
import {quoteHtml, foodCard, foodSheet} from './daily.js';

const KEY = 'gym-logger', DAY_MS = 864e5;
const count = s => `${s.sessions.length} workout${s.sessions.length === 1 ? '' : 's'}`;
const $ = s => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  back: svg('M15 5l-7 7 7 7'), check: svg('M5 13l4.5 4.5L19 7'), up: svg('M12 19V5M6 11l6-6 6 6'),
  undo: svg('M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3'), swap: svg('M4 8h15l-4-4M20 16H5l4 4'),
  gear: svg('M4 7h9M19 7h1M4 17h1M11 17h9M13 7a3 3 0 106 0 3 3 0 10-6 0M5 17a3 3 0 106 0 3 3 0 10-6 0'),
};

const thumb = lift => `<img class="thumb" src="pics/${picOf(lift)}-s.webp" alt="" decoding="sync" width="56" height="56">`;

// ---------- Saving ----------
function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return newState();
  try { const s = JSON.parse(raw); if (s.v === 1 && Array.isArray(s.sessions)) return {...newState(), ...s}; } catch {}
  localStorage.setItem(KEY + '-damaged', raw); // never throw data away silently
  return newState();
}
let state = load(), finished = null, installEvent = null, lastDone = 0;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { toast('Could not save. Is your phone storage full?'); }
}
const toastBox = $('#toast');
function toast(text) {
  const t = toastBox; (sheet.open ? sheet : document.body).append(t); // stay above an open pop-up
  t.textContent = text; t.classList.add('show');
  clearTimeout(toast.id); toast.id = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- Current workout ----------
const exercises = () => DAYS[state.active.day].exercises;
const exById = id => exercises().find(e => e.id === id);
function info(ex) {
  const a = state.active, e = a.entries[ex.id], d = a.drafts[ex.id] || {};
  const lift = e?.lift ?? d.lift ?? defaultLift(state, ex), s = suggest(state, a.day, lift, a.start);
  return {ex, lift, L: LIFTS[lift], s, logged: isDone(e), kg: e ? e.kg : d.kg ?? s.kg, top: !!(e ?? d).top, back: !!(e ?? d).back};
}
function change(ex, patch) {
  const a = state.active, e = a.entries[ex.id];
  if (e) Object.assign(e, patch); else a.drafts[ex.id] = {...a.drafts[ex.id], ...patch};
}
function remember() {
  const {entries, drafts, current} = state.active;
  state.active.undo.push(JSON.stringify({entries, drafts, current}));
  state.active.undo = state.active.undo.slice(-30);
}
const restFor = ex => ex.rest || (ex.group && exercises().filter(e => e.group === ex.group).at(-1).rest) || 0;
const startTimer = sec => { state.active.timer = {end: Date.now() + sec * 1000, total: sec}; };
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---------- Screens ----------
const route = () => location.hash.slice(1) || 'home';
const go = (r, replace) => { if (replace) history.replaceState(null, '', '#' + r); else location.hash = r; if (replace) render(); };

function askDay() {
  return `<main class="screen home">
    <header class="top"><h1></h1><button class="icon" data-act="settings" aria-label="Settings">${ICON.gear}</button></header>
    <div class="body"><h2 class="question">Which day do you start with?</h2><p class="muted">I only ask this once. After that the app picks the next day for you.</p></div>
    <div class="dock">${['A', 'B'].map(d => `<button class="choice" data-act="day" data-id="${d}"><b>Day ${d}</b><span>${esc(DAYS[d].title)}</span></button>`).join('')}</div></main>`;
}

function home() {
  if (mustAskDay(state)) return askDay();
  const a = state.active, day = a?.day ?? nextDay(state), last = state.sessions.at(-1);
  const since = state.lastExport ?? state.sessions[0]?.start;
  const list = mainExercises(state, day).map(ex => {
    const lift = defaultLift(state, ex), s = suggest(state, day, lift);
    return `<li>${thumb(lift)}<span>${esc(LIFTS[lift].name)}</span><span>${s.kg != null ? `${s.up ? '↑ ' : ''}${s.kg} kg` : ''}</span></li>`;
  }).join('');
  return `<main class="screen home">
    <header class="top"><h1>${a ? 'Workout in progress' : 'Next workout'}</h1><button class="icon" data-act="settings" aria-label="Settings">${ICON.gear}</button></header>
    <div class="body">
      ${quoteHtml(Date.now(), esc)}
      <div class="big">Day ${day}</div><p class="muted">${esc(DAYS[day].title)}</p>
      ${inComeback(state, day) ? `<span class="tag">Comeback ${comebackNumber(state)} of 4: keep it easy</span>` : ''}
      ${homeCard(state, Date.now())}
      ${foodCard(state, Date.now(), esc)}
      ${since && Date.now() - since > 30 * DAY_MS ? '<button class="notice" data-act="export">No backup in the last 30 days. Tap to save one</button>' : ''}
      ${installEvent ? '<button class="notice" data-act="install">Install on this phone</button>' : ''}
      <ul class="preview">${list}</ul>
      ${last ? `<button class="notice" data-act="last">Last: Day ${last.day}, ${esc(fmtDate(last.start))}</button>` : ''}
    </div>
    <div class="dock">
      <button class="primary" data-act="start">${a ? 'Resume' : 'Start'}</button>
      ${a ? '<button class="plain" data-act="finish">End this workout</button>' : ''}
    </div></main>`;
}

function exerciseHtml(ex) {
  const a = state.active, i = info(ex), cur = a.current === ex.id;
  const off = isOff(state, ex);
  const pressed = (act, on, label) => `<button class="act" data-act="${act}" data-id="${ex.id}" aria-pressed="${on}">${on ? ICON.check : ''}${label}</button>`;
  let html = `<div class="${cur ? 'current' : ''} ${i.logged ? 'ok' : ''}" id="ex-${ex.id}">
    <button class="row" data-act="select" data-id="${ex.id}" ${off ? 'disabled' : ''} ${cur ? 'aria-current="true"' : ''}>
      <span class="pic">${thumb(i.lift)}${i.logged ? `<span class="mark">${ICON.check}</span>` : ''}</span>
      <span>${esc(i.L.name)}<small>${ex.sets} × ${esc(ex.reps)}</small></span>
      <span class="kg">${i.kg != null ? `${i.kg} kg` : ''}</span></button>`;
  if (off) html += '<p class="info muted">Off for now. You can turn it on in Settings.</p>';
  else if (cur) {
    html += `<div class="info"><img class="demo" decoding="sync" src="pics/${picOf(i.lift)}.webp" alt="How to do it: ${esc(i.L.name)}">
      <p>${esc(i.L.note ?? ex.note)}</p>${i.L.cue ? `<p class="muted">${esc(i.L.cue)}</p>` : ''}
      ${i.back ? '<p><b>If the pain is sharp, stop this exercise today.</b></p>' : ''}
      ${i.s.warn ? `<p><b>Your back felt off twice in a row here. ${ex.lifts.length > 1 ? 'Try the swap.' : 'Consider skipping it.'}</b></p>` : ''}
      <div class="acts">${ex.lifts.length > 1 && !i.logged ? `<button class="act" data-act="swap" data-id="${ex.id}">${ICON.swap}Swap</button>` : ''}
      ${pressed('back', i.back, 'Back felt off')}</div></div>`;
  } else if (i.logged && i.L.kind === 'weight') html += `<div class="after">${pressed('top', i.top, 'Top reps on all sets')}</div>`;
  return html + '</div>';
}

function session() {
  const a = state.active, main = mainExercises(state, a.day), extra = exercises().filter(e => isExtra(state, e));
  const done = main.filter(e => isDone(a.entries[e.id])).length;
  let html = '', group = null;
  main.forEach((ex, n) => {
    if (ex.group && ex.group === group) return;
    group = ex.group;
    const set = group ? main.filter(e => e.group === group) : [ex];
    html += `<section class="group">${group ? '<div class="group-label">Superset: do both, then rest</div>' : ''}${set.map(exerciseHtml).join('')}</section>`;
  });
  return `<main class="screen">
    <header class="top"><button class="icon" data-act="home" aria-label="Back to Home">${ICON.back}</button>
      <h1>Day ${a.day}<small>${done} of ${main.length} done</small></h1>
      <button class="act" data-act="undo" ${a.undo.length ? '' : 'disabled hidden'}>${ICON.undo}Undo</button></header>
    <div class="body">${html}
      <details class="extras" ${extra.some(e => e.id === a.current) ? 'open' : ''}><summary>Optional</summary><section class="group">${extra.map(exerciseHtml).join('')}</section></details>
      ${a.current ? '<button class="plain wide" data-act="finish">End workout</button>' : ''}</div>
    ${dock()}</main>`;
}

function dock() {
  const a = state.active;
  if (!a.current) return `<div class="dock">${restHtml(null)}<button class="primary" data-act="finish">Finish workout</button></div>`;
  const i = info(exById(a.current)), weighted = i.L.kind === 'weight', text = String(i.kg ?? '');
  const mainLabel = i.logged ? 'Next' : weighted && i.kg == null ? 'Set weight' : 'Done';
  return `<div class="dock">${restHtml(i.ex)}
    ${weighted ? `<div class="weight">
      <button class="pm" data-act="minus" aria-label="Less weight" ${i.kg == null ? 'disabled' : ''}>−</button>
      <button class="num ${text.length > 4 ? 'long' : ''} ${i.kg == null ? 'unset' : ''}" data-act="pad" aria-label="Weight ${text || 'not set'}, tap to type">${i.kg == null ? '<b>No weight yet</b>' : `<b>${text}</b><small>${unit(i.lift)}</small>`}</button>
      <button class="pm" data-act="plus" aria-label="More weight" ${i.kg == null ? 'disabled' : ''}>+</button></div>
      <div class="why ${i.s.up && i.kg === i.s.kg && !i.logged ? 'up' : ''}">${whyText(i)}</div>` : `<div class="why">${esc(i.L.name)}</div>`}
    <div class="log ${weighted ? '' : 'single'}">
      ${weighted ? `<button class="top-reps" data-act="top" data-id="${i.ex.id}" aria-pressed="${i.top}">Hit top reps, all sets</button>` : ''}
      <button class="primary" data-act="done">${mainLabel}</button></div></div>`;
}
function whyText(i) {
  if (i.logged) return `${ICON.check}Logged`;
  if (i.s.kg != null && i.kg !== i.s.kg) return `Suggested: ${i.s.kg} kg`;
  return (i.s.up ? ICON.up : '') + esc(i.s.why);
}
function restHtml(ex) {
  const t = state.active.timer;
  if (t) {
    const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
    return `<button class="rest ${left ? '' : 'over'}" data-act="stop-rest"><i></i><span id="rest-label">${left ? 'Resting' : 'Rest is over'}</span><b id="rest-time">${left ? clock(left) : ''}</b><span>${left ? 'Skip' : 'OK'}</span></button>`;
  }
  const r = ex && restFor(ex);
  return r ? `<button class="rest" data-act="rest"><span>Rest between sets</span><b>${clock(r)}</b></button>` : '';
}

function finish() {
  const s = finished ?? state.sessions.at(-1);
  if (!s) return home();
  const done = DAYS[s.day].exercises.filter(e => isDone(s.entries[e.id])), missed = notDone(state, s);
  const newest = s === state.sessions.at(-1) && !state.active && Date.now() - s.end < DAY_MS / 2;
  return `<main class="screen">
    <header class="top"><button class="icon" data-act="home" aria-label="Back to Home">${ICON.back}</button><h1>Day ${s.day}<small>${esc(fmtDate(s.start))}</small></h1></header>
    <div class="body"><p class="muted">${done.length} exercise${done.length === 1 ? '' : 's'} done</p>
      <ul class="done-list">${done.map(e => { const x = s.entries[e.id]; return `<li><span>${esc(LIFTS[x.lift].name)}${x.top || x.back ? `<br><small class="muted">${[x.top && 'Top reps', x.back && 'Back felt off'].filter(Boolean).join(', ')}</small>` : ''}</span><span>${x.kg != null ? `${x.kg} ${unit(x.lift)}` : ''}</span></li>`; }).join('')}</ul>
      ${missed.length ? `<p class="muted">Not done: ${esc(missed.map(m => m.name + (m.back ? ' (back felt off)' : '')).join(', '))}</p>` : ''}</div>
    <div class="dock"><button class="primary" data-act="copy">Copy summary</button>
      <button class="wide" data-act="home">Home</button>
      ${newest ? '<button class="plain" data-act="reopen">Back to this workout</button>' : ''}</div></main>`;
}

const ui = {goal: null, lift: null}; // what is open on the Progress screen
const progress = () => progressScreen(state, Date.now(), ui, {esc, ICON});

let openLift = null;
function settings() {
  const set = state.settings;
  const lifts = Object.entries(LIFTS).filter(([, L]) => L.kind === 'weight').map(([k, L]) => {
    const step = stepOf(state, k);
    return `<details class="lift" data-lift="${k}" ${openLift === k ? 'open' : ''}><summary>${esc(L.name)}</summary><div>
      <span class="muted">Weight step (kg)</span>
      <div class="acts">${[1, 1.25, 2, 2.5, 5].map(n => `<button class="act" data-act="step" data-id="${k}" data-n="${n}" aria-pressed="${n === step}">${n}</button>`).join('')}</div>
      <button class="act" data-act="old" data-id="${k}">${set.old[k] ? `Weight before the break: ${set.old[k]} kg` : 'Add weight before the break'}</button>
      ${L.care ? `<button class="act" data-act="physio" data-id="${k}" aria-pressed="${!!set.physio[k]}">${set.physio[k] ? ICON.check : ''}Physio said OK</button>` : ''}
    </div></details>`;
  }).join('');
  return `<main class="screen settings">
    <header class="top"><button class="icon" data-act="home" aria-label="Back to Home">${ICON.back}</button><h1>Settings</h1></header>
    <div class="body">
      <h2>Backup</h2><p class="muted">Your logs exist only on this phone. ${state.lastExport ? `Last backup: ${esc(fmtDate(state.lastExport))}.` : 'No backup yet.'}</p>
      <div class="stack"><button class="wide" data-act="export">Save backup file</button><button class="wide" data-act="import">Restore from backup file</button></div>
      ${state.active || mustAskDay(state) ? '' : `<h2>Next workout</h2><p class="muted">The days alternate by themselves. Change this only if it's wrong.</p>
      <div class="seg" role="group" aria-label="Next workout">${['A', 'B'].map(d => `<button data-act="day" data-id="${d}" aria-pressed="${d === nextDay(state)}">Day ${d}</button>`).join('')}</div>`}
      <h2>Back care</h2><p class="muted">Only turn this on once a physio says it's fine.</p>
      <button class="act" data-act="overhead" aria-pressed="${set.overhead}">${set.overhead ? ICON.check : ''}Overhead triceps extension</button>
      <h2>Exercises</h2><p class="muted">If you remember a weight from before your break, add it. It's used to suggest your first weight.</p>${lifts}
      <h2>Delete</h2><button class="wide" data-act="wipe">Delete all data</button>
      <p class="muted credit">Most exercise pictures are adapted from <a href="https://github.com/everkinetic/data">Everkinetic</a>, licence <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.</p>
    </div></main>`;
}

function render(scrollTo) {
  let r = route();
  if (r === 'session' && !state.active) r = 'home';
  const old = $('.body'), same = app.dataset.route === r, top = same && old ? old.scrollTop : 0;
  const f = document.activeElement?.dataset ?? {}, extrasOpen = same && $('.extras')?.open;
  app.innerHTML = ({session, finish, settings, progress}[r] ?? home)();
  app.dataset.route = r;
  if (extrasOpen) $('.extras').open = true;
  $('.body').scrollTop = top;
  if (f.act) document.querySelector(`#app [data-act="${f.act}"]${f.id ? `[data-id="${f.id}"]` : ''}${f.n ? `[data-n="${f.n}"]` : ''}`)?.focus({preventScroll: true});
  if (r === 'session' && (scrollTo || !same) && state.active.current)
  {
    const el = $('#ex-' + state.active.current), label = el?.previousElementSibling;
    (label?.matches('.group-label') ? label : el)?.scrollIntoView({block: 'start'}); // keep the superset label in view
  }
  wireProgress(app); tick(); wake();
}
const update = scroll => { if (state.active) state.active.touched = Date.now(); save(); render(scroll); };

// ---------- Pop-ups ----------
function openSheet(html, onClick) {
  sheet.innerHTML = html; sheet.onclick = e => {
    if (e.target === sheet) return sheet.close();
    const b = e.target.closest('button'); if (b) onClick(b.dataset.v, b);
  };
  sheet.showModal();
}
function numberPad(title, value, label, done) {
  let typed = '';
  const show = () => { $('.typed').innerHTML = `${typed || `<span class="muted">${value ?? 0}</span>`}<small>${label}</small>`; };
  openSheet(`<h2>${esc(title)}</h2><div class="typed"></div><div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map(k => `<button data-v="${k}" ${k === 'del' ? 'aria-label="Delete digit"' : ''}>${k === 'del' ? '⌫' : k}</button>`).join('')}</div><button class="primary" data-v="ok">OK</button>`, v => {
    if (v === 'ok') {
      const n = typed === '' ? value : Number(typed);
      if (typed !== '' && !(n > 0 && n <= 500)) return toast('Enter a number between 0 and 500');
      sheet.close(); if (n) done(n); return;
    }
    if (v === 'del') typed = typed.slice(0, -1);
    else if (/^\d{0,3}(\.\d{0,2})?$/.test(typed + v)) typed += v;
    show();
  });
  show();
}
const ask = (title, text, yes, fn) => openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="stack pad-top"><button class="wide" data-v="yes">${esc(yes)}</button><button class="wide plain" data-v="no">Cancel</button></div>`,
  v => { sheet.close(); if (v === 'yes') fn(); });

// ---------- Buttons ----------
const current = () => info(exById(state.active.current));
function nudge(sign) {
  const i = current(), step = stepOf(state, i.lift), kg = +(i.kg + sign * step).toFixed(2);
  if (kg <= 0 || kg > 500) return;
  if (i.logged) remember();
  change(i.ex, {kg}); update();
}
function log(kg) {
  const a = state.active, i = current();
  remember();
  a.entries[i.ex.id] = {lift: i.lift, kg: i.L.kind === 'weight' ? kg : null, top: i.top, back: i.back};
  delete a.drafts[i.ex.id];
  a.current = nextExercise(state, a.day, a.entries, i.ex.id);
  a.timer = null;
  if (i.ex.rest && a.current) startTimer(i.ex.rest);
  lastDone = Date.now(); update(true);
}
function endWorkout() {
  const a = state.active;
  // A "back felt off" on an exercise you stopped early still counts for next time.
  for (const ex of exercises()) {
    const i = info(ex);
    if (!i.logged && i.back) a.entries[ex.id] = {lift: i.lift, kg: i.kg, top: false, back: true, skipped: true};
  }
  state.active = null;
  if (!Object.keys(a.entries).length) { save(); toast('Nothing logged, so nothing saved'); return go('home', true); }
  const real = trained(a);
  finished = {day: a.day, start: a.start, end: a.touched, entries: a.entries};
  state.sessions.push(finished); state.nextDay = real ? null : a.day; save(); go('finish', true);
}
async function exportData() {
  const {active, ...rest} = state;
  const data = {...rest, active: active && {...active, undo: [], timer: null}, lastExport: Date.now()};
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], {type: 'application/json'}));
  const link = Object.assign(document.createElement('a'), {href: url, download: `gym-backup-${new Date().toLocaleDateString('sv-SE')}.json`});
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  state.lastExport = data.lastExport; save(); render(); toast('Backup saved to Downloads');
}
function importData() {
  const input = Object.assign(document.createElement('input'), {type: 'file', accept: '.json,application/json'});
  input.onchange = async () => {
    try {
      let raw; try { raw = JSON.parse(await input.files[0].text()); } catch { throw new Error('This is not a gym backup file.'); }
      const next = cleanImport(raw);
      ask('Replace everything?', `The backup has ${count(next)}. It replaces what is on this phone now (${count(state)}).`, 'Replace', () => {
        state = next; finished = null; save(); go('home', true); toast('Backup restored');
      });
    } catch (e) { toast(e.message); }
  };
  input.click();
}
async function copy() {
  const text = summary(state, finished ?? state.sessions.at(-1));
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { openSheet(`<h2>Copy this text</h2><p class="copy">${esc(text).replaceAll('\n', '<br>')}</p><button class="wide">Close</button>`, () => sheet.close()); }
}

const dateValue = t => new Date(t).toLocaleDateString('sv-SE');
const noon = value => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
// Workouts from before the app: they count for attendance only, because there are no weights.
function pastSheet() {
  const list = [...state.past].reverse().map(p => `<li><span>${esc(fmtDate(p.at))}, Day ${p.day}</span><button class="act" data-v="del" data-at="${p.at}">Remove</button></li>`).join('');
  openSheet(`<h2>Add an earlier workout</h2><p class="muted">For workouts you did without the app. They count for your weeks, without weights.</p>
    <input type="date" id="past-date" aria-label="Date" max="${dateValue(Date.now())}" value="${dateValue(Date.now() - DAY_MS)}">
    <div class="seg"><button data-v="A">Add as Day A</button><button data-v="B">Add as Day B</button></div>
    ${list ? `<ul class="lines">${list}</ul>` : ''}<button class="wide" data-v="close">Close</button>`, (v, b) => {
    if (v === 'close') return sheet.close();
    if (v === 'del') state.past = state.past.filter(p => p.at !== +b.dataset.at);
    else {
      const value = $('#past-date').value, at = value && noon(value);
      if (!at || value > dateValue(Date.now())) return toast('Pick a date that is not in the future');
      if ([...state.past.map(p => p.at), ...state.sessions.map(s => s.start)].some(t => dateValue(t) === value)) return toast('That day already has a workout');
      state.past = [...state.past, {day: v, at}].sort((x, y) => x.at - y.at); toast('Added');
    }
    save(); render(); sheet.close(); pastSheet();
  });
}
function dreamSheet() {
  openSheet(`<h2>The dream</h2><p class="muted">What you want in the long run. It gets no deadline, and it stays on this phone.</p><input type="text" id="dream" maxlength="80" aria-label="The dream" value="${esc(state.dream)}"><button class="primary" data-v="ok">Save</button>`, () => {
    state.dream = $('#dream').value.trim(); save(); sheet.close(); render();
  });
}

const actions = {
  progress: () => go('progress'),
  dream: dreamSheet, past: pastSheet,
  food: () => openSheet(foodSheet(state, Date.now(), esc), v => { sheet.close(); if (v === 'weight') actions.measure('kg'); }),
  target: id => numberPad(`Target: ${LIFTS[id].name}`, targetOf(state, id), unit(id), kg => { state.targets[id] = kg; save(); render(); }),
  'arm-target': () => numberPad('Target arm size', state.armTarget, 'cm', cm => { state.armTarget = cm; save(); render(); }),
  measure: id => numberPad(id === 'arm' ? 'Arm size today' : 'Body weight today', state.body.findLast(b => b[id])?.[id], id === 'arm' ? 'cm' : 'kg', v => {
    const today = dateValue(Date.now()), old = state.body.find(b => dateValue(b.at) === today); // a second entry on one day replaces the first
    if (old) old[id] = v; else state.body.push({at: Date.now(), [id]: v});
    save(); render(); toast('Saved');
  }),
  home: () => go('home', true),
  settings: () => go('settings'),
  day: id => { state.nextDay = id; save(); render(); },
  start: () => {
    navigator.storage?.persist?.(); // asks the phone not to clean up this data
    if (!state.active) {
      const day = nextDay(state), now = Date.now();
      state.active = {day, start: now, touched: now, entries: {}, drafts: {}, undo: [], timer: null, current: mainExercises(state, day)[0].id};
      save();
    }
    finished = null; go('session');
  },
  last: () => { finished = state.sessions.at(-1); go('finish'); },
  select: id => { state.active.current = id; save(); render(true); },
  minus: () => nudge(-1), plus: () => nudge(1),
  pad: () => { const i = current(); numberPad(i.L.name, i.kg, unit(i.lift), kg => { if (i.logged) remember(); change(i.ex, {kg}); update(); }); },
  done: () => {
    if (Date.now() - lastDone < 500) return; // ignores an accidental double tap
    const i = current(), a = state.active;
    if (i.logged) { a.current = nextExercise(state, a.day, a.entries, i.ex.id); return update(true); }
    if (i.L.kind === 'weight' && i.kg == null) return actions.pad();
    log(i.kg);
  },
  top: id => { const ex = exById(id); remember(); change(ex, {top: !info(ex).top}); update(); },
  back: id => { const ex = exById(id); remember(); change(ex, {back: !info(ex).back}); update(); },
  swap: id => {
    const ex = exById(id), now = info(ex).lift;
    const pick = lift => { if (lift === now) return; remember(); state.active.drafts[id] = {lift}; update(); };
    if (ex.lifts.length === 2) return pick(ex.lifts.find(l => l !== now));
    openSheet(`<h2>Swap to</h2><div class="stack">${ex.lifts.filter(l => l !== now).map(l => `<button class="wide" data-v="${l}">${esc(LIFTS[l].name)}</button>`).join('')}</div>`, v => { sheet.close(); pick(v); });
  },
  undo: () => { const a = state.active; Object.assign(a, JSON.parse(a.undo.pop())); a.timer = null; lastDone = 0; update(true); },
  rest: () => { startTimer(restFor(exById(state.active.current))); update(); },
  'stop-rest': () => { state.active.timer = null; update(); },
  finish: endWorkout,
  reopen: () => {
    const s = state.sessions.pop();
    for (const [k, e] of Object.entries(s.entries)) if (e.skipped) delete s.entries[k];
    state.active = {day: s.day, start: s.start, touched: s.end, entries: s.entries, drafts: {}, undo: [], timer: null, current: null};
    state.active.current = nextExercise(state, s.day, s.entries, null);
    finished = null; save(); go('session', true);
  },
  copy, export: exportData, import: importData,
  overhead: () => { state.settings.overhead = !state.settings.overhead; save(); render(); },
  step: (id, b) => { state.settings.steps[id] = +b.dataset.n; save(); render(); },
  physio: id => { state.settings.physio[id] = !state.settings.physio[id]; save(); render(); },
  old: id => numberPad(LIFTS[id].name, state.settings.old[id], unit(id), kg => { state.settings.old[id] = kg; save(); render(); }),
  wipe: () => ask('Delete all data?', `This removes ${count(state)} from this phone. Without a backup file you can't get them back.`, 'Delete everything', () => {
    state = newState(); finished = null; localStorage.removeItem(KEY + '-damaged'); save(); go('home', true); toast('All data deleted');
  }),
  install: async () => { const e = installEvent; installEvent = null; await e.prompt(); render(); },
};
app.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) actions[b.dataset.act](b.dataset.id, b);
});
app.addEventListener('change', e => { if (e.target.dataset.change === 'lift') { ui.lift = e.target.value; render(); } });
app.addEventListener('toggle', e => {
  const g = e.target.dataset?.goal;
  if (g) { if (e.target.open) ui.goal = g; else if (ui.goal === g) ui.goal = null; }
  if (e.target.matches?.('.lift')) { if (e.target.open) openLift = e.target.dataset.lift; else if (openLift === e.target.dataset.lift) openLift = null; }
}, true);

// ---------- Rest timer, screen, start-up ----------
function tick() {
  const t = state.active?.timer, bar = $('.rest i');
  if (!t || !bar) return;
  const left = (t.end - Date.now()) / 1000;
  if (left > 0) { $('#rest-time').textContent = clock(Math.ceil(left)); bar.style.transform = `scaleX(${Math.min(1, left / t.total)})`; }
  else if (!t.rung) {
    t.rung = true; save();
    if (left > -5) navigator.vibrate?.([300, 120, 300]);
    render();
  }
}
setInterval(tick, 250);

let lock = null, locking = false;
async function wake() {
  const want = route() === 'session' && !!state.active && !document.hidden;
  if (!want) { lock?.release(); lock = null; return; }
  if (locking || (lock && !lock.released)) return;
  locking = true;
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  locking = false;
}
let shownDay = new Date().toDateString();
document.addEventListener('visibilitychange', () => {
  wake(); tick();
  const today = new Date().toDateString(); // a new day: new quote and tip
  if (!document.hidden && today !== shownDay) { shownDay = today; if (route() === 'home' && !sheet.open) render(); }
});
addEventListener('hashchange', () => { if (sheet.open) sheet.close(); render(); });
addEventListener('storage', e => { if (e.key === KEY) { state = load(); render(); } });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if (route() === 'home') render(); });
navigator.serviceWorker?.register('sw.js').catch(() => {});
render();
