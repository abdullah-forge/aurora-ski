// Rules only: no drawing, no clock, no Math.random. One seed and the same input always give the same run.
// Axes: x = down the mountain, y = up, z = to the right of the skier. The skier is about 26 units tall; 10 units = 1 metre on the score.
const STEP = 1 / 120;

const RULES = {                    // tuned with tools/sim.js
  pull: 520, fall: 1150,           // push down the slope; gravity in the air: strong, so a jump is quick and heavy
  drag: .0021, tuck: .00118, brake: .009, airDrag: .0007, minSpeed: 70,   // air drag standing, tucked, braking, flying
  side: .74, sideMin: 125, sideMax: 300, grip: 10, airGrip: 4, bite: 1.7, led: 240,  // sideways speed as a part of forward speed, its limits, how fast it answers, how much faster when you turn round, let go or follow a finger, and the least sideways speed behind a finger
  jump: 300, early: .13, late: .11, float: .5, floatTime: .3,             // jump speed; a press may come this early or late; holding the button makes the jump higher
  hang: 70, light: .62, sink: 900, // while you hold the button: near the top, where you rise or fall slower than `hang`, gravity is only this part of itself and you steer as on the snow; the fastest fall
  lip: 110,                        // extra lift when leaving a ramp
  boost: 340, burn: .38, spark: .05, flight: .16, least: .27, fuel: .5,    // booster push; fuel used per second; refill per crystal and per second of flight; least fuel to start (one full tap); fuel at the start
  tap: .7, after: .4, shield: .8, ram: .04, calm: 400,   // one tap boosts at least this long; after it the skier still breaks through things for `after` seconds, or `shield` seconds while faster than `calm`; fuel each one costs
  keep: .3,                        // the tuck lasts this long after its key is let go, so a hand can move to the jump key
  carve: .00035, scrub: .0008, slide: .25,   // speed lost to the edges in a hard turn, and while the skis slide sideways; at full speed the edges hold this much less, so the skis drift before they bite
  tumble: 1, safe: 1.5,            // seconds on the ground after a crash, and how long nothing can hit you after that
  graze: .8, clip: .52, reel: .55, // how far from its middle something is only brushed, or makes you stumble; inside that it is a crash. How long a stumble lasts
  near: .03,                       // fuel for passing a tree or a rock by less than a metre
  rise: 200,                       // speed when getting up again
  gapStart: 900, gapMax: 1000, gapSnow: 600,   // the danger's distance at the start, the most it can fall behind, and the same in the first winter, where it is slowest
  snow: 140, snowUp: 1.2, late0: 90, pace: 1.15, close: 350,   // avalanche speed at the start, its growth per second, and for how many seconds it grows half as fast again; in the first winter it runs this much faster than your own usual speed until it is this close, so you see it coming, and only then goes at its own speed
  wide: 100, narrow: 74,           // half width of the run, early and late
  rest: 5,                         // seconds a new season's danger needs before it starts to catch up
  splash: .68, heat: 1750, gust: 95,   // speed left after running into a stream; how hard hot air lifts; sideways speed of the autumn wind
};

function rng(a) {                  // mulberry32
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dayNumber = (d = new Date()) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const limit = (v, a, b) => v < a ? a : v > b ? b : v;

// A curve made of points where the slope is known; between them the slope changes evenly.
class Curve {
  constructor(x, slope) { this.x = [x, 0]; this.m = [slope, slope]; this.y = [slope * x, 0]; }
  add(w, m) { const i = this.x.length - 1; this.y.push(this.y[i] + (this.m[i] + m) / 2 * w); this.x.push(this.x[i] + w); this.m.push(m); }
  get end() { return this.x[this.x.length - 1]; }
  seg(x) { let a = 0, b = this.x.length - 2; while (a < b) { const m = (a + b + 1) >> 1; this.x[m] <= x ? a = m : b = m - 1; } return a; }
  at(x) { const i = this.seg(x), s = x - this.x[i], w = this.x[i + 1] - this.x[i]; return this.y[i] + s * (this.m[i] + (this.m[i + 1] - this.m[i]) * s / w / 2); }
  slope(x) { const i = this.seg(x), w = this.x[i + 1] - this.x[i]; return this.m[i] + (this.m[i + 1] - this.m[i]) * limit((x - this.x[i]) / w, 0, 1); }
}

// Things on the run. h = how high you must be to pass over it; r = half its size sideways.
// Groups of things beside the free line: [kind, how far down, how far to one side]. Used mirrored too. Later ones come further down the mountain.
const GROUPS = [
  [['tree', 0, 40]], [['rock', 0, 38], ['tree', 40, -52]], [['fence', -14, 40], ['fence', 14, 28], ['fence', 14, 52]], [['tree', 0, 38], ['tree', 0, -38]],
  [['rock', -30, 34], ['rock', 20, -36], ['tree', 50, 58]], [['tree', -80, 34], ['tree', 0, -34], ['tree', 80, 34]], [['log', 0, 62], ['rock', 0, -36]],
  [['tree', 0, 34], ['tree', 0, 68], ['rock', 0, -34], ['tree', 0, -66]], [['rock', -60, -32], ['tree', -20, 32], ['tree', 20, 62], ['rock', 60, -34], ['fence', 60, 34]],
  [['log', -40, 58], ['log', 40, -58]], [['tree', 0, 32], ['tree', 0, 60], ['tree', 0, 88], ['tree', 0, -32], ['tree', 0, -60], ['tree', 0, -88]],
];
// The way down is cut into legs. Every leg is a place in a season: winter for the first two, then spring, summer, autumn, winter and so on, for ever.
const STARTS = [0, 3500, 12000, 28000, 46000, 65000]; while (STARTS.length < 99) STARTS.push(86000 + (STARTS.length - 6) * 20000);
const season = i => i < 2 ? 0 : (i - 1) % 4;      // 0 winter, 1 spring, 2 summer, 3 autumn
// What is common in each place: ramps below the first number, logs below the second, no crystals below the third, crystals in a row
const TWIST = [[.2, .34, .5, 5], [.1, .14, .8, 5], [.12, .5, .5, 5], [.55, .6, .5, 5], [.1, .1, 0, 5], [.2, .3, 0, 9], [.2, .34, .5, 5]];
// w = half its length along the way; jump = made to be jumped over. Stream: spring. Fire: summer. Bolt: autumn, a ring where lightning strikes
const KIND = { tree: { r: 5, h: 70 }, rock: { r: 11, h: 13 }, log: { r: 30, h: 10, jump: 1 }, fence: { r: 7, h: 20 }, stream: { r: 130, h: 5, w: 15, jump: 1 }, fire: { r: 16, h: 15, w: 12, jump: 1 }, bolt: { r: 15, h: 999, w: 12 } };

class Run {
  constructor(seed, rules = RULES, from = 0) {                 // from: the leg where the run begins
    this.seed = seed; this.R = rules; this.rand = rng(seed); this.pick = rng(seed ^ 0x5bd1e995); this.luck = rng(seed ^ 0x2545f491);
    this.hill = new Curve(-4000, -.26); this.bend = new Curve(-4000, 0); this.path = [[0, 0]]; this.count = 0; this.room = 0; this.last = -1; this.fresh = [];   // height, middle of the run, and a line that is always free
    this.items = []; this.sparks = []; this.ramps = []; this.way = [0, 1]; const mix = [2, 3, 4, 5], r = rng(seed ^ 99); while (mix[0]) this.way.push(mix.splice(r() * mix.length | 0, 1)[0]); this.way.push(6); while (this.way.length < STARTS.length) { const p = this.way[this.way.length - 1]; this.way.push(2 + (p - 1 + r() * 3) % 4 | 0); } this.side = this.way.map(() => r() < .5 ? -1 : 1);   // the order of the places, and on which side somebody waits in each
    this.from = from; for (this.x = 0; this.x < STARTS[from]; this.x += 500) this.grow(); this.x = this.x0 = STARTS[from]; this.at = from; this.rest = 0;
    this.vx = 150; this.vz = 0; this.vy = 0; this.air = false; this.flight = 0; this.since = 0; this.onRamp = false;
    this.steer = 0; this.led = false; this.up = false; this.down = false; this.jumpKey = false; this.boostKey = false; this.wantJump = 0; this.rise = 0;   // what the player is pressing
    this.fuel = rules.fuel; this.boosting = false; this.held = 0; this.ram = 0; this.tucked = 0; this.out = 0; this.safe = 0; this.reel = 0; this.skid = 0; this.thud = 0; this.woe = null;   // reel: how long you still stagger; skid: how much the skis slide, 0 to 1; thud: how hard the last landing was; woe: the last thing that went wrong, [what, when]
    this.snow = this.x - rules.gapStart; this.n = 0; this.dead = false; this.combo = 0; this.lit = 0; this.gold = 0; this.crashes = 0; this.flights = 0;
    this.landed = 0; this.got = 0; this.rich = false; this.hit = null; this.how = ''; this.jumped = false; this.shave = 0;   // what happened in this step
    this.sky = []; this.grow(); this.z = this.bend.at(this.x) + this.line(this.x); this.y = this.ground(this.x, this.z);
  }
  get time() { return this.n * STEP; }
  get score() { return Math.floor((this.x - this.x0) / 10); }
  half(x) { return this.R.wide + (this.R.narrow - this.R.wide) * limit(x / 30000, 0, 1); }
  spot(i) { return (STARTS[i] + STARTS[i + 1]) / 2; }      // halfway through place i somebody waits
  leg(x) { let i = 0; while (x >= STARTS[i + 1]) i++; return i; }
  wind(x) { const i = this.leg(x); return season(i) === 3 ? this.R.gust * Math.sin(x * .0019 + this.seed % 7) * limit(Math.min(x - STARTS[i], STARTS[i + 1] - x) / 1500, 0, 1) : 0; }
  line(x) { const p = this.path; let i = p.length - 2; while (i > 0 && p[i][0] > x) i--; const a = p[i], b = p[i + 1], k = limit((x - a[0]) / (b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * k * k * (3 - 2 * k); }
  grow() {
    const r = this.rand;
    while (this.hill.end < this.x + 3800) {                  // an easy stretch, an edge, a steep stretch, a dip
      const hard = limit(this.hill.end / 26000, 0, 1), easy = -.15 - r() * .08, steep = -.36 - r() * .1 - hard * .08;
      this.hill.add(220 + r() * 120, easy); this.hill.add(60 + r() * 120, easy); this.hill.add(170 + r() * 120, steep); this.hill.add(80 + r() * 200, steep);   // long changes, so the next slope does not hide behind an edge
      while (this.bend.end < this.hill.end) this.bend.add(300 + r() * 260, this.bend.end < 500 ? 0 : limit((r() - .5) * .74 - this.bend.y[this.bend.y.length - 1] * .0004, -.38, .38));
    }
    while (this.path[this.path.length - 1][0] < this.x + 2900) this.feature(this.pick);
  }
  feature(r) {                                               // one group of obstacles or presents, with a free line past it
    const [px, pu] = this.path[this.path.length - 1], hard = limit(px / 26000, 0, 1), gap = 340 - hard * 35 + r() * 90 + this.room, x = px + gap, W = this.half(x), i = this.count++, leg = this.leg(x), year = season(leg), place = this.way[leg], [jump, log, dry, many] = TWIST[place], done = (x - STARTS[leg]) / (STARTS[leg + 1] - STARTS[leg]); this.room = 0;
    const u = i < 5 ? (i % 2 ? 34 : -34) * (i ? 1 : 0) : limit(pu + (r() - .5) * gap * (.42 + hard * .26), -W + 26, W - 26), t = r(); this.path.push([x, u]);
    for (const o of this.fresh) { const c = o.u - this.line(o.x), out = o.r + 17 - Math.abs(c); if (out > 0) { o.u += c < 0 ? -out : out; o.z += c < 0 ? -out : out; } }   // now the line past the last group is known: keep it free
    if (this.luck() < .45 && i > 12 && this.fresh.length > 1) for (const d of [56, -56, 78, -78]) if (Math.abs(pu + d) < this.half(px) - 12 && this.fresh.every(o => Math.abs(o.x - px) > 40 || Math.abs(o.z - this.bend.at(px) - pu - d) > o.r + 16)) { this.sparks.push({ x: px, z: this.bend.at(px) + pu + d, y: this.ground(px, 1e6) + 13, id: .5, on: true, gold: true }); this.sparks.sort((a, b) => a.x - b.x); break; }   // a golden crystal behind the trees: it fills the booster, but you must leave the safe line for it
    this.fresh = [];
    const spark = (x, u, lift) => this.sparks.push({ x, z: this.bend.at(x) + u, y: this.ground(x, 1e6) + lift, id: r(), on: true }), row = (n, x0) => { for (let i = 0; i < n; i++) { const X = x0 + i * 36; spark(X, this.line(X), 11); } };
    const put = (k, x, u, more) => { const o = { k, x, u, z: this.bend.at(x) + u, y: this.ground(x, 1e6), ...KIND[k], id: r(), ...more }; this.items.push(o); if (!o.jump) this.fresh.push(o); };
    if (i < 5 || leg > 1 && x - STARTS[leg] < 800) return row(5, x - 100);   // the first seconds, and the first ones of every season: only crystals
    if (year && r() < .2 + .25 * done) {                     // the season's own danger, more often towards its end
      const e = r() < .5 ? -1 : 1; if (year < 3) { put(year < 2 ? 'stream' : 'fire', x, u); for (let i = -1; i < 2; i++) spark(x + i * 34 + (year > 1 ? 40 : 0), u, year > 1 ? 58 - i * i * 8 : i ? 34 : 40); return this.sparks.sort((a, b) => a.x - b.x); }   // the line goes over it; crystals show the jump
      put('bolt', x, u + e * 36); if (r() < .3 + .4 * done) put('bolt', x + 30, u - e * 38); return row(many, x - 36 * (many >> 1));
    }
    if (i === 6 || (t < jump && i > 8)) {                      // a ramp, with crystals in the air behind it and room to land
      const p = { x: x - 40, z: this.bend.at(x) + u, u, w: i === 6 ? 46 : 30, l: 72, h: 21 }; this.ramps.push(p); this.room = 170; for (let i = 0; i < 5; i++) { const s = (36 + i * 34) / 330; spark(p.x + p.l + s * 330, u, 12 + 290 * s - this.R.fall / 2 * s * s); }
    } else if (t < log && i > 11) {                          // a fallen tree across the free line: jump
      put('log', x, u, { r: 30 + hard * 14 }); for (let i = -1; i < 2; i++) spark(x + i * 34, u, i ? 34 : 40);
    } else {
      const side = r() < .5 ? -1 : 1, n = Math.min(GROUPS.length, 3 + px / 1700 | 0); let j = i < 9 ? 0 : r() * n | 0; if (j === this.last && i > 9) j = (j + 1) % n; const g = i % 8 === 0 ? [] : GROUPS[this.last = place === 1 ? 2 : j];   // never the same twice; every eighth is a rest
      for (const [k, dx, du] of g) if (Math.abs(u + du * side) < W - 4) { put(k, x + dx, u + du * side); if (place === 1) spark(x + dx, u + du * side, 32); } if (t > dry || i < 9 || !g.length) row(many, x - 36 * (many >> 1));
    } this.sparks.sort((a, b) => a.x - b.x);
  }
  ramp(x, z) { for (let i = this.ramps.length - 1; i >= 0; i--) { const p = this.ramps[i]; if (x >= p.x && x <= p.x + p.l && z > p.z - p.w && z < p.z + p.w) return p; } return null; }
  ground(x, z) { const p = this.ramp(x, z), h = this.hill.at(x); if (!p) return h; const s = (x - p.x) / p.l; return h + p.h * s * s; }
  slope(x, z) { const p = this.ramp(x, z), m = this.hill.slope(x); return p ? m + 2 * p.h * (x - p.x) / p.l / p.l : m; }
  press(key, on) {                                           // key: 'jump' or 'boost'
    if (key === 'jump') { if (on && !this.jumpKey) this.wantJump = this.R.early; this.jumpKey = on; } else this.boostKey = on;
  }
  step() {
    if (this.dead) return;
    const R = this.R, d = STEP; this.n++; this.landed = 0; this.got = 0; this.rich = false; this.hit = null; this.jumped = false; this.shave = 0;
    const lies = this.out > 0, steer = lies ? 0 : limit(this.steer, -1, 1) * (this.reel > 0 ? .4 : 1), brake = this.down && !lies;
    this.out = Math.max(0, this.out - d); if (lies && !this.out) this.vx = Math.max(this.vx, R.rise); this.safe = Math.max(0, this.safe - d); this.reel = Math.max(0, this.reel - d); this.wantJump = Math.max(0, this.wantJump - d);
    if (this.up) this.tucked = R.keep; else this.tucked = Math.max(0, this.tucked - d); const tuck = this.tucked > 0 && !this.down && !lies && !this.reel;
    this.boosting = !lies && (this.boosting ? this.fuel > 0 && (this.boostKey || this.held < R.tap) : this.boostKey && this.fuel > R.least);
    if (this.boosting) { this.held += d; this.ram = R.shield; this.fuel = Math.max(0, this.fuel - R.burn * d); } else { this.held = 0; this.ram = this.vx < R.calm ? Math.min(this.ram, R.after) : this.ram; this.ram = Math.max(0, this.ram - d); }

    // forward
    const m = this.slope(this.x, this.z), over = Math.max(0, Math.abs(this.z - this.bend.at(this.x)) - this.half(this.x));
    let c = this.air ? R.airDrag : brake ? R.brake : lies ? .006 : tuck || this.boosting ? R.tuck : R.drag; if (!this.air) c += steer * steer * R.carve + this.skid * R.scrub + over * .0003;
    this.vx += ((this.air ? 0 : -R.pull * m / Math.sqrt(1 + m * m)) + (this.boosting ? R.boost : 0) - c * this.vx * this.vx) * d; if (this.vx < R.minSpeed) this.vx = R.minSpeed;

    // sideways: a quarter of every bend is followed by itself, the rest is up to the player
    const want = steer * limit(this.vx * R.side, this.led ? R.led : R.sideMin, R.sideMax) * (this.up && !this.down ? .72 : 1) + this.bend.slope(this.x) * this.vx * .25 + this.wind(this.x);
    const hang = this.air && this.jumpKey && !lies && Math.abs(this.vy - m * this.vx) < R.hang;
    const slip = Math.abs(want - this.vz), fast = limit((this.vx - 260) / 340, 0, 1); this.skid += ((this.air || lies ? 0 : limit(slip / 240 + (brake ? .35 + Math.abs(steer) * .5 : 0), 0, 1) * (.35 + .65 * fast)) - this.skid) * Math.min(1, 9 * d);
    this.vz += (want - this.vz) * Math.min(1, (this.air && !hang ? R.airGrip : R.grip * (steer && !this.led ? 1 - R.slide * fast * Math.abs(steer) : R.bite)) * (steer * this.vz < 0 ? R.bite : 1) * d);
    this.z += this.vz * d; this.x += this.vx * d;
    const mid = this.bend.at(this.x), W = this.half(this.x), u = this.z - mid, s = u < 0 ? -1 : 1;
    if (u * s > W) { this.vz -= s * (u * s - W) * 95 * d; if (u * s > W + 15) { this.z = mid + s * (W + 15); this.vz = this.bend.slope(this.x) * this.vx; } }   // deep snow at the edge pushes back
    const q = this.ramp(this.x, this.z); if (q && this.ground(this.x, this.z) - this.y > 6) { this.z = q.z + (this.z < q.z ? -q.w : q.w); this.vz = 0; }   // the high side of a ramp is a wall

    // up and down
    const slope = this.slope(this.x, this.z);
    if (this.wantJump > 0 && !lies && !this.rise && (!this.air || this.since < R.late)) { this.vy = Math.max(this.vy, slope * this.vx) + R.jump; this.wantJump = 0; this.rise = d; this.jumped = true; this.y += .5; }
    if (this.rise) { this.rise += d; if (!this.jumpKey || this.rise > R.floatTime) this.rise = 9; }
    this.vy = Math.max(this.vy - R.fall * (this.rise && this.rise < 9 ? R.float : hang ? R.light : 1) * d, -R.sink); this.y += this.vy * d;
    const g = this.ground(this.x, this.z), was = this.onRamp; this.onRamp = this.y <= g + 2 && !!this.ramp(this.x, this.z);
    if (this.y <= g && this.vy <= slope * this.vx + 1) {
      if (this.flight > .28) { this.landed = this.flight; this.thud = slope * this.vx - this.vy; this.fuel = Math.min(1, this.fuel + R.flight * this.flight); if (this.flight > .45 && !lies) { this.combo++; this.flights++; } }
      this.y = g; this.vy = slope * this.vx; this.air = false; this.flight = 0; this.since = 0; this.rise = 0;
    } else {
      if (was && !this.onRamp && !this.air) this.vy += R.lip; if (this.y < g) this.y = g;
      this.air = true; this.since += d; if (this.y > g + 2) this.flight += d;
    }

    // crystals and crashes; hot air over a fire carries whoever jumps it
    for (const s of this.sparks) { if (s.x > this.x + 40) break; if (s.on && Math.abs(s.x - this.x) < 15 && Math.abs(s.z - this.z) < 19 && s.y - this.y > -12 && s.y - this.y < 38) { s.on = false; this.got++; this.lit++; this.fuel = Math.min(1, this.fuel + R.spark); if (s.gold) { this.rich = true; this.gold++; this.fuel = 1; } } }
    for (const o of this.items) {
      if (o.x > this.x + 60) break; if (o.k === 'fire' && this.air && Math.abs(o.x + 14 - this.x) < 36 && Math.abs(o.z - this.z) < o.r + 12 && this.y - o.y < 80) this.vy += R.heat * d;
      if (o.done || Math.abs(o.x - this.x) > (o.w || 7) || Math.abs(o.z - this.z) > o.r + 5 || this.y - o.y > o.h) continue;
      const push = this.z < o.z ? -1 : 1, off = Math.abs(o.z - this.z) / (o.r + 5); if (o.k !== 'fence' && this.ram <= 0 && this.safe > 0) continue; o.done = true; this.hit = o;
      if (o.k === 'stream') { this.how = 'splash'; if (this.ram <= 0) { this.vx *= R.splash; this.woe = ['stream', this.n]; } }   // the booster skims over the water
      else if (o.k === 'fence' || this.ram > 0) { this.how = 'break'; o.gone = true; this.vx *= this.ram > 0 ? .97 : .75; if (this.ram > 0) this.fuel = Math.max(0, this.fuel - R.ram); }   // a snow fence always breaks; with the booster everything does
      else if (!o.jump && off > R.graze) { this.how = 'brush'; this.vx *= .86; this.vz = push * 150; o.done = false; this.safe = .4; }   // only touched it
      else if (o.jump ? o.k === 'log' && this.y - o.y > o.h * .5 : off > R.clip) { this.how = 'clip'; this.reel = R.reel; this.safe = .9; this.vx *= .58; this.vz = push * 120; this.combo = 0; this.boosting = false; this.woe = [o.k, this.n]; }   // a shoulder or a ski caught it: you stagger, but stay up
      else { this.how = 'fall'; this.woe = [o.k, this.n]; this.reel = 0; this.crashes++; this.out = R.tumble; this.safe = R.tumble + R.safe; this.vx *= .3; this.vz = push * 90; this.vy = Math.max(this.vy, 0) + 150; this.y += 1; this.air = true; this.combo = 0; this.fuel = Math.max(this.fuel, .3); }
    }
    for (const o of this.items) { if (o.x > this.x) break; if (!o.passed && this.x - o.x < 30) { o.passed = 1; const by = Math.abs(o.z - this.z) - o.r - 5; if ((o.k === 'tree' || o.k === 'rock') && !o.done && by > 0 && by < 9 && !lies && this.safe <= 0) { this.shave = 1; this.fuel = Math.min(1, this.fuel + R.near); } } }
    const drop = (a, x) => { while (a.length && a[0].x < x) a.shift(); }; drop(this.items, this.x - 400); drop(this.sparks, this.x - 60); drop(this.ramps, this.x - 500); while (this.path.length > 2 && this.path[1][0] < this.x - 200) this.path.shift();

    const alt = this.y - g; if (this.n % 3 === 0 && alt > 12) this.sky.push({ n: this.n, x: this.x, y: this.y, z: this.z, alt, c: Math.min(4, this.combo) });   // flights paint the sky
    const i = this.leg(this.x), gap = this.x - this.vx * d - this.snow; this.rest -= d; if (i > this.at) { this.at = i; if (i > 1) { this.rest = R.rest; this.fuel = 1; } }   // a new season: the old danger falls behind, the booster is full
    const T = this.time + this.x0 / 380, v = Math.max(R.snow + R.snowUp * (T + Math.min(T, R.late0) / 2), (i < 2 && gap > R.close) * R.pace * this.x / this.time); this.snow = Math.max(this.snow + (lies ? Math.min(230, v) : v) * d, this.x - (i < 2 ? R.gapSnow : R.gapMax)); if (this.rest > 0) this.snow = this.x - gap - (R.gapMax - gap) * 3 * d; if (this.snow >= this.x) this.dead = true;
    this.grow();
  }
  // Demo player: follows the free line, jumps over what it must and uses the booster.
  bot() {
    const see = this.x + this.vx * .34; this.steer = limit((this.bend.at(see) + this.line(see) - this.z - this.vz * .16) / 22, -1, 1);
    this.up = Math.abs(this.steer) < .5; this.down = false; let jump = this.jumpKey && this.rise > 0 && this.rise < .25;
    for (const i of this.items) { const t = (i.x - this.x) / this.vx; if (t > .3) break; if (t > .02 && t < .2 && i.jump && Math.abs(i.z - this.z) < i.r + 8 && !this.air) jump = true; }
    this.press('jump', jump); this.press('boost', this.boosting ? this.fuel > .03 : this.fuel > .55 && Math.abs(this.steer) < .6);
  }
}
// A run as nothing but its input: every change of what is pressed, and for how many steps it stays. The rules make the whole run again from it (Tape.play).
class Tape {
  constructor(run) { this.run = run; this.bytes = []; this.now = -1; this.k = 0; }
  mark() {                                                   // after the input is set and before run.step(). Steering is kept in hundredths, and the run gets the same rounded value, or it could not be made again
    const r = this.run, s = Math.round(r.steer * 100); r.steer = s / 100; const edge = r.wantJump === r.R.early, now = (r.up | r.down << 1 | r.jumpKey << 2 | r.boostKey << 3 | r.led << 4 | edge << 5) << 8 | s + 128;   // edge: jump was pressed anew in this very step, and perhaps let go in it too
    if (edge || now !== this.now) { this.cut(); this.now = now; } this.k++;
  }
  cut() { let k = this.k; if (!k) return; while (k > 127) { this.bytes.push(k & 127 | 128); k >>= 7; } this.bytes.push(k, this.now >> 8, this.now & 255); this.k = 0; }
  static play(run, b, each) {                                // each(run): after the input is set, before the step
    for (let i = 0; i < b.length && !run.dead;) {
      let k = 0, at = 0; while (b[i] > 127) { k |= (b[i++] & 127) << at; at += 7; } k |= b[i++] << at; const f = b[i++], s = b[i++] - 128;
      for (; k > 0 && !run.dead; k--) { run.steer = s / 100; run.up = !!(f & 1); run.down = !!(f & 2); run.led = !!(f & 16); if (f & 32) { run.press('jump', false); run.press('jump', true); } run.press('jump', !!(f & 4)); run.press('boost', !!(f & 8)); each?.(run); run.step(); }
    } return run;
  }
}
if (typeof module !== 'undefined') module.exports = { STEP, STARTS, season, RULES, Run, Tape, Curve, rng, dayNumber };
