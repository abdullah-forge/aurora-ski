// Speed check in a clean headless Chrome: slow 4G + slower CPU. Usage: node tools/perf.js [cpu slowdown] [port]
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), z = require('zlib');
const slow = +process.argv[2] || 4, port = +process.argv[3] || 9333, file = path.join(__dirname, '../dist/index.html'), body = z.gzipSync(fs.readFileSync(file), { level: 9 });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(f => fs.existsSync(f));
const wait = ms => new Promise(r => setTimeout(r, ms)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-'));
(async () => {
  let hits = 0; const web = http.createServer((q, r) => { hits++; r.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }); r.end(body); }).listen(0, '127.0.0.1'); await wait(100);
  const ch = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=360,740', 'about:blank'], { stdio: 'ignore' });
  let tab; for (let i = 0; i < 50 && !tab; i++) { await wait(200); try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch {} }
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const want = {}, errors = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) want[m.id](m.result ?? m); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { want[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), js = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); return r.result?.value ?? JSON.stringify(r); };
  await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  await send('Network.emulateNetworkConditions', { offline: false, latency: 150 * 3.75, downloadThroughput: 1638.4 * 1024 / 8 * .9, uploadThroughput: 750 * 1024 / 8 * .9 });   // Lighthouse slow 4G
  await send('Emulation.setCPUThrottlingRate', { rate: slow });
  await send('Network.setCacheDisabled', { cacheDisabled: true }); const url = `http://127.0.0.1:${web.address().port}/`, first = [];
  for (let i = 0; i < 4; i++) { hits = 0; await send('Page.navigate', { url }); await wait(3500); first.push(JSON.parse(await js("JSON.stringify([performance.getEntriesByName('first-contentful-paint')[0]?.startTime, performance.getEntriesByName('playable')[0]?.startTime, performance.getEntriesByType('navigation')[0].responseEnd].map(Math.round))"))); }
  console.log(`CPU ${slow}x slower, slow 4G, ${body.length} bytes, requests ${hits}`); first.forEach((f, i) => console.log(`  open ${i + 1}${i ? '' : ' (browser just started)'}: file arrived ${f[2]} ms, first picture ${f[0]} ms, playable ${f[1]} ms`));
  console.log(await js(`(async()=>{begin(false);seed=7;start(7,false);const g=[],w=[];let p=0,real=draw;draw=(a,dt)=>{const t=performance.now();real(a,dt);w.push(performance.now()-t)};await new Promise(r=>{const e=performance.now()+8*1000,f=t=>{if(p)g.push(t-p);p=t;if(state==='play')run.press(run.bot());performance.now()>e||state==='over'?r():requestAnimationFrame(f)};requestAnimationFrame(f)});const q=(a,k)=>a.sort((x,y)=>x-y)[a.length*k|0].toFixed(1);return 'play for '+(g.reduce((a,b)=>a+b)/1000).toFixed(0)+' s: frame p50 '+q(g,.5)+' p95 '+q(g,.95)+' p99 '+q(g,.99)+' ms; drawing p50 '+q(w,.5)+' p95 '+q(w,.95)+' ms; metres '+run.score+'; picture level '+level+' ('+cv.width+'x'+cv.height+')'})()`));
  console.log('errors:', errors.length ? errors : 'none'); await send('Browser.close').catch(() => {}); web.close(); await wait(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} process.exit(0);
})();
