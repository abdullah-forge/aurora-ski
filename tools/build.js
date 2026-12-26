// Joins src/ into one page, dist/index.html, adds the app files (icons, manifest, offline worker) and fails above the size limit.
const fs = require('fs'), path = require('path'), z = require('zlib'), root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const LIMIT = 60 * 1024;
// Spaces that say nothing go: not next to two words, two pluses or two minuses. Strings, patterns and page text stay as they are; line ends stay too, so no semicolon can go missing. The last ; before a } goes, and const becomes let (the sources keep const, and a wrong step would not compile below).
const tight = t => t.replace(/(.?)[ \t]+(?=(.?))/g, (m, a, b) => a + (/[\w$]/.test(a) && /[\w$]/.test(b) || a && a === b && /[+-]/.test(a) ? ' ' : ''));
const PIECE = /`(?:\\[^]|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|(?<=[(,=:[!&|?{};]\s*)\/(?![*\/ ])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^\/\\\n])+\/[a-z]*/g;
const small = js => { let out = '', from = 0; const cut = (a, b) => { const t = tight('\u0001' + js.slice(a, b) + '\u0002'); out += t.slice(1, -1).replace(/;(?=\})/g, '').replace(/(?<![\w$.])const(?=[ [{])/g, 'let'); }; for (const m of js.matchAll(PIECE)) { if (m[0][0] === '`') { let t = m[0], u; do { u = t; t = t.replace(/\{[^{}]*\}/g, ''); } while (t !== u); if (t.includes('${')) throw Error('A template inside a template: write it with + instead. ' + m[0].slice(0, 80)); } cut(from, m.index); out += m[0][0] === '`' && /vec[234]|void main/.test(m[0]) ? tight(m[0]) : m[0]; from = m.index + m[0].length; } cut(from); return out; };
const code = f => small(rd(f).replace(/\r/g, '').replace(/^\/\/ .*\n|(?<=\S) {1,}\/\/ .*$|^ +\/\/ .*\n/gm, '').replace(/^ +/gm, ''));   // comments and indents stay in src/
const page = rd('index.html').replace('/*CORE*/', () => code('core.js')).replace('/*MOTION*/', () => code('motion.js')).replace('/*SCENE*/', () => code('scene.js')).replace('/*GAME*/', () => code('game.js'));
for (const s of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) new (require('vm').Script)(s[1]);   // the four files share one scope: stop here if a name is used twice
// the version is a fingerprint of everything that ships, so any change makes installed copies update
const app = path.join(root, 'src/app'), out = path.join(root, 'dist'), files = ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'shot-phone.jpg', 'shot-laptop.jpg'], h = require('crypto').createHash('sha256').update(page).update(rd('app/sw.js')); for (const f of files) h.update(fs.readFileSync(path.join(app, f)));
const version = h.digest('hex').slice(0, 10), stamp = t => t.replace('/*VERSION*/', version), html = stamp(page);
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'index.html'), html); fs.writeFileSync(path.join(out, 'sw.js'), stamp(rd('app/sw.js'))); for (const f of files) fs.copyFileSync(path.join(app, f), path.join(out, f));
const gz = z.gzipSync(html, { level: 9 }).length; console.log(`version ${version}, dist/index.html ${html.length} bytes, ${gz} gzip (limit ${LIMIT})`);
if (gz > LIMIT) { console.error('Too big'); process.exit(1); }
