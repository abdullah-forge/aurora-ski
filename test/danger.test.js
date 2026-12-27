// The danger of a race (cloud/danger.js)
const test = require('node:test'), ok = require('node:assert'), { Danger } = require('../cloud/danger.js'), { Run, RULES, STEP } = require('../src/core.js'), { race } = require('../tools/race-sim.js');
const go = (w, sec, x, v = 0, lies = false, leg = 2) => { for (let i = 0; i < sec / STEP; i++) { x += v * STEP; w.step(STEP, x, lies, leg); } return x; };

test('with one skier it is the danger of a run alone', () => {
  const r = new Run(7), w = new Danger(RULES); let most = 0; while (r.n < 6000 && !r.dead) { r.bot(); r.step(); w.step(STEP, r.x, r.out > 0, r.leg(r.x)); if (r.at < 2 && r.n > 120) most = Math.max(most, Math.abs(w.x - r.snow)); }
  ok.ok(r.n > 1500 && most < 8, `they differ by ${most}`);
});
test('it takes the one who is last, in every race', () => {
  for (const [seed, kinds] of [[1, ['new', 'good']], [2, ['fair', 'fair', 'new']], [3, ['good', 'good']]]) { const r = race(seed, kinds, { more: 1, per: 1000 }); ok.strictEqual(r.out.length, kinds.length - 1); ok.ok(r.out.every(o => o.last)); }
});
test('when the last one is caught it runs to the next one and does not jump', () => {
  const w = new Danger(RULES); w.at = 2; go(w, 2, 1000); const from = w.x; w.step(STEP, 9000, false, 2); ok.ok(w.x - from <= 1200 * STEP + 1e-9); go(w, 12, 9000); ok.ok(w.x >= 9000 - RULES.gapMax);
});
test('it never goes back, waits when the last one reaches a new season, and waits for nobody else', () => {
  const w = new Danger(RULES); w.at = 2; go(w, 3, 500); const at = w.x; w.step(STEP, 600, false, 3); go(w, RULES.rest - .1, 600, 0, false, 3); ok.strictEqual(w.x, at); go(w, 1, 600, 0, false, 3); ok.ok(w.x > at + 50);
  let was = -1e9; const q = new Danger(RULES); for (let i = 0; i < 4000; i++) { q.step(STEP, 400 + 300 * Math.sin(i / 90), i % 500 < 90, 1); ok.ok(q.x >= was); was = q.x; }
});
test('whoever lies in the snow gets a little time', () => {
  const a = new Danger(RULES), b = new Danger(RULES); for (const w of [a, b]) { w.at = 2; w.t = 200; } go(a, 1, 1000, 0, false); go(b, 1, 1000, 0, true); ok.ok(b.x < a.x - 50);
});
test('a crystal holds more for whoever is behind, up to three times as much', () => {
  ok.strictEqual(Danger.more(-500), 0); ok.strictEqual(Danger.more(-Infinity), 0); ok.strictEqual(Danger.more(1000), 1); ok.strictEqual(Danger.more(9000), 2);
});
