// Races with friends: a room with a code, the same mountain and the same start for everybody, and the last one still skiing wins.
// The build puts this file behind cloud.js, so it comes only when somebody asks for it and costs the game itself nothing. While a race is on it borrows a few functions of the game (borrow) and gives them back afterwards.
// Nobody is in charge of the skiing: every device runs its own skier and tells the others eight times a second where it is. The danger is one for all (danger.js) and follows whoever is last. The mountain is never sent, only its seed. The database only passes messages on; database.rules.json says who may write what.
// races/<code>: v the game's version, h the seat of the host, t when it was last used, p/<seat> who sits there {u, n}, go the start {r, seed, at, w}, s/<seat> where a skier is, o/<seat> caught {r, m, t}, win {r, i, b}. r counts the races of a room, so nothing has to be cleaned up between two.
Cloud.race = (() => {
  const { C, SDK, have, el, btn, fresh, dress, wood } = Cloud.kit, MAX = 6, LAG = .24, EVERY = 125, SILENT = 6000, AWAY = 5000;   // LAG: how a friend steers and jumps is shown this many seconds late, so there is nearly always a next message to glide to; how far a friend is, is carried on to now; SILENT: ms without a word before somebody counts as gone
  const SUITS = [['red', [.82, .05, .025], '#e5442f'], ['blue', [.02, .16, .8], '#3f7df0'], ['green', [.03, .42, .08], '#3fb34f'], ['orange', [1, .3, .01], '#ff9a2e'], ['violet', [.3, .05, .62], '#a66be8'], ['black', [.03, .03, .04], '#30343c']];
  let F = null, D, db, uid, skew = 0, linked = false, cutAt = 0, code = '', seat = -1, room = null, stop = null, gone, nick = '', seen = 0, box, shown = '', busy = false, game = null, result = null, hud = null, kept = null;
  const now = () => Date.now() + skew, at = p => D.ref(db, `races/${code}/${p}`), here = i => room?.p?.[i];
  const soon = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Object.assign(Error('no answer'), { name: 'TimeoutError' })), 12000))]);   // the database waits for the internet for ever; a player does not
  const oops = e => console.warn('race:', e) || e instanceof TypeError || e.name === 'TimeoutError' || /network/.test(e.code) || !navigator.onLine ? 'No internet. A race needs it all the time.' : 'Racing does not answer right now. Please try again later.';
  const tell1 = t => { if (box) box.querySelector('[role=status]').textContent = t || ''; };

  // --- the room
  const connect = () => F ||= (async () => {              // a guest account without a name or an email, one for each tab: the rules need to know who sits where
    const [a, u, d] = await Promise.all(['app', 'auth', 'database'].map(n => import(SDK + 'firebase-' + n + '.js'))), app = a.initializeApp(C, 'race');
    uid = (await u.signInAnonymously(u.initializeAuth(app, { persistence: u.browserSessionPersistence }))).user.uid; D = d; db = d.getDatabase(app);
    d.onValue(d.ref(db, '.info/serverTimeOffset'), s => { skew = s.val() || 0; }); d.onValue(d.ref(db, '.info/connected'), s => { linked = !!s.val(); cutAt = performance.now(); if (linked && code && seat >= 0) sit(); });
  })().catch(e => { F = null; throw e; });
  const mine = () => ({ u: uid, n: nick });
  function sit() { D.onDisconnect(at('p/' + seat)).remove(); D.set(at('p/' + seat), mine()).catch(() => leave('You lost your place in the room. Join again with the code.')); }   // after a lost connection the seat was given up, sometimes a minute later: take it again
  const hear = c => new Promise((ok, no) => { stop = D.onValue(D.ref(db, 'races/' + c), s => { ok(s.val()); heard(s.val()); }, e => { console.warn('race:', e); no(e); if (seat >= 0) leave('The room is closed.'); }); }), deaf = () => { stop?.(); stop = null; code = ''; room = null; };
  function enter(i) { seat = i; stay = true; seen = room?.go?.r || 0; result = null; sit(); heard(room); }
  async function make() {
    const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; await soon(connect());   // no I, O, 0 or 1: they look alike
    for (let i = 0; ; i++) { code = Array.from(crypto.getRandomValues(new Uint8Array(5)), v => L[v % 32]).join(''); try { await soon(D.set(D.ref(db, 'races/' + code), { v: have, h: 0, t: D.serverTimestamp(), p: { 0: mine() } })); } catch (e) { code = ''; if (i > 3 || e.name === 'TimeoutError') throw e; continue; }   // refused: somebody has this code
      try { await soon(hear(code)); } catch (e) { deaf(); throw e; } return enter(0); }
  }
  async function join(c) {
    await soon(connect()); try {
      const v = await soon(hear(c)); if (!v?.v) { deaf(); return 'There is no room with this code. Ask for it again: it is gone when everybody has left.'; }
      if (v.v !== have) { deaf(); return 'Your friend has another version of the game. Both close it and open it again with internet, then make a new room.'; }
      code = c; for (let i = 0; i < MAX; i++) if ((await soon(D.runTransaction(at('p/' + i), o => o && o.u !== uid ? undefined : mine()))).committed) return enter(i); deaf(); return `This room is full: ${MAX} can race together.`;
    } catch (e) { deaf(); throw e; }
  }
  function leave(say) {
    if (seat < 0) return; clearTimeout(gone); const alone = !Object.keys(room?.p || {}).some(i => here(i) && +i !== seat), was = D.ref(db, 'races/' + code), chair = at('p/' + seat); stop?.(); stop = null; code = ''; seat = -1; room = result = null; stay = false; if (game) home();
    D.onDisconnect(chair).cancel(); D.remove(chair).then(() => alone && D.remove(was)).catch(() => {}); if (say) { open(); tell1(say); } else paint();
  }
  const on1 = () => { const g = room?.go; return g && room.win?.r !== g.r && now() - g.at < 9e5 && [...g.w].some(i => here(i) && +i !== seat && performance.now() - (heardAt[i] || -1e9) < 8000); }, heardAt = {};   // a race is on without us
  function heard(v) {
    if (seat < 0) { room = v; return; } clearTimeout(gone); if (!v?.v) { gone = setTimeout(() => leave('The room is closed.'), 3000); return; }   // the database can say "nothing" for a moment while a seat is taken
    const me = v.p?.[seat]; if (me && me.u !== uid) return leave('Somebody took your place while you had no internet.'); if (!me) return sit(); const old = room; room = v; if (v.t !== old?.t) skew = Math.max(skew, v.t - Date.now());   // the server's clock: whatever it says is a little old when it arrives, so the highest answer is the best one
    for (let i = 0; i < MAX; i++) if (v.s?.[i] && v.s[i] !== old?.s?.[i]) heardAt[i] = performance.now();
    if (!here(v.h)) { const first = [...Array(MAX).keys()].find(here); if (first === seat) D.set(at('h'), seat).catch(() => {}); }   // the host left: the next one takes over
    if (game) { for (const r of game.list) { if (r.i !== seat && v.s?.[r.i] !== r.raw) take(r, v.s?.[r.i]); const o = v.o?.[r.i]; if (o?.r === game.r) { r.out = o; r.m = o.m; } } if (v.win?.r === game.r && !game.win) won(v.win.i); }
    if (v.go && v.go.r > seen) { seen = v.go.r; if (!game && v.go.w.includes(seat)) begin(v.go); } if (box?.open) paint();
  }
  const go = () => D.update(D.ref(db, 'races/' + code), { t: D.serverTimestamp(), go: { r: (room.go?.r || 0) + 1, seed: Math.random() * 1e9 | 0, at: Math.round(now() + 4600), w: [...Array(MAX).keys()].filter(here).join('') } });

  // --- the race
  const borrowed = ['pause', 'finish', 'press', 'skier', 'drift', 'render', 'screen'];
  function borrow() {
    kept = Object.fromEntries(borrowed.map(k => [k, window[k]])); window.onblur = null; document.body.classList.add('racing');
    pause = () => { if (!hud.ask.open) { drop(); hud.ask.show(); if (state === 'play') guard(); } };   // nobody can stop the others, so the race goes on behind the question
    press = () => { if (state === 'play') return false; if (state === 'watch') { const L = game.list.filter(r => !r.out && r.i !== seat); if (L[1]) watch(L[(L.indexOf(game.eye) + 1) % L.length]); } return true; };
    screen = () => { const s = state; state = 'play'; kept.screen(); state = s; if (s === 'watch') for (const id of ['pads', 'fuelbar', 'tip']) $(id).hidden = true; };   // no title and no menu while it lasts
    finish = caught; drift = dt => { tick(); if (game) kept.drift(dt); };
    skier = (list, X, Y, Z, s, dt, ox, oy) => {
      const g = game, me = g.eye || g.list.find(r => r.i === seat), w = kept.skier(list, X, Y, Z, { ...s, hue: SUITS[me.i][1], wear: g.eye ? me.now.wear : save.wear }, dt, ox, oy), own = [pose, loose]; g.o = [ox, oy];
      for (const r of g.list) if (r !== me && !r.out && r.i !== seat) {
        const p = r.now; if (p.x < s.x - 160 || p.x > s.x + 2400) continue; const dx = p.x - s.x, dz = p.z - s.z, room1 = dx < 0 ? 13 - dx * .3 : 13 - dx * .22, over = Math.abs(dz) < room1; r.way = over ? r.way || (dz < 0 ? -1 : 1) : 0; r.push += ((over ? r.way * room1 - dz : 0) - r.push) * (1 - Math.exp(-dt * 8)); const z = p.z + r.push, y = run.ground(p.x, z) + Math.max(0, p.h); [pose, loose] = [r.pose, r.loose];   // skiers go through each other; so that you can see both, a friend in the same place is drawn beside you, and one behind you does not stand between you and the camera
        kept.skier(list, p.x - ox, y - oy + .3, z, { ...p, hue: SUITS[r.i][1], y, z, slope: run.slope(p.x, z), ram: p.boosting ? 1 : 0, combo: 0, safe: 0, hit: 0, tumble: run.R.tumble, t: s.t + r.i, dt }, dt, ox, oy); [r.pose, r.loose] = [pose, loose];
        if (!p.air && Math.random() < .25 + Math.abs(p.steer) * .5) puff(.4, { x: p.x - 9, y: y + 1, z, vx: p.vx * .4, vz: p.vz * .3 });
      } [pose, loose] = own; return w;
    };
    render = s => { kept.render(s); if (game) tags(s); };
  }
  function begin(g) {
    const who = [...g.w].map(Number); game = { r: g.r, seed: g.seed, at: g.at, t0: performance.now() + g.at - now(), win: null, eye: null, sent: 0, last: performance.now(), count: 9, over: 0, called: false, wall: new Danger(RULES), list: who.map((i, k) => ({ i, n: here(i)?.n || '?', side: (k - (who.length - 1) / 2) * 19, buf: [], base: null, seen: performance.now(), raw: '', m: 0, out: null, pose: null, loose: null, way: 0, push: 0, at: 0 })) }; result = null;
    if (box.open) box.close(); $('card').close(); signs(); borrow(); const low = save.low; save.low = 0; start(g.seed, false, 0); save.low = low;   // the same rules for everybody, also after short runs
    run.step = ski; lane = null; state = 'wait'; screen(); run.z = run.bend.at(run.x) + game.list.find(r => r.i === seat).side; run.y = run.ground(run.x, run.z); prev = { x: run.x, y: run.y, z: run.z }; for (const r of game.list) r.now = { x: run.x, z: run.bend.at(run.x) + r.side, h: 0, vx: 0, vy: 0, vz: 0, steer: 0, air: false, boosting: false, tuck: false, brake: false, out: 0, fuel: .5, gap: 700 };
    cv.focus({ preventScroll: true }); wake(); guard();
  }
  const pack = () => { const r = run, f = clamp(acc / STEP, 0, 1), x = lerp(prev.x, r.x, f), z = lerp(prev.z, r.z, f); return [game.r, r.n, x * 10, z * 10, (lerp(prev.y, r.y, f) - r.ground(x, z)) * 10, r.vx, r.vz, r.vy, r.steer * 100, (r.air && r.flight > .03) | r.boosting << 1 | r.down << 2 | (r.tucked > 0) << 3, r.out * 100, r.x - r.snow, r.fuel * 100, last - game.t0, save.wear | 0].map(Math.round).join(); };
  function take(r, raw) {                                // the 14th number is the time on that device's own clock, not the steps it has skied: a device that stumbles skips steps. The last one is the outfit
    r.raw = raw; const v = String(raw || '').split(',').map(Number); if (v.length !== 15 || v[0] !== game.r || !v.every(Number.isFinite)) return; const T = performance.now() / 1000, t = v[13] / 1000, old = r.buf.at(-1); if (old && t <= old.t) return;
    r.buf.push({ t, n: v[1], x: v[2] / 10, z: v[3] / 10, h: v[4] / 10, vx: v[5], vz: v[6], vy: v[7], steer: v[8] / 100, air: !!(v[9] & 1), boosting: !!(v[9] & 2), brake: !!(v[9] & 4), tuck: !!(v[9] & 8), out: v[10] / 100, gap: v[11], fuel: v[12] / 100, wear: clamp(v[14] | 0, 0, WEAR.length - 1) });
    const late = T - t; r.base = r.base === null || late < r.base ? late : r.base + (late - r.base) * .02; r.seen = performance.now(); if (r.out?.gone) r.out = null; const w = game.wall; w.x = Math.max(w.x, v[2] / 10 - v[11]);   // base: the quickest way a message has come so far; it creeps up when the way gets longer. Should our danger have fallen behind that friend's, it takes the same place
  }
  const clock1 = () => (last - game.t0) / 1000;          // seconds since the start, the same on every device
  function glide(r) {                                    // where a friend is now. Sideways and up: between the last places heard of; when the next one is late, straight on for a moment. Down the mountain: carried on to this moment, or everybody would see the others behind and think to be first
    const b = r.buf, was = r.now, dt = (last - r.at) / 1000; r.at = last; if (!b[0] || b.at(-1).t < 0) { if (b[0]) was.wear = b.at(-1).wear; if (state === 'play') r.now = { ...was, x: run.x, z: run.bend.at(run.x) + r.side, vx: run.vx }; return; } const p = last / 1000 - r.base - LAG; while (b.length > 2 && b[1].t <= p) b.shift(); const [a, c] = b;
    if (!c || p > c.t) { const q = c || a, e = clamp(p - q.t, 0, .4); r.now = { ...q, x: q.x + q.vx * e, z: q.z + q.vz * e, out: Math.max(0, q.out - e) }; }
    else {
      const d = c.t - a.t, k = clamp((p - a.t) / d, 0, 1), k2 = k * k, k3 = k2 * k, along = (s, v) => a[s] * (2 * k3 - 3 * k2 + 1) + a[v] * d * (k3 - 2 * k2 + k) + c[s] * (3 * k2 - 2 * k3) + c[v] * d * (k3 - k2), mix = s => lerp(a[s], c[s], k);
      r.now = { ...a, x: along('x', 'vx'), z: along('z', 'vz'), h: mix('h'), vx: mix('vx'), vz: mix('vz'), vy: mix('vy'), steer: mix('steer'), gap: mix('gap'), fuel: mix('fuel'), out: a.out > 0 ? Math.max(.01, a.out - k * d) : 0 };
    }
    const q = r.now, n = b.at(-1), o = b.at(-2) || n, age = clamp(clock1() - n.t, -.2, 1), gain = o === n ? 0 : clamp((n.vx - o.vx) / (n.t - o.t), -150, 340), u = q.z - run.bend.at(q.x); q.x = n.x + n.vx * age + gain * age * age / 2; q.v = n.vx + gain * age;
    const ex = was.x + (was.v || q.v) * dt - q.x; if (Math.abs(ex) < 300) q.x = Math.max(q.x + ex * Math.exp(-dt * 7), was.x + 20 * dt); q.z = run.bend.at(q.x) + u; const ez = was.z + was.vz * dt - q.z; if (Math.abs(ez) < 200) q.z += ez * Math.exp(-dt * 12);   // a guess that was wrong is put right within a moment, not at once, and never backwards
    if (!r.out) r.m = Math.max(0, Math.floor(q.x / 10));
  }
  const word = () => { game.sent = performance.now(); D.set(at('s/' + seat), pack()).catch(() => {}); };
  function hunt() {                                      // the danger for all goes on by one step, after whoever is last
    const w = game.wall; let x = 1e9, lies = false; for (const r of game.list) if (!r.out) { const p = r.i === seat ? run : r.now; if (p.x < x) { x = p.x; lies = p.out > 0; } } if (x < 1e9) w.step(STEP, x, lies, run.leg(x)); else w.t += STEP;
  }
  function ski() {                                       // our own step in a race: the game's, but with the danger for all, and crystals that give more to whoever is behind
    const w = game.wall; run.snow = run.x - run.R.gapMax; Run.prototype.step.call(run); do hunt(); while (w.t < clock1() - .1); run.snow = w.x; if (run.x <= w.x) run.dead = true;
    if (run.got && !run.rich) run.fuel = Math.min(1, run.fuel + run.got * run.R.spark * Danger.more(Math.max(...game.list.filter(r => !r.out && r.i !== seat).map(r => r.now.x)) - run.x));
  }
  function tick() {                                      // once per frame
    const g = game, T = performance.now(), left = (g.at - now()) / 1000, me = g.list.find(r => r.i === seat);
    if (state === 'wait') { const k = Math.ceil(left); if (linked && T - g.sent > 500) word();   // so that the others see what you wear, also one whose phone was not ready for the first word
      if (left <= 0) { state = 'play'; back0 = -9; acc = 0; g.t0 = T + left * 1000; big('Go', 900); bell(7); } else if (k < 4 && k !== g.count) { g.count = k; big(k, 950); tone(330, .16, .14, 'triangle'); } }
    if (state === 'play') {
      me.m = run.score; if (T - g.last > AWAY || !linked && T - cutAt > SILENT) { g.away = true; caught(); }   // a race cannot be paused: who looks away for five seconds, or has no internet for six, is out
      else if (linked && T - g.sent > EVERY) word();
    } g.last = T;
    for (const r of g.list) if (r !== me) { glide(r); if (!r.out && left < -SILENT / 1000 && T - r.seen > SILENT) r.out = { m: r.m, t: now(), gone: true }; }
    if (state === 'watch') { while (g.wall.t < clock1()) hunt(); if (!g.eye || g.eye.out && !g.win) { const L = g.list.filter(r => !r.out && r !== me).sort((a, b) => b.m - a.m); if (L[0]) watch(L[0]); } if (g.eye) look(); }
    const up = g.list.filter(r => !r.out); if (g.win || left > 0 || up.length > 1) g.over = 0; else {   // one is left, or nobody: the first of us who is still here says so, the others only when that one stays silent
      g.over ||= T; const first = g.list.find(r => here(r.i) && !r.out?.gone); if (!g.called && T - g.over > (first === me ? 500 : 3000 + seat * 300)) { g.called = true; const w = up[0] || order()[0]; D.set(at('win'), { r: g.r, i: w.i, b: seat }).catch(() => { g.called = false; }); }
    }
    if (T - (g.wrote || 0) > 200) { g.wrote = T; lines(); }
  }
  const order = () => [...game.list].sort((a, b) => (b === game.win) - (a === game.win) || !b.out - !a.out || (b.out?.t || 0) - (a.out?.t || 0) || b.m - a.m);   // who stayed longest comes first
  function caught() {                                    // out: the metres still count for your own best, and you watch the others
    const g = game, me = g.list.find(r => r.i === seat); unguard(); state = 'watch'; tally(1); drop(); for (const id of ['pads', 'fuelbar', 'tip']) $(id).hidden = true; tone(98, .6, .2, 'triangle', 40); buzz(60); if (me.out || g.win) return;
    me.m = run.score; me.out = { m: me.m, t: now() }; D.set(at('o/' + seat), { r: g.r, m: me.m, t: D.serverTimestamp() }).catch(() => {}); big(g.away ? 'You were away too long' : 'Caught', 1600);
  }
  function watch(r) {                                    // the mountain is made again from its seed, because everything behind you was already cleared away
    const q = new Run(game.seed), p = r.now; while (q.x + 500 < p.x) { q.x += 500; q.grow(); clear(q); } Object.assign(q, { hi: run.hi, news: [], goal: 0 }); game.eye = r; run = q; spray = []; chunks = []; strikes = []; newMountain(q); look();
  }
  const clear = q => { for (const [k, far] of [['items', 400], ['sparks', 60], ['ramps', 500]]) while (q[k].length && q[k][0].x < q.x - far) q[k].shift(); };
  function look() {
    const p = game.eye.now, q = run; q.x = p.x; q.grow(); clear(q); Object.assign(q, { z: p.z, y: q.ground(p.x, p.z) + Math.max(0, p.h), vx: p.vx, vy: p.vy, vz: p.vz, air: p.air, flight: p.air ? 1 : 0, steer: p.steer, boosting: p.boosting, ram: p.boosting ? 1 : 0, down: p.brake, tucked: p.tuck ? 1 : 0, out: p.out, fuel: p.fuel, snow: game.wall.x, n: p.n || 0, at: q.leg(p.x) });
    prev = { x: q.x, y: q.y, z: q.z }; mark(q.x, q.z, !q.air, q.boosting ? 1 : 0);
  }
  function won(i) { const g = game, w = g.win = g.list.find(r => r.i === i) || g.list[0]; big(w.i === seat ? 'You win' : w.n + ' wins', 3200); for (const k of [0, 2, 4, 7, 9]) setTimeout(bell, k * 90, k); setTimeout(() => { if (game === g) home(); }, 3200); }
  function home() {                                      // back to the room, with the result on the board
    if (state === 'play') tally(1); if (game.win) { result = order().map(r => ({ i: r.i, n: r.n, m: r.i === seat && !r.out ? run.score : r.m, gone: r.out?.gone })); } game = null; for (const k of borrowed) window[k] = kept[k]; window.onblur = kept.pause; hud.remove(); hud = null; document.body.classList.remove('racing'); unguard(); drop();
    start(4, undefined, save.sea); state = 'title'; screen(); wake(); if (save.on) cloud('sync'); if (code) open();
  }

  // --- what you see in a race: names over the skiers, who is where, and big words in the middle
  const CSS = `.crew{position:fixed;inset:0;z-index:2;pointer-events:none;font-weight:600;text-shadow:0 1px 4px #050d24,0 0 2px #050d24}
.crew ul{list-style:none;margin:0;padding:0;position:absolute;right:max(14px,env(safe-area-inset-right));top:calc(max(12px,env(safe-area-inset-top)) + 54px);width:min(170px,100vw - 206px);font-size:14px;line-height:22px}
.crew li{display:flex;gap:7px;align-items:center}.crew li span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;unicode-bidi:plaintext}.crew li b{font-variant-numeric:tabular-nums}.crew li.next b{color:#ffa593}.crew li.next b::before{content:'last '}.crew li.out{opacity:.6}.crew li.out span{text-decoration:line-through}
.crew i,.club li i.suit{flex:none;width:12px;height:12px;border-radius:2px;border:1px solid #fff9}.club li i.suit{width:20px;height:20px;margin:0 6px;border-color:#0006}
.crew .big{position:absolute;left:12px;right:12px;top:30%;text-align:center;font-weight:800;font-size:clamp(40px,13vmin,120px);line-height:1.05;letter-spacing:-.02em;unicode-bidi:plaintext}.crew .big.n{font-size:clamp(110px,34vmin,300px)}
.crew .low{position:absolute;left:12px;right:12px;bottom:max(24px,env(safe-area-inset-bottom) + 12px);text-align:center;font-size:18px}
.crew .low.up{bottom:auto;top:max(20vh,150px)}
.crew .tag{position:absolute;left:0;top:0;font-size:14px;white-space:nowrap;will-change:transform;max-width:130px;overflow:hidden;text-overflow:ellipsis;border-bottom:3px solid}
.crew dialog{pointer-events:auto;top:34%;margin:0 auto;padding:16px 18px;border:1px solid var(--rim);border-radius:12px;background:#0c1c42;color:#fff;text-align:center}.crew dialog p{margin:0 0 12px}
@media(max-height:420px){.crew ul{right:auto;left:max(14px,env(safe-area-inset-left));top:136px;width:min(170px,21vw);font-size:13px;line-height:18px}}
#crew ol{margin-top:9px}@media(min-width:600px){#crew ol{grid-row:2/4}}
.racing #tip{top:max(36vh,206px)}.racing:has(.big:not(:empty)) #tip{visibility:hidden}
.club .code{display:block;font-size:46px;font-weight:800;line-height:1.1;letter-spacing:.1em;margin:0 0 10px;-webkit-user-select:text;user-select:text}.club .who input.up{text-transform:uppercase;letter-spacing:.1em;font-weight:700}
@media(prefers-reduced-motion:no-preference){.crew .big:not(:empty){animation:pop .5s var(--spring)}}`;
  let styled = false; const style = () => { if (!styled) document.head.append(el('style', { textContent: CSS })); styled = true; };
  function signs() {
    style(); hud = el('div', { className: 'crew' }, el('ul'), el('div', { className: 'big' }), el('div', { className: 'low' })); hud.children[1].setAttribute('role', 'status'); hud.ask = el('dialog', {}, el('p', { textContent: 'Leave the race? It goes on without you.' }), btn('Keep going', () => { hud.ask.close(); cv.focus(); }), ' ', btn('Leave', () => leave()));
    hud.append(hud.ask); for (const r of game.list) { r.row = el('li', {}, el('i', { style: 'background:' + SUITS[r.i][2] }), el('span', { textContent: r.i === seat ? 'You' : r.n }), el('b')); r.tag = el('div', { className: 'tag', textContent: r.n, hidden: true, style: 'border-color:' + SUITS[r.i][2] }); hud.append(r.tag); } document.body.append(hud);
  }
  let quiet = 0; function big(t, ms) { const e = hud.children[1], n = e.cloneNode(); n.textContent = t; n.className = 'big' + (typeof t === 'number' || t === 'Go' ? ' n' : ''); e.replaceWith(n); clearTimeout(quiet); quiet = setTimeout(() => { n.textContent = ''; }, ms); }
  function lines() {
    const g = game, L = [...g.list].sort((a, b) => !!a.out - !!b.out || b.m - a.m); const up = L.filter(r => !r.out); L.forEach(r => { r.row.className = r.out ? 'out' : up[1] && r === up.at(-1) && state !== 'wait' ? 'next' : ''; r.row.lastChild.textContent = m(r.m); }); if (L.some((r, i) => hud.firstChild.children[i] !== r.row)) hud.firstChild.replaceChildren(...L.map(r => r.row));
    const more = g.list.filter(r => !r.out && r.i !== seat).length > 1; hud.children[2].className = state === 'wait' ? 'low up' : 'low'; hud.children[2].textContent = state === 'watch' && g.eye ? `You are out. Watching ${g.eye.n}` + (more ? touch ? '. Tap: next one' : '. Space: next one' : '') : state === 'wait' ? 'The danger hunts whoever is last' : !linked ? 'No internet' : '';
  }
  function tags(s) {
    const V = G.VP, W = cv.clientWidth, H = cv.clientHeight, put = []; for (const r of game.list) {
      const p = r.now; r.tag.hidden = true; if (r.i === seat || r === game.eye || r.out || !game.o || p.x < s.x - 90 || p.x > s.x + 1500) continue; const x = p.x - game.o[0], z = p.z + r.push, y = run.ground(p.x, z) + p.h + 44 - game.o[1], w = V[3] * x + V[7] * y + V[11] * z + V[15]; if (w < 20) continue;
      const X = ((V[0] * x + V[4] * y + V[8] * z + V[12]) / w * .5 + .5) * W, Y0 = (.5 - (V[1] * x + V[5] * y + V[9] * z + V[13]) / w * .5) * H; if (X < 0 || X > W || Y0 < 0 || Y0 > H) continue; let Y = Y0; for (const q of put) if (Math.abs(q[0] - X) < 64 && Math.abs(q[1] - Y) < 22) Y = q[1] - 22; put.push([X, Y]); r.tag.hidden = false; r.tag.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }

  // --- the room on the wooden board
  const act = job => async e => { e?.preventDefault?.(); if (busy) return; busy = true; tell1('One moment'); lock(); let say = ''; try { say = await job() || ''; } catch (x) { say = oops(x); } busy = false; paint(); lock(); if (box.open) tell1(say); }, lock = () => { for (const b of box.querySelectorAll('.who button')) b.disabled = busy || b.dataset.no === '1'; };
  const link = () => location.origin + location.pathname + '#' + code;
  async function send() { const t = `Race me in Aurora. Room code ${code}`; if (navigator.share && touch) return navigator.share({ title: 'Aurora', text: t, url: link() }).catch(() => {}); try { await navigator.clipboard.writeText(t + ' ' + link()); tell1('Copied. Paste it to your friends.'); } catch { tell1('Tell your friends the code: ' + code); } }
  function lower() {
    if (!code) {
      const n = el('input', { value: nick, maxLength: 20, minLength: 2, required: true, autocomplete: 'nickname' }), c = el('input', { value: wish, maxLength: 5, className: 'up', autocomplete: 'off', spellcheck: false }); c.setAttribute('autocapitalize', 'characters'); n.oninput = () => { nick = n.value; }; c.oninput = () => { wish = c.value.toUpperCase(); };
      const as = f => act(async () => { const q = n.value.trim().replace(/\s+/g, ' '); if (!/^[^<>]{2,20}$/.test(q)) return 'Write your name first: 2 to 20 letters, without < or >.'; nick = q; load(); save.nick = q; store(); return f(); }), enter1 = as(async () => { const k = c.value.trim().toUpperCase(); return /^[A-Z2-9]{5}$/.test(k) ? join(k) : 'A room code has 5 letters or numbers.'; });
      return [el('form', { onsubmit: enter1 }, el('label', {}, 'Your name', n), el('label', {}, "A friend's room code", c), el('div', { className: 'btns' }, el('button', { textContent: 'Join' }), btn('Make a new room', as(make)))), el('p', { className: 'small', textContent: 'Your name is seen only by the friends in the room. No account is needed.' })];
    }
    const host = room.h === seat, many = Object.keys(room.p).filter(here).length, b = btn(result ? 'Race again' : 'Start the race', act(async () => { await soon(go()); })); if (many < 2) b.dataset.no = '1';
    return [el('b', { className: 'code', textContent: code }), el('p', { textContent: on1() ? 'They are racing now. You ski in the next one.' : many < 2 ? 'Send this code to your friends. They press Race friends and write it there.' : host ? 'Everybody here? You start the race.' : `${here(room.h)?.n || 'Your friend'} starts the race. Get ready.` }), el('div', { className: 'btns' }, host && !on1() ? b : null, btn('Send the code', send)), el('p', { className: 'small', textContent: 'A race cannot be paused. Turn off battery saver if the picture is slow.' })];
  }
  function upper() {
    const row = (i, n, small, end, cls = '') => { const l = el('li', { className: cls }, i, el('span', {}, n, small ? el('small', { textContent: small }) : null), el('b', { textContent: end })); return l; }, chip = i => el('i', { className: 'suit', title: SUITS[i][0], style: 'background:' + SUITS[i][2] });
    if (!code) return ['The danger hunts whoever is last', 'Who is behind gets more energy', 'The last one still skiing wins'].map((t, i) => row(el('i', { textContent: i + 1 }), t, '', ''));
    if (result) return result.map((r, k) => row(el('i', { textContent: k + 1 }), r.i === seat ? r.n + ' (you)' : r.n, r.gone ? 'left the race' : k ? '' : 'the last one skiing', m(r.m), k < 3 ? 'm' : ''));
    return [...Array(MAX).keys()].filter(here).map(i => row(chip(i), i === seat ? here(i).n + ' (you)' : here(i).n, i === room.h ? 'starts the race' : '', ''));
  }
  let wish = '';
  function paint() {
    if (!box?.open || code && (seat < 0 || !room)) return; const key = JSON.stringify([code, room?.p, room?.h, !!result, code && on1()]); if (key === shown) return; shown = key; box.querySelector('.bar button').textContent = code ? 'Leave' : 'Close';
    const list = box.querySelector('ol'); list.replaceChildren(...upper()); [...list.children].forEach((l, i) => l.style.setProperty('--n', i)); box.querySelector('.who').replaceChildren(...lower()); lock();
  }
  setInterval(() => { if (code && box?.open) paint(); }, 2000);   // somebody else's race can end without a word
  function open() {
    style(); if (!box) {
      dress(); box = el('dialog', { id: 'crew', className: 'club' }, el('div', { className: 'hang' }), el('div', { className: 'in' }, el('div', { className: 'bar' }, el('h2', { id: 'crewT', textContent: 'Race friends' }), btn('Close', () => { if (busy) return; if (code) leave(); else box.close(); })), el('ol'), el('div', { className: 'side' }, el('div', { className: 'who' }), el('p')))); box.setAttribute('aria-labelledby', 'crewT'); box.querySelector('.side>p').setAttribute('role', 'status');
      box.oncancel = e => { if (busy || code) e.preventDefault(); if (!busy) leave(); }; box.onclose = () => { if (game) return; cv.focus(); if (state !== 'play') screen(); }; box.onclick = e => { if (e.target === box && !code && !busy) box.close(); }; document.body.append(box); let late; addEventListener('resize', () => { clearTimeout(late); late = setTimeout(() => { if (box.open) wood(box).catch(() => {}); }, 300); });
    }
    shown = ''; if (!box.open) box.showModal(); tell1(''); paint(); wood(box).catch(() => {});
  }
  return Object.assign(async () => {
    const h = location.hash.slice(1).toUpperCase(); if (await fresh()) return; if (/^[A-Z2-9]{5}$/.test(h)) { wish = h; history.replaceState(null, '', location.pathname + location.search); } nick ||= save.nick || Cloud.kit.name() || ''; open(); connect().catch(e => tell1(oops(e)));
  }, { list: () => game?.list.map(r => r.now) || [], wall: () => game?.wall, time: () => game && clock1(), seats: () => [...Array(MAX).keys()].filter(here).join('') });   // these are for tools/race-check.js
})();
