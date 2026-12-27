// The leaderboard and the optional sign-in. The game fetches this file only when somebody opens the board or is signed in, so everybody else never pays for it.
// Google and Firebase check who somebody is: passwords go from the browser straight to them and are never kept by the game. Scores are written with plain requests; what is allowed is decided by database.rules.json.
const Cloud = (() => {
  const C = /*CONFIG*/{}, SDK = 'https://www.gstatic.com/firebasejs/13.5.1/', TOP = 20;
  let F, auth, me = null, name = '', tab = 'day', view = '', busy = false, box, turn = 0, shown = '', ask = 0, win = false;   // ask: the newest press of the Google button; win: Google's window is open; F: Firebase's sign-in functions; me: who is signed in; view: which form is open; shown: what the lower half was last drawn for
  // This file always comes from the server, so it also reaches a device that kept an old game and does not change it by itself. Then the old copy goes and the page loads again: only when the server really has the new page, at most once a minute, never in a run
  const V = 'aurora-ski-/*VERSION*/', have = document.querySelector('meta[name=version]').content;
  async function fresh() {
    if (have === V || Date.now() - (sessionStorage.renewed || 0) < 6e4) return false;
    try {
      const r = await fetch('./', { cache: 'no-store', signal: AbortSignal.timeout(15000) }); if (!(await r.text()).includes(V) || state === 'play' || state === 'pause') return false; sessionStorage.renewed = Date.now();
      for (const k of await caches.keys()) if (k.startsWith('aurora-ski-')) await caches.delete(k); await (await navigator.serviceWorker.getRegistration())?.unregister(); location.reload(); return true;
    } catch { return false; }
  }
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
  const db = async (at, method = 'GET', body, own = true, query = '') => {
    const key = own ? 'auth=' + await me.getIdToken() : '', r = await fetch(`${C.databaseURL}/${at}.json?${[key, query].filter(Boolean).join('&')}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Object.assign(Error('database ' + r.status), { code: 'db/' + r.status }); return r.json();
  };
  const WORDS = {
    'invalid-credential': 'That email and password do not match. If you have no account yet, press Create account.', 'email-already-in-use': 'This email already has an account. Press Sign in. If you used Google before, use Google again.',
    'weak-password': 'Use a longer password, at least 8 characters.', 'invalid-email': 'Write a whole email address, like name@example.com.', 'popup-closed-by-user': 'The Google window was closed before it was done.', 'cancelled-popup-request': '',
    'popup-blocked': 'Pop-ups are blocked here, often by an ad blocker. Allow them for this page and press again, or use your email.', 'too-many-requests': 'Too many tries. Wait a few minutes, then try again.', 'network-request-failed': 'No internet. Your runs stay on this device and go up next time.', 'user-disabled': 'This account has been closed.',
  }; WORDS['wrong-password'] = WORDS['user-not-found'] = WORDS['invalid-credential'];
  const why = e => { const c = String(e.code || '').replace(/^auth\//, ''); return c in WORDS ? WORDS[c] : e instanceof TypeError || e.name === 'TimeoutError' || !navigator.onLine ? WORDS['network-request-failed'] : c.startsWith('db/') ? 'The leaderboard did not take that. Please try again later.' : 'Google sign-in does not work in this window. Use your email, or open the game in your normal browser.'; };
  const tellMe = t => { if (box) box.querySelector('[role=status]').textContent = t; };

  // --- who is it
  const ready = () => F ||= Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js')]).then(([A, B]) => new Promise(ok => { auth = B.getAuth(A.initializeApp(C)); const stop = B.onAuthStateChanged(auth, async u => { me = u; stop(); ok(B); }); })).catch(e => { F = null; throw e; });
  const note = () => { load(); if (me && save.who && save.who !== me.uid) save = { mute: save.mute, pads: save.pads, set: save.set, knows: save.knows, day: 0, best: 0, runs: [], top: 0, sea: 0, met: [] }; save.on = me ? 1 : 0; if (me) save.who = me.uid; store(); };   // somebody else used this device before: their progress is not yours
  async function entered(u) {                          // signed in just now
    me = u; note();
    const mine = await db('users/' + u.uid); name = mine?.n || ''; view = name ? '' : 'name'; if (name) await sync(); if (state === 'title') screen();
  }
  // Progress goes both ways: the best of this device and of the account. The database refuses a worse score, so what is there is read first
  async function sync() {
    await ready(); note(); if (!me) return;                // the site around the game can sign people in and out too
    const day = dayNumber(), uid = me.uid, [mine, today] = await Promise.all([db('users/' + uid), db(`day/${day}/${uid}`)]); name = mine?.n || name; if (!name) return;
    load(); save.top = Math.max(save.top, mine?.top || 0, today?.s || 0); save.sea = Math.max(save.sea, mine?.sea || 0); save.sum = Math.max(save.sum, mine?.sum || 0); for (const k of mine?.met || '') if (!save.met.includes(+k)) save.met.push(+k);
    if (today && save.day !== day) { save.day = day; save.best = 0; save.runs = []; } if (save.day === day) save.best = Math.max(save.best, today?.s || 0); store();
    const s = save.day === day ? save.best : 0, put = { [`users/${uid}/n`]: name, [`users/${uid}/top`]: save.top, [`users/${uid}/sea`]: save.sea, [`users/${uid}/sum`]: save.sum, [`users/${uid}/met`]: [...save.met].sort().join('') };
    if (save.top) put['best/' + uid] = { n: name, s: save.top }; if (s) { put[`day/${day}/${uid}`] = { n: name, s }; put[`users/${uid}/days/${day}`] = true; }
    await db('', 'PATCH', put);
  }

  // --- the window: the same dark glass as the rest of the game, a list, and your part below or beside it
  const CSS = `.club{-webkit-user-select:none;user-select:none;width:min(480px,calc(100vw - 20px));max-width:none;max-height:none;padding:0;margin:auto;text-align:left}
.club .in{display:flex;flex-direction:column;max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain;padding:16px;scrollbar-width:thin;scrollbar-color:#ffffff40 #0000}
.club .in>*{flex:none}.club .in>ol{flex:0 1 auto}
.club .bar{display:flex;align-items:center;gap:10px;background:none;overflow:visible}.club h2{margin:0;flex:1}.club p{margin:0 0 12px}.club button:disabled{opacity:.5}
.club .tabs{display:flex;gap:6px;margin:12px 0}.club .tabs button{flex:1;padding:0 8px}.club .tabs button[aria-pressed=true]{background:var(--ink);color:#0b1526}
.club ol{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff40 #0000;list-style:none;margin:0;padding:0;min-height:138px;background:#050b1780;border-radius:6px}
.club li{display:flex;align-items:center;gap:12px;height:44px;padding:0 14px;border-bottom:1px solid #ffffff14}
.club li span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;unicode-bidi:plaintext}.club li b{font-variant-numeric:tabular-nums;white-space:nowrap}
.club li i{flex:none;font-style:normal;width:24px;text-align:right;color:var(--dim);font-variant-numeric:tabular-nums}.club li.m{font-weight:700}.club li.m i{color:var(--ink)}
.club li small{display:block;font-size:13px;font-weight:400;line-height:1.2;color:var(--dim);overflow:hidden;text-overflow:ellipsis}
.club li.me{position:sticky;top:0;bottom:0;z-index:1;line-height:1.2;background:#24405f}
.club .who{margin-top:14px;padding-top:14px;border-top:1px solid var(--rim)}
.club .btns{display:flex;flex-wrap:wrap;gap:8px}.club .btns button{flex:1 1 auto}.club .who .g{display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;color:#1f1f1f}.club .g svg{width:20px;height:20px;stroke:none}
.club label{display:block;font-size:15px;font-weight:600;margin:0 0 10px}.club input{display:block;width:100%;height:46px;margin-top:4px;padding:0 12px;border:1px solid #ffffff73;border-radius:6px;background:#050b17;color:var(--ink);font:inherit;font-weight:400;font-size:16px;-webkit-user-select:text;user-select:text}
.club .name{display:block;font-size:26px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;unicode-bidi:plaintext}
.club .small{font-size:14px;color:var(--dim);margin:12px 0 0}.club a{color:#a9d0ff}.club [role=status]{min-height:1.45em;margin:8px 0 0;color:#ffd9a0;font-weight:600}.club .who .plain{background:none;border-color:#0000;text-decoration:underline;text-underline-offset:4px}
@media(max-width:350px){.club .tabs button{font-size:14px;padding:0 2px}}
@media(max-height:620px){.club .in{padding:10px 12px}.club .tabs{margin:7px 0}.club .who button{padding:0 9px}.club p,.club label{margin-bottom:8px}}
@media(min-width:600px){.club{width:min(820px,calc(100vw - 40px))}.club .in{display:grid;grid-template:auto auto minmax(0,1fr)/minmax(0,1.35fr) minmax(0,1fr);column-gap:20px}.club .bar{grid-column:1/3}.club .side{grid-area:2/2/4/3}.club ol{min-height:184px}.club .who{margin-top:12px;padding-top:0;border:0}}`;
  const act = job => async e => { e?.preventDefault?.(); if (busy) return; busy = true; tellMe('One moment'); lock(); let say = ''; try { say = await job(e) || ''; } catch (x) { say = why(x); } busy = false; paint(true); tellMe(say); };
  const lock = () => { for (const b of box.querySelectorAll('.who button')) b.disabled = busy; };
  const hush = () => tellMe(win && !view && !me ? 'Finish in the Google window. If you cannot see it, press Sign in with Google again.' : '');
  const realOpen = window.open; let pop = null, placed = false, presses = 0;   // pop: the window that opened at the press; placed: Google's page is in it
  async function google(w) {                            // Google's window can end up behind this one, so nothing is locked while it is open: another press closes it and opens a new one, and email works too
    const n = ++presses; if (w instanceof Promise) tellMe('One moment'); w = await w; if (busy || n !== presses) return w?.close(); pop?.close(); pop = w; hush(); if (win && !placed) return;   // the sign-in code is still on its way: it will use the newest window
    const mine = ++ask; win = true; placed = false; hush(); let u, say = '';
    try {
      const B = await ready(); window.open = (...a) => { window.open = realOpen; placed = true; if (!pop) return realOpen.apply(window, a); try { pop.location.replace(a[0]); } catch {} return pop; };   // Firebase asks for a window here and gets the one that is open already
      u = (await B.signInWithPopup(auth, new B.GoogleAuthProvider())).user;
    } catch (x) { say = why(x); }
    if (mine === ask) { win = false; window.open = realOpen; pop?.close(); pop = null; } if (u) act(async () => { await entered(u); return welcome(); })(); else if (mine === ask && !view && !me) tellMe(say);
  }
  const btn = (text, job, cls = '') => el('button', { type: 'button', textContent: text, className: cls, onclick: job });
  const go = v => () => { view = v; paint(); hush(); box.querySelector('.who input')?.focus(); };
  const small = () => el('p', { className: 'small' }, 'Only the name you choose and your metres are public. ', el('a', { href: C.privacy, target: '_blank', rel: 'noopener', textContent: 'Privacy' }), '. Version ' + have.slice(11, 17));

  function who() {                                      // the lower half: sign in, choose a name, or your account
    if (me && (view === 'name' || !name)) {
      const i = el('input', { value: name, maxLength: 20, minLength: 2, required: true, autocomplete: 'nickname' });
      return [el('form', { onsubmit: act(async () => { const n = i.value.trim().replace(/\s+/g, ' '); if (!/^[^<>]{2,20}$/.test(n)) return 'Choose a name of 2 to 20 letters, without < or >.'; await db(`users/${me.uid}`, 'PATCH', { n }); name = n;   // the name stands beside each score, so sync writes the scores of today and ever again
         view = ''; await sync(); return 'Your best runs are on the board now.'; }) }, el('label', {}, 'Name on the board', i), el('p', { className: 'small', style: 'margin:0 0 12px', textContent: 'Everybody can see it, so it does not have to be your real name.' }), el('div', { className: 'btns' }, el('button', { textContent: 'Save name' })))];
    }
    if (me && view === 'delete') return [el('p', { textContent: `This removes your account, your name and all your scores from the board${C.wipe ? ', and your likes and projects on this site' : ''}. It cannot be undone. What is on this device stays.` }), el('div', { className: 'btns' }, btn('Delete for good', act(wipe)), btn('Keep it', go('')))];
    if (me) return [el('p', {}, 'You are on the board as ', el('b', { className: 'name', textContent: name }), 'Your seasons, friends and best runs follow you to every device you sign in on.'), el('div', { className: 'btns' }, btn('Change name', go('name')), btn('Sign out', act(async () => { await (await F).signOut(auth); me = null; name = ''; note(); return 'Signed out. Your progress stays on this device.'; })), btn('Delete account', go('delete'), 'plain')), small()];
    if (view === 'email') {
      const mail = el('input', { type: 'email', autocomplete: 'email', required: true }), pass = el('input', { type: 'password', autocomplete: 'current-password', minLength: 8 });
      const enter = make => act(async () => { if (!mail.checkValidity()) return WORDS['invalid-email']; if (pass.value.length < 8) return make ? WORDS['weak-password'] : 'Write your password. It has at least 8 characters.'; const B = await ready(), r = await B[make ? 'createUserWithEmailAndPassword' : 'signInWithEmailAndPassword'](auth, mail.value.trim(), pass.value); await entered(r.user); return welcome(); });
      return [el('form', { onsubmit: enter(false) }, el('label', {}, 'Email', mail), el('label', {}, 'Password, at least 8 characters', pass), el('div', { className: 'btns' }, el('button', { textContent: 'Sign in' }), btn('Create account', enter(true)))), el('div', { className: 'btns', style: 'margin-top:8px' }, btn('Forgot password', act(async () => { if (!mail.checkValidity()) return 'Write your email first, then press Forgot password.'; await (await ready()).sendPasswordResetEmail(auth, mail.value.trim()); return 'If this email has an account, a message to set a new password is on its way. Look in the spam folder too.'; }), 'plain'), btn('Back', go(''), 'plain')), small()];
    }
    const g = btn('', () => google(early()), 'g'); g.innerHTML = $('google').innerHTML;   // the same words and picture as on the title
    return [el('p', { textContent: (save.top ? 'Sign in to put your ' + m(save.top) + ' on the board' : 'Sign in to be on the board') + ' and to keep your progress on all your devices. The game works the same without it.' }), el('div', { className: 'btns' }, g, btn('Use email', go('email'))), small()];
  }
  const welcome = () => view === 'name' ? '' : `Welcome back, ${name}.`;
  async function wipe() {                               // scores first, then the account: afterwards nobody could remove them
    if (Date.now() - new Date(me.metadata.lastSignInTime) > 24e4) { await (await F).signOut(auth); me = null; name = ''; view = ''; note(); return 'Please sign in once more, so we know it is you. Then press Delete account again.'; }
    const uid = me.uid, mine = await db('users/' + uid), gone = { ['users/' + uid]: null, ['best/' + uid]: null }; for (const d in mine?.days) gone[`day/${d}/${uid}`] = null; if (C.wipe) Object.assign(gone, await (await import(new URL(C.wipe, location))).default(uid, db));   // the site around the game may keep more under the same account
    await db('', 'PATCH', gone); await (await F).deleteUser(me); me = null; name = ''; view = ''; load(); delete save.who; save.on = 0; store(); return 'Your account and your scores are deleted.';
  }
  async function rows() {                               // the upper half: the board itself
    const list = box.querySelector('ol'), mine = ++turn, line = (...k) => el('li', {}, ...k), say = t => list.replaceChildren(line(el('span', { textContent: t, style: 'white-space:normal' }))); if (!list.children[0]) say('Fetching the board');
    try {
      const day = dayNumber(), data = await db(tab === 'day' ? 'day/' + day : 'best', 'GET', undefined, false, `orderBy="s"&limitToLast=${TOP}`) || {}; if (mine !== turn) return;
      const all = Object.entries(data).sort((a, b) => b[1].s - a[1].s), place = all.filter(([, r]) => r.s >= (tab === 'day' ? bestOn(day) : save.top)).length + 1, row = (i, n, s, own, ahead, hint) => { const l = line(el('i', { textContent: i }), el('span', { textContent: n }, hint || own && ahead ? el('small', { textContent: hint || `${m(ahead.s - s)} behind ${ahead.n}` }) : null), el('b', { textContent: m(s) })); l.className = (i && i < 4 ? 'm ' : '') + (own ? 'me' : ''); return l; }, s = tab === 'day' ? bestOn(day) : save.top;
      if (!all.length) return say(tab === 'day' ? "Nobody has skied today's mountain yet. Be the first." : 'No runs yet. Be the first.');
      list.replaceChildren(...all.map(([u, r], i) => row(i + 1, r.n, r.s, u === me?.uid, all[i - 1]?.[1]))); if (s && !(me && me.uid in data)) list.append(row('', me ? name || 'You' : place <= TOP ? 'You' : 'You, not signed in', s, true, all.at(-1)[1].s > s && all.at(-1)[1], place <= TOP && !(me && name) && `${me ? 'Choose a name' : 'Sign in'} to take place ${place}`));
    } catch (e) { if (mine === turn) say(why(e)); }
  }
  function paint(move) {                                // the form is drawn again only when something changed, or half-written text would be lost
    if (!box?.open) return; const now = [view, me?.uid, name].join(), half = box.querySelector('.who'); for (const b of box.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', b.value === tab); if (now !== shown) { shown = now; half.replaceChildren(...who()); if (move) half.querySelector('input,button')?.focus(); } lock(); rows();
  }
  let dressed = false; const dress = () => { if (!dressed) document.head.append(el('style', { textContent: CSS })); dressed = true; };
  function open() {
    if (!box) {
      dress(); const pick = (value, textContent) => el('button', { type: 'button', value, textContent, onclick: () => { tab = value; box.querySelector('ol').replaceChildren(); paint(); } });
      box = el('dialog', { id: 'club', className: 'club' }, el('div', { className: 'in' }, el('div', { className: 'bar' }, el('h2', { id: 'clubT', textContent: 'Leaderboard' }), btn('Close', () => box.close())), el('div', { className: 'tabs' }, pick('day', "Today's mountain"), pick('best', 'Best ever')), el('ol'), el('div', { className: 'side' }, el('div', { className: 'who' }), el('p'))));
      box.setAttribute('aria-labelledby', 'clubT'); box.querySelector('p:last-child').setAttribute('role', 'status'); box.onclose = () => { view = ''; cv.focus(); if (state !== 'play') screen(); }; box.onclick = e => { if (e.target === box) box.close(); }; document.body.append(box);
    }
    shown = ' '; box.showModal(); paint(); hush();
    ready().then(async () => { if (me && !name) await entered(me); else if (me) await sync(); }).catch(e => { const t = why(e); if (!busy && t !== WORDS['network-request-failed']) tellMe(t); }).then(() => { if (!busy) paint(); });   // the sign-in code comes now, because a browser opens Google's window only right after a press
  }
  return { kit: { C, SDK, have, el, btn, fresh, dress, name: () => name }, open: async () => { if (!await fresh()) open(); }, google: w => { open(); google(w); }, sync: async () => state === 'title' && (typeof stay === 'undefined' || !stay) && await fresh() || sync().then(() => { if (state === 'title') screen(); }).catch(() => {}) };   // a failed sync is no loss: the next run tries again
})();
