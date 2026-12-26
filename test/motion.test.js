// The laws behind the moving things. node --test test/motion.test.js
const test = require('node:test'), ok = require('node:assert'), M = require('../src/motion.js');
const len = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

test('the camera spring never swings over its goal and does not depend on the frame rate', () => {
  const go = dt => { const o = { a: 0 }; let most = 0; for (let t = 0; t < 1.999; t += dt) most = Math.max(most, M.spring(o, 'a', 1, 4, dt)); return [o.a, most]; };
  const [a, most] = go(1 / 60), [b] = go(1 / 20); ok.ok(most <= 1); ok.ok(a > .999); ok.ok(Math.abs(a - b) < 1e-3);
  const o = { a: 0 }; M.spring(o, 'a', 1, 4, 1 / 60); ok.ok(o.a < .02, 'it starts softly');
});
test('knees bend after a push, swing back over a little and come to rest', () => {
  const o = { bent: 0, rate: 0 }, all = []; M.knees(o, 14, 1 / 60); for (let i = 0; i < 90; i++) { M.knees(o, 0, 1 / 60); all.push(o.bent); }
  ok.ok(Math.max(...all) > .3 && Math.max(...all) < 1); ok.ok(Math.min(...all) < -.01); ok.ok(Math.abs(all[89]) < .01);
});
test('leg bones keep their length wherever the foot stands', () => {
  for (const b of [[1, -8, 0], [3, -5, 1], [-2, -12, 0], [0, -15, 2]]) { const k = M.joint([0, 0, 0], b, 10, 6.3, [1, 0, 0]); ok.ok(Math.abs(len(k, [0, 0, 0]) - 10) < .01); ok.ok(Math.abs(len(k, b) - 6.3) < .05, b + ''); ok.ok(k[0] > b[0] / 2, 'the knee points forward'); }
});
test('Gerstner waves: crests are sharper than hollows, and no wave folds over itself', () => {
  ok.ok(M.WAVES.reduce((s, [a, b, h]) => s + Math.hypot(a, b) * h, 0) < 1);
  let up = 0, n = 0; for (let x = 0; x < 4000; x += 3) for (const t of [0, 1.7, 5]) { const w = M.swell(x, 40, t), v = M.swell(x + 1, 40, t), dx = 1 + v[0] - w[0]; ok.ok(dx > 0); n += dx; if (w[1] > 0) up += dx; } ok.ok(up / n < .47, 'less than half of the water is high: ' + up / n);
});
test('Archimedes: wood floats a little over half under water, a car half, a boulder sinks', () => {
  const rest = d => { const o = { y: 20, vy: 0, r: 5, d }; for (let i = 0; i < 600; i++) M.buoy(o, 0, -60, 1 / 60); return [o.y, M.under(o, 0)]; };
  ok.ok(Math.abs(rest(.55)[1] - .55) < .01); ok.ok(Math.abs(rest(.5)[0]) < .1); ok.strictEqual(rest(2.6)[0], -55);
});
test('broken pieces fall, never go through the ground for long, and come to rest', () => {
  for (let i = 0; i < 20; i++) { const o = { p: [0, 40, 0], v: [200 - i * 9, 90, i * 8 - 70], d: [Math.sin(i), Math.cos(i), 0], w: [i % 7, 3, i - 9], l: i % 3 * 4 + .5, r: 2, t: 9 }; let low = 0; for (let k = 0; k < 480; k++) { M.tumble(o, 1 / 60, () => 0); low = Math.min(low, o.p[1]); } ok.ok(low > -2); ok.ok(Math.hypot(...o.v) < 25, i + ' still moves ' + o.v); ok.ok(o.p.every(Number.isFinite)); }
});
test('loose limbs keep their length and stay above the ground', () => {
  const at = [[6, 0, 0], [12, 0, 0]], c = { root: [0, 0, 0], len: [6, 5], pts: at.map(p => ({ p, o: [p[0] - 2, p[1], p[2]] })) }; for (let i = 0; i < 60; i++) { M.dangle(c, 1 / 60, 640, () => -7); ok.ok(Math.abs(len(c.pts[0].p, c.root) - 6) < 1); } ok.ok(c.pts.every(q => q.p[1] >= -7.01)); ok.ok(c.pts[1].p[1] < -4, 'they hang down');
});
const forest = (fuel, wet) => { const f = new M.Fire((c, r) => [fuel(c, r), wet(c, r)]); for (let c = 0; c < 40; c++) f.reach(c); return f; }, count = (f, k) => f[k].reduce((s, v) => s + (v > 0), 0);
test('fire spreads from tree to tree, faster down the wind, and goes out', () => {
  const f = forest(() => .8, () => .1), i = f.cell(20 * M.PLOT + 1, 0); f.heat[i] = 9; f.step(); ok.strictEqual(count(f, 'lit'), 1); for (let n = 0; n < 24; n++) f.step(); ok.ok(count(f, 'lit') > 12);
  let ahead = 0, back = 0; for (let c = 0; c < 40; c++) if (f.lit[f.cell(c * M.PLOT + 1, 0)]) c > 20 ? ahead++ : c < 20 && back++; ok.ok(ahead > back, ahead + ' ' + back); for (let n = 0; n < 400; n++) f.step(); ok.strictEqual(count(f, 'lit'), 0); ok.ok(count(f, 'ash') > 300);
});
test('fire does not cross bare or wet ground', () => {
  for (const f of [forest((c, r) => r === 10 ? 0 : .8, () => .1), forest(() => .8, (c, r) => r === 10 ? 9 : .1)]) { f.heat[f.cell(801, -200)] = 9; for (let n = 0; n < 300; n++) f.step(); let over = 0; for (let c = 0; c < 40; c++) for (let u = 41; u < 390; u += 40) over += f.ash[f.cell(c * 40 + 1, u)] > 0; ok.strictEqual(over, 0); }
});
test('lightning takes the highest thing near it, metal first, and otherwise the ground', () => {
  ok.deepStrictEqual(M.tallest([], 5, 6, 1), [5, 1, 6]); ok.strictEqual(M.tallest([[0, 50, 0], [10, 80, 0], [900, 200, 0]], 0, 0, 0)[1], 80); ok.strictEqual(M.tallest([[0, 34, 0, 1], [30, 80, 0]], 0, 0, 0)[1], 34);
});
test('a flash comes twice and then fades', () => {
  let rises = 0, was = 0; for (let t = 0; t < 1; t += .01) { const v = M.pulse(t); if (v > was + .1) rises++; was = v; } ok.strictEqual(rises, 2); ok.strictEqual(M.pulse(.9), 0); const c = M.channel([0, 0, 0], [0, 700, 0], 3); ok.ok(c.length > 13 && c.length < 90); ok.deepStrictEqual(c[0][0], [0, 0, 0]);
});
