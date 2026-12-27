// Plays races between different kinds of player without a browser: how long they last, who wins, and what sharing the crystals does. Usage: node tools/race-sim.js [races] [group, a part of its name]
const only = process.argv.splice(3, 1)[0] || '';   // sim.js would read it as rules
const { Run, RULES, STEP } = require('../src/core.js'), { person } = require('./sim.js'), { Danger } = require('../cloud/danger.js'), N = +process.argv[2] || 60, CAP = 400;
const med = (a, p = .5) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
const SKILL = { new: { late: 28, every: 26, miss: .14, tuck: .25, boost: .3, jump: true }, fair: { late: 20, every: 18, miss: .06, tuck: .6, boost: .7, jump: true }, good: { late: 13, every: 12, miss: .02, tuck: .9, boost: 1, jump: true } };
function race(seed, kinds, { one = true, first = false, more = 0, per = 500 } = {}) {      // one: the same danger for all; first: a crystal is gone when somebody took it; more, per: a crystal holds this much more energy for every `per` units you are behind the first, up to three times as much
  const L = kinds.map((k, i) => { const r = new Run(seed); r.z += (i - (kinds.length - 1) / 2) * 19; r.play = person(seed * 7 + i, SKILL[k]); r.k = k; r.i = i; r.lit0 = 0; return r; }), D = new Danger(RULES), out = [], took = L.map(() => 0); let lead = -1, swaps = 0, early = -1, mid = -1, n = 0;
  while (out.length < L.length - 1 && n * STEP < CAP) {
    n++; const up = L.filter(r => !r.lost), front = Math.max(...up.map(r => r.x)); for (const r of up) {
      r.play(r); if (one) r.snow = r.x - 900; const had = r.lit; r.step(); if (one) r.dead = false; if (r.lit > had) { took[r.i] += r.lit - had; r.fuel = Math.min(1, r.fuel + (r.lit - had) * RULES.spark * more * Danger.more((front - r.x) * 1000 / per)); if (first) for (const s of r.sparks) if (!s.on && !s.mine) { s.mine = true; for (const q of up) if (q !== r) { const o = q.sparks.find(o => o.x === s.x && o.z === s.z); if (o?.on) o.on = false; } } }
    }
    if (one) { const last = up.reduce((a, b) => b.x < a.x ? b : a); D.step(STEP, last.x, last.out > 0, last.leg(last.x)); for (const r of up) { r.snow = D.x; if (D.x >= r.x) r.dead = true; } }
    for (const r of up) if (r.dead) { r.lost = n; out.push({ i: r.i, k: r.k, t: n * STEP, x: r.x, last: up.every(q => q.x >= r.x) }); }
    const f = up.reduce((a, b) => b.x > a.x ? b : a); if (n % 60 === 0) { if (lead >= 0 && f.i !== lead) swaps++; lead = f.i; } if (n === 960) early = f.i; if (n === 7200) mid = f.i;
  }
  const w = L.find(r => !r.lost); return { t: n * STEP, first: out[0]?.t, out, win: w?.i ?? out.at(-1).i, kind: w?.k ?? out.at(-1).k, swaps, early, mid, took, close: w ? w.x - out.at(-1).x : 0 };
}
if (require.main === module) {
  const GROUPS = { 'two new': ['new', 'new'], 'two fair': ['fair', 'fair'], 'two good': ['good', 'good'], 'new and good': ['new', 'good'], 'four fair': ['fair', 'fair', 'fair', 'fair'], 'six mixed': ['new', 'new', 'fair', 'fair', 'good', 'good'] };
  const WAYS = { 'own danger': { one: false }, 'one danger': {}, 'first one takes the crystal': { first: true }, 'behind: +1 for 100 m': { more: 1, per: 1000 }, 'behind: +1 for 50 m': { more: 1 }, 'behind: +1 for 25 m': { more: 1, per: 250 } };
  console.log('group'.padEnd(14), 'rules'.padEnd(30), 'race s p10 p50 p90 | first out s | the last one is out | leader changes | first at 8 s wins | first at 60 s wins | the best kind wins | metres between the last two');
  for (const [g, kinds] of Object.entries(GROUPS).filter(([g]) => g.includes(only))) for (const [w, o] of Object.entries(WAYS)) {
    const R = Array.from({ length: N }, (_, i) => race(500 + i, kinds, o)), all = R.flatMap(r => r.out), pct = v => (v * 100).toFixed(0).padStart(4) + '%'; const top = kinds.includes('good') ? 'good' : kinds.at(-1);
    console.log(g.padEnd(14), w.padEnd(30), [.1, .5, .9].map(p => med(R.map(r => r.t), p).toFixed(0).padStart(5)).join(''), '|', med(R.map(r => r.first || 0)).toFixed(0).padStart(5), '|', pct(all.filter(o => o.last).length / all.length), '|', String(med(R.map(r => r.swaps))).padStart(3), '|', pct(R.filter(r => r.early === r.win).length / N), '|', pct(R.filter(r => r.mid === r.win).length / N), '|', pct(R.filter(r => r.kind === top).length / N), '|', (med(R.map(r => r.close)) / 10).toFixed(0).padStart(4));
  }
}
module.exports = { race };
