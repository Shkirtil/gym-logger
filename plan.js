// The training plan. "LIFTS" holds everything that has its own weight history.
// care = back-care rules apply. each = weight is per dumbbell. start = rough start weight from Notion.
const W = (name, o = {}) => ({name, kind: 'weight', step: 2.5, ...o});
const D = (name, o = {}) => ({name, kind: 'weight', step: 2, each: true, ...o});
const N = name => ({name, kind: 'none'});

export const LIFTS = {
  'leg-press': W('Leg press', {care: true, cue: 'Lower back stays flat on the pad'}),
  'leg-press-high': W('Leg press, feet higher', {pic: 'leg-press', care: true, cue: 'Lower back stays flat on the pad'}),
  'hack-squat': W('Hack squat', {care: true, cue: 'Look straight ahead'}),
  'smith-squat': W('Smith machine squat', {care: true, cue: 'Look straight ahead'}),
  'calf-raise': W('Calf raise on the leg press'),
  'chest-press': W('Chest press machine'),
  'db-bench': D('Flat dumbbell bench press', {cue: 'Turn with your feet when you pick up or put down weights'}),
  'lat-pulldown': W('Lat pulldown', {cue: 'Look straight ahead'}),
  'face-pull': W('Face pull (cable, rope)', {cue: 'Look straight ahead'}),
  'leg-curl': W('Seated leg curl'),
  'leg-curl-2': W('Seated leg curl, other machine', {pic: 'leg-curl'}),
  'hip-abduction': W('Hip abduction machine'),
  'side-leg-raise': N('Side-lying leg raise on a mat'),
  'curl-db': D('Dumbbell biceps curl', {start: 10, cue: 'Turn with your feet when you pick up or put down weights'}),
  'curl-cable': W('Cable biceps curl'),
  'curl-preacher': W('Preacher curl'),
  'pushdown': W('Cable triceps pushdown'),
  'plank': N('Plank'),
  'dead-bug': N('Dead bug'),
  'rowing': N('Rowing machine'),
  'incline-machine': W('Incline chest press machine'),
  'incline-db': D('Incline dumbbell press', {cue: 'Turn with your feet when you pick up or put down weights'}),
  'cable-row': W('Seated cable row', {care: true, cue: "Sit tall, don't twist"}),
  'supported-row': W('Chest-supported row machine', {care: true, cue: "Look straight ahead, don't twist"}),
  'lateral-raise': D('Dumbbell lateral raise', {start: 6, cue: 'Turn with your feet when you pick up or put down weights'}),
  'fly-machine': W('Reverse fly machine'),
  'fly-db': D('Dumbbell rear-delt raise', {start: 6, note: 'Chest on a low incline bench, light', cue: 'Turn with your feet when you pick up or put down weights'}),
  'overhead-db': {name: 'Overhead triceps extension, dumbbell', kind: 'weight', step: 2, start: 10},
  'overhead-cable': W('Overhead triceps extension, cable'),
  'knee-raise': N("Hanging knee raise (captain's chair)"),
  'reverse-crunch': N('Reverse crunch on a mat'),
};

export const picOf = lift => LIFTS[lift].pic ?? lift;

// group = superset. slot = exercises that remember the same chosen variant. The first lift is the default.
const ex = (id, lifts, sets, reps, rest, note, o = {}) => ({id, lifts, sets, reps, rest, note, ...o});
const curls = ['curl-db', 'curl-cable', 'curl-preacher'];

export const DAYS = {
  A: {title: 'Legs, chest, back, arms', exercises: [
    ex('A1', ['leg-press', 'hack-squat', 'smith-squat'], 3, '8–10', 120, "Feet mid-platform, don't lock knees"),
    ex('A2', ['calf-raise'], 3, '12–15', 60, 'Balls of feet on the bottom edge of the platform'),
    ex('A3', ['chest-press', 'db-bench'], 3, '8–10', 120, 'Handles at mid-chest height'),
    ex('A4', ['lat-pulldown'], 3, '8–12', 90, 'Pull to upper chest, elbows down'),
    ex('A5', ['face-pull'], 3, '12–15', 60, 'Rope at face height, pull toward forehead, elbows high. Keep it light'),
    ex('A6a', ['leg-curl', 'leg-curl-2'], 2, '10–12', 0, 'Slow on the way back', {group: '6'}),
    ex('A6b', ['hip-abduction', 'side-leg-raise'], 2, '12–15', 90, 'Outer hips and glutes', {group: '6'}),
    ex('A7a', curls, 3, '10–12', 0, 'Elbows pinned to your sides', {group: '7', slot: 'curl'}),
    ex('A7b', ['pushdown'], 3, '10–12', 90, 'Main triceps lift, elbows at your sides', {group: '7'}),
    ex('A8a', ['plank'], 2, '30–45 s', 0, 'Straight line from shoulders to heels', {group: '8'}),
    ex('A8b', ['dead-bug'], 2, '8–10 per side', 60, 'Lower back stays pressed into the floor', {group: '8'}),
    ex('A9', ['rowing'], 1, '5–10 min easy', 0, 'Only if you feel like it', {optional: true}),
  ]},
  B: {title: 'Legs, chest, back, shoulders, arms', exercises: [
    ex('B1', ['smith-squat', 'leg-press-high'], 3, '8–10', 120, 'Bar runs on rails'),
    ex('B2', ['incline-machine', 'incline-db'], 3, '8–10', 120, 'Upper chest'),
    ex('B3', ['cable-row', 'supported-row'], 3, '8–12', 90, 'Squeeze shoulder blades together, no swinging'),
    ex('B4a', ['lateral-raise'], 3, '10–12', 0, 'Light, lift to shoulder height, slight elbow bend', {group: '4'}),
    ex('B4b', ['fly-db', 'fly-machine'], 3, '12–15', 60, 'Chest on the pad, pull out and back, light', {group: '4'}),
    ex('B5a', curls, 3, '10–12', 0, 'Elbows pinned to your sides', {group: '5', slot: 'curl'}),
    ex('B5b', ['pushdown'], 3, '10–12', 90, 'Main triceps lift', {group: '5'}),
    ex('B6', ['overhead-db', 'overhead-cable'], 2, '12–15', 60, 'Light. Skip if it bothers shoulders or back', {overhead: true}),
    ex('B7', ['knee-raise', 'reverse-crunch'], 3, '10–15', 60, 'Back and arms rest on pads'),
    ex('B8', ['rowing'], 1, '5–10 min easy', 0, 'Only if you feel like it', {optional: true}),
  ]},
};
