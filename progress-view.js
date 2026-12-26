// Draws the Progress screen and the small progress card on Home. The rules live in progress.js.
import {LIFTS} from './plan.js';
import {unit} from './logic.js';
import {GOALS, goalStatus, weeks, streak, increaseStatus, balance, increases, doneHistory, measures, trend, pace} from './progress.js';

const DAY_MS = 864e5;
const short = t => new Date(t).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
const month = t => new Date(t).toLocaleDateString('en-GB', {month: 'short', year: 'numeric'});
const num = n => String(+n.toFixed(2));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const bar = (pct, label) => `<div class="bar" role="img" aria-label="${label}"><i data-pct="${Math.round(pct * 100)}"></i></div>`;

const span = ({low, high}) => low > 104 ? 'more than 2 years' : low === high ? `about ${plural(low, 'week')}` : `${low}–${high} weeks`;
function when({low, high}, now) {
  if (low > 104) return '';
  const a = month(now + low * 7 * DAY_MS), b = month(now + high * 7 * DAY_MS);
  return a === b ? `around ${a}` : `${a} to ${b}`;
}

export function homeCard(state, now) {
  const n = weeks(state, now, 1)[0].count;
  return `<button class="notice week" data-act="progress"><span class="dots" aria-hidden="true">${[0, 1].map(i => `<i class="${n > i ? 'on' : ''}"></i>`).join('')}</span>
    <span>${plural(n, 'workout')} this week</span><b>Progress</b></button>`;
}

function increaseCard(state, now, h) {
  const s = increaseStatus(state, now);
  if (s.comeback) return `<section class="card"><h2>When to go heavier</h2><p>Keep your weights steady for ${plural(s.left, 'more workout')}${s.weeks ? `. At your pace that's about ${plural(s.weeks, 'week')}` : ''}.</p><p class="muted">After that, an exercise goes up when you hit top reps on all sets.</p></section>`;
  return `<section class="card"><h2>When to go heavier</h2>${s.ready.length ? `<p class="muted">Ready to go up next time:</p><ul class="lines">${s.ready.map(r => `<li><span>${h.esc(LIFTS[r.lift].name)}</span><b>${num(r.kg)} ${unit(r.lift)}</b></li>`).join('')}</ul>` : '<p>Nothing is ready yet. Hit top reps on all sets, and that exercise goes up next time.</p>'}</section>`;
}

const estText = {'no-target': 'No target yet', 'no-data': 'Not logged yet', reached: 'Reached', stalled: 'Stalled: no increase in 6 workouts', idle: 'No workouts in the last 4 weeks'};
function goalHtml(state, goal, now, open, h) {
  const g = goalStatus(state, goal, now), arm = goal.arm ? measures(state, 'arm') : [];
  const lifts = g.items.map(i => `<li><span>${h.esc(LIFTS[i.lift].name)}<small>${i.kg != null ? `Now ${num(i.kg)} ${unit(i.lift)}. ` : ''}${i.est.kind === 'ok' ? `Estimate: ${span(i.est)}` : estText[i.est.kind]}</small></span>
    ${goal.kind === 'old' ? `<b>${num(i.target)} kg</b>` : `<button class="act" data-act="target" data-id="${i.lift}">${i.target ? `${num(i.target)} kg` : 'Set target'}</button>`}</li>`).join('');
  return `<details class="goal" data-goal="${goal.id}" ${open ? 'open' : ''}><summary>
      <span class="goal-top"><b>${goal.title}</b><span>${g.reached ? `${h.ICON.check}Reached` : `${Math.round(g.pct * 100)}%`}</span></span>
      ${bar(g.pct, `${Math.round(g.pct * 100)}% of the way`)}
      <span class="goal-next">${h.esc(g.next)}</span>
      ${g.est ? `<span class="muted">Estimate: ${span(g.est)}${when(g.est, now) ? `, ${when(g.est, now)}` : ''}</span>` : g.detail ? `<span class="muted">${g.detail}</span>` : ''}
    </summary><div>
      <dl><dt>What you want</dt><dd>${goal.want}</dd><dt>Where to focus</dt><dd>${goal.focus}</dd><dt>What it takes</dt><dd>${goal.takes}</dd></dl>
      ${g.est && g.est.pace < 1.95 ? `<p>You train ${num(+g.est.pace.toFixed(1))}× a week now. At 2× a week: <b>${span(g.est.atGoal)}</b>.</p>` : ''}
      ${lifts ? `<ul class="lines">${lifts}</ul>` : ''}
      ${goal.arm ? `<ul class="lines"><li><span>Arm size<small>${arm.length ? `Now ${num(arm.at(-1).v)} cm. ` : 'Not measured yet. '}Not part of the time estimate</small></span><button class="act" data-act="arm-target">${state.armTarget ? `${num(state.armTarget)} cm` : 'Set target'}</button></li></ul>` : ''}
    </div></details>`;
}

// One line over time. Tap or drag to read a value; the list below has every number.
function lineChart(points, {unit: u, target, label, empty}, h) {
  if (points.length < 2) return `<p class="muted">${points.length ? `${num(points[0].v)} ${u} on ${short(points[0].at)}. The line starts after the second entry.` : empty}</p>`;
  const W = 320, H = 150, L = 6, R = 44, T = 12, B = 24, vals = points.map(p => p.v);
  const near = target && target <= Math.max(...vals) * 1.6 ? target : null, lo0 = Math.min(...vals), hi0 = Math.max(...vals, near ?? 0);
  const pad = Math.max((hi0 - lo0) * .15, hi0 * .02), lo = Math.max(0, lo0 - pad), hi = hi0 + pad;
  const t0 = points[0].at, t1 = points.at(-1).at || 1, x = t => L + (t - t0) / Math.max(1, t1 - t0) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const pts = points.map(p => ({x: +x(p.at).toFixed(1), y: +y(p.v).toFixed(1), text: `${num(p.v)} ${u}, ${short(p.at)}`})), last = pts.at(-1);
  const far = Math.abs(y(lo0) - y(vals.at(-1))) > 16;
  return `<div class="chart" data-points="${h.esc(JSON.stringify(pts))}"><p class="readout" aria-live="polite">${last.text}</p>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${h.esc(label)}: from ${num(vals[0])} to ${num(vals.at(-1))} ${u}">
      <path class="grid" d="M${L} ${y(lo0).toFixed(1)}H${W - R}"/>${far ? `<text x="${W - R + 10}" y="${(y(lo0) + 4).toFixed(1)}">${num(lo0)}</text>` : ''}
      ${near ? `<path class="goal-line" d="M${L} ${y(near).toFixed(1)}H${W - R}"/>${Math.abs(y(near) - last.y) > 16 ? `<text x="${W - R + 10}" y="${(y(near) + 4).toFixed(1)}">${num(near)}</text>` : ''}<text x="${L}" y="${(y(near) - 5).toFixed(1)}">Target</text>` : ''}
      <path class="line" d="M${pts.map(p => `${p.x} ${p.y}`).join('L')}"/>
      <path class="cross" d="M0 ${T}V${H - B}"/><circle class="dot" cx="${last.x}" cy="${last.y}" r="5"/>
      <text class="end" x="${W - R + 10}" y="${last.y + 4}">${num(vals.at(-1))}</text>
      <text x="${L}" y="${H - 6}">${short(t0)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${short(t1)}</text>
    </svg></div>
    <details class="table"><summary>Show as list</summary><ul class="lines">${[...points].reverse().map(p => `<li><span>${short(p.at)}</span><b>${num(p.v)} ${u}</b></li>`).join('')}</ul></details>`;
}

function weekChart(state, now) {
  const w = weeks(state, now, 8), top = Math.max(3, ...w.map(x => x.count)), W = 320, H = 132, B = 22, T = 18, col = (W - 34) / 8;
  const y = v => T + (top - v) / top * (H - T - B);
  return `<svg class="weeks" viewBox="0 0 ${W} ${H}" role="img" aria-label="Workouts per week, last 8 weeks: ${w.map(x => x.count).join(', ')}">
    <path class="grid" d="M0 ${y(0)}H${W - 34}"/>
    ${w.map((x, i) => { const X = i * col + col / 2, h = y(0) - y(x.count), r = Math.min(4, h); return `${x.count ? `<path class="col" d="M${X - 11} ${y(0)}V${y(x.count) + r}q0 -${r} ${r} -${r}H${X + 11 - r}q${r} 0 ${r} ${r}V${y(0)}Z"/>` : ''}
      ${x.before ? '' : `<text class="end" x="${X}" y="${y(x.count) - 5}" text-anchor="middle">${x.count}</text>`}
      ${i === 7 ? `<text x="${X}" y="${H - 5}" text-anchor="middle">Now</text>` : i % 2 || i === 6 ? '' : `<text x="${X}" y="${H - 5}" text-anchor="middle">${short(x.start)}</text>`}`; }).join('')}
    <path class="goal-line" d="M0 ${y(2)}H${W - 34}"/><text x="${W - 30}" y="${y(2) + 4}">Goal</text></svg>`;
}

export function progressScreen(state, now, ui, h) {
  const run = streak(state, now), p = pace(state, now), b = balance(state, now), ups = increases(state);
  const lifts = Object.keys(LIFTS).filter(l => doneHistory(state, l).length);
  const lift = lifts.includes(ui.lift) ? ui.lift : lifts.map(l => [l, doneHistory(state, l).length]).sort((x, y) => y[1] - x[1])[0]?.[0];
  const arm = measures(state, 'arm'), kg = measures(state, 'kg'), armTrend = trend(arm), kgTrend = trend(kg);
  const perMonth = (t, u) => t == null ? '' : `<p class="muted">${Math.abs(t) < .05 ? 'Steady' : `${t > 0 ? 'Up' : 'Down'} about ${num(Math.abs(+t.toFixed(1)))} ${u} a month`}</p>`;
  return `<main class="screen progress">
    <header class="top"><button class="icon" data-act="home" aria-label="Back to Home">${h.ICON.back}</button><h1>Progress</h1></header>
    <div class="body">
      <button class="dream" data-act="dream">${state.dream ? `<small>The dream</small>${h.esc(state.dream)}` : '<small>The dream</small><span class="muted">Tap to write what you want in the long run</span>'}</button>
      ${increaseCard(state, now, h)}
      <h2>Goals</h2>${GOALS.map(g => goalHtml(state, g, now, ui.goal === g.id, h)).join('')}
      <p class="muted small">Estimates start from a rough assumption of 3 to 5 workouts per weight step. Once there's enough data, your own pace replaces it.</p>
      <h2>Statistics</h2>
      <section class="card"><h3>Workouts per week</h3>${weekChart(state, now)}
        <p class="facts"><span><b>${run}</b> ${run === 1 ? 'week' : 'weeks'} in a row</span><span><b>${num(+p.toFixed(1))}</b> a week lately</span></p>
        <button class="act" data-act="past">Add an earlier workout</button></section>
      <section class="card"><h3>Weight per exercise</h3>${lift ? `<select data-change="lift" aria-label="Exercise">${lifts.map(l => `<option value="${l}" ${l === lift ? 'selected' : ''}>${h.esc(LIFTS[l].name)}</option>`).join('')}</select>${lineChart(doneHistory(state, lift).map(e => ({at: e.at, v: e.kg})), {unit: unit(lift), target: state.targets[lift] ?? state.settings.old[lift], label: LIFTS[lift].name}, h)}` : '<p class="muted">Your weights show up here after your first workout.</p>'}</section>
      <section class="card"><h3>Balance, last 4 weeks</h3>${b.some(g => g.planned) ? `<p class="muted">Share of planned sets you did</p><ul class="balance">${b.map(g => `<li><span>${g.name}</span>${bar(g.share, `${g.name}: ${Math.round(g.share * 100)}%`)}<b>${g.planned ? `${Math.round(g.share * 100)}%` : '–'}</b></li>`).join('')}</ul>` : '<p class="muted">No logged workouts in the last 4 weeks.</p>'}</section>
      <section class="card"><h3>Recent increases</h3>${ups.length ? `<ul class="lines">${ups.map(u => `<li><span>${h.esc(LIFTS[u.lift].name)}<small>${short(u.at)}</small></span><b>+${num(u.by)} kg</b></li>`).join('')}</ul>` : '<p class="muted">Your first increase shows up here.</p>'}</section>
      <section class="card"><h3>Arm size</h3>${lineChart(arm, {unit: 'cm', target: state.armTarget, label: 'Arm size', empty: 'Optional. Measure about once a month, same arm, same spot.'}, h)}${arm.length === 2 ? '<p class="muted">Not enough data yet for a trend. It needs 3 measurements.</p>' : perMonth(armTrend, 'cm')}
        <button class="act" data-act="measure" data-id="arm">Add arm size</button></section>
      <section class="card"><h3>Body weight</h3>${lineChart(kg, {unit: 'kg', label: 'Body weight', empty: 'Optional. About once a month is enough.'}, h)}${perMonth(kgTrend, 'kg')}
        <button class="act" data-act="measure" data-id="kg">Add body weight</button></section>
    </div></main>`;
}

// Sizes the bars and makes the line charts readable by touch
export function wireProgress(root) {
  root.querySelectorAll('[data-pct]').forEach(i => { i.style.width = i.dataset.pct + '%'; });
  root.querySelectorAll('.chart').forEach(c => {
    const pts = JSON.parse(c.dataset.points), svg = c.querySelector('svg'), dot = c.querySelector('.dot'), cross = c.querySelector('.cross');
    const read = e => {
      const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 320;
      const p = pts.reduce((a, q) => Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a);
      c.querySelector('.readout').textContent = p.text;
      dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
      cross.style.transform = `translateX(${p.x}px)`; cross.style.opacity = 1;
    };
    svg.addEventListener('pointerdown', read); svg.addEventListener('pointermove', read);
  });
}
