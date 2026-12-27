// Plays many mountains with different kinds of player. Usage: node tools/sim.js [runs] ['{"snowUp":2}']
const { Run, RULES, rng } = require('../src/core.js');
const N = +process.argv[2] || 40, R = { ...RULES, ...JSON.parse(process.argv[3] || '{}') }, CAP = 300;
const med = (a, p = .5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];

// A person: sees what is ahead, decides a few times a second, reacts late, steers full left or full right, and sometimes misjudges.
function person(seed, { late, every, miss, tuck, boost, jump }) {
  const r = rng(seed); let wait = 0, plan = null, queue = [], keys = { s: 0, up: false, jump: false, boost: false };
  return g => {
    if (wait-- <= 0) {
      wait = every; const v = g.vx, near = [], half = g.half(g.x), mid = x => g.bend.at(x); let best = -1e9, goal = 0;
      for (const o of g.items) { const t = (o.x - g.x) / v; if (t > 1.7) break; if (t > .05) near.push([o, t]); }
      const u0 = g.z - mid(g.x);
      for (let u = -half + 12; u <= half - 12; u += 11) {                       // how good is each lane
        let s = -Math.abs(u - u0) * .5 - Math.max(0, Math.abs(u) - half * .6) * .6; for (const [o, t] of near) { const d = Math.abs(o.u - u); if (d < o.r + 17) s -= (o.k === 'stream' ? 0 : o.jump && jump ? 25 : o.k === 'fence' ? 30 : 160) / (.4 + t); }
        for (const q of g.sparks) { const t = (q.x - g.x) / v; if (t > 1.5) break; if (t > .1 && q.on && Math.abs(q.z - mid(q.x) - u) < 14) s += 5; } if (s > best) { best = s; goal = u; }
      }
      if (r() < miss) goal += (r() - .5) * 90;
      const log = near.find(([o, t]) => o.jump && t < .75 && Math.abs(o.z - g.z) < o.r + 10), ahead = mid(g.x + v * .3) + goal;
      queue.push({ at: g.n + late, goal: ahead, boost: g.fuel > .5 && r() < boost, tuck: r() < tuck, log: log && jump && r() > miss * 2 ? g.n + Math.max(0, Math.round((log[1] - .17 + (r() - .5) * .16) * 120)) : 0 });
    }
    while (queue.length && queue[0].at <= g.n) { plan = queue.shift(); if (plan.log) keys.log = plan.log; }
    if (!plan) return; const e = plan.goal - g.z; g.steer = Math.abs(e) < 9 ? 0 : Math.sign(e); g.up = plan.tuck; g.down = false;
    if (keys.log && g.n >= keys.log) { g.press('jump', true); if (g.n > keys.log + 24) { g.press('jump', false); keys.log = 0; } } else g.press('jump', false);
    g.press('boost', g.boosting ? g.fuel > .02 : plan.boost);
  };
}
const PLAYERS = {
  'does nothing': () => () => {},
  'holds left': () => g => { g.steer = -1; },
  'random keys': s => { const r = rng(s); let k = 0; return g => { if (r() < 1 / 40) { k = (r() * 3 | 0) - 1; g.press('jump', r() < .3); } g.steer = k; }; },
  'first try (slow, no booster)': s => person(s, { late: 34, every: 34, miss: .22, tuck: 0, boost: 0, jump: false }),
  'new player': s => person(s, { late: 28, every: 26, miss: .14, tuck: .25, boost: .3, jump: true }),
  'fair player': s => person(s, { late: 20, every: 18, miss: .06, tuck: .6, boost: .7, jump: true }),
  'good player': s => person(s, { late: 13, every: 12, miss: .02, tuck: .9, boost: 1, jump: true }),
  'demo player': () => g => g.bot(),
};
if (require.main === module) {
  console.log('player'.padEnd(30), 'sec p10  p50  p90 | metres | crashes | flights | crystals | speed | boost% | air% | alive at', CAP);
  for (const [name, make] of Object.entries(PLAYERS)) {
    const t = [], m = [], c = [], f = [], l = [], v = [], b = [], a = []; let cap = 0;
    for (let i = 0; i < N; i++) { const g = new Run(1000 + i, R), p = make(i + 1); let bo = 0, ai = 0; while (!g.dead && g.time < CAP) { p(g); g.step(); bo += g.boosting; ai += g.air; } if (!g.dead) cap++; t.push(g.time); m.push(g.score); c.push(g.crashes); f.push(g.flights); l.push(g.lit); v.push(g.x / g.time); b.push(bo / g.n * 100); a.push(ai / g.n * 100); }
    console.log(name.padEnd(30), [.1, .5, .9].map(p => med(t, p).toFixed(0).padStart(5)).join(''), '|', String(med(m)).padStart(6), '|', [c, f, l].map(q => String(med(q)).padStart(7)).join(' | '), ' |', [v, b, a].map(q => med(q).toFixed(0).padStart(5)).join(' | '), '|', cap);
  }
}
module.exports = { PLAYERS, person };
