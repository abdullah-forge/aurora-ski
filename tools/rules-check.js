// Tests cloud/database.rules.json against Firebase's own database emulator on this computer (needs Java and the emulator's jar file, which the Firebase tools download).
// The first Java option keeps Java away from socket files in the temp folder, which fail on some Windows computers.
// Usage: node tools/rules-check.js [port]
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const port = process.argv[2] || 9010, dir = path.join(os.homedir(), '.cache/firebase/emulators'), jar = fs.existsSync(dir) && fs.readdirSync(dir).find(f => /^firebase-database-emulator.*jar$/.test(f));
if (!jar) { console.log('No emulator found in ' + dir); process.exit(1); }
const B = `http://127.0.0.1:${port}/`, NS = 'ns=aurora-test-default-rtdb', b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), T = Math.floor(Date.now() / 1000);
const token = uid => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: 'https://securetoken.google.com/aurora-test', aud: 'aurora-test', sub: uid, user_id: uid, iat: T, exp: T + 3600, auth_time: T, firebase: { sign_in_provider: 'password', identities: {} } })}.`;
const call = async (method, at, body, uid, query = '') => { const r = await fetch(`${B}${at}.json?${NS}${uid ? '&auth=' + token(uid) : ''}${query}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }); return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) }; };
let bad = 0; const check = (name, ok, more) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ': ' + JSON.stringify(more)}`); };
const yes = async (name, ...a) => { const r = await call(...a); check(name, r.ok, r); return r; }, no = async (name, ...a) => { const r = await call(...a); check('refused: ' + name, r.status === 401 || r.status === 400, r); };
(async () => {
  const java = spawn('java', ['-Djdk.net.unixdomain.tmpdir=/none', '-jar', path.join(dir, jar), '--host', '127.0.0.1', '--port', port], { stdio: 'ignore' }), stop = code => {
    java.pid && (process.platform === 'win32' ? spawnSync('taskkill', ['/pid', java.pid, '/t', '/f']) : java.kill());   // on Windows java starts a second java, and both must go
    process.exit(code);
  }; setTimeout(() => { console.log('FAIL too slow'); stop(1); }, 55000);
  if (await fetch(B).then(() => true, () => false)) { console.log(`Port ${port} is in use: give another one`); stop(1); }
  for (let i = 0; i < 80; i++) { try { await fetch(B + `.json?${NS}`); break; } catch { await new Promise(r => setTimeout(r, 250)); } }
  const put = await fetch(`${B}.settings/rules.json?${NS}`, { method: 'PUT', headers: { authorization: 'Bearer owner' }, body: fs.readFileSync(path.join(__dirname, '../cloud/database.rules.json'), 'utf8') }); check('the rules load', put.ok, await put.text());
  const D = Math.floor(Date.now() / 864e5), top = "&orderBy=%22s%22&limitToLast=20", ann = { n: 'Ann', s: 900 };
  await yes('a player writes a run for today', 'PUT', `day/${D}/ann`, ann, 'ann'); await yes('a better run replaces it', 'PUT', `day/${D}/ann`, { n: 'Ann', s: 1200 }, 'ann');
  await no('a worse run', 'PUT', `day/${D}/ann`, { n: 'Ann', s: 500 }, 'ann'); await yes('the same run with a new name', 'PUT', `day/${D}/ann`, { n: 'Ann B', s: 1200 }, 'ann');
  await no('writing without signing in', 'PUT', `day/${D}/bob`, ann); await no('writing for somebody else', 'PUT', `day/${D}/ann`, { n: 'Bob', s: 5000 }, 'bob'); await no('deleting somebody else', 'DELETE', `day/${D}/ann`, undefined, 'bob');
  for (const [n, v] of [['a huge score', 60001], ['a negative score', -5], ['zero', 0], ['half a metre', 10.5], ['a score that is text', '900'], ['a score that is a list', { a: 1 }]]) await no(n, 'PUT', `day/${D}/bob`, { n: 'Bob', s: v }, 'bob');
  for (const [n, v] of [['a name of one letter', 'B'], ['a name of 21 letters', 'B'.repeat(21)], ['a name with a tag', '<b>Bob</b>'], ['no name', undefined], ['a name that is a number', 7]]) await no(n, 'PUT', `day/${D}/bob`, { n: v, s: 900 }, 'bob');
  await yes('a name in Urdu', 'PUT', `day/${D}/bob`, { n: 'عبداللہ خان', s: 700 }, 'bob'); await no('an extra field', 'PUT', `day/${D}/bob`, { n: 'Bob', s: 900, x: 1 }, 'bob');
  await no('last week', 'PUT', `day/${D - 7}/bob`, ann, 'bob'); await no('two days ago', 'PUT', `day/${D - 2}/bob`, ann, 'bob'); await no('the day after tomorrow', 'PUT', `day/${D + 2}/bob`, ann, 'bob'); for (const d of ['x', String(D).slice(0, 4), D + '1', D + '.5']) await no('a day called ' + d, 'PUT', `day/${encodeURIComponent(d)}/bob`, ann, 'bob');
  const h = (Date.now() % 864e5) / 36e5; if (h < 12) await yes('yesterday, still going on in the west', 'PUT', `day/${D - 1}/bob`, { n: 'Bob', s: 900 }, 'bob'); else await no('yesterday, over everywhere', 'PUT', `day/${D - 1}/bob`, ann, 'bob'); if (h > 10) await yes('tomorrow, already begun in the east', 'PUT', `day/${D + 1}/bob`, { n: 'Bob', s: 900 }, 'bob'); else await no('tomorrow, begun nowhere', 'PUT', `day/${D + 1}/bob`, ann, 'bob');
  const board = await yes('anybody reads the top of today', 'GET', `day/${D}`, undefined, '', top); check('  with both players in it', Object.keys(board.data || {}).length === 2, board); await no('reading a whole day at once', 'GET', `day/${D}`); await no('reading every day', 'GET', 'day'); await no('reading 500 at once', 'GET', `day/${D}`, undefined, '', '&orderBy=%22s%22&limitToLast=500'); await no('reading everything', 'GET', '');
  await yes('best ever', 'PUT', 'best/ann', { n: 'Ann', s: 1200 }, 'ann'); await no('best ever for somebody else', 'PUT', 'best/ann', { n: 'Ann', s: 1300 }, 'bob'); await yes('anybody reads the best ever', 'GET', 'best', undefined, '', top);
  await yes('a player keeps progress', 'PATCH', 'users/ann', { n: 'Ann', top: 1200, sea: 2, met: '135', ['days/' + D]: true }, 'ann'); await yes('and reads it', 'GET', 'users/ann', undefined, 'ann'); await no('reading the progress of somebody else', 'GET', 'users/ann', undefined, 'bob'); await no('reading progress without signing in', 'GET', 'users/ann'); await no('writing the progress of somebody else', 'PATCH', 'users/ann', { top: 1 }, 'bob'); await no('an email in the progress', 'PATCH', 'users/ann', { email: 'a@b.c' }, 'ann'); await no('reading all players', 'GET', 'users', undefined, 'ann');
  await no('one bad part in a write of several places', 'PATCH', '', { 'users/bob/top': 5, [`day/${D}/ann/s`]: 9999 }, 'bob');
  await yes('a player deletes everything in one step', 'PATCH', '', { 'users/ann': null, 'best/ann': null, [`day/${D}/ann`]: null }, 'ann'); const left = await fetch(`${B}.json?${NS}`, { headers: { authorization: 'Bearer owner' } }).then(r => r.text()); check('  and nothing of it is left', !/ann/i.test(left), left);
  await no('a new place in the database', 'PUT', 'other/ann', 1, 'ann'); console.log(bad ? `${bad} FAILED` : 'all passed'); stop(bad ? 1 : 0);
})();
