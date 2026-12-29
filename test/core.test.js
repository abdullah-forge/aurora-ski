const test = require('node:test'), assert = require('node:assert');
const { Run, rng, dayNumber, STEP, STARTS, RULES, season } = require('../src/core.js');
const play = (seed, who = r => r.bot(), cap = 700, each = () => {}) => { const r = new Run(seed); while (!r.dead && r.time < cap) { who(r); r.step(); each(r); } return r; };
const median = a => a.sort((x, y) => x - y)[a.length >> 1], TODAY = dayNumber(new Date(2026, 11, 22));
const near = (a, b, e, why) => assert.ok(Math.abs(a - b) <= e, `${why}: ${a} and ${b}`);
const steady = (set, secs = 3) => { const r = new Run(5); r.items = []; for (let i = 0; i < secs / STEP; i++) { r.fuel = Math.max(r.fuel, .5); set(r, i * STEP); r.step(); r.items = []; r.ramps = []; } return r; };   // an empty slope

test('same seed and same input give exactly the same run', () => {
  for (let s = 1; s <= 8; s++) { const a = play(s, undefined, 60), b = play(s, undefined, 60); assert.deepStrictEqual([b.x, b.y, b.z, b.n, b.fuel, b.lit], [a.x, a.y, a.z, a.n, a.fuel, a.lit]); }
});
test('the mountain does not depend on how it is skied', () => {
  const see = who => { const all = new Map(), r = play(7, who, 60, r => { for (const o of [...r.items, ...r.ramps]) all.set(o.x, `${o.k} ${o.z} ${o.y}`); }); return [all, r]; }, [a, ra] = see(r => r.bot()), [b, rb] = see(() => {});
  let same = 0; for (const [x, o] of b) if (x < Math.min(ra.x, rb.x) + 2500) { assert.equal(a.get(x), o); same++; } assert.ok(same > 30);
});
test('the controls do what they say', () => {
  assert.ok(steady(r => r.steer = 1, .5).z > 40, 'right goes right'); assert.ok(steady(r => r.steer = -1, .5).z < -40, 'left goes left');
  const stand = steady(() => {}).vx, tuck = steady(r => r.up = true).vx, brake = steady(r => r.down = true).vx, boost = steady(r => r.press('boost', true)).vx;
  assert.ok(brake < stand * .7 && tuck > stand * 1.15 && boost > tuck * 1.3, `brake ${brake}, stand ${stand}, tuck ${tuck}, boost ${boost}`);
  const top = hold => { let t = 0; steady((r, s) => { r.press('jump', s > .5 && s < .5 + hold); t = Math.max(t, r.y - r.ground(r.x, r.z)); }, 2); return t; }; assert.ok(top(.03) > 15 && top(.4) > top(.03) * 1.3, `tap ${top(.03)}, hold ${top(.4)}`);
});
test('one tap on the booster burns for a while, and an empty booster does nothing', () => {
  let n = 0; steady((r, s) => { r.press('boost', s > .5 && s < .55); if (r.boosting) n += STEP; }, 2); near(n, .7, .05, 'seconds');
  const r = new Run(5); r.fuel = 0; r.press('boost', true); r.step(); assert.equal(r.boosting, false);
});
test('a jump pressed a moment too early or too late still works', () => {
  const r = new Run(5); r.y += 1.5; r.air = true; r.vy = -80; r.press('jump', true); let ok = false; for (let i = 0; i < 12; i++) { r.step(); ok ||= r.jumped; } assert.ok(ok, 'early');
  const q = new Run(5); q.step(); q.y += 3; q.air = true; q.since = .08; q.press('jump', true); q.step(); assert.ok(q.jumped, 'late');
  const w = new Run(5); w.step(); w.y += 30; w.air = true; w.since = .5; w.press('jump', true); w.step(); assert.ok(!w.jumped, 'no jump from the sky');
});
test('letting go stops the sideways slide, and behind a finger the skier answers sooner', () => {
  const run = (vx, led, off) => { const r = new Run(5); let z = 0; for (let i = 0; i < 150; i++) { r.items = []; r.ramps = []; r.vx = vx; r.led = led; r.steer = i < off ? 1 : 0; if (i === off) z = r.z; r.step(); } return r.z - z; };
  assert.ok(run(320, false, 60) < 16, 'slides on ' + run(320, false, 60)); const far = led => { const r = new Run(5); let n = 0; const z = r.z; while (r.z - z < 36 && n < 200) { r.items = []; r.ramps = []; r.vx = 180; r.led = led; r.steer = 1; r.step(); n++; } return n * STEP; }; assert.ok(far(true) < far(false) * .75, far(true) + ' and ' + far(false));
});
test('turning round bites: it is quicker, and the slide the wrong way is half as long', () => {
  const swing = bite => { const r = new Run(5, { ...RULES, bite }), clear = () => { r.items = []; r.ramps = []; r.steer = r.n < 60 ? 1 : -1; r.step(); }; while (r.n < 60) clear(); const z = r.z; let far = 0, n = 0; while (r.vz > -90 && n < 99) { clear(); n++; far = Math.max(far, r.z - z); } return [n * STEP, far]; }, [t, far] = swing(RULES.bite), [t1, far1] = swing(1);
  assert.ok(t < t1 * .9 && far < far1 * .6, `${t} s and ${far}, without it ${t1} s and ${far1}`);
});
test('holding the jump floats a little at the top, a tap does not, and no fall is faster than the limit', () => {
  const fly = (hold, rules) => { const r = new Run(5, rules); let air = 0; for (let i = 0; i < 260; i++) { r.items = []; r.ramps = []; r.press('jump', i > 60 && (i - 60) * STEP < hold); r.step(); if (r.air) air += STEP; } return air; }, flat = { ...RULES, light: 1 };
  near(fly(.1), fly(.1, flat), .001, 'a tap'); const more = fly(1) - fly(1, flat); assert.ok(more > .06 && more < .25, 'floats longer by ' + more);
  const r = new Run(5); r.y += 3000; r.air = true; let low = 0; for (let i = 0; i < 400; i++) { r.step(); low = Math.min(low, r.vy); } near(low, -RULES.sink, 1, 'fastest fall');
});
test('a tree throws you down once, the booster breaks it, and a fall never takes the run', () => {
  const at = boost => { const r = new Run(5); r.items = [{ k: 'tree', x: 60, u: 0, z: 0, y: r.ground(60, 0), r: 5, h: 70, id: 0 }]; r.fuel = 1; let falls = 0, broke = 0; for (let i = 0; i < 240; i++) { r.press('boost', boost); r.step(); if (r.hit) r.how === 'fall' ? falls++ : broke++; } return [falls, broke, r.dead]; };
  assert.deepStrictEqual(at(false), [1, 0, false]); assert.deepStrictEqual(at(true), [0, 1, false]);
});
test('how you hit a tree matters: past its edge you only brush it, at its shoulder you stumble, in the middle you crash', () => {
  const at = u => { const r = new Run(5); for (let i = 0; i < 90; i++) { r.items = []; r.ramps = []; r.step(); } const v = r.vx, o = { k: 'tree', x: r.x + 6, z: r.z - u, u: 0, y: r.y, r: 5, h: 70, id: 0 }; r.items = [o]; r.step(); return [r.how, r.vx / v, r.reel > 0, r.out > 0, r.woe?.[0]]; };
  const [a, b, c] = [9, 6.5, 2].map(at); assert.deepStrictEqual([a[0], b[0], c[0]], ['brush', 'clip', 'fall']); assert.ok(a[1] > .8 && b[1] < .62 && c[1] < .35, [a[1], b[1], c[1]].join()); assert.deepStrictEqual([a[2], b[2], b[3], c[3], b[4], c[4], a[4]], [false, true, false, true, 'tree', 'tree', undefined]);
});
test('passing a tree by less than a metre gives a little energy, passing it far away or touching it does not', () => {
  const by = u => { const r = new Run(5); for (let i = 0; i < 60; i++) { r.items = []; r.ramps = []; r.step(); } r.fuel = .2; r.sparks = []; r.items = [{ k: 'tree', x: r.x + 20, z: r.z - u, u: 0, y: r.y, r: 5, h: 70, id: 0 }]; let n = 0; for (let i = 0; i < 40; i++) { r.sparks = []; r.items = r.items.slice(0, 1); r.step(); n += r.shave; } return [n, +(r.fuel - .2).toFixed(3)]; };
  assert.deepStrictEqual([14, 30, 9].map(by), [[1, .03], [0, 0], [0, 0]]);
});
test('a jump is quick and heavy, and says how hard it came down', () => {
  let air = 0, thud = 0; const r = steady((r, s) => { r.press('jump', s > 1 && s < 1.03); if (r.air) air += STEP; thud = Math.max(thud, r.thud); }, 2); assert.ok(air > .4 && air < .62, 'in the air for ' + air); assert.ok(thud > 200, 'came down at ' + thud); assert.ok(!r.air);
});
test('a hard turn costs a little speed, sliding costs more, and the skis slide more when fast', () => {
  const at = (set, vx) => { const r = new Run(5); let skid = 0; for (let i = 0; i < 200; i++) { r.items = []; r.ramps = []; r.sparks = []; if (vx) r.vx = vx; set(r, i); r.step(); skid = Math.max(skid, r.skid); } return [r.vx, skid]; }, turn = (r, i) => r.steer = i % 60 < 30 ? 1 : -1;
  const [a] = at(() => {}), [b] = at(turn); assert.ok(b < a && b > a * .8, `${b} of ${a}`); assert.ok(at(turn, 600)[1] > at(turn, 200)[1] * 1.6, 'slides more when fast');
});
test('the booster lights up only for a full tap, and its shield ends soon after the flame', () => {
  const r = new Run(5); r.fuel = r.R.least + .001; let burn = 0, shield = 0; for (let i = 0; i < 300; i++) { r.items = []; r.ramps = []; r.press('boost', i < 6); r.step(); if (r.boosting) burn += STEP; else if (r.ram > 0) shield += STEP; }
  near(burn, r.R.tap, .03, 'seconds of flame'); assert.ok(shield > .3 && shield < .9, 'shield ' + shield);
  const q = new Run(5); q.fuel = 0; q.items = [{ k: 'tree', x: 60, u: 0, z: 0, y: q.ground(60, 0), r: 5, h: 70, id: 0 }]; while (!q.crashes) q.step(); assert.ok(q.fuel > q.R.least, 'after a fall there is enough for one boost');
});
test('the high side of a ramp is a wall, its front is not', () => {
  const go = (x, z, vz) => { const r = steady(() => {}, 1), p = { x: r.x + 60, z: r.z, w: 30, l: 72, h: 21 }; r.ramps = [p]; r.items = []; r.x = p.x + x; r.z = p.z + z; r.vz = vz; r.y = r.ground(r.x, r.z); let most = 0; for (let i = 0; i < 40; i++) { const y = r.y - r.hill.at(r.x); r.step(); most = Math.max(most, r.y - r.hill.at(r.x) - y); } return most; };
  assert.ok(go(45, 34, -300) < 7, 'side ' + go(45, 34, -300)); assert.ok(go(-20, 0, 0) < 7, 'front');
  const r = steady(() => {}, 1); r.ramps = [{ x: r.x + 40, z: r.z, w: 30, l: 72, h: 21 }]; let top = 0; for (let i = 0; i < 90; i++) { r.step(); top = Math.max(top, r.y - r.hill.at(r.x)); } assert.ok(top > 20, 'the ramp still throws you: ' + top);
});
test('the avalanche gives a beginner time, and every run ends by itself', () => {
  const t = who => median(Array.from({ length: 12 }, (_, i) => { const r = play(i + 1, who); assert.ok(r.dead); return r.time; })), idle = t(() => {}), good = t(r => r.bot());
  assert.ok(idle > 60, 'doing nothing: ' + idle); assert.ok(good > idle * 2, `good ${good}, doing nothing ${idle}`);
});
test('random keys lose clearly', () => {
  const q = rng(3), t = median(Array.from({ length: 12 }, (_, i) => play(i + 1, r => { if (q() < .02) r.steer = q() * 2 - 1; if (q() < .02) r.press('jump', q() < .5); }).x)), g = median(Array.from({ length: 6 }, (_, i) => play(i + 1).x)); assert.ok(t < g / 4, `${t} and ${g}`);
});
test('every daily mountain for a year has a free way down through every place, with room on both sides', () => {
  for (let day = 0; day < 366; day++) {
    const r = new Run(TODAY + day); for (r.x = 0; r.x < 110000; r.x += 500) r.grow();
    for (const o of r.items) { if (o.jump || r.fresh.includes(o)) continue; const room = Math.abs(o.u - r.line(o.x)) - o.r - 5; assert.ok(room >= 9, `day +${day}: ${o.k} at ${o.x | 0} leaves ${room.toFixed(1)}`); }   // fresh: the newest group is moved clear when the next one is made, long before anybody sees it
    for (const p of r.ramps) for (const o of r.items) assert.ok(o.x < p.x - 20 || o.x > p.x + 200 || Math.abs(o.z - p.z) > p.w, `day +${day}: ${o.k} on the ramp at ${p.x | 0}`);
  }
});
test('every mountain has all the places: the first two and the last are fixed, the others are mixed', () => {
  const orders = new Set(); for (let s = 0; s < 366; s++) { const r = new Run(TODAY + s), w = r.way.slice(0, 7); assert.deepStrictEqual([...w].sort(), [0, 1, 2, 3, 4, 5, 6]); assert.deepStrictEqual([w[0], w[1], w[6]], [0, 1, 6]); assert.ok(r.side.length === r.way.length && r.side.every(e => e === 1 || e === -1)); orders.add(w.join(''));
    assert.equal(r.way.length, STARTS.length); r.way.forEach((p, i) => i < 7 || assert.ok(p >= 2 && p <= 5 && p !== r.way[i - 1], 'later legs: a middle place, never the same twice')); }
  assert.equal(orders.size, 24); const r = new Run(1); assert.deepStrictEqual([0, 3499, 3500, 11999, 12000, 85999, 86000, 106000].map(x => r.leg(x)), [0, 0, 1, 1, 2, 5, 6, 7]); for (let i = 1; i < 50; i++) assert.equal(r.leg(r.spot(i)), i);
});
test('the seasons come in the order of the year, for ever, each with its own danger and only there', () => {
  assert.deepStrictEqual(Array.from({ length: 11 }, (_, i) => season(i)), [0, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1]);
  const own = { stream: 1, fire: 2, bolt: 3 }, n = [0, 0, 0, 0]; for (let s = 0; s < 40; s++) { const r = new Run(s); for (r.x = 0; r.x < 110000; r.x += 500) r.grow();
    for (const o of r.items) { const i = r.leg(o.x - 40); if (own[o.k]) { n[own[o.k]]++; assert.equal(season(i), own[o.k], o.k + ' at ' + o.x); } if (i > 1) assert.ok(o.x - STARTS[i] > 700 || o.x < STARTS[i], 'a season starts quietly'); }
    for (let x = 0; x < 110000; x += 90) assert.ok(season(r.leg(x)) === 3 ? Math.abs(r.wind(x)) <= RULES.gust : r.wind(x) === 0); }
  assert.ok(Math.min(...n.slice(1)) > 150, 'enough of each: ' + n);
});
test('a new season is a relief: the danger is far behind, the booster is full, and the danger needs a while to start', () => {
  const r = new Run(5, RULES, 2); while (r.leg(r.x) < 3) { r.items = []; r.ramps = []; r.fuel = .1; r.snow = r.x - 60; r.step(); } assert.ok(r.fuel > .99); let gap = r.x - r.snow; assert.ok(gap < 100, 'it does not vanish at once: ' + gap);
  for (let i = 0; i < 4 / STEP; i++) { r.items = []; r.ramps = []; r.step(); assert.ok(r.x - r.snow > gap, 'it only falls behind'); gap = r.x - r.snow; if (i === 1 / STEP) assert.ok(gap > 900, 'after a second: ' + gap); } near(r.x - r.snow, RULES.gapMax, 5, 'four seconds later');
  const w = new Run(5); w.x = 3490; w.n = 10 / STEP; w.grow(); w.fuel = .1; w.snow = w.x - 300; while (w.leg(w.x) < 1) { w.items = []; w.step(); } assert.ok(w.fuel < .2 && w.x - w.snow < 400, 'a new place in the same season is not');
});
test('a stream slows you, a jump or the booster takes you over it, and it never throws you down', () => {
  const go = set => { const r = steady(() => {}, 1), o = { k: 'stream', x: r.x + 90, u: 0, z: r.z, y: r.ground(r.x + 90, r.z), r: 130, h: 5, w: 15, jump: 1, id: 0 }; r.ramps = []; r.fuel = 1; let how = ''; for (let i = 0; i < 80; i++) { r.items = [o]; set(r, o); const v = r.vx; r.step(); if (r.hit) how = r.how + (r.vx < v * .8 ? ' slower' : ''); } return how + r.crashes; };
  assert.equal(go(() => {}), 'splash slower0'); assert.equal(go((r, o) => r.press('jump', o.x - r.x < 60)), '0'); assert.equal(go(r => r.press('boost', true)), 'splash0');
});
test('hot air over a fire makes the jump over it higher, and running into it is a fall', () => {
  const go = (fire, jump) => { const r = steady(() => {}, 1), o = { k: 'fire', x: r.x + 90, u: 0, z: r.z, y: r.ground(r.x + 90, r.z), r: 16, h: 15, w: 12, jump: 1, id: 0 }; r.ramps = []; let top = 0; for (let i = 0; i < 150; i++) { r.items = fire ? [o] : []; r.press('jump', jump && o.x - r.x < 60); r.step(); top = Math.max(top, r.y - r.hill.at(r.x)); } return [top, r.crashes]; };
  const [plain] = go(false, true), [hot, falls] = go(true, true); assert.ok(hot > plain * 1.3 && hot < 200 && !falls, `${plain} and ${hot}, falls ${falls}`); assert.equal(go(true, false)[1], 1);
});
test('a run can start in any season: same mountain, metres from there, and a faster chaser', () => {
  for (const leg of [2, 3, 4]) { const a = new Run(9, RULES, leg), b = new Run(9); for (b.x = 0; b.x < STARTS[leg] + 2000; b.x += 200) b.grow(); assert.ok(a.score === 0 && a.leg(a.x) === leg && Math.abs(a.y - a.hill.at(a.x)) < 1 && a.x - a.snow === RULES.gapStart);
    const list = r => r.items.filter(o => o.x > STARTS[leg] && o.x < STARTS[leg] + 3000).map(o => [o.k, o.x, o.z]); assert.ok(list(a).length > 3); assert.deepStrictEqual(list(a), list(b));
    const t = from => median(Array.from({ length: 8 }, (_, i) => { const r = new Run(i + 1, RULES, from); while (!r.dead) { r.bot(); r.step(); } return r.score; })); assert.ok(t(leg) < t(0), 'a late start is no short cut to a record'); }
});
test('each place is played its own way', () => {
  const sum = Array.from({ length: 7 }, () => ({ ramps: 0, log: 0, fence: 0, other: 0, sparks: 0, way: 0 }));
  for (let s = 0; s < 40; s++) { const r = new Run(s); for (r.x = 0; r.x < STARTS[7] - 3000; r.x += 500) r.grow(); let x = -1; for (const q of r.sparks) { assert.ok(q.x >= x, 'crystals in order'); x = q.x; }
    const at = o => sum[r.way[r.leg(o.x)]]; for (const p of r.ramps) at(p).ramps++; for (const o of r.items) at(o)[o.k in sum[0] ? o.k : 'other']++; for (const q of r.sparks) at(q).sparks++; for (let i = 0; i < 7; i++) sum[r.way[i]].way += STARTS[i + 1] - STARTS[i]; }
  const most = key => sum.map((q, i) => [q[key] / q.way, i]).sort((a, b) => b[0] - a[0])[0][1]; assert.equal(most('fence'), 1, 'snow fences in the village'); assert.equal(most('log'), 2, 'logs in the wood'); assert.equal(most('ramps'), 3, 'ramps on the stairs'); assert.equal(most('sparks'), 5, 'crystals in the garden');
});
test('the skier never sinks, never goes backwards and never leaves the run', () => {
  for (const who of [r => r.bot(), r => { r.steer = Math.sin(r.n / 90); r.press('jump', r.n % 100 < 30); r.press('boost', r.n % 300 < 100); }]) { let x = -1; play(11, who, 200, r => { assert.ok(r.y >= r.ground(r.x, r.z) - 1e-6 && r.x > x && Math.abs(r.z - r.bend.at(r.x)) < r.half(r.x) + 16 && r.fuel >= 0 && r.fuel <= 1); x = r.x; }); }
});
test('the day changes at local midnight and goes up by one', () => {
  assert.equal(dayNumber(new Date(2026, 11, 31, 23, 59)) + 1, dayNumber(new Date(2027, 0, 1, 0, 1))); assert.equal(STEP, 1 / 120);
});
test('everyone meets the same hills, bends and crystals on the same day, at any speed', () => {
  for (let day = 0; day < 40; day++) { const [a, b] = [2, 7].map(step => { const r = new Run(TODAY + day); for (r.x = 0; r.x < 30000; r.x += step) r.grow(); const o = r.sparks.filter(q => q.x < 30000).map(q => [q.x, q.y, q.z]); for (let x = 0; x < 30000; x += 50) o.push([r.hill.at(x), r.bend.at(x)]); return o; }); assert.deepStrictEqual(a, b, `day +${day}`); }
});
test('a ramp at the edge does not lift a skier who passes beside it in the deep snow', () => {
  for (const s of [1, -1]) { const r = steady(() => {}, 1), mid = r.bend.at(r.x), W = r.half(r.x); r.items = []; r.ramps = [{ x: r.x - 45, z: mid + s * (W - 11), w: 30, l: 72, h: 21 }]; r.z = mid + s * (W + 15); r.y = r.hill.at(r.x); r.step(); assert.ok(r.y - r.hill.at(r.x) < 7, `side ${s}: ${r.y - r.hill.at(r.x)}`); }
});
test('the avalanche comes into sight early in winter, but does not catch a slow skier there', () => {
  for (const speed of [240, 420]) { const r = new Run(5); let seen = 0, least = 1e9; while (r.leg(r.x) < 2) { r.items = []; r.ramps = []; r.vx = speed; r.step(); const gap = r.x - r.snow; assert.ok(gap <= RULES.gapSnow + 5); if (gap < 400) seen ||= r.time; least = Math.min(least, gap); } assert.ok(seen > 2 && seen < 20, `at ${speed} it is seen after ${seen} s`); assert.ok(least > 310, `at ${speed} it came to ${least}`); }
  for (const seed of [1, 2, 3, 4, 5]) { const r = new Run(seed); while (!r.dead) { r.steer = -1; r.step(); } assert.ok(r.time > 15, 'somebody who only holds one key still gets time: ' + r.time); }
});
test('golden crystals stand beside the safe line, never inside something, and leave the mountain as it was', () => {
  let gold = 0, metres = 0;
  for (let s = 0; s < 60; s++) {
    const r = new Run(s); for (; r.x < 28000; r.x += 500) r.grow(); metres += 2800;
    for (const g of r.sparks.filter(q => q.gold)) { gold++; assert.ok(Math.abs(g.z - r.bend.at(g.x)) < r.half(g.x), 'on the run'); for (const o of r.items) assert.ok(Math.abs(o.x - g.x) > 30 || Math.abs(o.z - g.z) > o.r + 8, `seed ${s}: inside a ${o.k}`); }
  }
  assert.ok(gold / metres * 1000 > 1 && gold / metres * 1000 < 4, 'one to four on a thousand metres: ' + gold / metres * 1000);
  const r = steady(() => {}, 1); r.items = []; r.ramps = []; r.fuel = .2; r.sparks = [{ x: r.x + 3, z: r.z, y: r.y + 10, id: .5, on: true, gold: true }]; r.step(); assert.equal(r.fuel, 1); assert.equal(r.gold, 1);
});

test('a run can be made again from its input alone', () => {
  const { Tape } = require('../src/core.js');
  const hands = [r => r.bot(), r => { r.steer = Math.sin(r.n / 37) * .83; r.led = r.n % 500 < 200; r.up = r.n % 90 < 40; r.down = r.n % 700 > 660; r.press('jump', r.n % 130 < 9); r.press('boost', r.n % 400 < 90); }, r => { r.steer = 0; r.press('jump', false); r.press('jump', r.n % 60 < 50); }, r => { r.steer = 0; if (r.n % 70 === 0) r.press('jump', true); r.press('jump', false); }];   // the last two press again, or press and let go, within one step
  for (const [i, hand] of hands.entries()) for (const from of [0, 4]) {
    const a = new Run(40 + i, RULES, from), t = new Tape(a); while (!a.dead && a.time < 200) { hand(a); t.mark(); a.step(); } t.cut();
    const b = Tape.play(new Run(40 + i, RULES, from), t.bytes); assert.deepEqual([b.x, b.y, b.z, b.n, b.crashes, b.fuel, b.dead], [a.x, a.y, a.z, a.n, a.crashes, a.fuel, a.dead]);
  }
});
