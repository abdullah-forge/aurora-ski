// Draws src/app/icon.svg into the PNG sizes phones and laptops ask for, with the installed Chrome. Only needed after changing the icon.
// Once the game is published, a changed icon also needs a new file name: installed apps do not look at the same name twice.
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(f => fs.existsSync(f));
const app = path.join(__dirname, '../src/app'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-icon-')), svg = fs.readFileSync(path.join(app, 'icon.svg'), 'utf8');
for (const size of [180, 192, 512]) {
  const page = path.join(dir, size + '.html'); fs.writeFileSync(page, `<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  execFileSync(exe, ['--headless=new', '--no-first-run', `--user-data-dir=${dir}/chrome`, '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${Math.max(size, 512)},${Math.max(size, 512)}`, `--screenshot=${path.join(dir, size + '.png')}`, 'file:///' + page.replace(/\\/g, '/')], { stdio: 'ignore' });
}
// crop to size; full colour, because fewer colours leave bands in the sky
execFileSync('python', ['-c', `import sys\nfrom PIL import Image\nd,o=sys.argv[1:]\nfor s in (180,192,512):\n    Image.open(f'{d}/{s}.png').convert('RGB').crop((0,0,s,s)).save(f'{o}/icon-{s}.png',optimize=True)`, dir, app], { stdio: 'inherit' });
fs.rmSync(dir, { recursive: true, force: true }); for (const s of [180, 192, 512]) console.log(`icon-${s}.png`, fs.statSync(path.join(app, `icon-${s}.png`)).size, 'bytes');
