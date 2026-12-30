// Input, sound and screens. The rules are in core.js, the 3D world in scene.js, what moves by itself in motion.js.
const RUNS = '/*RUNS*/';                               // where runs go that players share
const $ = id => document.getElementById(id), cv = $('cv');
const calm = matchMedia('(prefers-reduced-motion: reduce)'), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const APPLE = /Apple/.test(navigator.vendor); let ask = null;   // Safari and other iPhone browsers; the browser's own install question
const RETRY = 500;                                    // ms after a loss before a press restarts: fast, but a jump pressed a moment too late does not skip the result.
const GENTLE = { ...RULES, pace: 1.06, snow: 126, snowUp: 1.02 };   // after two short runs in a row the danger is a little slower, until you get past 400 m again

// --- save: one small key; the game still works when storage is blocked
const KEY = 'aurora-ski2'; let save = { mute: false, day: 0, best: 0, runs: [], top: 0, knows: [], sea: 0 };   // sea: the farthest season you have reached, as its leg; set: what was changed in Settings
const store = () => { try { localStorage[KEY] = JSON.stringify(save); } catch {} };
const load = () => { try { save = { ...save, ...JSON.parse(localStorage[KEY] || '{}') }; } catch {} if (!save.met) { save = { ...save, day: 0, best: 0, runs: [], met: [] }; store(); } save.sum ??= save.top; }; load();   // the app and a browser tab can be open together, so read again before each change

// --- state: 'title' (demo plays), 'play', 'over', 'pause'
let state = 'title', run, seed, daily = true, acc = 0, last = 0, overAt = 0, lostAt = 0, rest = RETRY, clock = 0, looping = false, hit = 0;
let prev = { x: 0, y: 0, z: 0 }, spray = [], pace = 1 / 60, slow = 0, best = 0, was = 0, cap = Infinity, puffId = 0, born = 0, tunes = 0, tuned = 0;

// new clothes for the metres of all your runs together (save.sum); how they look is WEAR in scene.js
const WEARS = [[0, 'Red jacket'], [1e4, 'Wool hat'], [15e3, 'Speed suit'], [25e3, 'Fox suit'], [35e3, 'Space suit']], rank = n => WEARS.filter(w => w[0] <= n).length - 1;
const all = () => save.sum + run.score - (run.paid || 0), togo = (n = save.sum) => WEARS[rank(n) + 1]?.[0] - n, nextWear = () => togo() ? `New outfit in ${m(togo())}` : '';   // all: with the metres of this run, from the moment you ski them
function start(newSeed, isDaily, from = 0) {
  if (newSeed !== seed) far = isDaily ? bestOn(newSeed) : 0; leg = from - 1; saidAt = -9; turned = '';
  seed = newSeed; daily = isDaily; run = new Run(seed, save.low > 1 && isDaily != null ? GENTLE : RULES, from); const top = isDaily == null ? 0 : isDaily ? bestOn(seed) : save.top; run.goal = top > 60 ? run.x0 + top * 10 : 0;   // goal: a ribbon across the run where your best one ended
  tape = null; prev = { x: run.x, y: run.y, z: run.z }; spray = []; chunks = []; strikes = []; nextBolt = clock + 2; acc = burn = 0; drop(true); newMountain(run); born = clock; lift = run.x;
  run.hi = save.met[5] ? run.way.map(() => -200) : []; run.news = []; if (isDaily == null) run.way.fill(0);   // hi: when each one saw you (when you know all six, they come along from the start); news: new friends. The demo shows the farthest season you have reached and no places, so it gives nothing away
}
let tape = null, chunks = [], strikes = [], nextBolt = 0;             // broken pieces in the air, lightning around you, and when it strikes next
let trial = false;                                    // a better picture is being tried again
function begin(isDaily, again, from) {
  load(); const up = best >= 0 && level > best && !gl.isContextLost(); trial = up || trial && clock < 4; if (up) { level--; slow = was = 0; targets(); }   // after a slow moment the picture climbs back, one step a run
  start(isDaily ? dayNumber() : again ? seed : Math.random() * 1e9 | 0, isDaily, isDaily ? 0 : again ? run.from : from); if (RUNS && save.give) tape = new Tape(run); lane = null; state = 'play'; screen(); cv.focus({ preventScroll: true }); wake(); guard();
}
function tally(end) {                                  // the metres so far count, also at a pause: a phone may close a paused game
  const s = run.score; load(); save.sum += s - (run.paid || 0); run.paid = s;
  daily &&= seed === save.day || save.day !== dayNumber();   // yesterday's run, ended here after today's mountain was skied in another window: it counts for best ever only
  if (daily && save.day !== seed) { save.day = seed; save.best = 0; save.runs = []; }
  if (daily) { save.best = Math.max(save.best, s); if (end) save.runs = [...save.runs, s].slice(-30); }
  save.top = Math.max(save.top, s); if (end) save.low = s < 400 ? (save.low || 0) + 1 : 0; store();
}
function finish() {
  guard(home);
  state = 'over'; overAt = clock; lostAt = performance.now(); taps = taps.filter(e => lostAt - e.timeStamp < 2e3); rest = RETRY; tally(1); give(); far = Math.max(far, run.x / 10, bestOn(seed)); tone(98, .6, .2, 'triangle', 40); screen(); askNew(); if (save.on) cloud('sync');
}
const m = n => n.toLocaleString('en') + ' m';
// the places: name, what we say about it before you have been there, and who waits there
const PLACES = [[], ['Lantern Village', 'Someone left the lights on.', 'Saint Bernard'], ['Giant Wood', 'Something grew far too tall.', 'Reindeer'], ['Stone Stairs', 'You will fly there.', 'Ibex'], ['Standing Stones', 'Something very tall stands there.', 'Brown bear'], ['Crystal Garden', 'The moon goes out there.', 'Lynx'], ['First Light', 'Somebody lights the sky from there.', 'Fire fox']];
// the seasons: name, what chases you, what we say about it before you have been there, and what is new to learn
const SEASONS = [['Winter', 'Avalanche'], ['Spring', 'Flood', 'All that snow has to go somewhere.', 'Jump over the streams'], ['Summer', 'Wildfire', 'It smells of smoke there.', 'Jump the fires. Heat lifts you'], ['Autumn', 'Storm', 'The wind picks the road there.', 'Keep out of the rings']];
const foe = () => SEASONS[season(run.at)][1];
const bestOn = day => save.day === day ? save.best : 0;
let far = 0, leg = 0, said = '', saidAt = -9, turned = '';         // the farthest you have been on this mountain; the place you are in; the name on the screen, and since when; the season you reached for the first time in this run
const known = i => STARTS[i] <= far * 10 || i % 5 === 1 && save.met.includes(i);   // been there on this mountain, or it is one of the two places that are the same on every mountain
const next = () => { const i = run.leg(run.x) + 1, a = [[STARTS[i] - run.x, i > 1 ? SEASONS[season(i)][0] : known(1) ? PLACES[1][0] : 'Secret place'], [run.goal - run.x, 'Your best'], [togo(all()) * 10, 'New outfit']].filter(q => q[0] > 0).sort((a, b) => a[0] - b[0])[0]; return `${a[1]} in ` + m(Math.ceil(a[0] / 10)); };   // the closest goal and how far it is
function tell(name) { said = name; saidAt = clock; for (const i of [0, 2, 4, 7]) setTimeout(bell, i * 90, i); }
// six small pictures: '?' = not open yet, a dark shape = somebody you have not met, a light one = a friend. After a run it is the way down this mountain, on the title it is your friends
function map(r, open, now) {
  $('map').innerHTML = [1, 2, 3, 4, 5, 6].map(i => {
    const k = r.way[i], M = WHO[k], pal = save.met.includes(k), rgb = j => 'rgb(' + SKY[season(i)].slice(j, j + 3).map(v => v ** .45 * 165 + (pal ? 0 : 90) | 0) + ')'; if (!open(i)) return '<i>?</i>'; let o = '', h = 0;
    for (let j = 0; j < M.length; j += 9) h = Math.max(h, M[j + 5] + M[j + 7]), o += `<path stroke-width="${M[j + 3] + M[j + 7]}" d="M${M[j]} ${-M[j + 1]}L${M[j + 4] + .1} ${-M[j + 5]}"/>`;   // the same body as in the game, seen from the side
    return `<i class="${i === now ? 'now' : ''}" style="background:linear-gradient(${rgb(0)} 40%,${rgb(3)} 75%)"><svg viewBox="${-h} ${-h * 1.4} ${h * 2} ${h * 2}" style="stroke:${pal ? '#fff' : '#081430'}">${o}</svg></i>`;
  }).join('');
}
function wonder() {                                     // the end of a run leaves one question open: the first thing on this mountain that you do not know yet
  let now = 0, say = run.news.includes('Fire fox') ? 'So this is who lights the sky: the fire fox, with its tail' : '';
  const at = x => m((x - run.x0) / 10); for (let i = run.from || 1; i < 7 && !say; i++) {
    const k = run.way[i], x = run.spot(i), S = SEASONS[season(i)]; if (!known(i)) say = i > 1 && i < 5 && save.sea < i ? `What comes with ${S[0].toLowerCase()}, at ${at(STARTS[i])}? “${S[2]}”` : `What is at ${at(STARTS[i])}? “${PLACES[k][1]}”`;
    else if (!save.met.includes(k)) { now = i; say = `Who is this? ${x < run.x ? 'You passed it' : 'It waits'} at ${at(x)}, on the ${run.side[i] < 0 ? 'left' : 'right'}`; }
  }
  map(run, known, now); return say || 'You know this whole mountain. A new one mixes it all again';
}
const FATE = { stream: 'You fell into a stream', tree: 'You hit a tree', rock: 'You hit a rock', log: 'You hit a fallen tree', fire: 'You ran into a fire', bolt: 'Lightning struck you' };
const fate = () => { const w = run.woe, f = foe().toLowerCase(); return w && (run.n - w[1]) * STEP < 4 ? `${FATE[w[0]]}, and the ${f} caught you.` : `The ${f} caught you.`; };   // what ended the run: an accident in the last four seconds, or only the danger itself
function fit() { const p = $('panel'), zoom = z => { p.style.zoom = z; p.style.setProperty('--z', z); }; zoom(1); zoom(Math.min(1, innerHeight / (p.getBoundingClientRect().bottom + 8))); }   // small windows and big page zoom: nothing scrolls here, so the panel shrinks until it fits, but not the room it leaves for a notch (--z)
function screen() {
  const t = (id, s) => { $(id).textContent = s; $(id).hidden = !s; };
  if (state !== 'title') shop = -1; const at = shop >= 0; $('shop').hidden = !at; document.body.dataset.state = state;
  $('panel').hidden = state === 'play'; $('panel').className = state === 'over' ? 'late' : at ? 'shop' : state; $('pause').hidden = state !== 'play'; $('wear').hidden = state !== 'title' || at; $('home').hidden = state === 'title'; $('today').hidden = daily || state === 'title'; $('from').hidden = state === 'pause' || !save.sea; for (const i of [2, 3, 4]) $('s' + i).hidden = save.sea < i; $('pads').hidden = state !== 'play' || !touch; pads(); $('fuelbar').hidden = state !== 'play' || touch; $('keys').hidden = state !== 'title' || touch; $('again').hidden = state !== 'pause'; if (state !== 'play') { $('tip').hidden = true; $('tip').className = 'off'; }
  // eve: the new year, from 31 December to 2 January. Then the title wishes a happy one, and fireworks go up in every season (scene.js)
  if (state === 'title') { t('big', 'Aurora'); eve = /^1.[123]\/(.+)/.exec(new Date(Date.now() + 864e5).toLocaleDateString('en'))?.[1]; t('l1', (save.sea > 3 ? 'Outrun the whole year. ' : `Outrun the avalanche and see what ${['spring', '', 'summer', 'autumn'][save.sea]} brings. `) + (save.knows.includes('boost') ? nextWear() : 'Crystals and long jumps fill your booster.')); $('big').dataset.eve = eve ? 'Happy New Year ' + eve : ''; t('l2', eve ? '' : save.met[0] ? `You have met ${save.met.length} of 6 friends${save.met[5] ? '. Now they ski with you' : ''}` : 'Your jumps paint the sky. But who lit it before you?'); t('l3', "Ski today's mountain"); keycaps(); map({ way: [0, 1, 2, 3, 4, 5, 6] }, i => save.met.includes(i)); }
  if (at) { t('big', WEARS[shop][1]); t('l1', shop <= rank(save.sum) ? 'Yours' : `Locked until ${m(WEARS[shop][0])}\nAll your runs: ${m(save.sum)}`); }
  if (state === 'pause') { t('big', 'Paused'); t('l1', ''); t('l2', ''); t('l3', 'Resume'); }
  if (state === 'over') {
    t('big', m(run.score)); const s = run.score, day = daily && save.runs[1] ? ' today' : '', best = day ? save.best : save.top;   // today counts from the second run of a day on
    t('l1', fate() + '\n' + (save.sum <= s ? 'Your first run' : s >= best ? 'Your best' + (s < save.top ? day : ' ever') : best - s < 30 + best * .08 ? `Only ${m(best - s)} short of your best` + day : `Best${day || ' ever'} ${m(best)}`));   // >=: a run caught on the metre where it was paused is still the best
    t('l2', turned || run.news[0] || run.wear ? (run.wear ? `New outfit: ${run.wear}. ` : '') + (turned && `You reached ${turned.toLowerCase()}. You can start there now. `) + (run.news[0] ? `New friend${run.news[1] ? 's' : ''}: ${run.news.join(', ')}` : '') : (run.esc < 300 ? 'Closest escape: ' + m(Math.ceil(run.esc / 10)) : run.leap > 200 ? 'Longest jump: ' + m(Math.round(run.leap / 10)) : 'Top speed: ' + Math.round(run.fast * .36) + ' km/h') + '. ' + (nextWear() || 'All runs: ' + m(save.sum)));
    t('l3', touch ? 'Ski again' : 'Ski again (R)'); t('ask', wonder());
  }
  $('mute').setAttribute('aria-pressed', save.mute); $('mute').setAttribute('aria-label', save.mute ? 'Sound is off' : 'Sound is on'); $('waves').style.display = save.mute ? 'none' : '';
  $('ask').hidden = $('show').hidden = state !== 'over'; $('map').hidden = state === 'pause'; $('install').hidden = !(ask || APPLE) || !matchMedia('(display-mode: browser)').matches; $('how').hidden = true; $('google').hidden = state !== 'title' || $('board').hidden || !!save.on;
  if (!gl) { t('l1', 'This game needs WebGL 2. Try a newer browser.'); t('l3', ''); $('today').parentNode.hidden = true; }
  $('gap').hidden = state !== 'play'; fit(); redraw();
}

// --- a picture of the run for your status: tall like a phone, with you in the season you reached under the whole sky you painted. Nothing is sent anywhere: the phone's own share menu opens
let shot;                                              // the picture as a file, for Share and Save. It must be ready before Share is pressed, because browsers open that menu only right after a press
function card() {                                       // the empty frame opens at once, the picture follows
  $('send').hidden = $('file').hidden = true; $('shot').width = 1080; $('card').dataset.say = 'Making your picture…'; $('card').showModal(); setTimeout(paint, 50);
}
function paint() {
  const W = 1080, H = 1920, c = $('shot'), q = c.getContext('2d'), r = run, i = season(r.at), S = SEASONS[i], year = (r.at + 3) / 4 | 0; $('card').dataset.say = 'No picture this time';   // only to be read if something below fails: the picture covers it. You see it as soon as it is painted; the file takes phones some seconds more
  targets(W, H); cam = pose = null; draw(1, 0, { y: r.y + 60, vy: 90, air: true, out: 0, safe: 0, over: 0, whole: 1, fade: 0, near: .4, snow: r.x - 260, puffs: [] }); q.fillStyle = '#050d24'; q.fillRect(0, 0, W, H); q.drawImage(cv, 0, 0); targets(); cam = pose = null; draw(1, 0);   // without the old pose, or the skis would stay on the snow and the legs stretch down to it
  const g = q.createLinearGradient(0, 1080, 0, H); g.addColorStop(0, '#050d2400'); g.addColorStop(1, '#050d24e6'); q.fillStyle = g; q.fillRect(0, 0, W, H);
  const say = (t, x, y, size, bold = 600) => { q.font = bold + ' ' + size + 'px system-ui,sans-serif'; q.fillText(t, x, y); }, X = 90, far = r.x - r.x0;
  // your way down as a line, like a track on a map, ending at you: where you were at 81 points. Its bends are drawn much stronger than they are, or it would look straight
  const zs = Array.from({ length: 81 }, (_, j) => (track[(r.x0 + 2000 + far * j / 80) / CELL | 0] || [0])[0]), even = v => { const m = Math.hypot(...v) / 9 || 1; return v.map(q => q / m); }, d = even(zs.map((z, j) => (zs[j + 1] ?? z) - z)); let x = 0, y = 0;
  const P = even(d.map((_, j) => d.reduce((a, v, i) => a + v * Math.exp(-(((i - j) / 5) ** 2)), 0))).map((v, j) => { const t = 1.15 * Math.atan(2 * v) + .25 * Math.atan(d[j]); return [x += Math.sin(t), y += Math.cos(t)]; }).map(([a, b]) => [a - x * b / y, 1240 - 640 * (1 - b / y)]), k = Math.min(1100 / y, 450 / Math.max(1, ...P.map(p => Math.abs(p[0])))), at = j => [540 + P[j][0] * k, P[j][1]], ink = j => ['#d6eaff', '#6fe08a', '#ffb52e', '#ff6a3d'][season(r.leg(r.x0 + far * j / 80))];
  q.lineCap = 'round'; for (const wide of [25, 15]) for (let j = 0; j < 80; j++) { q.beginPath(); q.moveTo(...at(j)); q.lineTo(...at(j + 1)); q.lineWidth = wide; q.strokeStyle = wide > 15 ? '#050d24' : ink(j); q.stroke(); }
  for (const j of [0, 80]) { q.beginPath(); q.arc(...at(j), 20, 0, 7); q.fillStyle = j ? ink(j) : '#fff'; q.lineWidth = 10; q.strokeStyle = j ? '#fff' : '#050d24'; q.fill(); q.stroke(); }
  q.fillStyle = '#fff'; q.shadowColor = '#050d24'; q.shadowBlur = 24; say('Aurora', X, 250, 52, 700); say(m(r.score), X - 8, 430, 190, 800); say(`The ${S[1].toLowerCase()} got me in ${S[0].toLowerCase()}${year > 1 ? ', year ' + year : ''}`, X, 510, 48);
  [['Time', (r.time / 60 | 0) + ':' + String(r.time % 60 | 0).padStart(2, 0)], ['Top speed', Math.round(r.fast * .36) + ' km/h'], ['Longest jump', m(Math.round(r.leap / 10))]].forEach(([a, b], j) => { say(a, X + j * 320, 1600, 34, 400); say(b, X + j * 320, 1662, 58, 700); });
  say(daily ? 'Same mountain for everyone today, ' + new Date().toLocaleDateString('en', { day: 'numeric', month: 'long' }) : 'Can you get further?', X, 1750, 38); if (!location.port) say(location.host, X, 1802, 38);   // the address, but not that of a test server
  c.toBlob(b => { if (!b) return; shot = new File([b], `aurora-${r.score}-m.jpg`, { type: b.type }); $('file').hidden = false; $('send').hidden = !navigator.canShare?.({ files: [shot] }); }, 'image/jpeg', .9);
}

// --- sound: made here, no files
let ac, noise = {}, hiss, main, fx;                      // main: everything; fx: hits, jumps and bells, on their way to main
const loud = () => { if (ac) for (const [g, k] of [[main, 'vol'], [fx, 'fx']]) g.gain.setTargetAtTime((save.set?.[k] ?? 1) ** 1.6, ac.currentTime, .03); };
const gestured = () => navigator.userActivation?.hasBeenActive !== false;   // browsers refuse sound and trembling before the first real press, and say so in the console
function audio(lift) {
  if (ac) {
    const a = ac, t = a.currentTime; a.resume().catch(() => {});
    return setTimeout(() => { if (a === ac && a.currentTime === t && !document.hidden) { a.close().catch(() => {}); ac = null; } }, 5000);   // stuck, as can happen on iPhone after switching apps: the next press makes a new one. A normal first start took up to 2.4 s on a busy laptop, so be patient
  }
  if (lift || gestured()) try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';   // iPhone: play along with the player's own music and obey the silent switch
    ac = new (window.AudioContext || webkitAudioContext)(); main = ac.createGain(); fx = ac.createGain(); fx.connect(main).connect(ac.destination); main.gain.value = (save.set?.vol ?? 1) ** 1.6; loud();
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0), n = ac.createBufferSource(); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = hiss = b; n.loop = true; n.start();
    for (const [k, type, f, q] of [['wind', 'lowpass', 400, 1], ['carve', 'bandpass', 3400, .8], ['rumble', 'lowpass', 85, 1], ['jet', 'bandpass', 620, 1.4], ['water', 'bandpass', 900, .5]]) { const tone = ac.createBiquadFilter(), g = ac.createGain(); tone.type = type; tone.frequency.value = f; tone.Q.value = q; g.gain.value = 0; n.connect(tone).connect(g).connect(main); noise[k] = { tone, g }; }
  } catch { ac = null; }
}
const glide = (p, a, b, t, len) => { p.setValueAtTime(a, t); p.exponentialRampToValueAtTime(b, t + len); };   // from one value to another, for pitch and volume
function tone(f, len, vol, type = 'sine', to = f) {
  if (!ac || save.mute || state === 'title') return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; glide(o.frequency, f, to, t, len); glide(g.gain, vol, .0005, t, len); o.connect(g).connect(fx); o.start(t); o.stop(t + len);
}
const rush = (n, q, g, t, len) => { n.buffer = hiss; n.loop = true; n.connect(q).connect(g).connect(fx); n.start(t, Math.random()); n.stop(t + len); };   // noise through one filter, for a while
function crack(f, len, vol, type = 'lowpass') {         // a knock, a crunch or a splinter: a short piece of noise that gets darker
  if (!ac || save.mute) return; const t = ac.currentTime, n = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); q.type = type; glide(q.frequency, f, f * .25, t, len); glide(g.gain, vol, .0005, t, len); rush(n, q, g, t, len);
}
const buzz = ms => touch && !save.mute && gestured() && navigator.vibrate?.(ms);   // phones that can, tremble a little
function thunder(d) {                                   // d = metres away. Sound needs its time: 343 m in a second. Near it cracks, far away only the deep part is left and rolls on
  if (!ac || save.mute || state !== 'play') return; const t = ac.currentTime + d / 343, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), len = 1.1 + Math.min(4, d / 130), v = 1 / (1 + d / 260);
  f.type = 'lowpass'; glide(f.frequency, 9000 / (1 + d / 18), 70, t, len); g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(v * .7, t); for (let i = 1; i < 7; i++) g.gain.linearRampToValueAtTime(v * (1 - i / 7) * (.25 + .75 * Math.random()), t + len * i / 7); g.gain.linearRampToValueAtTime(0, t + len); rush(n, f, g, t, len);
}
const bell = i => { const f = 523 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + Math.min(2, i / 5 | 0)); tone(f, .7, .08); tone(f * 2.76, .3, .025); };
function hush() { if (ac) for (const k in noise) noise[k].g.gain.setTargetAtTime(0, ac.currentTime, .05); }
function blow() {
  if (!ac) return; const r = run, on = save.mute || state !== 'play' ? 0 : 1, near = close(r.x) ** 2, t = ac.currentTime, set = (k, vol, f) => { noise[k].g.gain.setTargetAtTime(vol * on, t, .07); if (f) noise[k].tone.frequency.setTargetAtTime(f, t, .07); };
  const Y = season(r.at); set('wind', .012 + r.vx * .00011 + Math.abs(r.wind(r.x)) * .0007, r.air ? 420 + r.vx * 1.6 : 240 + r.vx); set('carve', r.air ? 0 : Math.abs(r.steer) * r.vx * .00007 + r.skid * r.vx * .00026 + (r.down ? .05 : 0) + .006, 3600 - r.skid * 1900); const o = r.items.find(o => o.k === 'stream' && o.x > r.x - 60); set('water', o ? .2 * clamp(1 - (o.x - r.x) / 900, 0, 1) ** 2 : 0);   // edges hiss, a slide scrapes lower; a stream is heard before it is seen set('rumble', .02 + clamp(1 - (r.x - r.snow) / 700, 0, 1) * .16 + near * .5, [85, 300, 700, 120][Y]); if (on && Y === 2 && Math.random() < .05 + near * .3) tone(900 + Math.random() * 2000, .03, .04 + near * .06, 'square', 200);   // fire crackles
  set('jet', r.boosting ? .13 : 0, r.boosting ? 760 : 420);
}

// --- input: keys, or one thumb to turn and two buttons
const MAIN = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', jump: 'Space', boost: 'KeyX' }, TWINS = { KeyA: 'left', KeyQ: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyJ: 'jump', KeyZ: 'jump', KeyE: 'boost', KeyK: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost' };   // MAIN can be changed in Settings. Twins, because many keyboards lose a third key; Shift is not advertised: Windows opens a question after five presses
const keyOf = a => save.set?.keys?.[a] || MAIN[a]; let KEYS; function rebind() { KEYS = { ...TWINS }; for (const a in MAIN) KEYS[keyOf(a)] = a; } rebind();
const cap1 = c => ({ ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' })[c] || c.replace(/^(Key|Digit)(?=.$)/, '').replace(/(?<=[a-z])(?=[A-Z0-9])/g, ' '), kbd = c => `<kbd>${cap1(c)}</kbd>`, twins = a => Object.keys(TWINS).filter(k => KEYS[k] === a && k !== keyOf(a) && !k.startsWith('Shift'));
function keycaps() { const both = (a, b) => kbd(keyOf(a)) + ' ' + kbd(keyOf(b)), or = (...L) => { const q = L.map(a => twins(a)[0]).filter(Boolean); return q.length ? ' <small>or</small> ' + q.map(kbd).join(' ') : ''; }; $('keys').innerHTML = [[both('left', 'right') + or('left', 'right'), 'Turn'], [both('up', 'down'), 'Faster, slower'], [kbd(keyOf('jump')) + or('jump'), 'Jump, hold for higher'], [kbd(keyOf('boost')) + or('boost'), 'Booster'], [kbd('KeyP') + ' ' + kbd('KeyR'), 'Pause, restart']].map(([k, t]) => `<span>${k}</span><small>${t}</small>`).join(''); }
const held = new Map(); let burn = 0, stick = null, lane = null, touch = matchMedia('(pointer: coarse)').matches;   // held: which finger or key does what; burn: one tap on Boost, 1 is asked for, 2 is burning; stick: the thumb that turns, wherever it is. Nothing is drawn for it. lane: where across the run a finger has sent the skier; a mouse has none, it works like a joystick
const tapped = new Set(), hold = (id, what) => { held.set(id, what); if (state === 'play') tapped.add(what); };   // tapped: pressed since the last step, so even the shortest press counts
const on = what => { if (tapped.delete(what)) return true; for (const v of held.values()) if (v === what) return true; return false; };
function drop(keep) { tapped.clear(); for (const [id, k] of held) if (!keep || !(id in KEYS) || k === 'jump' || k === 'boost') held.delete(id); stick = null; if (!keep) burn = 0, lane = null; if (run) { run.steer = 0; run.up = run.down = false; run.press('jump', false); run.press('boost', false); } }
const sense = () => +(save.set?.turn ?? save.pads?.turn) || 1, flip = () => save.set?.flip ? -1 : 1;   // Settings: how strongly you steer, and mirrored steering
const across = () => run.z - run.bend.at(run.x);         // 0 is the middle of the run
function drive() {                                      // once per step: what is pressed becomes what the skier does
  let want = 0; for (const v of held.values()) if (v === 'left') want = -1; else if (v === 'right') want = 1;   // the newest key wins
  want *= clamp(sense(), .6, 1.3) * flip(); if (want) lane = null; else if (stick) want = stick.v * flip();
  if (lane !== null) { const d = lane - across(); want = clamp((d - (run.vz - run.bend.slope(run.x) * run.vx) * .03) / 10, -1, 1); if (!stick && Math.abs(d) < 3) lane = null; }   // the skier goes as far as the finger went and stops there; after a quick swipe the way is finished without it
  if (stick) stick.calm = Math.abs(want) < .15 ? stick.calm + STEP : 0;
  run.steer = want; run.led = lane !== null;             // raw, never smoothed: the weight is in the physics, the lean in the picture
  run.up = on('up') || !!stick && !stick.down && (stick.up && Math.abs(want) < .5 || stick.calm > .4); run.down = on('down') || !!stick && stick.down; run.press('jump', on('jump'));
  if (run.boosting) burn &&= 2; else if (burn > 1 || burn && run.boostKey) burn = 0;   // it burns until the booster is empty, you fall, or you tap again. A tap while you lie in the snow counts when you are up
  const b = on('boost') || burn > 0 && run.out <= 0; if (b && !run.boostKey && !run.boosting && run.fuel <= run.R.least) { tone(120, .12, .12, 'square', 90); for (const id of ['fuelbar', 'bb']) $(id).animate?.([{ translate: '-6px' }, { translate: '6px' }, { translate: '0' }], { duration: 90, iterations: 3 }); } run.press('boost', b);   // empty: say so
}
// choosing an outfit (shop: the one you look at, -1: not choosing). Those you do not have yet are locked: only their dark shape is seen
let shop = -1;
function wardrobe(k) { shop = k; if (k < 0) unguard(); else { guard(); if (k <= rank(save.sum)) { load(); save.wear = k; store(); } } screen(); cv.focus(); }
const other = () => wardrobe((shop + 1) % WEARS.length);
$('wear').onclick = () => wardrobe(save.wear | 0); $('other').onclick = other; $('ok').onclick = () => wardrobe(-1);
function press(d = state === 'title' || daily, again = true, from = 0) {   // starts, goes on, or skis again; true when the press was used for that. The two mountain buttons come here too, so a late jump cannot press them
  if (!gl) return true; if (shop >= 0) { other(); return true; } if (performance.now() - homeAt < 500) return true;
  if (gl.isContextLost()) { if (performance.now() - gone > 3000) location.reload(); return true; }   // it often comes back by itself: wait 3 seconds first, so a run is not thrown away
  if (!save.mute) audio(); if (state === 'play') return false;
  if (state === 'pause') { load(); state = 'play'; back0 = clock; screen(); wake(); guard(); } else if (state === 'title' || performance.now() - lostAt > rest) { if (state === 'title' || !renew()) begin(d, again, from); } else rest = 900; return true;
}
// On a phone the buttons of the result can come up right under a thumb that is still jumping, and its next tap would throw the result away. So where the taps of its last 2 seconds were, they answer only after the finger has rested for 0.9 seconds, or 2.5 seconds after the loss. Everywhere else they answer at once
let taps = []; for (const k of ['pointerdown', 'click']) addEventListener(k, e => {
  const t = performance.now(), down = k !== 'click'; if (state === 'play' && down) taps = [e, ...taps].slice(0, 4);
  if (state !== 'over' || !touch || !$('panel').contains(e.target) || t - lostAt > 900 || !taps.some(s => Math.hypot(s.clientX - e.clientX, s.clientY - e.clientY) < 60)) return;
  if (clock - overAt < 2.5) lostAt = t; if (!down) e.stopPropagation();
}, true);
const over = (id, e) => { const q = $(id).getBoundingClientRect(), r = q.width / 2; return q.width && Math.hypot(e.clientX - q.x - r, e.clientY - q.y - r) < r + 12; };
const grip = (e, far) => ({ id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientY, x0: e.clientX, y0: e.clientY, v: 0, up: false, down: false, calm: 0, far: 0, t: far ? 0 : e.timeStamp });
function move(e) {
  if (state === 'play' && e.pointerType === 'mouse') { if (e.buttons & 2) held.set('right button', 'boost'); else held.delete('right button'); if (!(e.buttons & 1)) release(e); else if (!stick) stick = grip(e, e.button ? 99 : 0); }   // a second mouse button arrives as a move
  if (state === 'play' && !stick && e.pointerType !== 'mouse' && e.buttons && !held.has(e.pointerId) && !over('bj', e) && !over('bb', e)) stick = grip(e, 99);   // the finger that started the run steers too
  const s = stick; if (!s || s.id !== e.pointerId) return; if (e.pointerType !== 'mouse') { const u = across(), w = run.half(run.x), a = e.clientX - s.x, b = e.clientY - s.last; lane = clamp(clamp((lane ?? u) + a * flip() * 312 / Math.min(innerWidth, innerHeight, 430) * sense(), u - 60, u + 60), -w, w); if (Math.abs(a) > Math.abs(b)) s.y += b; s.x += a; s.last += b; }   // the way counts as a part of the screen's short side, so it is the same on every phone, upright and sideways. A thumb swings in an arc: what it sinks or climbs on the way to the side is no wish to brake or to go faster
  const full = 44 / sense(); let dx = e.clientX - s.x, dy = e.clientY - s.y; if (Math.abs(dx) > full) { s.x += dx - Math.sign(dx) * full; dx = Math.sign(dx) * full; } if (Math.abs(dy) > 76) { s.y += dy - Math.sign(dy) * 76; dy = Math.sign(dy) * 76; }   // the centre follows the thumb, so turning back is instant
  s.v = Math.sign(dx) * clamp((Math.abs(dx) - 6) / (full - 6), 0, 1) ** 1.3; s.down = dy > (s.down ? 28 : 46) + Math.abs(dx) * .6; s.up = dy < -30; s.far = Math.max(s.far, Math.hypot(e.clientX - s.x0, e.clientY - s.y0));
}
let back0 = -9;                                       // when play went on after a pause: time starts slowly, so you can find your fingers
let gone = Infinity;                                  // when the picture was lost
let back;                                             // Android: the back gesture pauses a run, then goes to the title, and only there it closes the app
function guard(to = pause) { unguard(); if (window.CloseWatcher) { back = new CloseWatcher(); back.onclose = to; } }
function unguard() { back?.destroy(); back = null; }
function pause() { drop(); if (shop >= 0) wardrobe(-1); if (state !== 'play') return; guard(home); state = 'pause'; tally(); hush(); screen(); }
function restart() { if (!gl || gl.isContextLost()) return press(); if (!save.mute) audio(); begin(daily, true); }   // the same mountain from its start, at once
$('again').onclick = restart;
let homeAt = -1e3;                                     // a double tap on Home must not start a run
function home() { unguard(); hush(); start(4, undefined, save.sea); state = 'title'; homeAt = performance.now(); screen(); cv.focus(); wake(); if (save.on) cloud('sync'); soon(); }   // the metres so far were counted at the pause or at the end
$('home').onclick = home;
cv.onpointerdown = e => {
  if (e.button && e.pointerType !== 'mouse') return; if (e.isPrimary && e.pointerType === 'touch') drop(true);   // phones can lose the end of an old touch
  e.preventDefault(); cv.focus({ preventScroll: true }); try { cv.setPointerCapture(e.pointerId); } catch {} const t = e.pointerType !== 'mouse'; if (t !== touch && e.pointerType) { touch = t; if (state !== 'title') screen(); else setTimeout(screen); }
  if (t && state === 'over' || state === 'pause' && !gl.isContextLost() || press()) return;   // a pause has its own buttons, and a press beside them must not throw you back into the run. Thumbs are still busy when a run ends: a touch beside the buttons must not take the result and its picture away
  if (stick && stick.far < 10 && stick.x > innerWidth / 2 && e.clientX < innerWidth / 2) { held.set(stick.id, ''); stick = null; }   // the right thumb just missed a button: the left one steers
  if (e.button === 2) hold('right button', 'boost'); else if (over('bb', e)) { held.set(e.pointerId, ''); burn = burn ? 0 : 1; } else if (stick || over('bj', e)) hold(e.pointerId, 'jump');
  else { stick = grip(e, 0); move(e); }
};
cv.onpointermove = move;
function release(e) { const id = e.pointerId; held.delete(id); if (stick && stick.id === id) { const s = stick; stick = null; if (state === 'play' && s.far < 10 && e.timeStamp - s.t < 220) { held.forEach((k, i) => k || held.delete(i)); hold('tap', 'jump'); setTimeout(() => held.delete('tap'), 130); } } }   // a quick tap anywhere jumps. The events' own times count, so a tap is not lost when the phone stops for a moment; empty entries are thumbs that only rest: they may steer again
cv.onpointerup = e => { held.delete('right button'); release(e); if (!save.mute) audio(1); };   // phones allow sound only when a finger lifts, not when it lands
cv.onpointercancel = cv.onlostpointercapture = e => { held.delete('right button'); held.delete(e.pointerId); if (stick && stick.id === e.pointerId) stick = null; };
oncontextmenu = e => { if (!e.target.closest?.('dialog')) e.preventDefault(); };
cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });   // iPhone: a long hold must not open the text magnifier
onkeydown = e => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM') return e.repeat || $('mute').click(); const k = KEYS[e.code]; if (e.code === 'KeyR' && (state === 'pause' || state === 'over')) { e.preventDefault(); return e.repeat || restart(); }
  if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) state === 'pause' ? press() : pause(); return; }   // without preventDefault the same Esc would also close the new CloseWatcher and pause again
  if (!k && e.code !== 'Enter' || e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return; e.preventDefault(); if (e.repeat) return;
  if (touch) { touch = false; screen(); }
  if (state !== 'play' && (k === 'jump' || e.code === 'Enter' || k && k !== 'boost' && state !== 'over')) { press(); if (k === 'jump') return; } if (k) hold(e.code, k);
};
onkeyup = e => { held.delete(e.code); };
onblur = pause; document.onvisibilitychange = () => { if (document.hidden) { pause(); if (ac) ac.suspend(); } else { gone = performance.now(); wake(); if (kept) arrived(); } askNew(); };
$('pause').onclick = () => { pause(); cv.focus(); }; for (const b of document.querySelectorAll('button')) { b.onpointerup = e => { if (!e.isPrimary) b.click(); }; b.addEventListener('click', () => crack(2400, .04, .12, 'bandpass')); }   // phones send no click for a second finger
$('show').onclick = card; $('l3').onclick = () => press(); $('back').onclick = () => $('card').close(); $('card').onclose = () => { wake(); cv.focus(); };   // the game rests behind the picture: browsers make the file only when they have nothing else to do, and a phone never had
$('send').onclick = () => navigator.share({ files: [shot] }).catch(() => {});   // closing the phone's menu is no error
$('file').onclick = () => Object.assign(document.createElement('a'), { href: URL.createObjectURL(shot), download: shot.name }).click();
$('mute').onclick = () => { const q = !save.mute; load(); save.mute = q; store(); save.mute ? hush() : audio(); screen(); cv.focus(); };
$('today').onclick = () => press(true);
$('fresh').onclick = () => press(false, false);
for (const i of [2, 3, 4]) $('s' + i).onclick = () => press(false, false, i);

// --- settings, the same on a laptop and a phone
const tweak = what => { load(); save.set = what && { ...save.set, ...what }; store(); rebind(); loud(); }; let wait = '';   // wait: the action that is waiting for its new key
const NAMES = { left: 'Turn left', right: 'Turn right', up: 'Faster', down: 'Slower', jump: 'Jump', boost: 'Booster' };
function sheet() {
  const s = save.set || {}; $('turn').value = sense(); $('giving').hidden = !RUNS; $('give').checked = !!save.give; $('flip').checked = !!s.flip; $('shake').checked = s.shake !== 0; $('vol').value = s.vol ?? 1; $('fx').value = s.fx ?? 1; $('tune').hidden = !touch;
  $('binds').hidden = touch; $('binds').innerHTML = Object.keys(MAIN).map(a => `<span>${NAMES[a]} <small>${twins(a).length ? 'also ' + twins(a).map(cap1).join(', ') : ''}</small></span><button data-a="${a}"${wait === a ? ' class="wait">Press a key' : '>' + cap1(keyOf(a))}</button>`).join('') + '<p>P or Esc pauses, then R restarts. M turns the sound off.</p>';
}
$('gear').onclick = () => { wait = ''; sheet(); $('set').showModal(); }; $('ready').onclick = () => $('set').close(); $('reset').onclick = () => { tweak(); wait = ''; sheet(); };
$('set').onclose = () => { wait = ''; if ($('tuner').open) return; screen(); cv.focus(); }; $('set').onclick = e => { const a = e.target.dataset?.a; if (e.target === $('set')) $('set').close(); else if (a || wait) { wait = a && wait !== a ? a : ''; sheet(); if (a) $('binds').querySelector(`[data-a=${a}]`).focus(); } };
$('set').addEventListener('keydown', e => {              // the next key belongs to that action; if another one had it, the two change places
  if (!wait) return; e.preventDefault(); if (e.repeat) return; const a = wait, c = e.code; wait = '';
  if (c && !/^(Escape|Enter|Tab|KeyP|KeyR|KeyM|F\d+|(Meta|Control|Alt|Shift|OS).*)$/.test(c)) { const keys = { ...save.set?.keys }, b = Object.keys(MAIN).find(q => q !== a && keyOf(q) === c); if (b) keys[b] = keyOf(a); keys[a] = c; tweak({ keys }); } sheet(); $('binds').querySelector(`[data-a=${a}]`).focus();
});
for (const k of ['turn', 'vol', 'fx']) $(k).oninput = e => { tweak({ [k]: +e.target.value }); if (k === 'fx') crack(1200, .08, .3); }; for (const k of ['flip', 'shake']) $(k).onchange = e => tweak({ [k]: +e.target.checked });

// --- your own controls on a phone: where Jump and Boost are (one place for upright, one for sideways, in percent of the window), and how big and how clear they are
const way = () => innerWidth > innerHeight ? 'wide' : 'tall';
function pads() {
  const P = save.pads || {}, box = $('pads'), k = +P.size || 1; box.style.setProperty('--k', k); box.style.opacity = +P.see || 1; box.className = innerHeight < 300 * k ? 'low' : '';   // low: no room for one above the other
  for (const id of ['bj', 'bb']) {                      // wherever you put them, they stay inside the window and under the pause and sound buttons
    const at = P[way()]?.[id], keep = (v, a, b, more) => `clamp(env(safe-area-inset-${a},0px) + ${more}px,${v}% - var(--d)/2,100% - var(--d) - env(safe-area-inset-${b},0px) - 4px)`;
    $(id).style.inset = at ? `${keep(at[1], 'top', 'bottom', 60)} auto auto ${keep(at[0], 'left', 'right', 4)}` : ''; $(id).style.transform = at ? 'none' : '';
  }
}
const change = what => { load(); save.pads = what && { ...save.pads, ...what }; store(); pads(); }, SLIDES = ['size', 'see'], slides = () => { for (const k of SLIDES) $(k).value = save.pads?.[k] || 1; };
let grab = null;                                      // the button you are dragging
$('tune').onclick = () => { slides(); $('tuner').append($('pads')); $('pads').hidden = false; $('tuner').showModal(); $('set').close(); };
$('tuner').onclose = () => { grab = null; $('panel').before($('pads')); screen(); cv.focus(); };
$('done').onclick = () => $('tuner').close(); $('plain').onclick = () => { change(); slides(); };
for (const k of SLIDES) $(k).oninput = e => change({ [k]: +e.target.value });
$('tuner').onpointerdown = e => { const id = !e.target.closest('button,input') && ['bb', 'bj'].find(i => over(i, e)); if (!id) return; const q = $(id).getBoundingClientRect(); grab = { id, p: e.pointerId, x: q.x + q.width / 2 - e.clientX, y: q.y + q.height / 2 - e.clientY }; $('tuner').setPointerCapture(e.pointerId); };
$('tuner').onpointermove = e => { if (grab?.p === e.pointerId) change({ [way()]: { ...save.pads?.[way()], [grab.id]: [(e.clientX + grab.x) / innerWidth, (e.clientY + grab.y) / innerHeight].map(v => +(v * 100).toFixed(1)) } }); };
$('tuner').onpointerup = $('tuner').onpointercancel = () => { grab = null; };
$('tuner').addEventListener('touchstart', e => { if (grab) e.preventDefault(); }, { passive: false });   // or the browser takes a quick drag for a scroll, and the next press, on Done, only stops that scroll

// --- the leaderboard and the sign-in live in cloud.js, which comes only when somebody opens the board or is signed in. A build without cloud/config.json and a downloaded page have neither
const CLOUD = '/*CLOUD*/'; let club;
const cloud = (job, w) => (club ||= new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: CLOUD, onload: ok, onerror: no })))).then(() => Cloud[job](w), () => { club = 0; Promise.resolve(w).then(w => w?.close()); if (job !== 'sync') { $('how').textContent = 'This needs internet. Your runs are kept on this device.'; $('how').hidden = false; fit(); } });
// Google's window opens at the press itself: a browser blocks one that comes seconds later, when the sign-in code has arrived. (An installed game on an iPhone opens it in another way, by itself.)
// Adblock Plus stops window.open on every vercel.app page, but not a link. So the second way is a link to a tiny page that says hello to the game, which then has its window. Gives the window, or a promise of it, or nothing
const early = () => {
  const page = '<title>Google</title><body style="font:18px system-ui;text-align:center;padding-top:40vh">One moment', w = navigator.standalone ? null : window.open('', '', `popup,width=500,height=600,left=${screenX + outerWidth / 2 - 250 | 0},top=${screenY + 60}`);
  if (w) w.document.write(page); if (w || navigator.standalone) return w;
  return new Promise(ok => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([page + '<script>opener.postMessage(location.href, "*")<\/script>'], { type: 'text/html' })), target: '_blank', rel: 'opener' });
    let late = false; addEventListener('message', function hello(e) { if (e.data !== a.href) return; removeEventListener('message', hello); URL.revokeObjectURL(a.href); late ? e.source.close() : ok(e.source); }); a.click(); setTimeout(() => { late = true; ok(null); }, 4000);
  });
};
$('race').hidden = $('board').hidden = !CLOUD || !location.protocol.startsWith('http'); $('race').onclick = () => cloud('race'); $('board').onclick = () => cloud('open'); $('google').onclick = () => { stay = true; cloud('google', early()); }; if ($('board').hidden) save.on = 0;

// --- runs that teach an AI skier. Only a player who said Allow sends any (save.give: 1 yes, 0 no, nothing: not asked yet), never a race. A run is its mountain and its input (Tape in core.js), under a random number (save.giver) that only this device knows. After a no, everything under that number is deleted, and the number is forgotten when that worked. RUNS is empty without `runs` in cloud/config.json: then nobody is asked
const some = n => [...crypto.getRandomValues(new Uint8Array(n))].map(v => (v + 256).toString(16).slice(1)).join('');
async function give() {
  const t = tape, r = run; tape = null; if (!t || !save.give || r.score < 100) return; t.cut();
  try {
    const z = new Uint8Array(await new Response(new Blob([new Uint8Array(t.bytes)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let s = ''; for (const b of z) s += String.fromCharCode(b);
    if (!save.giver) { load(); save.giver ||= some(16); store(); } if (!save.give) return;
    await fetch(`${RUNS}/runs/${save.giver}/${some(6)}.json?print=silent`, { method: 'PUT', body: JSON.stringify({ v: 1, rules: '/*RULES*/', seed: r.seed, from: r.from, gentle: +(r.R === GENTLE), touch: +touch, n: r.n, m: r.score, t: btoa(s) }) });
  } catch {}                                               // no internet or an old browser: this run is not sent, and the game goes on
}
async function forget() { if (!RUNS || save.give || !save.giver) return; const id = save.giver; try { if ((await fetch(`${RUNS}/runs/${id}.json`, { method: 'DELETE' })).ok) { load(); if (!save.give && save.giver === id) { delete save.giver; store(); } } } catch {} }   // tried again each time the game opens
const allow = v => { load(); save.give = v; store(); if (!v) { tape = null; forget(); } };
$('yes').onclick = () => { allow(1); $('may').close(); }; $('no').onclick = () => $('may').close(); $('may').onclose = () => { if (save.give == null) allow(0); cv.focus(); };   // closed without an answer is a no
$('give').onchange = e => allow(+e.target.checked); $('mayP').href = '/*PRIVACY*/';

// --- install as an app: Android and laptops ask through the browser; Apple has no such question, so we say where the menu is
onbeforeinstallprompt = e => { e.preventDefault(); ask = e; if (state !== 'play') screen(); };
onappinstalled = () => { ask = null; $('install').hidden = true; };
$('install').onclick = async () => {
  stay = true; if (ask) { const e = ask; ask = null; try { await e.prompt(); } catch {} $('install').hidden = !APPLE; return cv.focus(); }
  if (!APPLE) return;
  $('how').textContent = navigator.maxTouchPoints > 1 ? 'Tap Share (it may be inside the menu beside the address), then Add to Home Screen. Scores in the app start fresh.' : 'In the File menu, choose Add to Dock (needs macOS 14 or newer). Scores in the app start fresh.'; $('how').hidden = false; $('map').hidden = $('ask').hidden = true; fit();
};

// --- loop
const close = x => clamp(1 - (x - run.snow - 40) / 420, 0, 1);   // 1 = the avalanche is on you
function puff(k, o = {}) { const l = .4 + Math.random() * .5, q = Math.random; spray.push({ x: run.x - 9 + q() * 6, y: run.y + 1, z: run.z + (q() - .5) * 8, vx: run.vx * (.25 + q() * .45), vy: (16 + q() * 62) * k + run.vy * .3, vz: run.vz * .4 + (q() - .5) * 90 * k, r: .8 + q() * 2.2, t: l, life: l, a: .5 + q() * .3, id: ++puffId % 900, ...o }); if (spray.length > 260) spray.shift(); }
const crumb = (x, y, z, c, l, r, o = {}) => { const q = Math.random, a = q() * 6.28; chunks.push({ p: [x, y, z], v: [run.vx * (.55 + q() * .6), 50 + q() * 190, (q() - .5) * 230], d: unit([Math.cos(a), q() * 2 - 1, Math.sin(a)]), w: [(q() - .5) * 26, (q() - .5) * 18, (q() - .5) * 26], c, l, r, t: 1.6 + q(), ...o }); if (chunks.length > 70) chunks.shift(); };
function burst(x, y, z) { const q = Math.random; for (let i = 0; i < 22; i++) puff(1, { x, y: y + 4, z, vx: (q() - .3) * 260, vy: 60 + q() * 230, vz: (q() - .5) * 260, r: .8 + q() * 1.4, a: .9, c: [4, .3 + q() * .6, .1] }); for (let i = 0; i < 9; i++) crumb(x, y + 3, z, [4, 1.1, .12], q() * 2, .7 + q(), { hot: 1, v: [(q() - .3) * 260, 90 + q() * 220, (q() - .5) * 260] }); }   // sparks and glowing stones
function wreck(o, all) {                                // what a thing breaks into: trunks and branches, halves of a log, stones, boards
  const q = Math.random, W = WOOD, S = season(run.leg(o.x)), G = [[.02, .05, .03], [.08, .13, .035], [.1, .11, .035], [.2, .11, .025]][S];
  if (o.k === 'tree') { if (all) for (let i = 0; i < 3; i++) crumb(o.x, o.y + 12 + i * 17, o.z, W.map(v => v * .7), 8, 1.9 - i * .45); for (let i = 0; i < (all ? 12 : 5); i++) crumb(o.x + (q() - .5) * 16, o.y + 12 + q() * 45, o.z + (q() - .5) * 20, i % 3 ? G : W, 2 + q() * 4, .25 + q() * .45); }
  if (o.k === 'log') { for (const e of [-1, 1]) crumb(o.x, o.y + 6, o.z + e * o.r * .5, W.map(v => v * .6), o.r * .42, 4.2, { d: [.2, 0, 1], v: [run.vx * .8, 120, e * 90] }); for (let i = 0; i < 9; i++) crumb(o.x, o.y + 6, run.z + (q() - .5) * 16, [.26, .17, .095], 1 + q() * 3, .4 + q() * .7); }
  if (o.k === 'rock') for (let i = 0; i < (all ? 10 : 4); i++) crumb(o.x, o.y + 4 + q() * 9, o.z + (q() - .5) * 18, 0, 1, 2 + q() * 4.5, { id: q() + .01 });
  if (o.k === 'fence') { for (let i = 0; i < 9; i++) crumb(o.x + 3, o.y + 3 + q() * 17, o.z + (q() - .5) * o.r * 2, W.map(v => v * (1.1 + q())), 2 + q() * 5, .9 + q() * .6); for (const e of [-1, 1]) crumb(o.x, o.y + 9, o.z + e * o.r * .8, W, 8, .9); }
}
function drift(dt) {                                    // everything loose moves on
  const wind = run.wind(run.x) * 1.5; for (const s of spray) { const k = Math.exp(-dt * (s.g ? .3 : 1.9)); s.t -= dt; s.vx *= k; s.vz = wind + (s.vz - wind) * k; s.vy -= (s.g || 170) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.r += (s.g ? .5 : 10) * dt; } spray = spray.filter(s => s.t > 0);   // powder is slowed by the air and carried by the wind; drops of water (g) only fall
  const m = run.hill.slope(run.x), up = unit([-m, 1, 0]); for (const o of chunks) for (let n = Math.ceil(dt * 60), i = 0; i < n; i++) tumble(o, dt / n, land, up); chunks = chunks.filter(o => o.t > 0);
}
function effects() {
  const r = run, q = Math.random; if (r.boosting && !boosted) tone(150, .5, .07, 'sawtooth', 620); boosted = r.boosting; r.fast = Math.max(r.fast || 0, r.vx); if (!r.air) lift = r.x; r.leap = Math.max(r.leap || 0, r.x - lift); const gap = r.x - r.snow; r.low = Math.min(r.low || 300, gap); if (gap > 450) { r.esc = Math.min(r.esc || 300, r.low); r.low = 300; } edge += ((r.air ? 0 : r.steer) - edge) * .09; mark(r.x, r.z, !r.air, r.boosting ? 1 : 0, edge, r.skid);
  if (r.jumped) { tone(210, .13, .09, 'sine', 420); crack(1500, .1, .14); for (let i = 0; i < 10; i++) puff(.6); }
  if (r.shave) { crack(1500, .2, .2, 'bandpass'); if (!(clock - r.close < 4)) { r.close = clock; tone(330, .3, .06, 'sine', 220); for (let i = 0; i < 5 && !calm.matches; i++) puff(.6, { c: [.3, 1.1, .8], a: .35, y: r.y + 14 }); } }             // a tree or a rock went by very close
  if (r.landed) {                                         // heavier the harder you come down: a thump, packed snow that gives way, and a burst to both sides
    const w = Math.min(1, r.thud / 520); hit = .3 + .7 * w; for (let i = 0; i < 12 + 34 * w; i++) { const e = i % 2 ? 1 : -1; puff(1, { x: r.x - 6 + q() * 18, z: r.z + e * (3 + q() * 4), vx: r.vx * (.4 + q() * .5), vy: (30 + q() * 150) * (.4 + .6 * w), vz: r.vz * .4 + e * (40 + q() * 190) * (.4 + .6 * w) }); }
    tone(105, .16, .12 + .16 * w, 'sine', 40); crack(520, .22, .16 + .34 * w); crack(2600, .1, .06 + .1 * w, 'bandpass'); if (w > .7) buzz(12); if (r.landed > .45) bell(r.combo + 4);
  }
  if (r.got) { tunes = clock - tuned < 1.2 ? tunes + 1 : 0; tuned = clock; bell(tunes); for (let i = 0; i < 6; i++) puff(1, { c: [.3, 2.2, 1.6], y: r.y + 14, vx: r.vx * (.75 + q() * .3), vz: r.vz + (q() - .5) * 150, vy: r.vy + 40 + q() * 90 }); }
  if (r.rich) { for (const i of [0, 2, 4, 5, 7, 9, 10]) setTimeout(bell, i * 45, i); buzz(20); for (let i = 0; i < 26; i++) puff(1, { c: [4, 2, .2], y: r.y + 14, vx: r.vx * (.7 + q() * .5), vz: r.vz + (q() - .5) * 260, vy: r.vy + 60 + q() * 150 }); }
  if (r.goal && r.x > r.goal) { r.goal = 0; if (state === 'play') { tell('Your best so far'); crack(3200, .12, .25, 'bandpass'); } for (let i = -9; i < 10; i++) crumb(r.x, r.ground(r.x, r.z) + 26, r.bend.at(r.x) + i * r.half(r.x) / 10, i % 2 ? [.9, .9, .92] : [.85, .1, .04], 4, .9, { d: [0, 0, 1] }); }   // through the ribbon
  for (const o of r.items) { if (o.x > r.x + r.vx * .55) break; if (o.k === 'bolt' && !o.flash) { o.flash = clock; thunder(Math.hypot(o.x - r.x, o.z - r.z) / 10); burst(o.x, o.y, o.z); } }   // lightning strikes just before you arrive
  if (season(r.at) === 3 && clock > nextBolt) { nextBolt = clock + 2 + q() * 4; const o = { ...aimBolt(r), t: clock }; strikes.push(o); if (strikes.length > 5) strikes.shift(); thunder((o.far ? Math.hypot(o.x, o.y, o.z) : Math.hypot(o.x - r.x, o.z - r.z)) / 10); if (!o.far) burst(o.x, o.foot, o.z); }
  const i = r.leg(r.x + r.vx), k = r.way[i], x = r.spot(i); if (state === 'play' && k && i < 7 && !r.hi[i] && r.x < x && r.x + r.vx > x && (i < 2 || (r.z - r.bend.at(r.x)) * r.side[i] > 40)) { r.hi[i] = r.n; if (!save.met.includes(k)) load(); if (!save.met.includes(k)) { save.met.push(k); store(); r.news.push(PLACES[k][2]); tell(PLACES[k][2]); } }   // from one second away, on its side of the run. The first one nobody can miss
  if (r.hit?.k === 'stream') { hit = .8; hurt = .5; buzz(40); tone(240, .3, .16, 'sine', 70); crack(1900, .5, .5); crack(500, .35, .4); for (let i = 0; i < 70; i++) { const e = i % 2 ? 1 : -1; puff(1, { x: r.x + q() * 26, z: r.z + e * q() * 16, vx: r.vx * (.5 + q() * .7), vy: 60 + q() * 190, vz: e * (30 + q() * 170), ...(i % 3 ? { g: 620, r: .4 + q() * .9, a: .8, t: .8, life: .8 } : { r: 3 + q() * 4, a: .35 }), c: [.62, .7, .72] }); } }
  else if (r.hit) { const o = r.hit, wood = o.k === 'tree' || o.k === 'log' || o.k === 'fence', how = r.how; if (how !== 'brush') wreck(o, how === 'break'); for (let i = 0; i < ({ brush: 8, clip: 22 }[how] || 40); i++) puff(1.6, { x: o.x + (q() - .5) * 10, z: o.z + (q() - .5) * o.r * 2, y: o.y + q() * (o.k === 'tree' ? 50 : 18), r: 1.5 + q() * 4, ...(how === 'break' ? { z: r.z + (i % 2 ? 1 : -1) * (9 + q() * o.r), vz: r.vz * .6 + (i % 2 ? 1 : -1) * (50 + q() * 130) } : 0), ...(o.k === 'fire' || o.k === 'bolt' ? { c: i % 3 ? [3, .8, .1] : [.07, .06, .06] } : i % 3 === 0 ? { c: wood ? [.05, .06, .04] : [.16, .17, .2] } : 0) });
    // four grades, and each one looks and sounds different: only brushed, caught and staggering, broken through, and a real crash
    if (how === 'fall') { hit = hurt = 1; stop = .1; buzz([90, 40, 60]); tone(74, .5, .42, 'sine', 30); crack(900, .4, .62); if (wood) { crack(2400, .13, .5, 'bandpass'); setTimeout(crack, 70, 1700, .1, .3, 'bandpass'); } else crack(4200, .07, .4, 'highpass'); } else if (how === 'clip') { hurt = .6; stop = .05; buzz(45); tone(130, .2, .26, 'triangle', 52); crack(wood ? 1700 : 3000, .12, .42, 'bandpass'); crack(600, .22, .3); }
    else if (how === 'break') { hurt = .35; stop = .035; buzz(25); tone(170, .16, .12, 'triangle', 70); crack(wood ? 2600 : 1300, .14, .5, 'bandpass'); crack(600, .3, .3); } else { crack(2200, .16, .22, 'bandpass'); tone(260, .07, .05, 'triangle', 170); } }
  if (!r.air && !(r.out > 0)) {                           // what the edges throw up: a fan of snow to the outside of the turn, as big as the speed and the slide
    const v = Math.min(1, r.vx / 600), k = Math.min(1, r.skid + Math.abs(edge) * .3) * v, e = Math.sign(edge || 1); if (r.n % 5 === 0) puff(.3);
    for (let i = q() + k * 1.9 | 0; i > 0; i--) puff(1, { x: r.x - 9 + q() * 12, z: r.z - e * (2.5 + q() * 3), vx: r.vx * (.35 + q() * .4), vy: (20 + q() * 200) * k + Math.max(0, r.vy * .3), vz: r.vz * .3 - e * (40 + q() * 260) * k, r: .7 + q() * 2.4 * (.5 + k), a: .35 + q() * .4 });
    if (r.down && r.n % 2) puff(.7, { vx: r.vx * 1.15, x: r.x + 8, vz: (q() - .5) * 200 }); if (r.boosting && r.n % 2) puff(.9);
  }
  const near = close(r.x);                               // snow dust blown past you when the avalanche is close
  if (state === 'play' && near > .15 && q() < near * .6) { const l = .6 + q() * .5, s = q() < .5 ? -1 : 1; spray.push({ x: r.x - 130 + q() * 60, y: r.y + 14 + q() * 50, z: r.z + s * (26 + q() * 80), vx: r.vx * 1.35 + 80, vy: r.vy * .6 + 20, vz: s * -14, r: 5 + q() * 10, t: l, life: l, a: .32, id: ++puffId % 900 }); }
}
let stop = 0, eve, tick = 0, boosted = false, hurt = 0, edge = 0, lift = 0;   // hurt: how hard something was hit; edge: how far the skis stand on their edges, to the left or right; lift: where the skis left the snow
const PANES = [...document.querySelectorAll('button:not(#google),#gap,#fuelbar,#dist,#tip,#pads i')].filter(e => !e.closest('dialog')).map(e => [e, getComputedStyle(e).borderTopLeftRadius]);
let spots = [], look = 0, shade = [0, 0, 0, 0], awake = 0;   // spots: where the panels are; shade: how dark it is behind the words; awake: until when a paused game goes on drawing
// In index.html, lit: the panels are drawn with the picture, scene.js, 'panel'. The page only holds the words, and what is under an open window hides. The note stands here, because the build takes comments out of the code only
function panes() {                                      // The panels are drawn with the picture (scene.js), so it must know where they are. Looked up five times a second, in every picture while something moves, and before the page changes, because then the browser already knows
  if (!view || look-- > 0) return; look = 11; document.documentElement.dataset.sea = season(run.at); const ask = [...document.querySelectorAll('dialog[open]')].pop(), own = ask?.id === 'tuner', wide = innerWidth > 700, H = cv.clientHeight, see = e => e ? +getComputedStyle(e).opacity : 1; spots = [];
  for (const [e, c] of own ? [[ask.firstElementChild, '10px'], ...PANES.filter(([e]) => e.closest('#pads'))] : ask ? [[ask, '10px']] : PANES) { const q = e.getBoundingClientRect(), w = q.width / 2, h = q.height / 2, a = w && see(e) * see(e.closest('#panel,#pads')); if (a > 0) spots.push([[q.x + w, H - q.y - h, w, h], [c.endsWith('%') ? w : parseFloat(c), e.id === 'l3' ? 1 : 0, a]]); }
  if (clock < awake) look = 0;
  shade = ask ? [0, 0, 0, own ? .55 : .72] : state === 'play' ? [0, 0, .6, 0] : [wide ? .9 : 0, wide ? 0 : eve ? .7 : .85, .6, 0];
}
if (gl) new MutationObserver(() => { document.body.classList.toggle('asks', !!document.querySelector('dialog[open]')); redraw(); wake(); }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open'] });   // a window opened or closed: what is under it hides, and even a paused game draws the new panels
const redraw = () => { look = 0; awake = clock + .5; }; for (const e of ['scroll', 'transitionrun']) addEventListener(e, redraw, true);   // while something moves or fades the panels go with it
function draw(a, dt, more) {
  const r = run, x = lerp(prev.x, r.x, a), z = lerp(prev.z, r.z, a), over = state === 'over' ? clock - overAt : 0;
  render({ x, z, y: Math.max(lerp(prev.y, r.y, a), r.ground(x, z)), vx: r.vx, vy: r.vy, vz: r.vz, air: r.air && r.flight > .03, slope: r.slope(r.x, r.z), steer: r.steer, tuck: r.tucked > 0, brake: r.down, boosting: r.boosting, ram: r.ram, fuel: r.fuel, combo: Math.min(4, r.combo), wear: shop < 0 ? save.wear : shop, shop: shop >= 0, lock: shop > rank(save.sum), out: r.out, tumble: r.R.tumble, safe: r.safe, n: r.n, reel: r.reel, thud: r.thud, hit, hurt, shake: save.set?.shake !== 0, t: clock, dt, snow: r.snow, over, title: state === 'title', near: state === 'title' ? 0 : close(r.x), puffs: spray, eve, goal: r.goal, chunks, strikes, sky: r.sky, panes: spots, shade, hi: r.hi, met: save.met, all: save.met[5] && !r.news[0], items: r.items, sparks: r.sparks, ramps: r.ramps, calm: calm.matches, fade: clamp(1 - (clock - born) / .45, 0, 1) ** 2, ...more }); hit = hurt = 0;
}
const TIPS = [['turn', ['left', 'right'], 'Turn', 'Slide a finger to turn'], ['fast', ['up'], 'Go faster', 'Push up: faster, down: slower'], ['jump', ['jump'], 'Jump. Hold it to jump higher', 'Tap the big button to jump'], ['boost', ['boost'], 'Booster. It breaks trees too', 'Tap Boost. Tap again to stop'], ['']], FLEE = ['flee', ['boost'], 'Boost away!', 'Boost away!'], WADE = ['stream', ['jump'], 'Stream ahead: jump', 'Stream ahead: jump'], text = (id, t) => [id, [], t, t];
function learn() {                                      // each tip stays until you have done it once
  const r = run, did = { turn: Math.abs(r.steer) > .3, fast: r.n > 200 && (touch ? !!stick && stick.up : r.up), jump: r.jumped, boost: r.boosting };
  for (const [q] of TIPS) if (did[q] && !save.knows.includes(q) && (learnt[q] = (learnt[q] || 0) + 1) > ({ jump: 0, turn: 20 }[q] ?? 40)) { load(); save.knows.push(q); store(); }
  if (r.at > leg) { leg = r.at; const n = SEASONS[season(leg)][0], y = (leg + 3) / 4 | 0; tell(leg < 2 ? PLACES[1][0] : n + (y > 1 ? ', year ' + y : '') + ': ' + PLACES[r.way[leg]][0]); if (leg > 1 && leg < 5) { load(); if (leg > save.sea) { save.sea = leg; turned = n; store(); } } }
  const w = rank(all()); if (w > rank(save.sum) && !r.wear) { r.wear = WEARS[w][1]; load(); save.wear = w; store(); tell('New outfit: ' + r.wear); }
  const S = SEASONS[season(leg)], fresh = S[3] && !save.knows.includes(S[0]); if (fresh && clock - saidAt > 9) { load(); save.knows.push(S[0]); store(); }
  const water = r.items.find(o => o.k === 'stream' && o.x > r.x - 5 && !o.done), wade = water && water.x - r.x < r.vx * 1.45 + 40 && !r.out; if (wade && !water.told) { water.told = 1; tone(660, .1, .16, 'triangle'); setTimeout(tone, 130, 660, .16, .16, 'triangle'); }   // a stream is announced a second and a half before you reach it, with two short tones
  const h = r.hints ??= {}, turn = t => (h[t[0]] | 0) / (t[1] ? 600 : 1800) | 0, gap = r.x - r.snow, i = r.leg(r.x + 1300), x = r.spot(i), k = wade ? !r.air && WADE : gap < 300 && gap > 50 && r.fuel > r.R.least && !r.boosting && !r.out ? FLEE : r.how === 'fall' && r.n - r.woe[1] < 240 ? text(r.woe[0], FATE[r.woe[0]]) : clock - saidAt < 3 ? text(said, said) : fresh ? text(S[3], S[3]) : x > r.x && x < r.x + 1300 && r.way[i] && save.met.length < 2 && !save.met.includes(r.way[i]) ? text('who', 'Who is that? Ski close') : TIPS.filter(t => !save.knows.includes(t[0]) && !(t[1] && h[t[0]] > 1799)).sort((a, b) => turn(a) - turn(b))[0], tip = $('tip');
  if (r.n > 60) h[k[0]] = -~h[k[0]]; if (!k[1] || r.n < 60) return tip.classList.add('off');   // five seconds for each tip that is not done yet, then fifteen quiet ones; three rounds in a run at most. h: for how many steps each was shown in this run
  if (tip.dataset.k !== k[0] + touch) { tip.dataset.k = k[0] + touch; tip.innerHTML = touch ? k[3] : [...k[1].map(a => kbd(keyOf(a))), k[2]].join(' '); redraw(); } tip.className = k === WADE || k === FLEE ? 'warn' : ''; tip.hidden = false;
}
const learnt = {}, gauge = { fuel: 0, near: 0 };        // what the two bars show: they follow the real values on springs
const put = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };   // what changes in every frame has its own layer (will-change in index.html), so the browser does not paint whole panels again
function hud(fast) {                                    // fast: in a run the words change 12 times a second, not in every picture. New words make the browser lay out the page again, on a slow phone that was the most expensive thing of all
  const r = run, gap = Math.max(0, r.x - r.snow), near = clamp(1 - gap / r.R.gapMax, 0, 1), hot = gap < 300, f = gauge.fuel.toFixed(3), pct = Math.round(gauge.fuel * 100) + '%'; if (!fast || !(tick++ % 5)) { put('kmh', '' + Math.round(r.vx * .36)); put('gems', '' + r.lit); put('hops', '' + r.flights); put('pct', pct); put('pctb', pct); put('dist', state === 'play' || state === 'pause' ? m(r.score) : ''); put('gapT', `${foe()} ${Math.round(gap / 10)} m`); put('next', next()); }
  $('gap').className = hot ? 'hot' : ''; $('fill').style.transform = `scaleX(${gauge.near.toFixed(3)})`;
  $('fuel').style.transform = `scaleX(${f})`; $('fuelbar').className = $('bb').className = r.boosting ? 'on' : r.fuel > r.R.least ? 'ready' : ''; $('bb').style.setProperty('--f', Math.round(f * 120) * 3 + 'deg'); $('bj').className = r.jumpKey ? 'in' : '';
}
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, .1); last = now;   // a frame's time can be older than wake()'s
  panes(); const go = stop > 0 && !calm.matches ? .04 : 1; stop -= dt;   // a hit holds the picture for a few hundredths of a second: that is what makes it feel heavy
  clock += dt; acc += dt * go * (state === 'play' ? clamp(.1 + (clock - back0) / .9, 0, 1) : 1); pace += (dt - pace) * dt * 3;
  if (pace > (best < 0 ? cap * 1.15 : level > 2 ? .0235 : .0205) && clock > 1.5 && document.hasFocus()) slow += dt; else slow = was = 0;   // a window in the background gets few frames: that says nothing about this device
  if (slow > (best < 0 ? 4 : 1.6)) {                            // more than a second under about 49 frames a second: a lighter picture, two steps at once under about 37. The last step costs the grass and the mist, so it is never skipped to, and is taken only under about 43
    if (best < 0) { best = ~best; level = LEVELS.length - 1; targets(); }   // it was no limit of the screen after all, only a busy moment: the lightest picture, and a better one is tried at the next run
    else if (level < LEVELS.length - 1) { was = was || pace; level = Math.min(LEVELS.length - 1, level + (pace > .027 && !trial && level < 2 ? 2 : 1)); if (trial && clock - born < 6) best = level; trial = false; targets(); }   // the better picture failed at once: stay with this one
    else { if (was && pace > was * .94 && pace < .08) { cap = pace; level = best; best = ~best; targets(); } was = 0; }   // the lightest picture is no faster, so the screen itself is limited (battery saver): go back to the good one and stay there while the pace holds (best below 0 means that). Above .08 the pace says nothing (dt stops at .1): stay with the lightest
    slow = 0;
  }
  while (acc >= STEP) {
    acc -= STEP; if (state !== 'play' && state !== 'title') continue;
    if (state === 'title') { run.bot(); if (shop >= 0) { run.press('boost', false); for (const g of run.sparks) g.on = 0; } } else { drive(); tape?.mark(); }
    prev = { x: run.x, y: run.y, z: run.z }; run.step(); effects(); if (state === 'play') learn();
    if (state === 'title' && (run.dead || run.x > STARTS[Math.max(1, run.from) + 1] - 2700)) start(run.seed + 1, undefined, save.sea); else if (run.dead) finish();   // the demo stops before the next season comes into sight
  }
  spring(gauge, 'fuel', run.fuel, 16, dt); spring(gauge, 'near', clamp(1 - (run.x - run.snow) / run.R.gapMax, 0, 1), 9, dt);
  drift(dt * go); hud(state === 'play'); blow(); draw(state === 'over' ? 1 : acc / STEP, dt);
  if (clock > awake && (state === 'pause' || document.hidden || $('card').open || (state === 'over' && clock - overAt > 40))) { looping = false; return; }   // rest: save the battery
  requestAnimationFrame(frame);
}
function wake() { if (looping) return; looping = true; last = performance.now(); requestAnimationFrame(frame); }

if (gl) {
  level = best = matchMedia('(pointer: coarse)').matches ? 1 : 0; trial = best > 0; if (innerWidth * innerHeight * devicePixelRatio ** 2 > 15e5) level = Math.max(1, best); boot(); start(4, undefined, save.sea); for (let i = 0; i < 700; i++) { run.bot(); run.step(); mark(run.x, run.z, !run.air, run.boosting ? 1 : 0); } prev = { x: run.x, y: run.y, z: run.z };
  new ResizeObserver(() => { targets(); slow = 0; pads(); fit(); draw(state === 'over' ? 1 : acc / STEP, 0); }).observe(cv); screen(); cv.focus({ preventScroll: true }); wake();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gone = performance.now(); document.body.classList.remove('lit'); pause(); }); cv.addEventListener('webglcontextrestored', () => { boot(); wake(); });
} else screen();
if (RUNS && gl) save.give == null ? $('may').showModal() : forget();   // here, because what hides the page under a window must be watching already
requestAnimationFrame(() => performance.mark('playable'));

// sw.js keeps the page for offline play. Browsers allow it only on https or localhost. It asks for a new version at once, each time the game opens or comes back to the screen: a phone may never close a game, and stops it before Chrome's own later question. With no internet it asks again every 15 seconds
let kept, again, newer = false, stay = false;               // stay: a sign-in or the install question is open, so the page must not go away by itself
const sw = navigator.serviceWorker, askNew = () => { clearTimeout(again); kept?.update().catch(() => again = setTimeout(askNew, 15e3)); }, arrived = async e => { const k = (await caches.keys()).filter(k => k.startsWith('aurora-ski-')), me = document.querySelector('meta[name=version]').content; newer = k.some(k => k !== me) && (!!e || !k.includes(me)); if (!newer && k.length > 1) setTimeout(arrived, 1e3); soon(); };   // the browser says so (e) while the old copy is still being deleted; without e, a newer one is here when only another version is kept. With both there it looks again: a quick phone can have the new one before this script runs, and then nobody says so
if (sw) sw.oncontrollerchange = arrived;
function renew() { if (!newer || document.querySelector('dialog[open]') || Date.now() - (sessionStorage.renewed || 0) < 6e4) return false; sessionStorage.renewed = Date.now(); location.reload(); return true; }   // at most once a minute: for a short time a host can send the old and the new version in turn
function soon() { if (state === 'title' && !stay) renew(); }   // never in a run; after one, the next press brings the new version
addEventListener('load', async () => { try { if (gl) { kept = await sw.register('sw.js'); askNew(); await arrived(); } } catch {} if (save.on) cloud('sync'); if (location.hash[5]) cloud('race'); });   // #code: a friend sent a link to a room
