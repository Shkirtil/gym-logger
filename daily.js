// The daily quote and the small food card on Home. Everything is stored in the app, so it works offline.
import {measures} from './progress.js';

const DAY_MS = 864e5;
const dayNumber = now => { const d = new Date(now); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS); };
const ofTheDay = (list, now) => list[dayNumber(now) % list.length];

// Lines without a name were written for this app. Named quotes have a checked source.
export const QUOTES = [
  'The deal is just to walk in.',
  'Show up. Do one warm-up set. Then decide.',
  ['The journey of a thousand miles begins beneath your feet.', 'Lao Tzu, Tao Te Ching 64'],
  'Never miss twice.',
  'A short workout still counts.',
  'Light weights today are how heavy weights start.',
  'You only have to beat staying home.',
  'Slow progress is still progress.',
  'If you have 75 free minutes, you have a workout.',
  'Coming back is harder than starting. You are doing it.',
  ['No great thing is created suddenly.', 'Epictetus, Discourses 1.15'],
  'Same weight, better form: that is progress too.',
  'Leave two reps in the tank. You need them next time.',
  'Motivation comes and goes. The bag by the door stays.',
  'One set at a time.',
  'Nobody remembers the perfect week. Your muscles remember the regular ones.',
  'Your only opponent is last week.',
  'The first five minutes are the hardest part.',
  'Strong is built on ordinary days.',
  'Rest is part of the plan.',
  ['Whoever has begun is half done.', 'Horace, Epistles 1.2'],
  'Do the next exercise. That is all.',
  'Small steps add up, 2.5 kg at a time.',
  'A tired workout beats a planned one.',
  'You have done harder things than leg day.',
  'Train for the person you are in six months.',
  'Good enough, done twice a week, wins.',
  'Today does not have to be great. It has to happen.',
  'Patience is a training method.',
  'You never regret the workout you did.',
  ['It is not because things are hard that we do not dare. They are hard because we do not dare.', 'Seneca, Letters 104'],
  'Consistency looks boring until you see the results.',
  'Lift what is right for today, not for your ego.',
  'The weight you log today is the one you beat later.',
  'Going lighter is a decision, not a defeat.',
  'Two workouts a week is a lot of workouts a year.',
  'Start easy. Stay in.',
  'You already know how to do this.',
  'Build it slowly and you get to keep it.',
  'See you at the first set.',
].map(q => Array.isArray(q) ? {text: q[0], by: q[1]} : {text: q});
export const quoteOf = now => ofTheDay(QUOTES, now);

export const TIPS = [
  'Eat 3 meals and 1 or 2 snacks today.',
  'Put some protein in every meal, not only in dinner.',
  "Go easy on skipping meals. It's hard to catch up later.",
  'Eat a normal meal in the hours after training.',
  'Go easy on alcohol, especially after a workout.',
  'Not hungry? Drinks like milk or a smoothie count too.',
  'Go easy on filling up on sweets or soft drinks before a real meal.',
  'Pack a snack with your gym bag.',
  'Go easy on a heavy meal right before training. Leave about 2 hours.',
  'Muscles also need carbs: bread, rice, pasta or potatoes are fine.',
  'Eat enough on rest days too. That is when you grow.',
  'Busy day? Decide in the morning what you will eat for lunch.',
];
export const EXTRA_SNACK = "Your weight hasn't gone up in 4 weeks. Try one extra snack a day.";

// 1.6 g protein per kg body weight. Raw chicken fillet has about 22.5 g per 100 g, and one fillet is about 150 g.
export function protein(state) {
  const kg = measures(state, 'kg').at(-1)?.v;
  if (!kg) return null;
  const grams = kg * 1.6, chicken = grams / .225;
  return {kg, fillets: +(chicken / 150).toFixed(1), chicken: Math.round(chicken / 10) * 10, each: +(chicken / 150 / 4).toFixed(1)};
}
export function notGaining(state, now) {
  const m = measures(state, 'kg'), last = m.at(-1);
  if (!last || now - last.at > 45 * DAY_MS) return false; // too old to say anything
  const before = m.findLast(p => last.at - p.at >= 28 * DAY_MS);
  return !!before && last.v <= before.v;
}
export const tipOf = (state, now) => notGaining(state, now) ? EXTRA_SNACK : ofTheDay(TIPS, now);

const plural = n => `${n} chicken fillet${n === 1 ? '' : 's'}`;
export function quoteHtml(now, esc) {
  const q = quoteOf(now);
  return `<p class="quote">${esc(q.text)}${q.by ? `<small>${esc(q.by)}</small>` : ''}</p>`;
}
export function foodCard(state, now, esc) {
  const p = protein(state);
  return `<button class="notice food" data-act="food"><span>${p ? `Protein today: about ${plural(p.fillets)}` : 'How much protein do you need?'}</span>
    <small>${esc(tipOf(state, now))}</small></button>`;
}
export function foodSheet(state, now, esc) {
  const p = protein(state);
  return `<h2>Food today</h2>
    ${p ? `<p class="fillets"><b>${p.fillets}</b> chicken fillets of protein</p>
      <p>That's about ${p.chicken} g of raw chicken fillet for your ${p.kg} kg. Over 3 meals and a snack, it's about ${p.each} of a fillet each time.</p>
      <p><b>It's a measuring stick, not a menu.</b> Eggs, dairy, fish, beans, tofu and bread all count. One fillet has roughly the protein of 5 eggs, 350 g of skyr or 400 g of cooked lentils.</p>`
    : '<p>Add your body weight, and you see your daily protein in chicken fillets.</p>'}
    <p>${esc(tipOf(state, now))}</p>
    <p class="muted">General advice, not medical advice. If you have a kidney condition, ask a doctor before eating more protein.</p>
    <button class="${p ? 'wide' : 'primary'}" data-v="weight">${p ? 'Update body weight' : 'Add body weight'}</button><button class="wide plain" data-v="close">Close</button>`;
}
