// The temp folder of a check, and the Chrome that uses it. Both are gone when the script ends, also after a failure: each run leaves up to 100 MB otherwise.
// Usage: const { folder, browser } = require('./temp'), dir = folder('aurora-app-');  browser(spawn(exe, ...));
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const dirs = [], open = [];
const remove = (dir, ms) => {                            // Windows lets go of the files some seconds after Chrome is gone, and rmSync's own maxRetries does not wait for that
  for (const end = Date.now() + ms; ;) try { return fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {
    if (Date.now() >= end) return ms && console.log(`Could not remove ${dir}: ${e.code}. A later check removes it.`); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
  }
};
process.on('exit', () => {
  for (const ch of open) if (ch.pid && ch.exitCode === null && ch.signalCode === null) process.platform === 'win32' ? spawnSync('taskkill', ['/pid', ch.pid, '/t', '/f']) : ch.kill('SIGKILL');   // with its helpers, which hold files in the folder
  for (const dir of dirs) remove(dir, 30000);
});
exports.browser = ch => { open.push(ch); return ch; };
exports.folder = name => {
  for (const f of fs.readdirSync(os.tmpdir())) if (/^aurora-([a-z]+-)*\w{6}$/.test(f)) {   // a script that was killed from outside could not clean up: its folder goes with the first check three hours later
    const old = path.join(os.tmpdir(), f); try { if (Date.now() - fs.statSync(old).mtimeMs > 3 * 36e5) remove(old, 0); } catch {}
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name)); dirs.push(dir); return dir;
};
