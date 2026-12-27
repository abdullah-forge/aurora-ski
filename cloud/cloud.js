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
  const note = () => { load(); save.on = me ? 1 : 0; if (me) save.who = me.uid; store(); };
  async function entered(u) {                          // signed in just now
    me = u; load(); if (save.who && save.who !== u.uid) save = { mute: save.mute, pads: save.pads, knows: save.knows, day: 0, best: 0, runs: [], top: 0, sea: 0, met: [] }; store(); note();   // somebody else used this device before: their progress is not yours
    const mine = await db('users/' + u.uid); name = mine?.n || ''; view = name ? '' : 'name'; if (name) await sync(); if (state === 'title') screen();
  }
  // Progress goes both ways: the best of this device and of the account. The database refuses a worse score, so what is there is read first
  async function sync() {
    await ready(); if (!me) { note(); return; }
    const day = dayNumber(), uid = me.uid, [mine, today] = await Promise.all([db('users/' + uid), db(`day/${day}/${uid}`)]); name = mine?.n || name; if (!name) return;
    load(); save.top = Math.max(save.top, mine?.top || 0, today?.s || 0); save.sea = Math.max(save.sea, mine?.sea || 0); save.sum = Math.max(save.sum, mine?.sum || 0); for (const k of mine?.met || '') if (!save.met.includes(+k)) save.met.push(+k);
    if (today && save.day !== day) { save.day = day; save.best = 0; save.runs = []; } if (save.day === day) save.best = Math.max(save.best, today?.s || 0); store();
    const s = save.day === day ? save.best : 0, put = { [`users/${uid}/n`]: name, [`users/${uid}/top`]: save.top, [`users/${uid}/sea`]: save.sea, [`users/${uid}/sum`]: save.sum, [`users/${uid}/met`]: [...save.met].sort().join('') };
    if (save.top) put['best/' + uid] = { n: name, s: save.top }; if (s) { put[`day/${day}/${uid}`] = { n: name, s }; put[`users/${uid}/days/${day}`] = true; }
    await db('', 'PATCH', put);
  }

  // --- what the board is made of. Wood, medals, cloth, chain and snow are painted once by the graphics chip, lit from the upper left, for the season you are in: nothing is downloaded. Without it the board is plain but complete
  const PAINT = `#version 300 es
precision highp float;uniform vec4 U;uniform vec2 R;uniform sampler2D T;out vec4 o;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec4 v=texelFetch(T,ivec2(i)&255,0);return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);}
float f(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
vec3 sky(vec3 d){float y=d.y;return mix(mix(vec3(.10,.08,.07),vec3(.42,.36,.30),smoothstep(-.9,-.05,y)),mix(vec3(.55,.62,.72),vec3(1.5,1.5,1.45),smoothstep(.15,.85,y)),smoothstep(-.04,.10,y))+1.6*pow(max(dot(d,normalize(vec3(-.45,.62,.64))),0.),40.);}
vec3 metal(vec3 N,vec3 c){vec3 d=reflect(vec3(0,0,-1),N);return c*sky(d);}
void main(){
  float D=U.x;/*KIND*/vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/D,Z=R/D;vec3 L=normalize(vec3(-.45,.62,.64)),c=vec3(1),N=vec3(0,0,1);float a=1.,H=0.,ao=1.,wet=0.;
  if(M==0){
    float k=floor(p.y/U.w),y=p.y-k*U.w,s=h(vec2(k,3.7))*90.,x=p.x+s*31.;
    float e0=1.2+1.1*n(vec2(x*.045,s)),e1=U.w-1.6-1.3*n(vec2(x*.04,s+5.)),e=min(y-e0,e1-y);
    vec2 K=vec2(mix(.52,.70,h(vec2(k,9.1)))*Z.x,mix(.25,.75,h(vec2(k,2.3)))*U.w),q=(p-K)/vec2(1.9,1.);float kn=h(vec2(k,5.5))>.38?1.:0.,kd=length(q+1.6*vec2(n(q*.3+s),n(q*.3+s+4.)));
    float depth=16.+46.*n(vec2(x*.0065,s))+9.*n(vec2(x*.022,s+3.)),yy=y-U.w*(.2+.6*h(vec2(k,7.7)))+5.*(n(vec2(x*.011,s+8.))-.5);
    float r=length(vec2(yy,depth))+1.3*f(vec2(x*.03,y*.16+s))+kn*26.*exp(-kd*kd/150.),t=fract(r/3.4),late=smoothstep(.30,.80,t)*smoothstep(1.,.84,t);
    float fib=n(vec2(x*.11,y*2.6+s)),fine=n(vec2(x*.5,y*5.+s)),big=f(vec2(x*.008,y*.03+s));
    c=mix(vec3(.80,.60,.38),vec3(.52,.32,.165),late*.6);c*=.80+.30*big+.16*(fib-.5)+.10*(fine-.5);c=mix(c,vec3(.66,.61,.53)*(.8+.4*fib),.24+.2*big);c*=mix(.9,1.08,h(vec2(k,1.1)));
    float crack=smoothstep(.045,.0,abs(n(vec2(x*.012,y*.42+s*2.))-.5))*smoothstep(.55,.72,n(vec2(x*.02,s+21.)+k)),far=min(p.x,Z.x-p.x);crack*=smoothstep(46.,14.,far);
    float core=kn*smoothstep(6.4,4.6,kd);c=mix(c,vec3(.25,.135,.07)*(.75+.5*n(vec2(kd*2.6,s))),core*.88);c*=1.-.45*kn*smoothstep(1.3,.0,abs(kd-5.9));
    H=-late*.34+.5*(fib-.5)+.22*(fine-.5)-crack*1.5-core*.4;H+=3.2*(1.-exp(-max(e,0.)*.55));c*=1.-.72*crack;
    if(S>.5&&S<1.5){float g=smoothstep(.50,.72,f(p*vec2(.05,.11)+s)+.34*exp(-max(e1-y,0.)*.22)+.16*exp(-far*.06)-.13);c=mix(c,vec3(.23,.31,.09)*(.6+.9*n(p*1.7)),g*.75);H+=g*(1.+1.4*n(p*1.5));}
    if(S>1.5&&S<2.5)c=mix(c*vec3(1.09,1.03,.93),vec3(.86,.76,.60),.16);
    if(S>2.5){wet=smoothstep(.42,.62,f(vec2(p.x*.028,p.y*.012+s)));c*=mix(vec3(.93),vec3(.66,.63,.62),wet*.75);}
    for(float i=0.;i<2.;i++){vec2 b=p-vec2(mix(9.,Z.x-9.,i),k*U.w+U.w*.5);float d=length(b),w=h(vec2(k,i))*3.1;ao*=1.-.5*smoothstep(6.6,3.6,length(b-vec2(.7,1.2)));if(d<4.3){float z=sqrt(max(0.,30.-d*d));vec3 m=normalize(vec3(b.x,-b.y,z*1.1));float sl=abs(dot(b,vec2(sin(w),cos(w))));if(sl<.75)m=normalize(vec3(0,.7,-.3));c=metal(m,vec3(.62,.58,.53)*(.75+.4*n(p*1.3)));if(sl<.75)c*=.25;N=m;a=2.;}}
    if(a<1.5){vec2 g=vec2(dFdx(H),-dFdy(H)*-1.)*D;N=normalize(vec3(-g.x,-g.y,1.35));float l=max(dot(N,L),0.);c*=(.40+.98*l)*ao;c*=smoothstep(-.5,2.6,e);c+=wet*.32*pow(max(dot(reflect(-L,N),vec3(0,0,1)),0.),24.)+.03*pow(max(N.y,0.),2.);}
    if(S<.5&&e>-.6){float fr=smoothstep(.0,1.6,3.6+4.6*(n(vec2(x*.05,s))-.35)+2.*n(vec2(x*.35,s))-(y-e0)),ic=smoothstep(.62,.84,f(p*vec2(.10,.16)+s)+.2*exp(-(y-e0)*.12));c=mix(c,vec3(.80,.87,.96),ic*.34*(.5+n(p*3.)));c=mix(c,mix(vec3(.72,.80,.93),vec3(.97,.98,1.),smoothstep(6.,1.,y-e0))*(.95+.08*n(p*4.)),fr);}
    if(e<-.2&&a<1.5)c=mix(c,vec3(.035,.02,.012),smoothstep(-.2,-1.1,e));a=1.;
  }else if(M==1){
    float i=floor(p.x/Z.y);vec2 q=(p-vec2((i+.5)*Z.y,Z.y*.5))/(Z.y*.46);float d=length(q);a=smoothstep(1.,1.-2.2/(Z.y*D*.46),d);
    float rim=smoothstep(.74,.80,d)-smoothstep(.90,1.,d),in0=smoothstep(.76,.70,d);H=rim*.13-.05*d*d*in0+.012*f(q*7.+i)*in0;for(float j=0.;j<30.;j++){float w=j*.2094395;H+=.03*smoothstep(.042,.012,length(q-.655*vec2(cos(w),sin(w))));}
    vec2 g=vec2(dFdx(H),dFdy(H))*D*Z.y*.46;N=normalize(vec3(-g.x+q.x*.34,-g.y-q.y*.34,1.));vec3 b=i<.5?vec3(1.,.72,.27):i<1.5?vec3(.86,.88,.92):vec3(.86,.50,.29);c=metal(N,b)*(.86+.2*f(q*5.+i*9.));c=mix(c,b*.62,.30);c*=1.-.35*smoothstep(.09,.0,abs(d-.735));
  }else if(M==2){
    float x=p.x,W=Z.x,B=Z.y,end=smoothstep(0.,16.,x)*smoothstep(W,W-20.,x),top=B-9.-end*(9.+11.*f(vec2(x*.016,U.w))+3.*n(vec2(x*.07,2.))),low=B-7.+end*(5.*n(vec2(x*.055,9.))+2.5*n(vec2(x*.17,4.))),v=(p.y-top)/max(low-top,1.);
    a=smoothstep(-.4,.6,p.y-top)*smoothstep(.4,-.6,p.y-low)*step(3.,x)*step(x,W-3.);H=(sqrt(max(0.,1.-pow(abs(v*1.65-.55),2.)))*9.+1.5*f(p*.13)+.35*n(p*1.9))*1.;
    vec2 g=vec2(dFdx(H),dFdy(H))*D;N=normalize(vec3(-g.x,-g.y,1.1));float l=max(dot(N,L),0.);c=mix(vec3(.47,.58,.80),vec3(1.0,1.0,.99),smoothstep(.12,.85,l+.18*(1.-v)));c+=.12*step(.985,h(floor(p*2.)));
  }else if(M==3){
    vec2 e2=min(p,Z-p);float e=min(e2.x,e2.y),wr=f(p*vec2(.012,.02)+3.)*15.+f(p*vec2(.035,.012)+9.)*6.,wv=.10*(sin(p.x*3.1)*.5+sin(p.y*3.1)*.5);H=wr+wv+1.1*smoothstep(8.6,7.2,e)-1.2*exp(-pow((e-8.)*1.4,2.));
    vec2 g=vec2(dFdx(H),dFdy(H))*D;N=normalize(vec3(-g.x,-g.y,1.5));float l=max(dot(N,L),0.);c=vec3(.95,.935,.895)*(.52+.62*l)*(.97+.05*n(p*2.4));float along=e2.x<e2.y?p.y:p.x;c=mix(c,vec3(.70,.16,.12),smoothstep(.9,.4,abs(e-5.4))*smoothstep(.15,.3,abs(fract(along/7.)-.5))*.9);
    if(e<0.)a=0.;
  }else{
    vec2 q=vec2(p.x-Z.x*.5,mod(p.y,Z.y));vec2 best=vec2(9.);vec3 m=vec3(0,0,1);a=0.;
    for(float i=-1.;i<2.;i++){vec2 b=q-vec2(0,Z.y*(.25+i));b.y-=clamp(b.y,-Z.y*.17,Z.y*.17);float d=length(b)-4.3;if(abs(d)<1.9){vec2 u=normalize(b)*sign(d);float w=abs(d)/1.9;m=normalize(vec3(u.x*w,-u.y*w,sqrt(1.-w*w)));a=smoothstep(1.9,1.5,abs(d));c=vec3(.60,.62,.65);}}
    for(float i=-1.;i<2.;i++){vec2 b=q-vec2(0,Z.y*(.75+i));b.y-=clamp(b.y,-Z.y*.24,Z.y*.24);float d=length(b);if(d<2.){float w=d/2.;m=normalize(vec3(b.x/2.,-b.y/2.,sqrt(max(0.,1.-w*w))));a=max(a,smoothstep(2.,1.6,d));c=vec3(.66,.67,.70);}}
    c=metal(m,c)*(.75+.35*f(p*.6));
  }
  o=vec4(pow(clamp(c,0.,1.),vec3(M==0||M==3?1.:.95))*a,a);
}`;
  let made = '', sheets = {};
  async function paintWood(box) {                          // once for each season and width, kept as pictures the page can use. The code is made ready away from the game and drawn a strip at a time, so the game behind the board never stops; until then the board is plain
    const S = season(mount.leg(run.x)), W = box.querySelector('ol').offsetWidth, B = box.offsetWidth, key = [S, W, B].join(); if (key === made || !W) return; made = key;
    const c = document.createElement('canvas'), g = c.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }); if (!g) return;
    const D = Math.min(2, Math.max(1.5, devicePixelRatio)), fast = g.getExtension('KHR_parallel_shader_compile'), next = () => new Promise(requestAnimationFrame), root = document.documentElement.style, show = (name, b) => { const old = sheets[name]; root.setProperty('--' + name, `url(${sheets[name] = URL.createObjectURL(b)})`); if (old) setTimeout(() => URL.revokeObjectURL(old), 1000); }; if (S) root.setProperty('--snow', 'none');
    const q = rng(5), v = Array.from({ length: 65536 }, () => q() * 256 | 0), at = (x, y) => v[(y & 255) * 256 + (x & 255)]; g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(v.flatMap((_, i) => { const x = i & 255, y = i >> 8; return [at(x, y), at(x + 1, y), at(x, y + 1), at(x + 1, y + 1)]; }))); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);   // chance numbers, each with its three neighbours: one look instead of sums that take the graphics chip seconds to prepare
    const kinds = [0, 1, 2, 3, 4].map(M => { const P = g.createProgram(); for (const [t, x] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}'], [g.FRAGMENT_SHADER, PAINT.replace('/*KIND*/', `const int M=${M};const float S=${S}.;`)]]) { const s = g.createShader(t); g.shaderSource(s, x); g.compileShader(s); g.attachShader(P, s); } g.linkProgram(P); return P; });
    for (const [name, w, h, M] of [['wood', W, 368, 0], ...(W > B * .9 ? [] : [['back', B, 368, 0]]), ['snow', B, 44, 2], ['medal', 120, 40, 1], ['cloth', box.querySelector('.who').offsetWidth, 240, 3], ['chain', 14, 30, 4]]) {   // painted twice as fine and made smaller, which smooths every edge
      if (S && M === 2) continue; const P = kinds[M], t = document.createElement('canvas'), pen = t.getContext('2d'), n = M ? 1 : 8; do await next(); while (fast && !g.isContextLost() && !g.getProgramParameter(P, fast.COMPLETION_STATUS_KHR)); if (key !== made || !g.getProgramParameter(P, g.LINK_STATUS)) return g.getExtension('WEBGL_lose_context')?.loseContext();
      c.width = w * D * 2; c.height = h * D * 2; g.viewport(0, 0, c.width, c.height); g.useProgram(P); g.uniform4f(g.getUniformLocation(P, 'U'), D * 2, 0, 0, 46); g.uniform2f(g.getUniformLocation(P, 'R'), c.width, c.height); g.enable(g.SCISSOR_TEST);
      for (let i = 0; i < n; i++) { g.scissor(0, i * c.height / n, c.width, c.height / n); g.drawArrays(g.TRIANGLES, 0, 3); await next(); }
      t.width = w * D; t.height = h * D; pen.imageSmoothingQuality = 'high'; pen.drawImage(c, 0, 0, t.width, t.height); const b = await (await fetch(t.toDataURL(M % 3 ? 'image/png' : 'image/jpeg', .92))).blob(); if (key !== made) break; show(name, b); if (name === 'wood' && W > B * .9) show('back', b);   // toBlob waits for spare time, and beside a running game there is little
    }
    g.getExtension('WEBGL_lose_context')?.loseContext();
  }

  // --- the window: a race board that hangs on two chains, with a plank for each skier. Your part below it is a start number of cloth
  const CSS = `.club{-webkit-user-select:none;user-select:none;overflow:visible;width:min(480px,calc(100vw - 20px));max-width:none;max-height:none;padding:0;border:0;background:none;color:#fff6e4;font:16px/1.45 system-ui,"Segoe UI",sans-serif;text-align:left;margin:auto;top:26px;transform-origin:50% -50vh}
.club .in{display:flex;flex-direction:column;max-height:calc(100dvh - 58px);overflow:auto;overscroll-behavior:contain;padding:9px;border-radius:5px;background:var(--back,none) 0 -46px/100% 368px,#4a2b17;background-color:#53301a;background-blend-mode:multiply;box-shadow:inset 0 2px 1px #ffd9a040,inset 0 -3px 3px #0009,inset 2px 0 2px #ffd9a026,inset -2px 0 2px #0007,0 2px 3px #000a,0 26px 50px #000b;scrollbar-width:thin;scrollbar-color:#c79a62 #0000}
.club .in>*{flex:none}.club .in>ol{flex:0 1 auto}
.club::backdrop{background:#050d24a6}
.club .hang{position:absolute;bottom:calc(100% - 8px);left:32px;right:32px;height:60vh;background:var(--chain,none) 0 100%/14px 30px repeat-y,var(--chain,none) 100% 100%/14px 30px repeat-y;pointer-events:none}
.club[open]{animation:swing 1.7s cubic-bezier(.3,0,.5,1)}
@keyframes swing{0%{transform:rotate(2.6deg);opacity:0}12%{opacity:1}26%{transform:rotate(-1.5deg)}48%{transform:rotate(.8deg)}68%{transform:rotate(-.4deg)}86%{transform:rotate(.15deg)}to{transform:none}}
.club:before{content:'';position:absolute;z-index:2;left:-3px;right:-3px;top:-34px;height:44px;background:var(--snow,none) 0 0/100% 100%;pointer-events:none}
.club:after{content:'';position:absolute;z-index:2;left:-9px;top:-30px;transform:scaleX(-1);width:58px;height:58px;background:var(--trim) 50%/contain no-repeat;pointer-events:none;filter:drop-shadow(0 2px 2px #0008)}
.club .bar{display:flex;align-items:center;gap:10px;height:60px;padding:0 10px 0 22px;border-radius:3px;background:var(--back,none) 0 -120px/100% 480px,#a2673c;background-blend-mode:multiply;box-shadow:0 2px 3px #000a}
.club h2{font-size:clamp(25px,7vw,32px);font-weight:800;letter-spacing:-.01em;line-height:1;margin:0;flex:1;color:#fff1d6;text-shadow:0 -1px 1px #1c0d05,0 -2px 1px #1c0d0599,0 1px 0 #ffffff38}
.club p{margin:0 0 12px}
.club button{border:0;border-radius:4px;padding:0 16px;color:#24130a;font-weight:650;background:var(--wood,none) -34px -185px/520px 368px,#c79a62;box-shadow:inset 0 1px #fff0d273,inset 0 -2px 2px #0006,0 2px 3px #0009;text-shadow:0 1px #ffe7c266;transition:transform .16s ease-out}
.club button::before,.club button::after{content:none}.club button:disabled{opacity:.55}
@media(hover:hover){.club button:hover{transform:translateY(-1px)}}.club button:active{transform:translateY(1px);box-shadow:inset 0 2px 3px #0008}
.club .tabs{display:flex;gap:8px;margin:9px 0}.club .tabs button{flex:1;padding:0 8px;background-color:#c79a62}.club .tabs button+button{background-position:-190px -277px}
.club .tabs button[aria-pressed=true]{color:#fff6e4;text-shadow:0 1px 1px #0009;background-color:#2b62ad;background-blend-mode:multiply;box-shadow:inset 0 1px #ffffff59,inset 0 -2px 2px #0006,0 2px 3px #0009}
.club ol{flex:0 1 auto;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#e0b880 #0000;list-style:none;margin:0;padding:0;min-height:138px;perspective:700px;background:var(--wood,none) 0 0/100% 368px local,#c79a62;border-radius:3px}
.club li{display:flex;align-items:center;gap:12px;height:46px;padding:0 22px;color:#24130a;font-size:18px;font-weight:650;text-shadow:0 1px #ffe7c280;background:var(--wood,none) 0 calc(var(--n,0)*-46px)/100% 368px,#c79a62;transform-origin:50% 0}
.club .turn li{animation:plank .5s cubic-bezier(.2,.9,.3,1.15) both;animation-delay:calc(var(--n,0)*34ms)}
@keyframes plank{from{transform:rotateX(-96deg);filter:brightness(.4)}}
.club li span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;unicode-bidi:plaintext}.club li b{font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}
.club li i{flex:none;font-style:normal;width:32px;text-align:center;font-weight:750;font-variant-numeric:tabular-nums}
.club li.m{height:46px;font-size:20px}.club li.m i{height:40px;width:40px;margin:0 -4px;line-height:39px;font-size:19px;font-weight:800;color:#3a2206;text-shadow:0 1px #ffffff8c;background:var(--medal,none) calc(var(--n)*-40px) 0/120px 40px;border-radius:50%;filter:drop-shadow(0 2px 2px #0009)}
.club li small{display:block;font-size:13px;font-weight:550;line-height:1.2;overflow:hidden;text-overflow:ellipsis}
.club li.me{position:sticky;top:0;bottom:0;z-index:1;color:#fff6e4;text-shadow:0 1px 1px #000b;background-color:#d13a2a;background-blend-mode:multiply;line-height:1.2}
.club .who{position:relative;margin:12px 5px 4px;padding:20px 20px 16px;color:#1d1a16;background:var(--cloth,none) 0 0/100% 100%,#f1ede2;filter:drop-shadow(0 3px 3px #0009)}
.club .who:before,.club .who:after{content:'';position:absolute;top:-9px;width:30px;height:30px;background:url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30' fill='none' stroke-linecap='round'><path d='M4 15.6H25a3 3 0 1 0-2.600-4.500L20 13L5 10.500' stroke='%23000' stroke-opacity='.35' stroke-width='2.200'/><path d='M4 14.200H25a3 3 0 1 0-2.600-4.500L20 11.600L5 9.200' stroke='%23767b83' stroke-width='2.200'/><path d='M4 13.700H25a2.600 2.600 0 1 0-2.200-3.900' stroke='%23eef1f5' stroke-width='.8'/><path d='M5.500 8.200Q1 8.500 1.600 12T5 16' stroke='%23b9bec6' stroke-width='3.400'/></svg>") 50%/contain no-repeat}
.club .who:before{left:14px;transform:rotate(-8deg)}.club .who:after{right:14px;transform:scaleX(-1) rotate(-5deg)}
.club .who button{background:#1f2c46;color:#fff;text-shadow:none;border-radius:8px;box-shadow:0 1px 2px #0007;font-weight:600}
.club .btns{display:flex;flex-wrap:wrap;gap:8px}.club .btns button{flex:1 1 auto}.club .who .g{display:flex;align-items:center;justify-content:center;gap:10px;background:#fff;color:#1f1f1f;box-shadow:inset 0 0 0 1px #747775,0 1px 2px #0005}.club .g svg{width:20px;height:20px;stroke:none}
.club label{display:block;font-size:15px;font-weight:600;margin:0 0 10px}.club input{display:block;width:100%;height:48px;margin-top:4px;padding:0 12px;border:1px solid #5a5348;border-radius:6px;background:#fffefa;color:#16130f;font:inherit;font-weight:400;font-size:16px;box-shadow:inset 0 1px 3px #0003;-webkit-user-select:text;user-select:text}.club input:focus-visible{outline:3px solid #2b62ad;outline-offset:1px}.club .who button:focus-visible{outline-color:#2b62ad}
.club .name{display:block;font-size:30px;font-weight:800;line-height:1.15;letter-spacing:-.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;unicode-bidi:plaintext}
.club .small{font-size:14px;color:#4b453b;margin:12px 0 0}.club a{color:#1d4f94}.club [role=status]{min-height:1.45em;margin:8px 10px 2px;color:#ffe2a6;font-weight:600;text-shadow:0 1px 2px #000}.club .who .plain{background:none;color:#1d1a16;box-shadow:none;text-decoration:underline;text-underline-offset:4px}
@media(max-width:350px){.club .tabs button{font-size:14px;padding:0 2px}}@media(max-width:420px){.club li{gap:8px;padding:0 20px;font-size:16.5px}.club li.m{font-size:18px}}
@media(max-height:620px){.club{top:14px}.club .in{max-height:calc(100dvh - 34px)}.club .bar{height:50px}.club .tabs{margin:7px 0}.club .who{padding:15px 14px 11px}.club .who button{padding:0 9px}.club p,.club label{margin-bottom:8px}}
@media(min-width:600px){.club{width:min(880px,calc(100vw - 40px))}.club .in{display:grid;grid-template:auto auto minmax(0,1fr)/minmax(0,1.35fr) minmax(0,1fr);column-gap:12px}.club .bar{grid-column:1/3}.club .side{grid-area:2/2/4/3}.club ol{min-height:184px}.club .who{margin-top:12px}.club .hang{left:60px;right:60px}}
@media(prefers-reduced-motion:reduce){.club[open],.club[open]::backdrop,.club .turn li{animation:none}}`;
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
    if (me && view === 'delete') return [el('p', { textContent: 'This removes your account, your name and all your scores from the board. It cannot be undone. What is on this device stays.' }), el('div', { className: 'btns' }, btn('Delete for good', act(wipe)), btn('Keep it', go('')))];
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
    const uid = me.uid, mine = await db('users/' + uid), gone = { ['users/' + uid]: null, ['best/' + uid]: null }; for (const d in mine?.days) gone[`day/${d}/${uid}`] = null;
    await db('', 'PATCH', gone); await (await F).deleteUser(me); me = null; name = ''; view = ''; load(); delete save.who; save.on = 0; store(); return 'Your account and your scores are deleted.';
  }
  async function rows() {                               // the upper half: the board itself
    const list = box.querySelector('ol'), mine = ++turn, line = (...k) => el('li', {}, ...k), say = t => list.replaceChildren(line(el('span', { textContent: t, style: 'white-space:normal' }))); if (!list.children[0]) say('Fetching the board');
    try {
      const day = dayNumber(), data = await db(tab === 'day' ? 'day/' + day : 'best', 'GET', undefined, false, `orderBy="s"&limitToLast=${TOP}`) || {}; if (mine !== turn) return;
      const all = Object.entries(data).sort((a, b) => b[1].s - a[1].s), fresh = !list.querySelector('b'), place = all.filter(([, r]) => r.s >= (tab === 'day' ? bestOn(day) : save.top)).length + 1, row = (i, n, s, own, ahead, hint) => { const l = line(el('i', { textContent: i }), el('span', { textContent: n }, hint || own && ahead ? el('small', { textContent: hint || `${m(ahead.s - s)} behind ${ahead.n}` }) : null), el('b', { textContent: m(s) })); l.className = (i && i < 4 ? 'm ' : '') + (own ? 'me' : ''); return l; }, s = tab === 'day' ? bestOn(day) : save.top;
      if (!all.length) return say(tab === 'day' ? "Nobody has skied today's mountain yet. Be the first." : 'No runs yet. Be the first.');
      list.replaceChildren(...all.map(([u, r], i) => row(i + 1, r.n, r.s, u === me?.uid, all[i - 1]?.[1]))); if (s && !(me && me.uid in data)) list.append(row('', me ? name || 'You' : place <= TOP ? 'You' : 'You, not signed in', s, true, all.at(-1)[1].s > s && all.at(-1)[1], place <= TOP && !(me && name) && `${me ? 'Choose a name' : 'Sign in'} to take place ${place}`)); list.className = fresh ? 'turn' : ''; [...list.children].forEach((l, i) => l.style.setProperty('--n', i));
    } catch (e) { if (mine === turn) say(why(e)); }
  }
  function paint(move) {                                // the form is drawn again only when something changed, or half-written text would be lost
    if (!box?.open) return; const now = [view, me?.uid, name].join(), half = box.querySelector('.who'); for (const b of box.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', b.value === tab); if (now !== shown) { shown = now; half.replaceChildren(...who()); if (move) half.querySelector('input,button')?.focus(); } lock(); rows();
  }
  let dressed = false; const dress = () => { if (!dressed) document.head.append(el('style', { textContent: CSS })); dressed = true; };
  function open() {
    if (!box) {
      dress(); const pick = (value, textContent) => el('button', { type: 'button', value, textContent, onclick: () => { tab = value; box.querySelector('ol').replaceChildren(); paint(); } });
      box = el('dialog', { id: 'club', className: 'club' }, el('div', { className: 'in' }, el('div', { className: 'bar' }, el('h2', { id: 'clubT', textContent: 'Leaderboard' }), btn('Close', () => box.close())), el('div', { className: 'tabs' }, pick('day', "Today's mountain"), pick('best', 'Best ever')), el('ol'), el('div', { className: 'side' }, el('div', { className: 'who' }), el('p')))); box.prepend(el('div', { className: 'hang' })); let late; addEventListener('resize', () => { clearTimeout(late); late = setTimeout(() => { if (box.open) paintWood(box).catch(() => {}); }, 300); });
      box.setAttribute('aria-labelledby', 'clubT'); box.querySelector('p:last-child').setAttribute('role', 'status'); box.onclose = () => { view = ''; cv.focus(); if (state !== 'play') screen(); }; box.onclick = e => { if (e.target === box) box.close(); }; document.body.append(box);
    }
    shown = ' '; box.showModal(); paint(); hush(); paintWood(box).catch(() => {});
    ready().then(async () => { if (me && !name) { const mine = await db('users/' + me.uid); name = mine?.n || ''; } if (me && name) await sync(); }).catch(e => { const t = why(e); if (!busy && t !== WORDS['network-request-failed']) tellMe(t); }).then(() => { if (!busy) paint(); });   // the sign-in code comes now, because a browser opens Google's window only right after a press
  }
  return { kit: { C, SDK, have, el, btn, fresh, dress, wood: paintWood, name: () => name }, open: async () => { if (!await fresh()) open(); }, google: w => { open(); google(w); }, sync: async () => state === 'title' && (typeof stay === 'undefined' || !stay) && await fresh() || sync().then(() => { if (state === 'title') screen(); }).catch(() => {}) };   // a failed sync is no loss: the next run tries again
})();
