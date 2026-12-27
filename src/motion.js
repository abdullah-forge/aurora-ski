// Things that move by themselves: springs, waves, floating wood, broken pieces, loose limbs, spreading fire, lightning.
// They are only for the eye: the rules in core.js never look at them, so a run stays the same on every device.
const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], between = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const hash = (a, b, c = 0) => { let t = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c + 7, 1274126177); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const PULL = 1000;                                    // gravity for loose things, a little less than in the rules

// --- springs. The first one starts softly, stops softly and never swings over its goal, the same at every frame rate; it follows a moving goal as closely as easing at this rate did
function spring(o, k, goal, rate, dt) { const w = rate * 2, e = Math.exp(-w * dt), d = o[k] - goal, u = o.pace || (o.pace = {}), v = u[k] || 0, t = (v + w * d) * dt; u[k] = (v - w * t) * e; return o[k] = goal + (d + t) * e; }
// the second one is a pair of knees: a push bends them, they come back and swing over a little. o.bent = how far, o.rate = how fast
function knees(o, push, dt) { o.rate += push; for (let n = Math.ceil(dt * 90), h = dt / n; n > 0; n--) { o.rate -= (260 * o.bent + 15 * o.rate) * h; o.bent += o.rate * h; } }
// two bones of fixed length from a to b: where the joint between them must be, bent towards `way`
function joint(a, b, l1, l2, way) { const d = add(b, a, -1), l = Math.max(Math.abs(l1 - l2) + .01, Math.min(Math.sqrt(dot(d, d)), l1 + l2 - .01)), e = unit(d), x = (l1 * l1 - l2 * l2 + l * l) / 2 / l; return add(add(a, e, x), unit(add(way, e, -dot(way, e))), Math.sqrt(Math.max(0, l1 * l1 - x * x))); }

// --- water: Gerstner waves. Every point goes round in a circle, so crests are sharp and hollows are wide. [per unit along x, along z, height, speed]
const WAVES = [[.034, .006, 7, 2.6], [.052, -.021, 4.2, 3.4], [.021, .047, 3.4, 2.9], [.096, .04, 1.7, 4.6]];
const swell = (x, z, t) => { const o = [0, 0, 0]; for (const [a, b, h, w] of WAVES) { const p = a * x + b * z - w * t, l = Math.hypot(a, b), c = Math.cos(p) * h; o[0] += c * a / l; o[1] += Math.sin(p) * h; o[2] += c * b / l; } return o; };
const flood = q => ss(0, 46, q) * (1 - .3 * ss(60, 300, q));   // how high the flood stands this far behind its edge, 1 = the crest
const meander = z => 9 * Math.sin(z * .021) + 5 * Math.sin(z * .047 + 1);   // the bends of a stream
// Archimedes: water lifts a thing by the weight of the water it pushes away. o.y = its middle, o.r = half its height, o.d = its weight compared with water (wood .55, a car .5, stone 2.6)
const under = (o, water) => { const h = Math.max(-1, Math.min(1, (water - o.y) / o.r)); return .5 + (Math.asin(h) + h * Math.sqrt(1 - h * h)) / Math.PI; };   // the part of a round thing below the surface
function buoy(o, water, bed, dt) { for (let n = Math.ceil(dt * 90), h = dt / n; n > 0; n--) { const f = under(o, water); o.vy += (PULL * (f / o.d - 1) - f * o.vy * 7) * h; o.y += o.vy * h; if (o.y < bed + o.r) { o.y = bed + o.r; o.vy = 0; } } }

// --- a broken piece: a stiff rod that falls, hits the ground with its ends, spins and comes to rest. p = place, v = speed, d = direction, w = spin, l = half its length, r = thickness. n = up from the ground
function tumble(o, dt, ground, n = [0, 1, 0]) {
  o.v[1] -= PULL * dt; o.p = add(o.p, o.v, dt); o.d = unit(add(o.d, cross(o.w, o.d), dt)); o.t -= dt; const I = o.l * o.l / 3 + o.r * o.r * .4;
  for (const e of [-1, 1]) {
    const a = o.d.map(v => v * o.l * e), deep = ground(o.p[0] + a[0], o.p[2] + a[2]) + o.r - o.p[1] - a[1]; if (deep <= 0) continue; o.p[1] += deep * .7;
    const u = add(o.v, cross(o.w, a)), s = dot(u, n); if (s >= 0) continue; const x = cross(a, n), J = -1.35 * s / (1 + dot(x, x) / I), side = add(u, n, -s), l = Math.sqrt(dot(side, side)) || 1, j = add(n.map(v => v * J), side, -Math.min(.35 * J, l * .4) / l);
    o.v = add(o.v, j); o.w = add(o.w, cross(a, j), 1 / I); const m = Math.sqrt(dot(o.w, o.w)); if (m > 26) o.w = o.w.map(v => v * 26 / m);
  }
}
// --- a loose arm or leg: points on a string from `root`, pulled down, kept above the ground. c.pts = [{ p, o }] (now and one step ago), c.len = the lengths of the bones
function dangle(c, dt, fall, floor) {
  c.left = Math.min(.1, (c.left || 0) + dt); const h = 1 / 90;
  for (; c.left >= h; c.left -= h) {
    for (const q of c.pts) { const n = q.p.map((v, i) => v + (v - q.o[i]) * .985 - (i === 1 ? fall * h * h : 0)); q.o = q.p; q.p = n; }
    for (let k = 0; k < 3; k++) c.pts.forEach((q, i) => { const b = c.pts[i - 1], d = add(q.p, b ? b.p : c.root, -1), l = Math.sqrt(dot(d, d)) || 1, m = (l - c.len[i]) / l; if (b && k < 2) { b.p = add(b.p, d, m * .5); q.p = add(q.p, d, -m * .5); } else q.p = add(q.p, d, -m); });
    for (const q of c.pts) { const y = floor(q.p[0], q.p[2]); if (q.p[1] < y) { q.p[1] = y; q.o = [lerp(q.o[0], q.p[0], .3), y, lerp(q.o[2], q.p[2], .3)]; } }
  }
}

// --- fire: the woods are cut into cells of 40 units, each with fuel, heat and moisture. A burning cell heats its neighbours, most of all down the wind; when a cell is hotter than its moisture allows, it catches fire, and it goes out when its fuel is gone
const COLS = 64, ROWS = 20, PLOT = 40;
class Fire {
  constructor(plant) { this.plant = plant; this.id = new Array(COLS).fill(-1); for (const k of ['fuel', 'heat', 'wet', 'ash', 'lit']) this[k] = new Float32Array(COLS * ROWS); this.left = 0; }
  cell(x, u) { const c = Math.floor(x / PLOT), r = Math.floor(u / PLOT + ROWS / 2); return r < 0 || r >= ROWS || this.id[c & COLS - 1] !== c ? -1 : (c & COLS - 1) * ROWS + r; }   // u = how far beside the middle of the run
  reach(c) { const k = c & COLS - 1; if (this.id[k] === c) return; this.id[k] = c; for (let r = 0; r < ROWS; r++) { const i = k * ROWS + r, [fuel, wet, heat] = this.plant(c, r); this.fuel[i] = fuel; this.wet[i] = wet; this.heat[i] = heat || 0; this.ash[i] = this.lit[i] = 0; } }
  step() {
    const { id, fuel, heat, wet, ash, lit } = this;
    for (let i = 0; i < lit.length; i++) if (lit[i]) {
      const c = i / ROWS | 0, r = i % ROWS, k = Math.min(1, fuel[i] * 2.5);
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const d = c + a & COLS - 1, s = r + b; if (!a && !b || s < 0 || s >= ROWS || id[d] !== id[c] + a) continue; heat[d * ROWS + s] += .15 * k * [.6, 1, 1.5][a + 1] * (a && b ? .7 : 1); }
      fuel[i] -= .022; ash[i] = Math.min(1, ash[i] + .07);
    }
    for (let i = 0; i < lit.length; i++) { if (lit[i] ? fuel[i] <= 0 : fuel[i] > .12 && heat[i] > .35 + wet[i]) lit[i] = lit[i] ? 0 : 1; heat[i] *= .97; }
  }
  run(dt) { this.left += dt; for (; this.left > .1; this.left -= .1) this.step(); }
}

// --- lightning: a flash, a short dim moment, a second flash through the same channel, then it fades
const pulse = t => t < 0 || t > .8 ? 0 : t < .05 ? 1 : t < .11 ? .22 : .9 * Math.exp((.11 - t) * 8);
// it takes the highest point near where it comes down, and metal before wood. things: [x, height of the top, z, metal]
function tallest(things, x, z, floor) { let best = [x, floor, z], most = floor; for (const t of things) { const k = t[1] + (t[3] ? 90 : 0) - Math.hypot(t[0] - x, t[2] - z) * .45; if (k > most) { most = k; best = t; } } return best; }
function channel(a, b, id, arms = 3) {                  // the crooked way from the ground at a to the cloud at b, with side arms: [from, to, width]
  const out = [], n = 13, size = Math.hypot(...add(b, a, -1)) * .055; let p = a;
  for (let i = 1; i <= n; i++) { const k = i / n, w = Math.sin(k * 3.1) + .25, q = add(add(a, add(b, a, -1), k), [hash(i, id) - .5, (hash(i, id, 2) - .5) * .5, hash(i, id, 1) - .5], i < n ? size * 2 * w : 0); out.push([p, q, 1]); if (arms > 0 && i > 3 && hash(i, id, 3) < .45) out.push(...channel(add(q, [(hash(i, id, 4) - .5) * size * 9, -size * (3 + 4 * hash(i, id, 6)), (hash(i, id, 5) - .5) * size * 9]), q, id + i, arms - 3).map(([c, d, v]) => [c, d, v * .45])); p = q; }
  return out;
}
if (typeof module !== 'undefined') module.exports = { spring, knees, joint, WAVES, swell, under, buoy, tumble, dangle, Fire, COLS, ROWS, PLOT, pulse, tallest, channel };
