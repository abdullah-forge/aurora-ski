// The 3D world, drawn with WebGL 2 and no library. It only reads the run; the rules are in core.js.
// Axes: x = down the mountain, y = up, z = to the right. The camera flies behind the skier.
// Everything is sent to the graphics chip relative to `org` (near the skier), so far-away runs stay exact.
const canvas = document.getElementById('cv'), gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

const MOON = unit([.62, .6, -.48]), DISC = unit([.93, .2, .3]);    // where the light comes from; where the moon is seen (lower, so it is in the picture)
const HUES = [[.1, 1, .5], [.08, .85, .85], [.16, .5, 1], [.6, .25, 1], [1, .22, .6]];   // aurora colour for each clean landing in a row

// --- the mountain: the run itself comes from the rules; woods rise on the left, and on the right the ground falls to a lake
// How each season looks: horizon colour, light, extra glow, | fog, how far the moon or sun has set, strength of the aurora, | top of the sky, | snow on the far mountains, | what floats in the air: colour and size, | the colour that closes in when the danger is near
const SKY = [[.034, .085, .18, .5, .62, .86, 0, 0, 0, .52, 0, 1, .003, .008, .028, 1, .6, .69, .8, 1, .3, .4, .58],
  [.46, .6, .78, 1.15, .92, .72, .03, .02, .02, .4, -.08, .3, .07, .27, .66, .75, .95, .36, .5, 1.7, .1, .3, .34],
  [.95, .36, .1, 1.3, .74, .38, .08, .03, 0, .62, .04, .15, .24, .13, .2, .12, 2.6, .7, .1, .9, .6, .2, .05],
  [.25, .14, .2, .7, .46, .42, .04, .02, .06, .85, .05, .7, .03, .025, .065, .45, .62, .17, .02, 2.3, .13, .1, .2]];
// How each place changes it: more or fewer trees, their size, a hut every so many slices, fog, light, extra glow
const PLACE = [[0, 1, 11, 1, 1, 0, 0, 0], [-.25, 1, 2, 1, 1, .07, .03, .01], [0, 2.3, 99, 1.3, 1, 0, .04, .02], [-.6, 1, 99, .8, 1.1, .03, .01, .04], [-.4, 1, 99, 2.4, .85, .03, .04, .05], [-.5, 1, 99, 1.1, .2, 0, .1, .09], [-.1, 1, 11, 1, 1, 0, 0, 0]];
const mood = x => { const i = mount.leg(x), d = x - STARTS[i + 1], k = ss(-1500, 0, d), q = ss(-700, 0, d), A = SKY[season(i)], B = SKY[season(i + 1)], P = PLACE[mount.way[i]], Q = PLACE[mount.way[i + 1]], p = P.map((v, j) => lerp(v, Q[j], q));
  return A.map((v, j) => lerp(v, B[j], k) * (j < 6 || j > 11 && j < 15 ? p[4] : j === 9 ? p[3] : 1) + (j > 5 && j < 9 ? p[j - 1] : 0)); };
const yr = x => { const i = mount.leg(x), a = season(i); return a + (a === season(i + 1) ? 0 : Math.min(.999, ss(1100, 0, STARTS[i + 1] - x))); };   // the season of a point on the mountain; the part after the dot is how much of the next one is there already
const DUST = [[.92, .96, 1], [.72, .82, .8], [.85, .6, .3], [.75, .36, .08]], MEN = [undefined, undefined, [.8, .55, .18], [.85, .26, .02]], CAP = [[.84, .9, .97], [.12, .3, .06], [2.6, .6, .08], [.7, .3, .05]];   // what the skis throw up; what the small figures are made of: snow, straw, pumpkins; what lies on fallen trees
const CELL = 8, BEHIND = 500, SAMPLES = 320;
let mount = null, line = [], track = [];
function sample(i) { while (line.length <= i) { const x = line.length * CELL - 2000; line.push([mount.hill.at(x), mount.hill.slope(x), mount.bend.at(x), mount.half(x), yr(x)]); } }   // height, slope, middle, half width and season every 8 units, from x = -2000
const at = x => { const k = Math.max(0, (x + 2000) / CELL), i = k | 0; sample(i + 1); return [line[i], line[i + 1], k - i]; };
const middle = x => { const [a, b, f] = at(x); return lerp(a[2], b[2], f); };
const cliff = (x, z, e) => { const a = 172 + 26 * Math.sin(x * .0083) + 30 * Math.abs(Math.sin(x * .017)); return ss(.1, .8, Math.sin(x * .0017 + 1) + .5 * Math.sin(x * .0041)) * ss(a, a + 95, e) * (350 - 130 * Math.abs(Math.sin(x * .0123 + z * .001)) - 44 * Math.abs(Math.sin(x * .031 - z * .002))); };   // walls of rock above the woods; they stand between you and the light
const land = (x, z) => { const [a, b, f] = at(x), u = z - lerp(a[2], b[2], f), e = Math.abs(u) - lerp(a[3], b[3], f), f2 = f * f, f3 = f2 * f, h = (2 * f3 - 3 * f2 + 1) * a[0] + (f3 - 2 * f2 + f) * a[1] * CELL + (3 * f2 - 2 * f3) * b[0] + (f3 - f2) * b[1] * CELL;
  return h + (u < 0 ? 62 * ss(12, 300, e) + cliff(x, z, e) - 200 * ss(420, 1000, e) : 16 * ss(12, 80, e) - 330 * ss(70, 760, e)) + 5 * ss(10, 26, e) + ss(20, 190, e) * (15 * Math.sin(x * .011 + z * .017) + 11 * Math.sin(z * .023 - x * .0073 + 1.3) + 5 * Math.sin(x * .031 + 2 * Math.sin(z * .019))); };

// --- shaders
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform mat4 VP, SP; uniform vec3 eye, moon, disc, glow, camR, camU, camF, hero, vel; uniform vec2 lens; uniform vec2 org; uniform float T, lineX, gridX, shadeOn, bend, size, lean, rush, fog; uniform vec3 low, SUN; uniform vec3 aim, zen, dread, blow; uniform vec4 dust, marks[12], arc, sea; uniform float cap, mir, aa, burn;
#define LAKE 170.
uniform sampler2D lineT, noiseT, paintT, tex, mirT, fireT; uniform sampler2DShadow shadeT;
vec4 put(vec3 p){ float d=max(length(p.xz-eye.xz)-520.,0.); p.y-=d*d*bend; return VP*vec4(p,1.); }   // far ground curves away, so the slope has no hard end
float when(float x){ return texelFetch(lineT,ivec2(int(clamp((x-lineX)/8.,0.,319.)),1),0).w; }   // the season at this place
vec4 ember(vec3 p){ return burn<.5?vec4(0):textureLod(fireT,vec2((p.x+org.x)/2560.,(p.z-texelFetch(lineT,ivec2(int(clamp((p.x-lineX)/8.,0.,319.)),0),0).z)/800.+.5),0.); }   // the fire here: burnt, burning, its light
`, LIGHT = `
vec3 air(vec3 d){ d.y+=lean; float h=max(d.y,0.), m=max(dot(d,disc),0.); if(d.y<0.) return low*(1.+d.y*.9)+SUN*.09*pow(m,7.)+glow*.05;
 vec3 c=mix(low,zen,1.-exp(-h*4.6)); return c+SUN*.5*(pow(m,7.)*.17+pow(m,60.)*.3)+glow*.05*exp(-h*3.); }
vec3 haze(vec3 c, vec3 p){ vec3 d=p-eye; float l=length(d); return mix(c,air(d/l),1.-exp(-pow(l*fog,1.5))); }
float shade(vec3 p, int m){ vec4 s=SP*vec4(p,1.); vec3 q=s.xyz*.5+.5; vec2 e=abs(s.xy); float f=max(e.x,e.y); if(f>.98||shadeOn<.5) return 1.; float a=0.,t=1./float(textureSize(shadeT,0).x);
 float w=t<.0006?6.28*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))):0.; vec2 r=vec2(cos(w),sin(w))*t; for(int i=0;i<m;i++){ a+=texture(shadeT,vec3(q.xy+r*(float(i)+.3)*.8,q.z-.0014)); r=mat2(-.737,.675,-.675,-.737)*r; } return mix(a/float(m),1.,smoothstep(.8,.98,f)); }
float shade(vec3 p){ return shade(p,4); }
vec3 sky(vec3 n){ return mix(vec3(.028,.05,.105),vec3(.05,.1,.215),n.y*.5+.5)+glow*(.35+.65*max(n.y,0.))+max(mix(vec3(dot(zen,vec3(.36))),zen,.3)-.03,0.)*(.9+.4*n.y); }
`;
const digits = v => v.toFixed(5), SWELL = 'vec3 swell(vec2 p,float t){ vec3 o=vec3(0); float a; ' + WAVES.map(([a, b, h, w]) => { const l = Math.hypot(a, b); return `a=${digits(a)}*p.x+${digits(b)}*p.y-${digits(w)}*t; o+=vec3(${digits(a / l * h)},0,${digits(b / l * h)})*cos(a)+vec3(0,${digits(h)},0)*sin(a); `; }).join('') + 'return o; }\n';   // the same waves as in motion.js
const GROUND = `vec3 row(float x){ float t=clamp((x-lineX)/8.,0.,318.); int i=int(t); float f=t-float(i); vec4 a=texelFetch(lineT,ivec2(i,0),0), b=texelFetch(lineT,ivec2(i+1,0),0); float f2=f*f,f3=f2*f;
 return vec3((2.*f3-3.*f2+1.)*a.x+(f3-2.*f2+f)*a.y*8.+(3.*f2-2.*f3)*b.x+(f3-f2)*b.y*8., mix(a.zw,b.zw,f)); }
float cliff(float x, float z, float e){ if(e<140.) return 0.; float a=172.+26.*sin(x*.0083)+30.*abs(sin(x*.017)); return smoothstep(.1,.8,sin(x*.0017+1.)+.5*sin(x*.0041))*smoothstep(a,a+95.,e)*(350.-130.*abs(sin(x*.0123+z*.001))-44.*abs(sin(x*.031-z*.002))); }
float land(float x, float z, vec3 r){ float u=z-r.y, e=abs(u)-r.z, X=x+org.x;
 return r.x+(u<0.?62.*smoothstep(12.,300.,e)+cliff(X,z,e)-200.*smoothstep(420.,1000.,e):16.*smoothstep(12.,80.,e)-330.*smoothstep(70.,760.,e))+5.*smoothstep(10.,26.,e)+smoothstep(20.,190.,e)*(15.*sin(X*.011+z*.017)+11.*sin(z*.023-X*.0073+1.3)+5.*sin(X*.031+2.*sin(z*.019))); }
`;
// needles and leaves are cut out of flat cards: K.rg = place on the card, K.b = -1 a fir branch, -2 a bunch of leaves. Above 0 = there is something
const CUT = `float cut(){ float u=abs(K.r), v=K.g; if(K.b>-1.5){ float a=abs(fract(v*7.-u*2.4)-.5)*2., t=abs(fract(u*13.-a*1.1)-.5)*2.; return min(max(max(t-.12-.8*a,.2-a),(.06-u)*9.),((1.-v*.9)*min(1.,v*4.+.3)-u)*5.); }
 vec2 q=(K.rg+1.)*2.2+V*9., id=floor(q); vec2 h=fract(sin(vec2(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3))))*43758.5453); q=fract(q)-.5-(h-.5)*.24; float c=cos(h.x*6.3),s=sin(h.x*6.3); q=mat2(c,s,-s,c)*q; return min(.4-length(q*vec2(1.,1.7)),1.05-length(K.rg)); }
`;
const FULL = `out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;
const SHADERS = {
  snow: [GROUND + `layout(location=0) in vec2 g; out vec3 P,N; out vec2 U;
void main(){ float x=g.x+gridX, e=4.; vec3 r=row(x); float z=r.y+g.y; N=normalize(vec3(land(x-e,z,row(x-e))-land(x+e,z,row(x+e)),2.*e,land(x,z-e,r)-land(x,z+e,r))); P=vec3(x,land(x,z,r),z); U=vec2(g.y,r.z); gl_Position=put(P); }`,
  LIGHT + `in vec3 P,N; in vec2 U; out vec4 o;
const vec3 RUN[4]=vec3[4](vec3(.88,.92,.97),vec3(.7,.8,.82),vec3(.68,.43,.17),vec3(.62,.29,.07)), SIDE[4]=vec3[4](vec3(.8,.87,.96),vec3(.13,.3,.06),vec3(.36,.29,.07),vec3(.24,.16,.05));
float bump(vec2 p){ return texture(noiseT,p*.0031).r*9.+texture(noiseT,p*.017+.3).g*1.9; }
float blur; vec4 soft(vec2 p){ return textureLod(noiseT,p,blur); }   // in a branch or a loop: with texture() many chips work out every branch for every pixel
void main(){
#ifdef SHORE
 float q0=length(P.xz-eye.xz); if(P.y-eye.y+LAKE+lean*q0-pow(max(q0-520.,0.),2.)*bend<0.&&U.x>U.y+60.) discard;
#endif
 vec2 w=P.xz+org*vec2(1,0); vec3 v=normalize(P-eye), n=normalize(N); float far=length(P-eye), a=abs(U.x), near=exp(-far*.0035), piste=1.-smoothstep(U.y-2.,U.y+12.,a);
 vec2 e=vec2(1.5,0); float b=bump(w); vec2 d=vec2(b-bump(w+e.xy),b-bump(w+e.yx))/1.5; n=normalize(n+vec3(d.x,0,d.y)*mix(.75,.2,piste)*(.35+.65*near));
 n.z+=piste*sin(U.x*2.1)*.07*exp(-far*.011);                       // combed snow on the run
 float rip=texture(noiseT,vec2(w.x*.0125,w.y*.0021)).r, ice=smoothstep(.56,.7,texture(noiseT,vec2(w.x*.0046,w.y*.0019)+.37).g)*piste; n.x+=(rip-.5)*.5*piste*exp(-far*.0022);   // wind ripples across the way: they rush past, so you feel the speed
 float t=clamp((P.x-lineX)/8.,0.,318.); int i=int(t); vec4 k0=texelFetch(lineT,ivec2(i,1),0), k1=texelFetch(lineT,ivec2(i+1,1),0); float tr=k0.y*k1.y, g0=P.z-mix(k0.x,k1.x,fract(t)), g1=abs(g0)-2.3, cut=tr*exp(-g1*g1*1.9);
 n.z+=tr*sign(g0)*g1*1.5*exp(-g1*g1*1.5); n=normalize(n);
 float yr=when(P.x), z0=texture(noiseT,w*.0052).g, turn=smoothstep(z0-.12,z0+.12,fract(yr)*1.5-.25); int y0=int(yr); y0=turn>.5?(y0+1)&3:y0; float white=y0==0?1.:y0==1?piste*.6:0., patchy=y0==0?0.:smoothstep(.5,.66,texture(noiseT,w*.011+.2).r)*(y0==1?.75:.4);   // the next season comes in patches
 float Y=P.y+org.y, rk=0., moss=1.; vec3 r1, r2; if(normalize(N).y<.95&&piste<1.){ vec2 rq=vec2(w.x+w.y*.7,Y*1.7); r1=texture(noiseT,rq*.0052).rgb; r2=texture(noiseT,rq*.027).rgb; rk=smoothstep(.8,.62,normalize(N).y+(r1.b-.5)*.3)*(1.-piste); n=normalize(mix(n,normalize(N+(vec3(r1.r,r2.g,r1.g)-.5)*1.5+(r2-.5)*.9),rk)); moss=smoothstep(.5,.75,n.y*.7+(r2.b-.5)*.35+.3*sin(Y*.13+r1.g*11.)); }   // steep ground is bare rock in layers; moss or snow holds on its ledges
 float nl=dot(n,moon), sh=mix(1.,shade(P),smoothstep(.06,.34,nl)), dif=smoothstep(-.12,1.,nl)*sh; white*=1.-rk*(1.-moss);
 vec3 alb=mix(SIDE[y0],RUN[y0]*(.9+.2*rip),piste*(1.-patchy)); alb=mix(alb,vec3(.62,.75,.9),ice*.55*white);
 if(y0>0&&near>.08){ vec2 q=w*.17, id=floor(q); vec3 k=fract(sin(vec3(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9))))*43758.5453); float s=smoothstep(.24,.12,length(fract(q)-.25-.5*k.xy))*near*step(y0==3?.1:y0==1?.35+.5*piste:.7,k.z);
  alb=mix(alb,y0==1?(k.x>.6?vec3(.95,.8,.2):k.x>.3?vec3(.9,.35,.5):vec3(.95)):y0==2?vec3(.2,.17,.03):mix(vec3(.6,.06,.02),vec3(.85,.5,.05),k.y),s*.85); }   // flowers, dry grass, fallen leaves
 if(rk>0.) alb=mix(alb,mix(mix(vec3(.1,.1,.125),vec3(.27,.23,.2),r1.g)*(.62+.7*r2.r)*(.86+.14*sin(Y*.42+r1.r*14.)),y0==0?vec3(.8,.87,.96):y0==1?vec3(.12,.21,.035):y0==2?vec3(.24,.2,.05):vec3(.2,.13,.03),moss*.9),rk);
 blur=max(0.,log2(far*.018)); vec3 heat=vec3(0); vec4 e0=y0==2?ember(P):vec4(0); if(e0.r+e0.g+e0.b>.004){ vec3 z1=soft(w*.021).rgb; vec4 b=ember(P+(z1.rbg-.5)*64.); alb=mix(alb,vec3(.022,.018,.016),smoothstep(.2,.6,b.r+(z1.b-.5)*.5)*.94); heat=alb*vec3(3.4,1.1,.22)*b.b+vec3(3.6,.75,.06)*smoothstep(.6,.8,soft(w*.06+T*.03).r+b.g*.16)*b.g; }   // where the woods burnt, and where they burn now
 vec3 c=alb*(SUN*dif*1.02+sky(n)*(1.-.45*cut))+heat;
 c+=vec3(.01,.04,.11)*(1.-smoothstep(0.,.45,abs(nl-.12)))*sh*.8*white;   // light soaking through the snow where it turns away
 vec3 r=reflect(v,n); c+=SUN*pow(max(dot(r,moon),0.),14.)*(.2+.5*ice)*sh*(.2+.8*white)+glow*pow(1.-max(dot(-v,n),0.),3.)*.8;
 c+=mix(vec3(.1,1.5,1.),vec3(.7,.35,1.9),.5+.5*sin(w.x*.02))*mix(k0.z,k1.z,fract(t))*exp(-g0*g0*.028)*(.35+cut);   // the booster leaves light in the snow
 if(white>0.&&far>40.&&far<700.){ vec2 q=w*2.1, id=floor(q); vec3 k=fract(sin(vec3(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9))))*43758.5453); float gl0=length(fract(q)-.2-.6*k.xy);
 vec3 sn=normalize(n+(k-.5)*1.7); c+=(SUN+glow*2.)*pow(max(dot(normalize(moon-v),sn),0.),46.)*smoothstep(.36,.05,gl0)*4.2*sh*white*exp(-far*.0062)*smoothstep(40.,130.,far); }   // glitter
 for(int i=0;i<12;i++){ vec4 m=marks[i]; if(m.w<.5) break; if(m.w>1.5&&abs(P.x-m.x)>330.) continue; float d=length(P.xz-m.xy);
  if(m.w<1.5){ float s=abs(P.x-m.x+9.*sin(w.y*.021)+5.*sin(w.y*.047+1.))-15.; if(s<9.){ vec2 f=vec2(w.x*.02,w.y*.02-T*.7); vec3 q=normalize(vec3(soft(f).r-.5,1.6,soft(f*1.7).g-.5)); float foam=smoothstep(.5,.75,soft(f*2.3).b+smoothstep(-7.,0.,s)*.35);
   c=mix(c,vec3(.02,.13,.17)*(SUN+.3)+air(reflect(v,q))*.55+SUN*pow(max(dot(reflect(v,q),moon),0.),30.)*2.+foam*.6*(SUN*.6+.2),smoothstep(3.,-1.,s)*smoothstep(420.,300.,a)); } }   // a stream across the run
  else if(m.w<2.5||m.w>6.&&m.w<7.){ if(d>330.) continue; vec2 q=(P.xz-m.xy)/max(d,.1), h=hero.xz-m.xy; float k=dot(h,q), f=m.w<2.5?(m.w-2.)*2.:m.w-6., s=(1.-.9*smoothstep(7.,3.,length(h-q*k))*step(0.,k)*step(k,d))*(.35+.95*smoothstep(.38,.56,soft(q*.4+m.xy*.013+T*.017).r));   // its light flickers; you throw a shadow in it, and so do the trunks around it
   if(m.w<2.5){ float b=soft(w*.03+T*.05).r; c=mix(c,vec3(.02,.015,.01),smoothstep(m.z+12.,m.z-2.,d+b*12.)*.9); c+=vec3(3.4,.8,.08)*smoothstep(.5,.75,b)*smoothstep(m.z+4.,0.,d); } c+=alb*vec3(3.6,1.15,.2)*max(exp(-d*.013)-.0137,0.)*f*s; }   // burnt ground under a fire
  else if(m.w<6.&&m.w>4.5){ vec2 q=P.xz-m.xy; float hot=exp(-m.z*1.1), r=d*(.6+.9*soft(normalize(q+.01)*.4+m.xy*.013).r); c=mix(c,vec3(.02,.016,.018),smoothstep(36.,12.,r)*.93); c+=mix(vec3(1.4,.1,.01),vec3(8.,4.4,1.8),hot)*hot*smoothstep(15.,3.,r)*(.4+1.2*smoothstep(.4,.7,soft(w*.07).g))+vec3(3.2,.7,.07)*hot*smoothstep(.6,.72,soft(w*.11).r)*smoothstep(42.,15.,r); }   // where lightning struck: a crater that cools
  else if(m.w>8.) c+=alb*vec3(2.6,1.05,.26)*exp(-d*d*.0004)*(.6+.4*n.y);   // light from the windows of a hut
  else { float r0=d-m.z, k=m.w-3.; c+=vec3(1.2,.9,2.6)*(exp(-r0*r0*.25)*(.6+1.8*k)+step(r0,0.)*(.12+.5*k*k)*(.6+.4*sin(T*14.+d))); } }   // a ring where lightning strikes
 float up=max(hero.y-P.y,0.), hd=length(P-vec3(hero.x,P.y,hero.z)); c*=1.-.62*exp(-hd*hd/(70.+up*2.5))/(1.+up*.007); float ring=length(P.xz-aim.xy)-22.; c+=vec3(.25,1.5,1.05)*exp(-ring*ring*.16)*aim.z;   // soft dark spot under the skier
 o=vec4(haze(c,P),1.); }`],
  things: [`layout(location=0) in vec3 p; layout(location=1) in vec3 q; layout(location=2) in vec4 k; layout(location=3) in vec4 at; layout(location=4) in vec2 r; out vec3 P,N,L; out vec4 K; out float V,W,E;
void main(){ W=when(at.x); E=ember(at.xyz).b; float c=cos(r.x),s=sin(r.x); mat3 R=mat3(c,0,-s,0,1,0,s,0,c); vec3 a=p; a.x+=a.y*a.y*.02*sin(T*1.3+at.x*.02+org.x*.02+at.z*.03)*step(k.w,1.5); L=p; P=R*(a*at.w)+at.xyz; N=R*q; K=k; V=r.y; gl_Position=put(P); }`,
  LIGHT + `in vec3 P,N,L; in vec4 K; in float V,W,E; out vec4 o;
void main(){ vec3 n=normalize(N), v=normalize(P-eye), c; float near=exp(-length(P-eye)*.004); if(K.w>2.5){ o=vec4(haze(V>1.5?K.g*vec3(1.8,.85,.08):K.rgb*min(1.,1.+V),P),1.); return; }
 vec3 z=texture(noiseT,L.xy*2.3+L.z*1.7+V).rgb; n=normalize(n+(z-.5)*.7*near); float nl=dot(n,moon), sh=mix(1.,shade(P+n*2.),.75), snow=smoothstep(.42,.62,K.w*.72+(z.r-.5)*.9+n.y*.12+V*.12-.06);
 int y=int(W+.999-V)&3; vec3 k=K.rgb; if(y>0){ snow=0.; if(k.g>k.r*2.5) k=(y==1?(V<.6?vec3(.9,.3,.38):vec3(.13,.33,.05)):y==2?(V>.8?vec3(.04,.03,.02):vec3(.17,.2,.04)):mix(vec3(.55,.06,.02),vec3(.78,.4,.03),fract(V*3.)))*K.g*11.*(.5+z.r); else if(min(K.r,K.b)>.7) k=vec3(.34,.15,.06); else k*=vec3(1.2,1.,.75); }   // leaves of the season; bare wood where snow would lie
 if(K.b>.09&&K.b<.2){ float g=texture(noiseT,L.xz*1.3+L.y*2.9+V).r; k=mix(k*(.45+1.3*g),y==1?vec3(.1,.2,.03):y==2?vec3(.2,.18,.04):vec3(.17,.12,.03),y>0?smoothstep(.7,.95,n.y*.6+z.g*.7):0.); }   // stone has grain, and moss on top
 c=mix(k*(.75+.5*V),vec3(.84,.9,.97)*max(max(K.r,K.g),.72),snow); float w=mix(.0,.25,snow);
 c=c*(SUN*max((nl+w)/(1.+w),0.)*sh+sky(n)*mix(2.1,1.05,snow)+vec3(.1,.13,.17)*max(dot(n,normalize(vec3(-.8,.5,.2))),0.)*(1.-snow)+vec3(2.6,.85,.17)*E*(.75+.25*n.y)); float rim=pow(1.-max(dot(-v,n),0.),3.)*max(dot(v,moon)*.5+.5,0.); c+=SUN*rim*.16*sh*(.3+snow);
 o=vec4(haze(c,P),1.); }`],
  leaf: ['things', LIGHT + `in vec3 P,N,L; in vec4 K; in float V,W,E; out vec4 o;
` + CUT + `void main(){ if(K.b<-1.5&&dot(N,P-eye)>0.) discard; float hole=cut(), al=clamp(.5+hole/max(fwidth(hole),.01),0.,1.); if(al<.3) discard;   // the far side of a tree is not worth painting
 float B=max(dot(normalize(P-eye),moon),0.); vec3 n=normalize(N), c=vec3(.02,.085,.08); float sh=shade(P+n*2.,1); int y=int(W+.999-V)&3; float nl=dot(n,moon), t=K.b<-1.5?.75+.5*fract(K.w*7.+L.y*9.):.5+.8*K.g, snow=y>0?0.:smoothstep(.42,.6,K.w*.72+n.y*.12+V*.12-.06+(K.b<-1.5?0.:(abs(K.r)-.4)*.3));
 if(y>0) c=y==1?(V<.6?vec3(.84,.36,.36):vec3(.12,.31,.05)):y==2?(V>.8?vec3(.04,.03,.02):vec3(.16,.19,.04)):mix(vec3(.51,.06,.02),vec3(.73,.37,.03),fract(V*3.));
 c=mix(c*t*(.75+.5*V),vec3(.75,.81,.87),snow)*(SUN*max((nl+.1)/1.1,0.)*mix(1.,sh,.75)+sky(n)*mix(2.,1.05,snow)+vec3(2.6,.85,.17)*E+SUN*vec3(1.,1.15,.55)*max(.4-nl,0.)*(.25+B*B)*(.35+.65*sh)*1.5*(1.-snow*.6));   // the last part is light that comes through the leaf from behind
 o=vec4(haze(c,P),al); }`],
  body: [`layout(location=0) in vec4 p; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec4 c; layout(location=4) in vec3 u; out vec3 P,N; out vec4 C; out float E;
void main(){ vec3 d=b.xyz-a.xyz; E=ember(a.xyz).b; float l=length(d); vec3 y=l>.001?d/l:vec3(0,1,0), s=normalize(cross(y,abs(dot(y,u))>.98?vec3(1,0,0):u)), n=cross(s,y); float r=mix(a.w,b.w,p.w), f=fract(c.w);
 f=f<.001?1.:f; P=mix(a.xyz,b.xyz,p.w)+(s*p.x+n*p.z*f+y*p.y*min(1.,f*2.5))*r; N=normalize(s*p.x+n*p.z/f+y*p.y); C=c; gl_Position=put(P); }`,
  LIGHT + `in vec3 P,N; in vec4 C; in float E; out vec4 o;
void main(){ vec3 n=normalize(N), v=normalize(P-eye), r=reflect(v,n); float k=floor(C.w); if(k>2.5){ o=vec4(haze(C.rgb*(.7+.5*max(dot(-v,n),0.)),P),1.); return; } float nl=dot(n,moon), sh=mix(1.,shade(P+n*1.4),.7), f=pow(1.-max(dot(-v,n),0.),3.); vec3 c=C.rgb;
 vec3 key=normalize(vec3(-.8,.5,.25)); vec3 lit=SUN*max((nl+.2)/1.2,0.)*sh+sky(n)*1.15+vec3(.42,.41,.47)*max(dot(n,key),0.)+vec3(2.,.65,.13)*E; if(C.r>.7&&C.g>.3&&C.g<.5) lit+=SUN*vec3(.55,.12,.05)*smoothstep(-.7,.2,nl)*(1.-max(nl,0.))*sh;   // a soft light from the camera side keeps the skier readable
 c=c*lit+SUN*f*(.1+.55*max(dot(v,moon),0.))*sh; if(k>.5) c+=(SUN*pow(max(dot(r,moon),0.),k>1.5?70.:24.)*(k>1.5?2.:.5)+air(r)*(k>1.5?1.6:.4)+glow*(k>1.5?1.8:.2)*max(r.y+.3,0.)+vec3(.5)*pow(max(dot(r,key),0.),40.)*(k>1.5?1.:.25));
 o=vec4(haze(c,P),1.); }`],
  puff: [`layout(location=0) in vec2 q; layout(location=1) in vec4 a; layout(location=2) in vec4 c; out vec2 u; out vec3 P; out vec4 C; out float S,E;
void main(){ u=q; S=fract(a.x*.0+c.a*7.31+c.r); C=vec4(c.rgb,fract(c.a)); S=floor(c.a)*.137; E=ember(a.xyz).b; P=a.xyz+(camR*q.x+camU*q.y)*a.w; C.a*=smoothstep(8.,60.,dot(a.xyz-eye,camF)); gl_Position=VP*vec4(P,1.); }`,
  LIGHT + `in vec2 u; in vec3 P; in vec4 C; in float S,E; out vec4 o;
void main(){ float r=length(u); if(r>1.) discard; vec3 z=texture(noiseT,u*.21+vec2(S,S*1.7)+T*.012).rgb, y=texture(noiseT,u*.55+vec2(S*2.3,S)-T*.02).rgb; float a=smoothstep(1.,.42,r+(z.r-.5)*.75+(y.g-.5)*.4)*smoothstep(1.,.78,r)*C.a; if(a<.004) discard;
 vec3 n=normalize(camR*(u.x+(z.g-.5)*1.5)+camU*(u.y+(y.b-.5)*1.3)-camF*sqrt(max(1.-r*r,.05))); float nl=dot(n,moon);
 vec3 c=C.rgb*(C.r>1.?vec3(.5+y.r):SUN*(max((nl+.5)/1.5,0.)*1.3+.2)+sky(n)*1.05); c+=SUN*pow(r,3.)*pow(max(dot(normalize(P-eye),moon),0.),3.)*.3+vec3(.5,.14,.025)*E*step(C.r,1.)*max(.6-.6*n.y,0.); o=vec4(haze(c,P)*a,a); }`],
  peaks: [`layout(location=0) in vec3 p; layout(location=1) in vec3 q; out vec3 P,N,D; void main(){ D=p-vec3(0,30,0); P=eye+vec3(p.x,(mir>.5?-2.*LAKE-D.y:D.y)-length(p.xz)*lean,p.z); N=q; gl_Position=VP*vec4(P,1.); }`,
  LIGHT + `in vec3 P,N,D; out vec4 o;
void main(){ if(D.y<-LAKE) discard; vec3 d=D, n=normalize(N), z=texture(noiseT,d.xz*.00062+d.y*.0002).rgb-.5, y=texture(noiseT,vec2(d.x*.8+d.z,d.y*1.5)*.0031).rgb-.5, x=texture(noiseT,vec2(d.x-d.z*.7,d.y*1.3)*.0093).rgb-.5; vec3 m=normalize(n+z*.4+y*.65+x*.6); float up=d.y+LAKE, snow=smoothstep(.7,.8,n.y+z.r*.1+y.r*.26+x.g*.12-.07*smoothstep(260.,0.,up))*smoothstep(1.-cap,1.3-cap,m.y*.6+.4+y.g*.4), nl=max(dot(m,moon),0.);
 vec3 rock=mix(vec3(.07,.075,.1),vec3(.24,.2,.17),y.g+.5)*(.8+.3*sin(d.y*.09+z.r*26.)*(x.r+.6)); rock=mix(rock,vec3(.075,.13,.03),smoothstep(.5,.8,m.y+z.b*.5)*smoothstep(330.,60.,up+z.r*260.)*(1.-cap)*.9);   // moss and meadows low down, once the snow is gone
 vec3 c=mix(rock,vec3(.86,.93,1.),snow)*(SUN*nl*1.7+sky(m)); float l=length(d.xz); vec3 a=air(normalize(vec3(d.x,d.y-l*lean,d.z))); o=vec4(mix(c,a,min(.92,.2+.3*smoothstep(260.,0.,up)+l*.00002+(fog-.00052)*420.)),1.); }`],
  night: [FULL, LIGHT + SWELL + `in vec2 uv; out vec4 o;
void main(){ vec2 s=uv*2.-1.; vec3 d=normalize(camF+camR*s.x*lens.x+camU*s.y*lens.y); if(mir>.5) d.y=-d.y-2.*lean; float k=-d.y-lean;
 if(k>0.){ float L=min(LAKE/k,9000.); vec2 w=d.xz*L; vec3 a=texture(noiseT,w*vec2(.0016,.0007)+T*.004).rgb-.5, b=texture(noiseT,w*vec2(.0083,.0035)-T*.011).rgb-.5; float e=min(1.,900./L); vec3 g=swell(w*.13,T*.5)*e; vec2 q=(a.rg+b.rg*.6)*vec2(.006,.022)*e+g.xz*vec2(.0002,.0009); vec3 r=texture(mirT,uv+q).rgb*.8;   // the mirror picture, moved by the waves
  float f=.55+.4*pow(1.-k,5.); o=vec4(mix(vec3(.012,.05,.07)*(SUN+.25),r,f)+SUN*(smoothstep(.17,.3,b.b)+.5*smoothstep(6.,14.,g.y))*pow(max(dot(d*vec3(1,-1,1),disc),0.),24.)*1.6,1.); return; }
 vec3 c=air(d);
 for(int i=0;i<2;i++){ float k=i==0?95.:190.; vec3 q=d*k, id=floor(q), h=fract(sin(vec3(dot(id,vec3(127.1,311.7,74.7)),dot(id,vec3(269.5,183.3,246.1)),dot(id,vec3(113.5,271.9,124.6))))*43758.5453); float b=length(q-id-.25-.5*h);
  c+=mix(vec3(.65,.8,1.3),vec3(1.3,1.,.75),h.y)*step(i==0?.93:.95,h.z)*smoothstep(.22,.0,b)*(i==0?2.6:.9)*(.65+.35*sin(T*(1.+3.*h.x)+h.y*40.))*smoothstep(.0,.16,d.y+lean)*smoothstep(.2,.06,zen.b); }
 float m=dot(d,disc), r=acos(min(m,1.))/.034; if(r<1.15){ vec3 z=texture(noiseT,(d.xy-disc.xy)*7.+.4).rgb; c=mix(c,vec3(3.,2.6,2.)*SUN*(.5+.75*smoothstep(.25,.7,z.r))*(1.-.3*r*r),smoothstep(1.06,.95,r)); } c+=vec3(.5,.66,.95)*exp(-max(r-1.,0.)*1.3)*.24;
 if(arc.w>.01){ float q=dot(d,arc.xyz)-1.; c+=vec3(.55,.5,1.1)*arc.w*(exp(q*30.)*1.5+exp(q*5.)*.3)*(.3+1.6*smoothstep(.35,.75,texture(noiseT,d.xz/(max(d.y+lean,0.)+.25)*.3+T*.01).r)); }   // lightning inside the clouds
 o=vec4(c,1.); }`],
  curtain: [`layout(location=0) in vec2 q; out vec3 C; out vec2 U; out float R; uniform vec4 face; uniform vec2 span;
void main(){ float L=float(gl_InstanceID), s=q.x, a=(s-.5)*2.; vec4 k=textureLod(paintT,vec2(s,.5),0.); float D=5.2+L*1.9;
 vec2 p=vec2(a*face.z*D+.62*sin(a*7.+T*.13+L*2.1)+.24*sin(a*17.-T*.21+L), D+.95*sin(a*4.3+T*.1+L*1.7)+.5*sin(a*11.-T*.16+L*4.)); float h=(.7+1.*k.a)*span.y; 
 vec3 d=vec3(face.x*p.y-face.y*p.x,(.74+L*.16+.12*sin(a*5.+L+T*.07)+q.y*h)*face.w,face.y*p.y+face.x*p.x); C=k.rgb*k.a*(1.-L*.27)*span.x*smoothstep(0.,.06,s)*smoothstep(1.,.94,s); if(mir>.5) d.y=-d.y; d.y-=length(d.xz)*lean; U=vec2(s*7.+L*.37,q.y); R=1.; gl_Position=VP*vec4(eye+d*1500.,1.); }`,
  `in vec3 C; in vec2 U; in float R; out vec4 o;
void main(){ if(U.y>1.5){ float q=max(3.-U.y,0.); o=vec4(C*R*q*q*q,0.); return; }   // lightning: brightest in the middle
 float v=clamp(U.y,0.,1.), a=texture(noiseT,vec2(U.x*.62,T*.006+v*.015)).r, b=texture(noiseT,vec2(U.x*2.9,T*.011+.4)).g, ray=.25+1.5*smoothstep(.28,.72,a)*(.35+1.1*smoothstep(.25,.75,b));
 float e=smoothstep(0.,.055,v)*(exp(-v*2.9)*.8+exp(-v*17.)*.9)*(1.-smoothstep(.72,1.,v)); float l=max(max(C.r,C.g),C.b); vec3 c=mix(C,vec3(.42,.16,1.)*l,smoothstep(.12,.75,v)*.75)+l*vec3(.45,.6,.5)*exp(-v*22.)*.28; o=vec4(c*ray*e*R,0.); }`],
  mist: [`out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,.9963,1.); }`, LIGHT + `in vec2 uv; out vec4 o;
void main(){ vec2 s=uv*2.-1.; vec3 d=normalize(camF+camR*s.x*lens.x+camU*s.y*lens.y); float k=-d.y-lean, H=LAKE-80.; if(k<H/3700.) discard; float a=H/k, b=min(LAKE/k,3900.), j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))), t=0.;
 for(int i=0;i<7;i++){ float L=mix(a,b,(float(i)+j)/7.), y=LAKE-k*mix(a,b,(float(i)+.5)/7.); vec2 w=d.xz*L; t+=smoothstep(.44,.78,texture(noiseT,w*.00023+vec2(T*.0013,0)).r*.62+mix(.5,texture(noiseT,w*.0012+vec2(-T*.004,y*.003)).g,exp(-L*.0011))*.38)*exp(-y*.036); }   // seven steps through the mist, so it has depth and drifts
 float A=1.-exp(-t*(b-a)*(.0003+.0009*clamp(low.r-low.b,0.,1.))); o=vec4(air(vec3(d.x,.03-lean,d.z))*1.15+SUN*(.1+.8*pow(max(dot(d,disc),0.),6.)),1.)*A; }`],
  grass: [GROUND + `out vec3 P; out vec4 C; out float E; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ int id=gl_InstanceID>>1, b=gl_VertexID/3, v=gl_VertexID%3; float sd=(gl_InstanceID&1)==0?-1.:1.; vec2 c=vec2(floor((eye.x+org.x)/13.)+float(id%44),id/44); float a=h(c+sd*31.), q=h(c.yx+sd*17.), g=h(c*1.7+sd), x=(c.x+a)*13.-org.x, e=pow(c.y+q,1.3)*1.4-9., yr=when(x), k=h(vec2(float(b)+c.y,c.x+g)), an=float(b)*2.4+a*6.3; vec3 r=row(x); float z=r.y+sd*(r.z+e); int y=int(yr+g*.98)&3;
 float s=y==0?step(.86,g)*.45:y==1?1.:y==2?1.35:1.1; s*=smoothstep(.25,.5,textureLod(noiseT,vec2(x+org.x,z)*.007,0.).g+(e<2.?-.22:.1))*smoothstep(560.,380.,x-eye.x); for(int i=0;i<12;i++) if(marks[i].w>.5&&marks[i].w<1.5&&abs(x-marks[i].x)<26.) s=0.;
 vec4 b1=ember(vec3(x,0,z)); E=b1.b; float bu=y==2?smoothstep(.25,.6,b1.r):0., H=(6.+8.*k)*s*(1.-.6*bu), t=v==2?1.:0.; vec2 f=vec2(cos(an),sin(an)), p=f*2.6*fract(k*7.)+f.yx*vec2(-1,1)*(v==0?-.75:v==1?.75:0.)+(f*.4+vec2(.1,.16)*sin(T*2.2+x*.03+z*.05))*H*t;
 P=vec3(x+p.x,land(x,z,r)-.6+H*t,z+p.y); C=vec4((y==0?vec3(.62,.5,.33):y==1?vec3(.16,.36,.05):y==2?vec3(.62,.47,.13):vec3(.45,.27,.07))*(.4+.9*t)*(.75+.5*g)*(1.-.93*bu),t); gl_Position=s<.05?vec4(2,2,2,1):put(P); }`,
  LIGHT + `in vec3 P; in vec4 C; in float E; out vec4 o; void main(){ float s=shade(P,1); o=vec4(haze(C.rgb*(SUN*(.8*s+vec3(1.,1.15,.5)*pow(max(dot(normalize(P-eye),moon),0.),3.)*C.a*(.3+s))+sky(vec3(0,.8,0))*1.1+vec3(2.6,.85,.17)*E),P),1.); }`],
  trail: [`layout(location=0) in vec4 p; layout(location=1) in vec4 k; out vec3 C; out vec2 U; out float R; void main(){ C=k.rgb; R=k.a; U=vec2((p.x+org.x)*.0065,p.w); gl_Position=VP*vec4(p.xyz,1.); }`, null],
  flake: [`out float A,Q; out vec2 U; void main(){ vec3 h=fract(sin(vec3(gl_InstanceID)*vec3(12.9898,78.233,37.719)+vec3(1,2,3))*43758.5453), B=vec3(520,300,420), c=eye+camF*230., p=mod(h*B+vec3(-14.+9.*sin(T*.7+h.x*30.),-26.-22.*h.y,8.*sin(T+h.z*40.))*T+blow-c-vec3(org,0),B)-.5*B+c;
 vec4 a=VP*vec4(p,1.), b=VP*vec4(p-vel,1.); U=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1); gl_Position=vec4(2,2,2,1); if(min(a.w,b.w)<6.) return;   // each flake is stretched by how far the camera moves: speed becomes visible
 vec2 q=a.xy/a.w*lens, s=b.xy/b.w*lens-q; float l=length(s), d=length(p-eye), r=clamp(size*dust.w*(1.+h.x)/d,1.,12.)*.5; s=l>.5?s/l:vec2(0,1); A=smoothstep(8.,60.,d)*smoothstep(260.,120.,length(p-c))*(.35+.5*h.z)/(1.+l/r*.045)*(1.-.85*rush*smoothstep(.2,.8,length(a.xy/a.w))); Q=l/r; float along=U.y>0.?l+r:-r; U.y=along/r;
 gl_Position=vec4((q+s*along+vec2(-s.y,s.x)*U.x*r)/lens,a.z/a.w,1.); }`,
  `in float A,Q; in vec2 U; out vec4 o; void main(){ float a=smoothstep(1.,.2,length(vec2(U.x,U.y-clamp(U.y,0.,Q))))*A; if(dust.w>1.5) a=min(1.,a*1.9); o=vec4(dust.rgb*a+glow*a*2.,a*(dust.r>1.?0.:.5+.3*step(1.5,dust.w))); }`],
  flood: [GROUND + SWELL + `layout(location=0) in vec2 g; out vec3 P,N,U;
vec3 surf(vec2 q, out float h){ float u=q.y, x=max(sea.x+min(230.,max(0.,abs(u)-sea.y*.55)*1.25)-q.x,lineX+8.); vec3 r=row(x); float z=r.y+u; h=smoothstep(0.,46.,q.x)*(1.-.3*smoothstep(60.,300.,q.x))*(1.-.96*sea.z*smoothstep(100.,48.,abs(z-mix(eye.z,hero.z,clamp((x-eye.x)/(hero.x-eye.x),0.,1.))))*smoothstep(eye.x-190.,eye.x-70.,x));   // low between the camera and you
 vec3 w=swell(vec2(x+org.x,z),T)*h; return vec3(x+w.x+h*h*34.*smoothstep(130.,46.,q.x),land(x,z,r)-5.+h*88.+w.y,z+w.z); }
void main(){ float h, k; vec2 q=vec2(g.x,g.y); P=surf(q,h); N=cross(surf(q+vec2(3,0),k)-P,surf(q+vec2(0,3),k)-P); U=vec3(q,h); gl_Position=put(P); }`,
  LIGHT + `in vec3 P,N,U; out vec4 o;
void main(){ vec3 v=normalize(P-eye), z=texture(noiseT,vec2(P.z*.011,U.x*.006+P.y*.006-T*.35)).rgb, y=texture(noiseT,vec2(P.z*.034,(U.x+P.y)*.017-T*.8)).rgb, n=normalize(normalize(N)+(z-.5)*.8+(y-.5)*.6); if(dot(n,v)>0.) n=-n; float h=U.z, f=pow(1.-max(dot(-v,n),0.),4.), nl=dot(n,moon), sh=shade(P), thin=smoothstep(.45,1.05,h)*smoothstep(170.,30.,U.x);
 vec3 c=vec3(.02,.12,.14)*(SUN*(.3+.7*max(nl,0.)*sh)+sky(n))+vec3(.05,.42,.33)*SUN*thin*(.35+1.2*pow(max(dot(v,moon),0.),2.));   // the crest is thin, so the light comes through it
 c=mix(c,air(reflect(v,n)),.05+.6*f)+SUN*pow(max(dot(reflect(v,n),moon),0.),50.)*2.*sh; float a=smoothstep(.5,.72,z.g*.55+y.r*.45+.5*smoothstep(26.,0.,U.x)+.24*smoothstep(.8,1.1,h)); o=vec4(haze(mix(c,vec3(.8,.88,.9)*(SUN*(.3+.6*max(nl,0.)*sh)+sky(n)),a*.92),P),1.); }`],
  depth: ['body', 'void main(){}'], depthThings: ['things', 'void main(){}'], depthSnow: ['snow', 'void main(){}'],
  down: [FULL, `in vec2 uv; out vec4 o; uniform float first; void main(){ vec2 t=.5/vec2(textureSize(tex,0)); vec4 c=texture(tex,uv)*4.; for(int i=0;i<4;i++) c+=texture(tex,uv+t*vec2(i<2?2.:-2.,(i&1)==0?2.:-2.)); c/=8.; if(first>.5){ float l=max(max(c.r,c.g),c.b); c*=smoothstep(1.,2.4,l); c=min(c,vec4(12)); } o=c; }`],
  up: [FULL, `in vec2 uv; out vec4 o; void main(){ vec2 t=1./vec2(textureSize(tex,0)); vec4 c=vec4(0); for(int i=0;i<4;i++){ float s=i<2?1.:-1., q=(i&1)==0?1.:-1.; c+=texture(tex,uv+t*vec2(s,q)*.5)*2.+texture(tex,uv+t*(i<2?vec2(s*0.+q,0):vec2(0,q))); } o=c/12.; }`],
  // what the season does to the glass in front of you, near its edges: how it bends the picture, ice or shadow, shine. Drawn at half size, it is soft anyway
  glass: [FULL, `in vec2 uv; out vec4 o; uniform vec4 pane;
float frost(vec2 p,float d,float a){   // ice flowers: needles that grow in from the edge, long and short ones, with side branches
 float h=0.; if(d>a*1.45) return h; for(int i=0;i<3;i++){ float k=float(i), s=p.x*(5.+k*9.)+k*3.7+d*(k-.8)*9., c=floor(s), n=texture(noiseT,vec2(c*.137+k*.3,.21)).r, l=a*(.35+1.1*n*n)*(1.-k*.22), x=abs(fract(s)-.5+(n-.5)*d*3.), t=d/l; if(t>1.) continue;
  float b=abs(fract(d*(34.+k*20.)-x*2.6)-.5); h=max(h,(1.-t)*(smoothstep(.05,.0,x*(.5+t))+smoothstep(.22,.0,b)*smoothstep(.5*(1.-t),0.,x)*.75)); }
 return h+.55*smoothstep(a*.34,0.,d+(texture(noiseT,p*3.).r-.5)*a*.4); }
vec4 wet(vec2 p,float g,float t){   // drops on the glass: they hang, then slide a little. Gives how they bend the light, how solid they are, and their shine
 vec2 q=p*g; float c=floor(q.x), r=texture(noiseT,vec2(c*.173,.37)).g, w=t*(.25+r)+r*9.; q.y+=floor(w)+smoothstep(.55,1.,fract(w)); vec2 i=floor(q), f=fract(q)-.5; vec4 h=fract(sin(vec4(1,2,3,4)*dot(i,vec2(12.99,78.23))+i.x)*43758.5); f-=(h.xy-.5)*.5; f.y*=.8+.2*step(f.y,0.); float R=.09+.27*h.z*h.z, d=length(f)/R; return d<1.&&h.w>.45?vec4(f/R*d,smoothstep(1.,.75,d),smoothstep(.5,.0,length(f/R-vec2(-.35,.45)))):vec4(0); }
void main(){ vec2 q=uv-.5, z=vec2(textureSize(tex,0)), at=vec2(0); z/=min(z.x,z.y); vec2 s=uv*z, b=(.5-abs(q))*z; float e=dot(q,q), ice=0., shine=0., edge=min(b.x,b.y);
 if(pane.x>.01){ float a=pane.x*(.05+.62*e); ice=min(max(frost(s.yx+step(0.,q.x)*3.,b.x,a),frost(s+step(0.,q.y)*7.,b.y,a)),1.); at+=clamp(vec2(dFdx(ice),dFdy(ice))*.01,-.012,.012); }
 if(pane.y>.01&&edge<.3){ vec2 n=texture(noiseT,vec2(uv.x*2.2,uv.y*1.1-T*.21)).rg+texture(noiseT,vec2(uv.x*5.,uv.y*2.3-T*.47)).gb*.5-.75; at+=n*pane.y*smoothstep(.3,.0,edge)*.016; }
 if(pane.z>.01&&edge<.27){ float a=smoothstep(.27,.1,edge)*pane.z; vec4 d=wet(s,5.,T*.22*pane.w); if(d.z<.01) d=wet(s+3.3,12.,0.); at-=d.xy*d.z*a*.05; shine=d.w*d.z*a; ice-=d.z*a*.22*(1.-d.w); }
 o=vec4(at*10.+128./255.,ice*.8+.2,shine); }`],
  final: [FULL, `in vec2 uv; out vec4 o; uniform sampler2D bloomT, glassT; uniform vec4 veil, pane, sunAt, box; uniform vec2 curve;   // box: a panel of the interface, its middle and half its size; curve: its round corners and how far the frost spreads, all in pixels; behind it the picture is frosted
vec4 pic(vec2 u){ return textureLod(tex,u,0.); }   // without looking for a smaller copy, so a branch that is not needed costs nothing
vec3 px(vec2 u){ vec3 c=pic(u).rgb; return c/(1.+max(c.r,max(c.g,c.b))); }
vec3 film(vec3 x){ x*=.82; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 q=uv-.5, z=vec2(textureSize(tex,0)), at=uv; z/=min(z.x,z.y); float e=dot(q,q), ice=0., shine=0.; vec3 c; if(box.z>0.){ vec2 b=abs(gl_FragCoord.xy-box.xy)-box.zw+curve.x; if(length(max(b,0.))+min(max(b.x,b.y),0.)>curve.x) discard; }
 if(pane.x+pane.y+pane.z>.01){ vec4 g=texture(glassT,uv); at+=(g.xy-128./255.)*.1; ice=(g.z-.2)*1.25; shine=g.w; }
 c=pic(at).rgb; if(pane.y>.01){ vec2 a=(.5-abs(q))*z, h=q*pane.y*smoothstep(.3,0.,min(a.x,a.y))*.012; if(dot(h,h)>0.){ c.r=pic(at+h).r; c.b=pic(at-h).b; } }   // hot air does not bend every colour the same
 if(box.z>0.){ vec3 m=vec3(0); for(int i=0;i<14;i++){ float r=sqrt((float(i)+.5)/14.)*curve.y, w=float(i)*2.4; m+=px(at+r*vec2(cos(w),sin(w))/vec2(textureSize(tex,0))); } m/=14.; c=m/max(1.-max(m.r,max(m.g,m.b)),.02); c=max(mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.3),0.); }
 else if(aa>.5&&distance(at,uv)<1e-5){ const vec3 k=vec3(.3,.59,.11); vec2 t=1./vec2(textureSize(tex,0)); float g=dot(px(uv),k), a=dot(px(uv-t),k), b=dot(px(uv+t*vec2(1,-1)),k), i=dot(px(uv+t*vec2(-1,1)),k), f=dot(px(uv+t),k), lo=min(g,min(min(a,b),min(i,f))), hi=max(g,max(max(a,b),max(i,f)));   // smooth the steps along edges where the chip took few samples
  if(hi-lo>max(.04,hi*.12)){ vec2 d=vec2(i+f-a-b,a+i-b-f); d=clamp(d/(min(abs(d.x),abs(d.y))+(a+b+i+f)*.03+.008),-8.,8.)*t; vec3 A=.5*(px(uv-d/6.)+px(uv+d/6.)), B=A*.5+.25*(px(uv-d*.5)+px(uv+d*.5)); float l=dot(B,k); A=l<lo||l>hi?A:B; c=A/max(1.-max(A.r,max(A.g,A.b)),.02); } }
 if(veil.z>.01){ float j=fract(sin(dot(uv,vec2(127.1,311.7)))*43758.5); for(int i=0;i<7;i++) c+=pic(uv-q*e*veil.z*(float(i)+j)*.022).rgb; c*=.125; }   // the booster smears the edges
 c+=texture(bloomT,at).rgb*.5+shine*(.25+glow*.4); if(sunAt.z>.01) c+=sunAt.z*vec3(1.,.78,.42)*exp(-dot((uv-sunAt.xy)*z,(uv-sunAt.xy)*z)*5.); c=ice>0.?mix(c,vec3(.62,.78,1.)*(.35+dot(c,vec3(.33))*.5+glow*.3),ice*.8):c*(1.+ice); c*=1.-e*.62; c=mix(c,dread,clamp(veil.x+veil.w*smoothstep(.12,.55,e+(texture(noiseT,uv*.7+vec2(T*.09,T*.05)).r-.5)*.25),0.,1.)); c=film(c); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.32); c*=1.-veil.y; o=vec4(c+(texture(noiseT,gl_FragCoord.xy/128.).a-.5)/170.,1.); }`],
  // from the size the scene was drawn at to the real pixels of the screen: each pixel moves away from its four neighbours, as far as that makes no new brightest or darkest one (the idea of AMD's RCAS). A lone bright grain, unlike all four, is left as it is (n)
  sharp: [FULL, `in vec2 uv; out vec4 o; void main(){ vec2 t=1./vec2(textureSize(tex,0)), s=vec2(t.x,0), u=vec2(0,t.y); vec3 c=texture(tex,uv).rgb, a=texture(tex,uv-s).rgb, b=texture(tex,uv+s).rgb, d=texture(tex,uv-u).rgb, e=texture(tex,uv+u).rgb, lo=min(min(a,b),min(d,e)), hi=max(max(a,b),max(d,e)), k=max(-min(lo,c)/(4.*hi+.001),(1.-max(hi,c))/(4.*lo-4.001)); float n=abs(dot((a+b+d+e)*.25-c,vec3(.33)))/(dot(max(hi,c)-min(lo,c),vec3(.33))+.004), l=clamp(max(k.r,max(k.g,k.b)),-.18,0.)*(1.-n*n); o=vec4((l*(a+b+d+e)+c)/(4.*l+1.),1.); }`],
};
SHADERS.trail[1] = SHADERS.curtain[1]; SHADERS.shore = ['snow', '#define SHORE\n' + SHADERS.snow[1]];   // only the strip beside the lake ends where the water begins: cutting is slow

// --- small WebGL helpers
let G = {}, P3 = {}, mesh = {}, tex3 = {}, view = null, level = 0;
const LEVELS = [{ px: 1, ms: 4, shade: 2048, grass: 4752 }, { px: 1, ms: 2, aa: 1, shade: 1024, grass: 3168 }, { px: .8, ms: 2, aa: 1, shade: 1024, grass: 3168 }, { px: .62, ms: 2, aa: 1, shade: 1024, grass: 1584 }, { px: .46, ms: 0, aa: 1, shade: 512, grass: 0 }];   // from best to lightest; the game steps down by itself when frames are slow: first softer shadows and less grass, then fewer pixels, last no grass and no mist
const UNIT = { lineT: 0, noiseT: 1, shadeT: 2, paintT: 3, tex: 4, bloomT: 5, mirT: 6, fireT: 7, glassT: 8 };
function programs() {
  const made = Object.entries(SHADERS).map(([name, [vs, fs]]) => {
    const id = gl.createProgram(); for (const [kind, code] of [[gl.VERTEX_SHADER, SHADERS[vs] ? SHADERS[vs][0] : vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(kind); gl.shaderSource(o, HEAD + code); gl.compileShader(o); gl.attachShader(id, o); }
    gl.linkProgram(id); return [name, id];
  });
  for (const [name, id] of made) {
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(name + ': ' + gl.getProgramInfoLog(id) + gl.getAttachedShaders(id).map(s => gl.getShaderInfoLog(s)));
    const u = []; for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(id, i); u.push([a.name, a.type, gl.getUniformLocation(id, a.name)]); } P3[name] = { id, u };
  }
}
function use(name, own) {
  const p = P3[name]; gl.useProgram(p.id);
  for (const [n, type, l] of p.u) { if (n in UNIT) { gl.uniform1i(l, UNIT[n]); continue; } const v = own && n in own ? own[n] : G[n]; type === gl.FLOAT ? gl.uniform1f(l, v) : type === gl.FLOAT_VEC2 ? gl.uniform2fv(l, v) : type === gl.FLOAT_VEC3 ? gl.uniform3fv(l, v) : type === gl.FLOAT_VEC4 ? gl.uniform4fv(l, v) : gl.uniformMatrix4fv(l, false, v); }
}
function shape(parts, index) {                          // parts: [data, sizes, perInstance]; data null = filled every frame
  const vao = gl.createVertexArray(), bufs = []; gl.bindVertexArray(vao); let loc = 0;
  for (const [data, sizes, each] of parts) {
    const b = gl.createBuffer(), stride = sizes.reduce((a, v) => a + v) * 4; let off = 0; gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    for (const s of sizes) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, s, gl.FLOAT, false, stride, off); if (each) gl.vertexAttribDivisor(loc, 1); loc++; off += s * 4; } bufs.push(b);
  }
  if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW); }
  gl.bindVertexArray(null); return { vao, bufs, n: index ? index.length : parts[0][0] ? parts[0][0].length / parts[0][1].reduce((a, v) => a + v) : 0, index };
}
const fill = (b, a) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW); };
function paintShape(m, count, mode = gl.TRIANGLES, from = 0, n = m.n - from) { if (count === 0) return; gl.bindVertexArray(m.vao); if (m.index) count ? gl.drawElementsInstanced(mode, n, gl.UNSIGNED_INT, 0, count) : gl.drawElements(mode, n, gl.UNSIGNED_INT, from * 4); else count ? gl.drawArraysInstanced(mode, from, n, count) : gl.drawArrays(mode, 0, m.n); }
function texture(unit, w, h, fmt, base, type, data, filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, base, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t;
}
const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

// --- models
function solid() {                                      // collects triangles: position, normal, colour, snow (3 = glows)
  const d = [], tri = (a, b, c, n, col, w) => [a, b, c].forEach((p, i) => d.push(...p, ...(Array.isArray(n[0]) ? n[i] : n), ...(Array.isArray(col[0]) ? col[i] : col), Array.isArray(w) ? w[i] : w));
  return { d, tri, quad: (a, b, c, e, col, w) => { const n = unit(cross(add(b, a, -1), add(c, a, -1))); tri(a, b, c, n, col, w); tri(a, c, e, n, col, w); } };
}
function pine(tiers, seg, leafy, thin = 1) {                       // leafy: a round top for spring and autumn
  const full = leafy ? .84 : .52, s = solid(), green = k => [.02 * k, .085 * k, .08 * k].map(v => v * thin), ring = (y, r, j, cut) => { const a = j / seg * 6.2832, q = r * thin * (cut ? (j % 2 ? 1.1 : .74) : 1); return [Math.cos(a) * q, y - (cut && j % 2 ? .022 : 0), Math.sin(a) * q]; }, face = (j, up) => { const a = j / seg * 6.2832; return unit([Math.cos(a), up, Math.sin(a)]); };
  for (let j = 0; j < 6; j++) { const a = j / 6 * 6.2832, b = (j + 1) / 6 * 6.2832; s.quad([Math.cos(a) * .035, -.08, Math.sin(a) * .035], [Math.cos(a) * .025, .2, Math.sin(a) * .025], [Math.cos(b) * .025, .2, Math.sin(b) * .025], [Math.cos(b) * .035, -.08, Math.sin(b) * .035], [.035, .02, .014], 0); }
  for (let t = 0; t < tiers; t++) {
    const k = t / tiers, low = .1 + k * .72, top = Math.min(1, low + .36 - k * .12), r = leafy ? .3 * Math.sin(.75 + k * 2.1) + .02 : .27 * (1 - k) ** .85 + .045, mid = lerp(low, top, .48);
    for (let j = 0; j < seg; j++) {
      const a = ring(low, r, j, 1), b = ring(low, r, j + 1, 1), c = ring(mid, r * full, j + .5), e = ring(mid, r * full, j + 1.5), tip = [0, top, 0], n0 = face(j, .55), n1 = face(j + 1, .55), m0 = face(j + .5, .95), m1 = face(j + 1.5, .95), d0 = green(j % 2 ? 1.15 : .5), d1 = green(j % 2 ? .5 : 1.15), g = green(.8), dark = green(.22);
      s.tri(a, c, b, [n0, m0, n1], [d0, g, d1], [j % 2 ? .5 : .1, .95, j % 2 ? .1 : .5]); s.tri(b, c, e, [n1, m0, m1], [d1, g, g], [j % 2 ? .1 : .5, .95, .95]); s.tri(c, tip, e, [m0, m0, m1], [g, t === tiers - 1 ? g : dark, g], [.95, t === tiers - 1 ? 1 : .25, .95]); s.tri(a, b, [0, low + .05, 0], [0, -1, 0], dark, 0);
    }
  }
  return s.d;
}
function branches(leafy, n, big = 1) {                              // a tree: a solid body (the first m.body points), and cards from which the shader cuts needles or leaves
  const s = solid();
  for (let i = 0; i < n; i++) { const h = (i + .5) / n, a = i * 2.39996, d = [Math.cos(a), 0, Math.sin(a)], e = [-d[2], 0, d[0]], q = hash(i, 3), up = [0, 1, 0];
    if (leafy) { const y = .16 + .8 * h, r = (.3 * Math.sin(.6 + h * 2.4) + .03) * (.7 + .35 * q), m = add([d[0] * r, y, d[2] * r], up, .03 * q), N = unit(add(d, up, h * 1.6 - .3)), A = unit(add(e, up, q - .5)), B = cross(N, A), P = (u, v) => add(add(add(m, A, u * .125 * big), B, v * .125 * big), d, -.03 * (u * u + v * v)); for (const [p, t, o] of [[[-1, -1], [1, -1], [1, 1]], [[-1, -1], [1, 1], [-1, 1]]]) s.tri(P(...p), P(...t), P(...o), N, [[...p, -2], [...t, -2], [...o, -2]], .8); }
    else { const y = .1 + .86 * h, r = (.3 * (1 - h) ** .8 + .035) * (.82 + .3 * q), w = (r * .5 + .012) * big, P = (v, u) => add(add([d[0] * r * v, y + .05 - (.02 + .13 * v) * v * (1.2 - h) - Math.abs(u) * .035, d[2] * r * v], e, u * w), up, .01), N = u => unit(add(add(d, up, 1.5), e, u * .7));
      const g = n < 50 ? 1 : .5; for (let v = 0; v < 1; v += g) for (let u = -1; u < 1; u += 2 * g) { const c = [[v, u], [v + g, u], [v + g, u + 2 * g], [v, u + 2 * g]]; for (const t of [[0, 1, 2], [0, 2, 3]]) s.tri(...t.map(j => P(...c[j])), t.map(j => N(c[j][1])), t.map(j => [c[j][1], c[j][0], -1]), t.map(j => .55 + .35 * c[j][0])); } } }
  const body = pine(n > 50 ? 4 : 3, n > 50 ? 8 : 5, leafy, leafy ? .78 : .66), m = shape([[[...body, ...s.d], [3, 3, 4]], [null, [4, 2], 1]]); m.body = body.length / 10; return m;
}
function hut() {
  const s = solid(), wood = [.085, .04, .022], dim = [.05, .024, .015], X = .5, Z = .36, y = .42, top = .82, e = .1;
  const wall = (a, b, col) => s.quad([a[0], -.4, a[1]], [a[0], y, a[1]], [b[0], y, b[1]], [b[0], -.4, b[1]], col, 0);
  wall([-X, Z], [X, Z], wood); wall([X, Z], [X, -Z], dim); wall([X, -Z], [-X, -Z], dim); wall([-X, -Z], [-X, Z], wood); for (const x of [-X, X]) s.tri([x, y, Z], [x, top, 0], [x, y, -Z], [Math.sign(x), 0, 0], wood, 0);
  for (const z of [1, -1]) { const o = [[-X - e, y - .07, (Z + e) * z], [-X - e, top, 0], [X + e, top, 0], [X + e, y - .07, (Z + e) * z]], u = o.map(p => add(p, [0, .1, 0])), col = [.8, .86, .95]; z > 0 ? s.quad(u[3], u[2], u[1], u[0], col, 1) : s.quad(...u, col, 1); s.quad(o[0], u[0], u[3], o[3], col, 1); s.quad(o[0], o[1], u[1], u[0], col, 1); s.quad(o[3], u[3], u[2], o[2], col, 1); }
  const warm = [3.4, 1.35, .3], pane = (x, w, z) => s.quad([x, .06, z], [x, .3, z], [x + w, .3, z], [x + w, .06, z], warm, 3); pane(-.36, .17, Z + .005); pane(-.09, .17, Z + .005); pane(.2, .17, Z + .005);
  s.quad([-X - .005, .06, -.12], [-X - .005, .3, -.12], [-X - .005, .3, .1], [-X - .005, .06, .1], warm, 3); s.quad([.2, .6, -.05], [.2, 1.02, -.05], [.32, 1.02, -.05], [.32, .6, -.05], dim, 0); s.quad([.2, .6, .07], [.2, 1.02, .07], [.32, 1.02, .07], [.32, .6, .07], dim, 0); s.quad([.2, .6, -.05], [.2, 1.02, -.05], [.2, 1.02, .07], [.2, .6, .07], dim, 0);
  return s.d;
}
function rock() {
  const s = solid(), R = 8, S = 13, P = (i, j) => { j %= S; const a = i / R * 1.75, b = j / S * 6.2832 + i * .2, k = .7 + .34 * hash(i >> 1, j / 3 | 0, 5) + .2 * hash(i, j, 6); return i ? [Math.sin(a) * Math.cos(b) * k, Math.cos(a) * .95 * k, Math.sin(a) * Math.sin(b) * k * 1.1] : [0, .95, 0]; };
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = P(i, j), b = P(i, j + 1), c = P(i + 1, j + 1), e = P(i + 1, j), w = i < 3 ? .95 : i < 5 ? .5 : .05, k = .8 + .5 * hash(i, j, 9), col = [.085 * k, .095 * k, .125 * k]; if (i) s.tri(a, b, c, unit(cross(add(b, a, -1), add(c, a, -1))), col, w); s.tri(a, c, e, unit(cross(add(c, a, -1), add(e, a, -1))), col, w); }
  return s.d;
}
function gem() { const s = solid(); for (let j = 0; j < 6; j++) for (const y of [1, -1]) { const a = j / 6 * 6.2832, b = (j + 1) / 6 * 6.2832, k = (y > 0 ? 1 : .1) * (j % 2 ? 1 : .55); s.tri([Math.cos(a) * .55, 0, Math.sin(a) * .55], [Math.cos(b) * .55, 0, Math.sin(b) * .55], [0, y, 0], [0, 1, 0], [.35 * k, 2.6 * k, 1.9 * k], 3); } return s.d; }
function kicker(p) {                                    // a snow ramp: its top is exactly the ground of the rules. Units of 72, so the wind does not bend it
  const s = solid(), y0 = mount.hill.at(p.x), n = 6, top = (i, z, e = 0) => { const x = p.x + p.l * i / n; return [(x - p.x) / 72, (mount.hill.at(x) + p.h * (i / n) ** 2 - y0 + e) / 72, z * p.w / 72]; }, low = (i, z) => { const q = top(i, z); return [q[0], q[1] - (p.h * (i / n) ** 2 + 6) / 72, q[2]]; }, RED = [.95, .2, .03];
  for (let i = 0; i < n; i++) { s.quad(top(i, -1), top(i, 1), top(i + 1, 1), top(i + 1, -1), [.8, .88, 1], 1.4); for (const z of [-1, 1]) { const q = [low(i, z), top(i, z), top(i + 1, z), low(i + 1, z)]; z < 0 ? s.quad(...q, RED, 0) : s.quad(...q.reverse(), RED, 0); s.quad(top(i, z * .93 - .07, .5), top(i, z * .93 + .07, .5), top(i + 1, z * .93 + .07, .5), top(i + 1, z * .93 - .07, .5), RED, 0); } }
  s.quad(low(n, 1), top(n, 1), top(n, -1), low(n, -1), RED, 0);
  for (const i of [1.2, 2.8, 4.4]) for (const z of [-1, 1]) s.quad(top(i, z > 0 ? 0 : -.55, .6), top(i, z > 0 ? .55 : 0, .6), top(i + .7 + (z > 0 ? 0 : 1), z > 0 ? .55 : 0, .6), top(i + .7 + (z > 0 ? 1 : 0), z > 0 ? 0 : -.55, .6), [.3, 2.2, 1.7], 3);   // arrows that glow
  return s.d;
}
function ball(rows, seg) {                              // a sphere cut at its middle: w = 0 stays at end A, w = 1 goes to end B, so it stretches into a limb
  const d = [], ix = []; for (const w of [0, 1]) for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) { const a = (w ? i / rows : i / rows - 1) * Math.PI / 2, b = j / seg * 6.2832; d.push(Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b), w); }
  for (let i = 0; i < rows * 2 + 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } return [d, ix];
}
function peaks(noise) {                                 // a ring of far mountains
  const A = 360, R = 60, h = [], d = [], ix = [], n2 = (x, y, c) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, i = X & 127, i1 = i + 1 & 127, j = (Y & 127) * 128, j1 = (Y + 1 & 127) * 128; return (lerp(lerp(noise[(j + i) * 4 + c], noise[(j + i1) * 4 + c], f), lerp(noise[(j1 + i) * 4 + c], noise[(j1 + i1) * 4 + c], f), g)) / 255; };
  const W = R + 1, px = [], pz = [];
  for (let i = 0; i <= A; i++) { const a = i / A * 2.7 - 1.35, C = Math.cos(a), S = Math.sin(a), size = .5 + .7 * n2(a * 5 + 3, 7, 1); for (let j = 0; j <= R; j++) {
    const k = j / R, r = 2300 + k ** 1.25 * 5200, x = C * r, z = S * r; let v = 0, w = 1, f = .0042, keep = 1; for (let o = 0; o < 6; o++) { let t = 1 - Math.abs(n2(x * f + o * 17, z * f + o * 9, o % 3) * 2 - 1); t *= t * (1.6 - .6 * t); v += t * w * keep; keep = Math.min(1, t * 1.5); w *= .56; f *= 2.07; }
    px.push(x); pz.push(-z); h.push(-330 + v * 590 * ss(0, .5, k) * size + k * 40); } }
  for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) {
    const o = i * W + j, i0 = i ? o - W : o, i1 = i < A ? o + W : o, j0 = j ? o - 1 : o, j1 = j < R ? o + 1 : o, ax = px[i1] - px[i0], ay = h[i1] - h[i0], az = pz[i1] - pz[i0], bx = px[j1] - px[j0], by = h[j1] - h[j0], bz = pz[j1] - pz[j0]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.sqrt(x * x + y * y + z * z) * (y < 0 ? -1 : 1);
    d.push(px[o], h[o], pz[o], x / l, y / l, z / l); if (i < A && j < R) ix.push(o, o + W, o + 1, o + 1, o + W, o + W + 1);
  }
  return [d, ix];
}

function boot() {                                       // builds everything on the graphics chip; also runs again if the browser takes the chip away and gives it back
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); programs();
  const N = 128, noise = new Uint8Array(N * N * 4), rnd = rng(11); for (let c = 0; c < 4; c++) {   // four channels of soft, tiling noise
    const v = new Float32Array(N * N); for (const [f, w] of c === 3 ? [[128, 1]] : [[8, .5], [16, .27], [32, .15], [64, .08]]) { const l = Float32Array.from({ length: f * f }, rnd), s = N / f; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = x / s | 0, j = y / s | 0, a = ss(0, 1, x / s - i), b = ss(0, 1, y / s - j), i1 = (i + 1) % f, j1 = (j + 1) % f * f; v[y * N + x] += w * lerp(lerp(l[j * f + i], l[j * f + i1], a), lerp(l[j1 + i], l[j1 + i1], a), b); } }
    let lo = 1, hi = 0; for (const q of v) { lo = Math.min(lo, q); hi = Math.max(hi, q); } for (let i = 0; i < v.length; i++) noise[i * 4 + c] = (v[i] - lo) / (hi - lo) * 255;
  }
  tex3 = { noise: texture(1, N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, noise, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT), line: texture(0, SAMPLES, 2, gl.RGBA32F, gl.RGBA, gl.FLOAT, null, gl.NEAREST), paint: texture(3, 128, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null), fire: texture(7, COLS, ROWS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR, gl.REPEAT) }; bind(1, tex3.noise); gl.generateMipmap(gl.TEXTURE_2D);
  const g = [], ix = [], nx = 220, nz = 116; for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const s = j / nz * 2 - 1; g.push(i * 9, s * 120 + Math.sign(s) * Math.abs(s) ** 3.2 * 950); }   // fine in the middle, wide at the sides
  const strip2 = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, b = a + nz + 1; (g[a * 2 + 1] > 150 ? strip2 : ix).push(a, a + 1, b, b, a + 1, b + 1); } const dry = ix.length; for (const v of strip2) ix.push(v);
  const [bd, bi] = ball(9, 20), [pd, pi] = peaks(noise), strip = []; for (let i = 0; i <= 420; i++) strip.push(i / 420, 0, i / 420, 1);
  mesh = {
    snow: shape([[g, [2]]], ix), body: shape([[bd, [4]], [null, [4, 4, 4, 3], 1]], bi), peaks: shape([[pd, [3, 3]]], pi), puff: shape([[[-1, -1, 1, -1, -1, 1, 1, 1], [2]], [null, [4, 4], 1]]), curtain: shape([[strip, [2]]]), trail: shape([[null, [4, 4]]]), none: { vao: gl.createVertexArray(), n: 3 },
    pine: branches(0, 84), far: branches(0, 24, 1.8), leafy: branches(1, 84, 1.1), leafyFar: branches(1, 24, 1.8), hut: shape([[hut(), [3, 3, 4]], [null, [4, 2], 1]]), rock: shape([[rock(), [3, 3, 4]], [null, [4, 2], 1]]), gem: shape([[gem(), [3, 3, 4]], [null, [4, 2], 1]]), ramp: shape([[null, [3, 3, 4]], [null, [4, 2], 1]]),
  };
  const wg = [], wi = []; for (let i = 0; i <= 64; i++) for (let j = 0; j <= 72; j++) { wg.push((i / 64) ** 1.5 * 520 - 6, (j / 36 - 1) * 400); if (i < 64 && j < 72) { const a = i * 73 + j; wi.push(a, a + 73, a + 1, a + 1, a + 73, a + 74); } } mesh.flood = shape([[wg, [2]]], wi);   // the water of the spring flood: how far behind its edge, how far from the middle
  mesh.tops = []; for (let i = 20; i < 340; i += 16) { let k = 0; for (let j = i * 61; j < (i + 16) * 61; j++) if (j % 61 < 14 && (pd[j * 6 + 1] > pd[k * 6 + 1] || !k)) k = j; mesh.tops.push([pd[k * 6], pd[k * 6 + 1] - 30, pd[k * 6 + 2]]); }   // the tops of the hills across the lake, for lightning: a bolt on the high summits would stay above the screen
  mesh.snow.dry = dry; view = null;
}
function targets(W, H) {                                  // off-screen pictures: the scene, its shadows, and five smaller ones for the glow
  if (gl.isContextLost()) return; if (view) { for (const t of view.kill) t(); } const kill = [], L = LEVELS[level], d = Math.min(2, devicePixelRatio || 1) * L.px, fit = (v, k) => Math.max(2, Math.round(v * k)), real = Math.min(3, 2 * d, devicePixelRatio || 1), w = W || fit(canvas.clientWidth, d), h = H || fit(canvas.clientHeight, d); canvas.width = W || fit(canvas.clientWidth, real); canvas.height = H || fit(canvas.clientHeight, real);   // the canvas has the screen's own pixels, the scene inside it fewer
  const hdr = !!gl.getExtension('EXT_color_buffer_float'), fmt = hdr ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  const pic = (w, h, kind = fmt) => { const t = texture(4, w, h, ...kind, null), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); kill.push(() => { gl.deleteTexture(t); gl.deleteFramebuffer(f); }); return { t, f, w, h }; };
  const flat = pic(w, h), main = gl.createFramebuffer(), col = gl.createRenderbuffer(), dep = gl.createRenderbuffer(), ms = Math.min(L.ms, gl.getInternalformatParameter(gl.RENDERBUFFER, fmt[0], gl.SAMPLES)[0] || 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, main); for (const [r, f, a] of [[col, fmt[0], gl.COLOR_ATTACHMENT0], [dep, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); } kill.push(() => { gl.deleteFramebuffer(main); gl.deleteRenderbuffer(col); gl.deleteRenderbuffer(dep); });
  const shadeT = texture(2, L.shade, L.shade, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null), shadeF = gl.createFramebuffer(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.bindFramebuffer(gl.FRAMEBUFFER, shadeF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadeT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); kill.push(() => { gl.deleteTexture(shadeT); gl.deleteFramebuffer(shadeF); });
  const glowP = []; for (let i = 1; i <= 5; i++) glowP.push(pic(Math.max(1, w >> i), Math.max(1, h >> i))); const mir = pic(w >> 1 || 1, h >> 1 || 1), glass = pic(w >> 1 || 1, h >> 1 || 1, [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]), md = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, md); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, mir.w, mir.h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, md); kill.push(() => gl.deleteRenderbuffer(md));   // what the lake shows
  view = { w, h, out: w < canvas.width && pic(w, h, [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]), flat, main, shadeT, shadeF, glowP, mir, glass, kill, size: L.shade };
}

// --- what stands beside the run, worked out once per 60-unit slice
let slices = new Map();
const flat = (x, z) => Math.abs(land(x, z - 9) - land(x, z + 9)) < 17;
function slice(c) {
  let s = slices.get(c); if (s) return s; s = { trees: [], huts: [], poles: [], big: [] }; const leg = mount.leg(c * 60), place = mount.way[leg], P = PLACE[place]; const seed = mount.seed | 0, C = x => middle(x), W = mount.half(c * 60);
  for (let j = 0; j < 22; j++) for (let k = 0; k < 2; k++) {
    const right = j > 14, i = right ? j - 15 : j, x = (c + hash(c, j, seed + k)) * 60, off = W + 18 + 28 * P[1] + (i + hash(c, j, seed + 9 + k)) * 46, z = C(x) + (right ? off : -off), wood = (right ? .3 : .52) + P[0] + .3 * Math.sin(x * .0052 + z * .006 + seed % 6) + .25 * Math.sin(z * .013 - x * .0031 + 2);
    if (hash(c, j, seed + 20 + k) < wood && flat(x, z)) s.trees.push([x, land(x, z), z, ((right ? 40 : 52) + 46 * hash(c, j, seed + 30 + k)) * P[1], hash(c, j, seed + 40) * 6, hash(c, j, seed + 50 + k)]);
  }
  if (c % P[2] === P[2] >> 1 && hash(c, 4, seed) < .8) { const x = c * 60 + 30, left = hash(c, 7, seed) < .65, z = C(x) + (left ? -1 : 1) * (W + 125 + 60 * hash(c, 5, seed)); if (flat(x, z)) s.huts.push([x, land(x, z) + 14, z, 52, (left ? 1.2 : -1.3) + .5 * hash(c, 6, seed), 0]); s.trees = s.trees.filter(t => (t[0] - x) ** 2 + (t[2] - z) ** 2 > 3600); }
  for (const e of [-1, 1]) { const x = c * 60, z = C(x) + e * (W + 7); s.poles.push([x, land(x, z), z, e > 0, place === 1]);
    if (place > 2 && place < 6 && hash(c, e, seed + 3) < [.4, .12, .5][place - 3]) { const k = hash(c, e, seed + 4), z1 = z + e * (80 + 80 * k); s.big.push([place, x, land(x, z1), z1, k]); } }
  slices.set(c, s); return s;
}
function newMountain(r) { mount = r; ribbon = []; line = []; track = []; slices = new Map(); cam = null; pose = null; grove = [-1]; blaze = new Fire(plant); raft = []; }
// what can burn in summer: trees most, dry grass a little, the run itself not. Hollows and the side of the lake are wet. A few sparks fall ahead of you; from there the fire finds its own way
let blaze, grove, raft; const NEAR = [...Array(9)].map((_, d) => Math.exp(-.45 * d));   // NEAR: how much light of a burning cell reaches the cells around it
function plant(c, r) {
  const x = (c + .5) * PLOT, u = (r + .5 - ROWS / 2) * PLOT, seed = mount.seed | 0, h = hash(c, r, seed); if ((yr(x) | 0) !== 2 || !r || r > ROWS - 2) return [0, 9];
  if (grove[0] !== c) { grove = [c, ...new Array(ROWS).fill(0)]; for (const i of new Set([c * PLOT / 60 | 0, (c * PLOT + PLOT - 1) / 60 | 0])) for (const t of slice(i).trees) if (Math.floor(t[0] / PLOT) === c) grove[1 + Math.floor((t[2] - middle(t[0])) / PLOT + ROWS / 2)]++; }
  return [Math.abs(u) < mount.half(x) + 4 ? .02 : .14 + .12 * h + .45 * Math.min(2, grove[r + 1] || 0), .1 + .5 * (.5 + .5 * Math.sin(x * .013 + u * .021 + seed % 9) * Math.sin(u * .017 - x * .006)) + (u > 260 ? .6 : 0), hash(c, 77, seed) < .22 && r === 2 + (hash(c, 78, seed) * 6 | 0) ? 9 : 0];
}
const mark = (x, z, on, lit) => { const i = Math.max(0, (x + 2000) / CELL | 0); for (let j = i; j > i - 4 && !track[j]; j--) track[j] = [z, on ? 1 : 0, 0]; track[i][2] = Math.max(track[i][2], lit); };   // the skis touched the snow here

// --- the skier: limbs are stretched balls, posed from the speed, the slope and the keys
let pose = null, cam = null, ribbon = [], loose = null;
function skier(list, X, Y, Z, s, dt, ox, oy) {
  const fallen = s.out > 0, want = { tuck: fallen ? .9 : s.boosting ? 1.05 : s.tuck ? .95 : s.air ? .2 : .42, fly: s.air && !fallen ? 1 : 0, lean: s.air ? Math.atan2(s.vy, s.vx) * .6 : Math.atan(s.slope), yaw: Math.max(-.7, Math.min(.7, Math.atan2(s.vz, s.vx) * .95)), roll: fallen ? 0 : s.steer * (s.air ? .22 : .62) * Math.min(1, s.vx / 260), brake: s.brake && !s.air ? 1 : 0, plant: s.air || fallen ? 0 : 1 }; pose = pose || { ...want, hit: 0, bent: 0, rate: 0, m: s.slope };
  const q = 1 - Math.exp(-dt * 14); for (const k in want) pose[k] = lerp(pose[k], want[k], k === 'fly' ? q * .7 : k === 'lean' && !s.air ? Math.min(1, q * 2) : q); if (s.hit) pose.hit = 1; pose.hit *= Math.exp(-dt * 7); knees(pose, s.hit * 15 + (s.air ? 0 : Math.max(-3, Math.min(6, (s.slope - pose.m) * 22))), dt); pose.m = s.slope;   // a landing or a sudden rise pushes the knees; their spring brings them back
  const done = fallen ? 1 - s.out / s.tumble : 0, spin = done ** .8 * -6.2832, k = Math.max(0, Math.min(1.35, pose.tuck + pose.bent)), f = pose.fly * (1 - Math.min(1, pose.tuck) * .8), cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw), a = pose.lean + spin, C = Math.cos(a), S = Math.sin(a), roll = pose.roll + Math.sin(done * 3.1416) * (s.vz < 0 ? -.9 : .9), co = Math.cos(roll), so = Math.sin(roll), sway = Math.sin(s.t * 2.1) * .4;
  const fwd = [cy * C, S, sy * C], u0 = [-cy * S, C, -sy * S], r0 = [-sy, 0, cy], up = add(u0.map(v => v * co), r0, so), right = add(r0.map(v => v * co), u0, -so), h0 = fallen ? 11 : 0;   // a tumble turns round the hips
  const w = (a, b, z) => [X + fwd[0] * a + up[0] * (b - h0) + right[0] * z, Y + h0 + fwd[1] * a + up[1] * (b - h0) + right[1] * z, Z + fwd[2] * a + up[2] * (b - h0) + right[2] * z], bone = (a, b, ra, rb, col, kind = 0, u = up) => list.push(...a, ra, ...b, rb, ...s.lock ? DARK : col, s.lock ? 0 : kind, ...u), part = (a, b, ra, rb, col, kind = 0, flatY = 0) => bone(w(...a), w(...b), ra, rb, col, kind + flatY);
  const snowAt = (x, z) => Math.max(land(x + ox, z), mount.ground(x + ox, z)) - oy, inner = p => { const d = add(p, [X, Y + h0, Z], -1); return [dot(d, fwd), dot(d, up) + h0, dot(d, right)]; }, rel = p => add(p, [X, Y, Z], -1);   // the snow under a ski; a point of the world as the body sees it
  const O = WEAR[s.wear] || WEAR[0], [own, NAVY, HAT, GOLD] = O.map(i => TINT[i]), RED = s.hue || own, DARK = [.02, .03, .07], WHITE = [.8, .84, .9], BLACK = [.012, .014, .02], SKIN = [.75, .4, .26], show = s.safe > 0 && !fallen && s.t * 9 % 1 < .4; if (show) return w;
  const hip = [-2.6 - 2.4 * k, 12.8 - 4.4 * k + f * 1.2, sway * .3], chest = [1.2 + 3.6 * k - f * .6, 20.4 - 6.6 * k + f * 1.4, sway], head = add(chest, [2.1 + 1.3 * k, 6.1 - 1.1 * k, 0]);
  // in a fall the arms and legs hang on the body like on strings: they fly forward, drag behind and hit the snow
  const free = fallen ? ss(0, .2, s.out) : 0, roots = z => [w(...add(hip, [0, 0, z * 1.6])), w(...add(chest, [-.4, 1, z * 3.3]))].map(rel); if (!fallen) loose = null;
  else { if (!loose) loose = [-1, 1].map(z => [[[5, 7.4, 2.6 * z], [0, 5.5, 2.5 * z], [9.8, 6.3]], [[3, 13, 5.3 * z], [7, 13, 4 * z], [6.2, 5]]].map(([a, b, len], i) => ({ len, root: roots(z)[i], pts: [a, b].map(p => { const q = rel(w(...p)); return { p: q, o: add(q, [Math.min(260, s.vx * 1.3), 70, z * 120], -1 / 90) }; }) })));
    loose.forEach((c, i) => c.forEach((q, j) => { q.root = roots(i * 2 - 1)[j]; dangle(q, dt, s.air ? 160 : PULL, (x, z) => snowAt(x + X, z + Z) - Y + 1.6); })); }
  for (const z of [-1, 1]) {
    // each ski lies on the snow under it, also on a ramp or when you lean; hip and boot are fixed, and the knee goes where two bones of fixed length allow
    const o = z * (2.5 + f * 1.1), tip = f * 1.6 * z, wedge = pose.brake * z * 2.6, pt = pose.plant, H = w(...add(hip, [0, 0, z * 1.6])), fly = unit(add(w(11.5, .55 - tip * .2, o - wedge), w(-11, .55 + tip * .2, o + wedge), -1)); let base = w(0, .55, o), S1 = fly, U = up, A;
    if (free) { const [K, B] = loose[z > 0 ? 1 : 0][0].pts.map(q => add(q.p, [X, Y, Z])); U = unit(between(up, unit(add(K, B, -1)), free)); A = between(w(-.1, 5.5, o), B, free); }
    else if (pt > .01) { const lie = [-1, 1].map(e => { const p = add(base, fly, 9 * e); return snowAt(p[0], p[2]); }); base[1] = lerp(base[1], Math.max(snowAt(base[0], base[2]), (lie[0] + lie[1]) / 2) + .55 + Math.abs(so) * 1.1, pt); S1 = unit(between(fly, unit([fly[0] * 18, lie[1] - lie[0], fly[2] * 18]), pt)); }
    U = unit(add(U, S1, -dot(U, S1))); if (free) { S1 = unit(add(fly, U, -dot(fly, U))); base = add(A, U, -4.95); } const side = cross(S1, U), ski = (a, b, c = 0) => add(add(add(base, S1, a), U, b), side, c); A = ski(-.1, 4.95); const knee = joint(H, A, 9.8, 6.3, add(fwd, right, z * .16 - pose.brake * z * .5));
    bone(ski(-11, 0), ski(11.5, 0), 1.25, 1.2, RED, 1.24, U); bone(ski(11.5, 0), ski(15.4, 1.95, -wedge * .1), 1.2, .8, GOLD, 1.24, U);
    bone(ski(-1.6, 1.35), ski(1.9, 1.15), 1.55, 1.35, BLACK, 1); bone(ski(.2, .75), ski(-.1, 4.75), 1.6, 1.75, BLACK, 1); bone(A, knee, 1.7, 2.15, NAVY); bone(knee, H, 2.2, 2.75, NAVY); bone(add(knee, fwd, .5), add(add(knee, fwd, .9), up, -.6), 1.75, 1.6, NAVY.map(v => v * 2.2));
    const sh = add(chest, [-.4, 1, z * 3.3]), reach = Math.max(0, z * pose.roll) * 4; let el = [chest[0] + 1.2 - 3.4 * k * .6 + f * -1.5, chest[1] - 4.2 + f * 4.2 - reach * .3, z * (5.3 + f * 3.8 + reach * .4)], hand = [chest[0] + 5.4 - 1.5 * k - f * 1.4, chest[1] - 5 - 1 * k + f * 7.2 - reach * .8, z * (4.7 - 1.6 * k + f * 7.4 + reach)]; if (free) { const q = loose[z > 0 ? 1 : 0][1].pts.map(q => inner(add(q.p, [X, Y, Z]))); el = between(el, q[0], free); hand = between(hand, q[1], free); }
    part(sh, el, 2.05, 1.6, RED); part(el, hand, 1.65, 1.3, RED); part(hand, add(hand, [.7, 0, 0]), 1.55, 1.45, DARK); const end = [hand[0] - 13 - 4 * k + f * 5, hand[1] - 8 + 6.4 * k - f * 1.5, hand[2] + z * (1 + f * 3)]; part(add(hand, [.5, 1.4, 0]), end, .34, .24, WHITE, 1); const bk = add(hand, add(end, hand, -1), .88); part(bk, bk, 1.1, 1.1, BLACK, 0, .3);
    const jet = add(chest, [-5.4, -3.4, z * 1.7]), out = add(jet, [-2.2, -1.6, 0]); part(jet, out, 1.15, 1.35, [.3, .33, .38], 2); if (s.ram > 0) { const c = HUES[s.combo], l = (s.boosting ? 7 : 2) + 5 * Math.random(); part(add(out, [-.6, -.4, 0]), add(out, [-l, -l * .5, 0]), 1.25, .2, c.map(v => .35 + v * 3.4), 3); part(out, add(out, [-l * .5, -l * .25, 0]), .8, .3, [3, 3.2, 3.4], 3); }   // the booster on the back; a small flame stays while things still break
  }
  const belly = [lerp(hip[0], chest[0], .45), lerp(hip[1], chest[1], .45), sway * .6]; part(hip, belly, 3.1, 3.35, NAVY); part(belly, chest, 3.75, 3.95, RED); part(add(belly, [-.2, -1.6, 0]), add(belly, [-.1, -.9, 0]), 3.62, 3.7, WHITE); part(add(chest, [-.6, .6, -1.6]), add(chest, [-.6, .6, 1.6]), 2.7, 2.7, RED);
  for (const z of [-1, 1]) part(add(chest, [-3.7, -3, z * 1.3]), add(chest, [-3.5, 1, z * 1.3]), 1.75, 1.6, [.42, .46, .52], 1); part(add(chest, [-5.1, -1, 0]), add(chest, [-5, .4, 0]), .8, .8, HUES[s.combo].map(v => .2 + v * 2.4 * (.25 + s.fuel)), 3);   // its lamp shows how full it is
  part(add(chest, [1, 2.6, 0]), head, 1.9, 1.9, SKIN); part(head, add(head, [.5, -.3, 0]), 3.3, 3.1, SKIN); part(add(head, [-.55, .75, 0]), add(head, [-.2, 1.15, 0]), 3.85, 3.7, HAT, 1); part(add(head, [-1.4, 3.1, 0]), add(head, [1.4, 3.6, 0]), 1.35, 1.1, RED, 1);   // helmet
  part(add(head, [2.1, .1, -1.7]), add(head, [2.1, .1, 1.7]), 1.75, 1.75, BLACK, 1); part(add(head, [2.55, .15, -1.45]), add(head, [2.55, .15, 1.45]), 1.6, 1.6, [.1, .05, .02], 2);   // goggles
  for (let i = 4; i < O.length; i += 10) for (const e of O[i + 3] ? [1, -1] : [1]) { const p = j => add([head, chest, hip][O[i]], [O[i + j], O[i + j + 1], O[i + j + 2] * e]); part(p(1), p(5), O[i + 4], O[i + 8], TINT[O[i + 9] | 0], Math.round(O[i + 9] % 1 * 10)); }   // what this outfit has more
  const neck = add(chest, [.8, 3, 0]); part(add(neck, [0, 0, -.9]), add(neck, [0, 0, .9]), 2.55, 2.55, GOLD); let last = w(...add(neck, [-2, .6, 1.2])); const v = unit([-s.vx, -s.vy * .5 + 40, -s.vz]);   // scarf in the wind
  for (let i = 1; i < 9; i++) { const a = s.t * 13 - i * .85, n = add(last, [v[0] * 2.5 + .1 * Math.sin(a), v[1] * 2.5 + Math.sin(a) * .16 * i + .1, v[2] * 2.5 + Math.cos(a * .8) * .3 * i]); bone(last, n, 1.5, 1.45 - i * .02, GOLD.map(c => c * (i % 2 ? 1 : .72)), .42, [0, .5, 1]); last = n; }
  return w;
}
function snowman(list, x, y, z, k, m = 1, S = [.82, .87, .95]) {                    // looks up the slope at you
  const b = (a, ra, e, rb, c, kind = 0) => list.push(x + a[0] * m, y + a[1] * m, z + a[2] * m, ra * m, x + e[0] * m, y + e[1] * m, z + e[2] * m, rb * m, ...c, kind, 0, 1, 0), D = [.02, .02, .03];
  b([0, 7, 0], 8.6, [0, 7.6, 0], 8.4, S); b([0, 19, 0], 6.2, [0, 19.4, 0], 6, S); b([0, 28.4, 0], 4.5, [0, 28.8, 0], 4.4, S); b([-4, 28.4, 0], .9, [-9, 27.6, 0], .25, [1, .32, .03]); b([0, 24, -2], 2.6, [0, 24, 2], 2.6, k > .5 ? [.8, .05, .03] : [.03, .3, .5]);
  for (const e of [-1, 1]) { b([-3.9, 30, e * 1.7], .7, [-3.9, 30, e * 1.7], .7, D); b([0, 21, e * 5], .5, [-3, 27, e * 14], .3, [.05, .03, .02]); } b([0, 32.4, 0], 4.2, [0, 32.5, 0], 4.2, D); b([0, 33, 0], 3, [0, 38, 0], 3, D); for (const h of [17, 20]) b([-6, h, 0], .7, [-6, h, 0], .7, D);
}

// --- the outfits: the colours of jacket, trousers, hat and scarf, then more parts, ten numbers each: on the head, chest or hip (0, 1, 2), front, up, side, size, front, up, side, size, colour and, behind the point, its shine
const WEAR = [[7, 8, 1, 5],
  [9, 2, 11, 11, 0,-.5,-.5,0,3.95,-.4,-.3,0,3.95,1, 0,-1.3,5.6,0,2,-1.3,5.9,0,2,1, 1,-.3,-2.4,0,4,-.2,-1.7,0,4.05,11],
  [0, 0, 10, 10, 0,-1,.7,0,3.95,-9,-1,0,1.2,10.1, 1,-.3,-2.4,0,4,-.2,-1.7,0,4.05,10, 2,-.6,0,2.6,1.7,-.4,2,2.6,1.7,10],
  [3, 2, 3, 1, 0,-.6,3.2,2.2,1.7,-1,6.4,3,.8,3, 0,-1,6.2,3,.85,-1.2,7.8,3.3,.3,0, 2,-3,0,0,1.5,-9,2.4,0,3,3, 2,-9,2.4,0,3,-15,7,0,.9,1],
  [1, 4, 1, 3, 0,-.2,.6,0,5.1,.1,.6,0,5.1,5.2, 0,-.4,-3,0,4,-.2,-3,0,4,1, 1,-4.6,-3.6,1.6,2.5,-4.6,2,1.6,2.5,4, 1,-7,-2.6,1.6,.9,-7,1,1.6,.9,3]];
// --- who waits in each place, as stretched balls: [front, up, side, size, front, up, side, size, colour]; a side makes it twice
const TINT = [[.02, .02, .03], [.8, .85, .93], [.2, .085, .035], [1, .3, .03], [.2, .23, .3], [.95, .5, .06], [.5, 2.6, 1.7], [.82, .05, .025], [.022, .05, .15], [.66, .55, .38], [1, .66, .02], [.4, .012, .02]], WHO = [0,
  [8,0,4,2,8,22,4,3,5, -10,0,4,2,-10,22,4,3,5, -10,28,0,8,8,29,0,8,5, -8,36,0,6,-8,42,0,4,5, 5,37,0,6,5,43,0,4,5, 14,29,0,5,23,45,0,3,5, 23,48,0,4,31,46,0,3,5],
  [8,0,4,1.6,8,22,4,2.4,2, -10,0,4,1.6,-10,22,4,2.4,2, -9,28,0,7,7,29,0,7,2, 12,31,0,5,17,44,0,4,1, 17,47,0,4,25,44,0,2.4,2, 15,50,2,1.4,8,64,9,1,1],
  [-9,11,0,10,8,12,0,11,5, -17,16,0,5,-24,23,0,1.4,5, 11,31,0,9,12,31,0,9,5, 20,30,0,3.2,26,29,0,2,3, 17,34,5.6,1.4,17,34,5.6,1.4,0],
  [9,0,4,2,8,34,4,3,5, -9,0,4,2,-8,34,4,3,5, -9,39,0,8,7,43,0,9,5, 9,46,0,6,20,77,0,3.6,5, 20,78,0,4,29,74,0,2.6,5],
  [-18,2,0,2,14,3,0,4,5, 15,4,0,4,20,17,0,3.4,5, -4,16,-3,13,-4,16,3,13,3, -3,17,10,7,-3,17,10,7,2, 20,19,1.4,1,25,28,4,1.6,5],
  [8,0,3,1.4,7,14,3,2,6, -9,0,3,1.4,-9,14,3,2,6, -9,18,0,5,7,19,0,5,6, 14,27,0,5,21,24,0,1.6,6, 13,31,2.6,1.8,12,38,3.4,1,6, -14,20,0,3.4,-26,34,0,7,6, -26,34,0,7,-29,52,0,1,1]];
function guest(list, k, x, y, z, yaw, lit) {
  const M = WHO[k].map((v, i) => i % 9 < 8 ? v * 1.6 : v), c = Math.cos(yaw), s = Math.sin(yaw), p = (i, e) => [x + M[i] * c - M[i + 2] * e * s, y + M[i + 1], z + M[i] * s + M[i + 2] * e * c, M[i + 3]];
  for (let i = 0; i < M.length; i += 9) for (const e of M[i + 2] ? [1, -1] : [1]) list.push(...p(i, e), ...p(i + 4, e), ...TINT[M[i + 8]].map(v => lit ? v : v * .04), lit && M[i + 8] > 5 ? 3 : 0, 0, 1, 0);
}

// --- one frame. s: the skier now { x, y, z, vx, vy, vz, air, slope, steer, tuck, brake, boosting, fuel, combo, out, safe, hit }, plus t, dt, snow, near, over, title, puffs, sky, items, sparks, ramps
function render(s) {
  if (gl.isContextLost()) return; if (!view) targets(); const { w, h } = view, dt = Math.min(.1, s.dt), asp = w / h, tall = asp < .8, base = mount.ground(s.x, s.z), alt = Math.max(0, s.y - base);
  const ox = Math.round(s.x), oy = Math.round(base), X = s.x - ox, Y = s.y - oy, Z = s.z, T = s.t; if (!cam) cam = { cut: true, rush: 0, near: 0 };
  // camera: behind and above, looking down the run; it swings with the bends and a little to where you are turning, drops back at speed and looks up at the sky at the end
  const hb = mount.hill.at(s.x), sp = Math.min(1, s.vx / 600), over = s.over > 0 ? ss(.25, 2.4, s.over) : 0, see = 190 + s.vx * .3, snap = cam.cut, ease = (key, v, rate) => snap ? cam[key] = v : spring(cam, key, v, rate, dt);
  ease('shop', s.shop ? 1 : 0, 3); const shop = cam.shop;   // choosing an outfit: close to the skier, swinging from side to side
  ease('rush', s.boosting ? 1 : 0, 4); ease('near', s.near, 3); ease('slope', (mount.hill.at(s.x + 170) - mount.hill.at(s.x - 130)) / 300, 6); ease('yaw', Math.max(-.42, Math.min(.42, Math.atan2((middle(s.x + see) - s.z) * .6 + s.vz * .15, see))) + (s.title ? Math.sin(T * .13) * .16 : 0) + shop * Math.sin(T * .7) * .8, 3.2); ease('z', s.z, 9); ease('lift', Math.max(0, s.y - hb), 7); ease('fov', (tall ? 1.12 : .86) + sp * .12 + cam.rush * .14, 5); ease('roll', s.calm ? 0 : s.steer * .035, 4); cam.cut = false;
  const n1 = cam.near * cam.near, far = (tall ? 150 : 114) * (1 + sp * .1 + cam.near * .18) * (1 - shop * .5), high = (tall ? 80 : 62) * (1 - shop * .5) + cam.lift * .2 + n1 * 12, jolt = s.calm ? 0 : (n1 * 1.3 + cam.rush * .35 + (pose ? pose.hit : 0) * 1.6) * (s.over > 1 ? 0 : 1), sx = Math.sin(T * 41) * jolt, sy = Math.sin(T * 53 + 1) * jolt, yc = Math.cos(cam.yaw), ys = Math.sin(cam.yaw);
  let eye = [X - far * yc, hb - oy + cam.lift * .8 + high - cam.slope * far * .85 + sy, cam.z - far * ys + sx], tgt = [X + 150 * yc, hb - oy + cam.lift * .55 + 26 + cam.slope * 128, cam.z + 150 * ys];
  // look over the next edge: rise until the snow 0.7, 1 and 1.3 seconds ahead is in sight
  let need = 0; const y0 = eye[1] - (cam.lift * .8) + oy, x0 = eye[0] + ox; for (const q of [.7, 1, 1.3]) { const x1 = s.x + Math.max(250, s.vx) * q, y1 = mount.hill.at(x1) + 7; for (let i = 1; i < 8; i++) { const k = i / 8; need = Math.max(need, (mount.hill.at(lerp(x0, x1, k)) + 3 - lerp(y0, y1, k)) / (1 - k)); } } need = Math.min(60, need); ease('peek', need, need > (cam.peek || 0) ? 5 : 1.6); eye[1] += cam.peek * (1 - over) * (1 - shop); tgt = tgt.map((v, i) => lerp(v, [X, Y + 20, Z][i], shop * .85));
  if (s.whole) tgt[1] += 72;                              // the picture to share: more sky, you further down
  const floor = land(eye[0] + ox, eye[2]) - oy + 20; if (eye[1] < floor) eye[1] = floor; const FACE = [1, 0, 0];
  if (over) { eye = add(eye, [0, 70 * over, 0]); const d0 = unit(add(tgt, eye, -1)), d1 = unit([1, tall ? .3 : .16, 0]), d = unit(d0.map((v, i) => lerp(v, d1[i], over))); tgt = add(eye, d, 100); }
  const lean = Math.max(0, -cam.slope) * .62 * (1 - over), F = unit(add(tgt, eye, -1)), R0 = unit(cross(F, [0, 1, 0])), V0 = cross(R0, F), cr = Math.cos(cam.roll), sr = Math.sin(cam.roll), R = add(R0.map(v => v * cr), V0, sr), V = add(V0.map(v => v * cr), R0, -sr), ty = Math.tan(cam.fov / 2), tx = ty * asp, zn = 4, zf = 22000;
  const proj = [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, -(zf + zn) / (zf - zn), -1, 0, 0, -2 * zf * zn / (zf - zn), 0], look = [R[0], V[0], -F[0], 0, R[1], V[1], -F[1], 0, R[2], V[2], -F[2], 0, -dot(R, eye), -dot(V, eye), dot(F, eye), 1];
  // lightning: for a moment the light and all shadows come from where it struck. At most one double flash a second, however many strikes: faster flashing can harm people
  const zaps = []; for (const o of s.items) if (o.k === 'bolt' && o.flash) zaps.push({ src: o, t: o.flash, x: o.x - ox, y: o.y - oy + 34, z: o.z, foot: o.y - oy }); for (const o of s.strikes) zaps.push(o.far ? { src: o, t: o.t, far: 1, x: eye[0] + o.x, y: eye[1] + o.y - Math.hypot(o.x, o.z) * lean, z: eye[2] + o.z } : { src: o, t: o.t, x: o.x - ox, y: o.y - oy, z: o.z, foot: o.foot - oy });
  let zap = null; for (const q of zaps) { if (T - q.t < .3 && q.t > (cam.lit || 0) + 1.25) cam.lit = q.t; if (q.t === cam.lit) zap = q; } const flash = s.calm || !zap ? 0 : pulse(T - cam.lit) * (zap.far ? .55 : 1), LD = flash > .12 ? unit([zap.x - X, Math.max(200, Math.hypot(zap.x - X, zap.z - Z) * .55), zap.z - Z]) : MOON, arc = zap ? [...unit(add([zap.x, zap.y + (zap.far ? 500 : 420), zap.z], eye, -1)), flash] : [0, 1, 0, 0];
  // shadows: a flat view from the moon, moved in whole texels so edges do not crawl
  const LR = unit(cross([0, 1, 0], LD)), LU = cross(LD, LR), size = 470, tx1 = 2 * size / view.size, mid = [s.x + 330, base - 90, middle(s.x + 200)], abs = [ox, oy, 0], snapTo = a => Math.round(dot(mid, a) / tx1) * tx1 - dot(abs, a), dz = 1200, cz = dot(mid, LD) - dot(abs, LD);
  const SP = [LR[0] / size, LU[0] / size, -LD[0] / dz, 0, LR[1] / size, LU[1] / size, -LD[1] / dz, 0, LR[2] / size, LU[2] / size, -LD[2] / dz, 0, -snapTo(LR) / size, -snapTo(LU) / size, cz / dz, 1];

  // the shape of the run and the marks in its snow, as a texture
  const i0 = Math.floor((s.x - BEHIND + 2000) / CELL), data = new Float32Array(SAMPLES * 8); sample(i0 + SAMPLES); for (let i = 0; i < SAMPLES; i++) { const j = Math.max(0, i0 + i), a = line[j], b = track[j] || [0, 0, 0]; const k = i * 4, q = k + SAMPLES * 4; data[k] = a[0] - oy; data[k + 1] = a[1]; data[k + 2] = a[2]; data[k + 3] = a[3]; data[q] = b[0]; data[q + 1] = b[1]; data[q + 2] = b[2]; data[q + 3] = a[4]; }
  bind(0, tex3.line); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SAMPLES, 2, gl.RGBA, gl.FLOAT, data);

  // the sky keeps every flight: while playing it shows the last stretch, at the end it opens up to the whole run
  const L = mood(s.x), w0 = s.x - 5200, w1 = s.x + 1500, all = Math.max(1500, s.x), k0 = s.whole || ss(.3, 2.6, s.over || 0), a0 = lerp(w0, -all * .06, k0), a1 = lerp(w1, all * 1.06, k0), sum = new Float32Array(128 * 4), bytes = new Uint8Array(512), mean = [0, 0, 0], blur = 4.5; for (let j = 0; j < 128; j++) { const e = .1 + .13 * (.5 + .5 * Math.sin(j * .13 + T * .05)) * (.6 + .4 * Math.sin(j * .31 - T * .08 + 2)) * L[11], c = HUES[Math.sin(j * .09 + 1) > .1 ? 0 : 1]; for (let i = 0; i < 3; i++) sum[j * 4 + i] = c[i] * e; sum[j * 4 + 3] = e; }   // a faint aurora is always there
  for (let i = Math.ceil(s.sky.length / 6) - 1; i >= 0; i--) { const p = s.sky[i * 6], u = (p.x - a0) / (a1 - a0) * 128; if (u < -14) break; if (u > 142) continue; const e = Math.min(1, p.alt / 95) * Math.min(1, (s.n - p.n) / 90) * 670 / (a1 - a0) * (s.whole ? 42 : 13.8), c = HUES[p.c]; for (let j = Math.max(0, u - 14 | 0); j < Math.min(128, u + 15); j++) { const g = e * Math.exp(-(((j - u) / blur) ** 2)) * .16; sum[j * 4] += c[0] * g; sum[j * 4 + 1] += c[1] * g; sum[j * 4 + 2] += c[2] * g; sum[j * 4 + 3] += g; } }
  for (let j = 0; j < 128; j++) { const a = sum[j * 4 + 3], v = 1 - Math.exp(-a * 1.5); for (let c = 0; c < 3; c++) { const q = a ? sum[j * 4 + c] / a : 0; bytes[j * 4 + c] = q * 255; mean[c] += q * v / 128; } bytes[j * 4 + 3] = v * 255; }
  bind(3, tex3.paint); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes); const live = s.air ? Math.min(1, alt / 90) : 0; cam.live = lerp(cam.live || 0, live, 1 - Math.exp(-dt * 5)); const hue = HUES[Math.min(4, s.combo)];

  // where the skier will land
  const aim = [0, 0, 0]; if (s.air && !(s.over > 0)) { let x = s.x, y = s.y, z = s.z, v = s.vy, t = 0; while (t < 3 && y > mount.ground(x, z)) { t += 1 / 30; v -= 640 / 30; x += s.vx / 30; y += v / 30; z += s.vz / 30; } aim[0] = x - ox; aim[1] = z; aim[2] = ss(.22, .5, t) * .8; }

  const sea = season(mount.leg(s.x)), wind = mount.wind(s.x), blow = cam.blow = add(cam.blow || [0, 0, 0], [0, sea === 2 ? 52 : 0, wind * 2.4], dt), marks = new Float32Array(48); let n0 = 0; const waver = i => s.calm ? .8 : .62 + .22 * Math.sin(T * 11.3 + i) + .2 * Math.sin(T * 23.7 + i * 2.1) * Math.sin(T * 6.1 + i * 1.3), spot = (...a) => { if (n0 < 12) marks.set(a, n0++ * 4); };   // waver: how a flame's light jumps   // embers rise, leaves fly with the wind
  for (const o of s.items) { const w = { stream: 1, fire: 2, bolt: 3 }[o.k], d = o.x - s.x; if (!w || o.gone || d < -260 || d > 1660) continue; const f = waver(o.x), j = s.calm ? 0 : 5; if (w > 2 && o.flash) spot(o.x - ox, o.z, T - o.flash, 5); else spot(o.x - ox + (w === 2) * j * Math.sin(T * 9 + o.x), o.z + (w === 2) * j * Math.sin(T * 7.3 + o.x), o.r, w > 2 ? 3 + .95 * ss(700, 60, d) : w === 2 ? 2 + .49 * f : w); }
  for (const q of zaps) if (!q.far && q.src.k !== 'bolt') { spot(q.x, q.z, T - q.t, 5); if (T - q.t < 6) spot(q.x, q.z, 0, 6.05 + .9 * waver(q.x) * ss(6, 3, T - q.t)); }
  G = { 'marks[0]': marks, zen: L.slice(12, 15), cap: L[15], dust: L.slice(16, 20), dread: L.slice(20), blow, aim, rush: s.calm || s.title ? 0 : cam.rush, VP: mul(proj, look), SP, eye, moon: LD, arc, low: L.slice(0, 3), SUN: L.slice(3, 6).map((v, i) => v * (1 - .6 * flash) + flash * [2.3, 2.2, 3.3][i]), fog: L[9] / 1000, disc: unit(add(DISC, [0, -lean - L[10], 0])), lean, glow: mean.map((v, i) => L[6 + i] + v * .2 + hue[i] * cam.live * .035 + flash * [.6, .5, 1][i]), camR: R, camU: V, camF: F, hero: [X, Y, Z], org: [ox, oy], T, bend: 1.2e-4, lineX: i0 * CELL - 2000 - ox, gridX: Math.floor((s.x - 290) / 9) * 9 - ox, shadeOn: 1, mir: 0, aa: LEVELS[level].aa ? 1 : 0, burn: sea === 2 ? 1 : 0, sea: [0, 0, 0, 0] };

  // gather what is in view
  const body = [], pines = [], farPines = [], leafy = [], leafyFar = [], huts = [], rocks = [], gems = [], puffs = [], c0 = Math.floor((s.x - 290) / 60), c1 = Math.floor((s.x + 1660) / 60); for (const c of slices.keys()) if (c < c0 - 2) slices.delete(c);
  const ahead = (x, z) => (x - eye[0]) * F[0] + (z - eye[2]) * F[2], sink = (x, z, h, w) => x < X + 10 ? ss(X + 10, X - 35, x) * ss(w * 1.5 + 10, w, Math.abs(z - lerp(eye[2], Z, (x - eye[0]) / (X - eye[0])))) * h : 0,   // what stands between you and the skier sinks away
    tree = t => { const x = t[0] - ox, d = ahead(x, t[2]); const full = at(t[0])[0][4] + .999 - t[5] & 1, near = d < 320, b = sea === 2 && !full ? t[6] ?? (t[6] = blaze.cell(t[0], t[2] - middle(t[0]))) : -1; if (d > -40) (full ? near ? leafy : leafyFar : near ? pines : farPines).push(x, t[1] - oy - sink(x, t[2], t[3], t[3] * .3 + 8), t[2], t[3], t[4], b >= 0 && blaze.ash[b] > .6 && blaze.id[b / ROWS | 0] === Math.floor(t[0] / PLOT) ? .93 : t[5]); };
  if (!(s.over > .5)) skier(body, X, Y + .3, Z, s, dt, ox, oy);
  const flames = (x, y, z, m, n) => { for (let i = 0; i < n; i++) { const h = hash(i, x + ox | 0), a = (T * (s.calm ? .4 : 1.3) + h * 7) % 1, r = m * (9.5 - 6 * a), hot = i % 5; puffs.push([x + (h - .5) * 18 * m * (1 - a), y + m * (3 + a * (hot ? 34 : 80)), z + Math.sin(i * 2.4) * 11 * m * (1 - a * .7), hot ? r : r * 1.7, ...(hot ? a < .4 ? [3.7, 1.35, .16] : [2.6, .45, .04] : [.06, .05, .05]), i + (hot ? .9 : .4) * (1 - a)]); } };
  for (const q of zaps) if (q.src.tree && T - q.t < 6) flames(q.x, q.y - 16, q.z, 1.5 * ss(6, 4, T - q.t), 9);   // the tree it struck burns for a while
  if (sea === 2) {                                        // the fire: burning cells light what stands around them, and that light flickers
    for (let c = c0 * 1.5 | 0; c <= (s.x + 1600) / PLOT; c++) blaze.reach(c); for (const o of s.items) if (o.k === 'fire' && !o.lit) { o.lit = 1; for (const e of [-1, 1]) { const i = blaze.cell(o.x, e * (mount.half(o.x) + 25)); if (i >= 0) blaze.heat[i] += .5; } }
    for (let c = Math.floor(s.snow / PLOT) - 3; c < s.snow / PLOT; c++) for (let r = 1; r < ROWS - 1; r++) if (blaze.id[c & COLS - 1] === c) blaze.heat[(c & COLS - 1) * ROWS + r] = 9; blaze.run(dt);
    const hot = [], draw = cam.sea !== 2 || !(cam.beat = (cam.beat + 1 || 0) % 3), glare = new Float32Array(COLS * ROWS);   // the picture of the fire for the ground changes every third frame: 20 times a second is enough for a flicker
    for (let i = 0; i < glare.length; i++) if (blaze.lit[i]) { const c = i / ROWS | 0, r = i % ROWS, x = blaze.id[c] * PLOT + PLOT / 2; if (x > s.x - 60) hot.push([x, r, i]); if (draw) { const f = Math.min(1, blaze.fuel[i] * 3) * waver(i) * .42; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) if (r + b >= 0 && r + b < ROWS) glare[(c + a & COLS - 1) * ROWS + r + b] += f * NEAR[a * a + b * b]; } }
    if (draw) { const px = new Uint8Array(COLS * ROWS * 4); for (let i = 0; i < glare.length; i++) { const k = ((i % ROWS) * COLS + (i / ROWS | 0)) * 4; px[k] = blaze.ash[i] * 255; px[k + 1] = blaze.lit[i] * Math.min(1, blaze.fuel[i] * 3) * 255; px[k + 2] = Math.min(1, glare[i]) * 255; px[k + 3] = 255; } bind(7, tex3.fire); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    hot.map(([x, r, i]) => { const z = middle(x) + (r + .5 - ROWS / 2) * PLOT, h = hash(i, 5); return [ahead(x - ox, z), x + (h - .5) * 26, z + (hash(i, 6) - .5) * 26, i]; }).filter(q => q[0] > 20).sort((a, b) => a[0] - b[0]).slice(0, 26).forEach(([d, x, z, i], n) => { const big = Math.min(1, blaze.fuel[i] * 2 + .25); flames(x - ox, land(x, z) - oy, z, (1 + 1.9 * hash(i, 7)) * big, n < 14 ? 8 : 5); if (n < 2) spot(x - ox, z, 0, 6.05 + .9 * waver(i) * big); });
  } else if (cam.sea === 2) gl.texSubImage2D(gl.TEXTURE_2D, (bind(7, tex3.fire), 0), 0, 0, COLS, ROWS, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(COLS * ROWS * 4)); cam.sea = sea;
  for (let c = c0; c <= c1; c++) { const q = slice(c); q.trees.forEach(tree); for (const t of q.huts) huts.push(t[0] - ox, t[1] - oy, t[2], t[3], t[4], t[5]);
    for (const [k, x, y, z, v] of q.big) k === 3 ? rocks.push(x - ox, y - oy - 5, z, 30 + 60 * v, v * 9, v) : k === 4 ? snowman(body, x - ox, y - oy - 9, z, v, 5, season(mount.leg(x)) ? [.3, .29, .27] : undefined) : gems.push(x - ox, y - oy + 8, z, 24 + 50 * v, v * 9, -.6);
    for (const [x, y, z, a, lamp] of q.poles) { const p = [x - ox, y - oy, z], top = add(p, [0, 24, 0]), e = a ? 1 : -1; body.push(...add(p, [0, -3, 0]), .7, ...top, .6, ...(a ? [.9, .22, .02] : [.02, .25, .85]), 1, 0, 0, 1); lamp ? body.push(...top, 3.6, ...add(top, [0, 3, 0]), 3.4, 3, 1.3, .35, 3, 1, 0, 0) : body.push(...add(top, [0, -3, -e]), 2.9, ...add(top, [-4, -3 + Math.sin(T * 7 + x) * .7, e * 10]), .3, ...(a ? [.95, .2, .02] : [.02, .25, .95]), .1, 1, 0, 0); } }
  for (const o of s.items) { if (o.gone) continue; const x = o.x - ox, y = o.y - oy, z = o.z; if (x < eye[0] - 30 || o.x - s.x > 1660) continue;
    if (o.k === 'tree') tree([o.x, o.y - 2 - (o.done ? 75 * ss(1, .85, s.out / s.tumble) : 0), z, 58 + 14 * o.id, o.id * 6, o.id]); else if (o.k === 'rock') rocks.push(x, y - 1, z, 14, o.id * 6, o.id); else if (o.k === 'man') snowman(body, x, y - 1 - sink(x, z, 50, 12), z, o.id, 1, MEN[season(mount.leg(o.x))]);
    else if (o.k === 'fire') flames(x, y, z, 1.15, 16);
    else if (o.k === 'bolt') { const hot = o.flash ? Math.exp((o.flash - T) * 1.6) : 0; body.push(x, y - 3, z, .9, x, y + 33, z, .6, .3 + 3 * hot, .33 + 1.4 * hot, .38 + .5 * hot, hot > .05 ? 3 : 2, 0, 0, 1, x, y + 34, z, 1.5, x, y + 34, z, 1.5, .4 + 6 * hot, .4 + 3 * hot, .42 + hot, hot > .05 ? 3 : 2, 0, 0, 1); }   // a metal rod: lightning likes it better than you
    else if (o.k === 'stream') { if (o.x - s.x > 900) continue; const W = mount.half(o.x);   // wood and ice float down it, stones lie on its bed
      o.raft = o.raft || [...Array(9).keys()].map(i => { const h = hash(i, o.x | 0), stone = i > 5; return { d: stone ? 2.6 : i > 3 ? .9 : .55, r: stone ? 4 + 3 * h : i > 3 ? 2.4 : 1.4, l: stone ? 0 : i > 3 ? 1.6 : 4 + 4 * h, u: stone ? (i % 2 ? 1 : -1) * (W + 6 + h * 50) : h * 300, turn: h * 6, y: 9, vy: 0, stone }; });
      for (const q of o.raft) { const u = q.stone ? q.u : (q.u + T * 35) % 300 - 150, zz = z + u, xx = o.x - meander(zz) + (q.stone ? 0 : 6 * Math.sin(q.turn * 5)), g = land(xx, zz) - oy; if (u < q.was) { q.y = 9; q.vy = 0; } q.was = u; buoy(q, 1.4 + .8 * Math.sin(T * 4 + zz * .09), -5, dt); const a = q.turn + T * .5, c = Math.cos(a) * q.l, d = Math.sin(a) * q.l; body.push(xx - ox - c, g + q.y, zz - d, q.r, xx - ox + c, g + q.y, zz + d, q.r * .85, ...(q.stone ? [.11, .115, .13] : q.d > .8 ? [.7, .85, .95] : [.12, .06, .025]), q.d > .8 && !q.stone ? 1 : 0, 0, 1, 0); } }
    else if (o.k === 'log') { body.push(x, y + 4.5, z - o.r, 5.4, x, y + 4.8, z + o.r, 4.9, .11, .055, .025, 0, 0, 1, 0, x, y + 8.4, z - o.r * .92, 3.1, x, y + 8.4, z + o.r * .9, 2.8, ...CAP[season(mount.leg(o.x))], .45, 0, 1, 0); for (const e of [-.6, .1, .7]) body.push(x, y + 6, z + e * o.r, 1.3, x - 7 * e, y + 14, z + e * o.r + 4, .5, .09, .045, .02, 0, 0, 1, 0); for (const e of [-1, 1]) body.push(x, y + 4.6, z + e * (o.r + .5), 4.6, x, y + 4.6, z + e * (o.r + 4), 3.2, .5, .3, .15, 0, 0, 1, 0); } }
  for (const o of s.chunks) { const p = [o.p[0] - ox, o.p[1] - oy, o.p[2]], k = o.hot ? Math.min(1, o.t) : 1; if (ahead(p[0], p[2]) > 14) o.id ? rocks.push(...p, o.r * Math.min(1, o.t * 3), o.d[0] * 3, o.id) : body.push(...add(p, o.d, -o.l), o.r * Math.min(1, o.t * 3), ...add(p, o.d, o.l), o.r * .8 * Math.min(1, o.t * 3), ...o.c.map(v => v * k), o.hot ? 3 : 0, 0, .8, .6); }
  for (const g of s.sparks) if (g.on) gems.push(g.x - ox, g.y - oy + 9 + Math.sin(T * 3 + g.x * .05) * 1.5, g.z, g.gold ? 10 : 5.6, T * 2.4 + g.x * .02, g.gold ? 2 : 0);
  if (s.goal && s.goal - s.x < 1500) { const x = s.goal, W = mount.half(x), at = i => { const z = middle(x) + i / 10 * W; return [x - ox + (i % 10 ? 4 * Math.sin(T * 5 + i) : 0), land(x, z) - oy + 27 - 5 * (1 - i * i / 100), z]; }; for (const e of [-10, 10]) { const p = at(e); body.push(p[0], p[1] - 34, p[2], 1.4, p[0], p[1] + 8, p[2], 1.2, .8, .82, .86, 0, 0, 1, 0, p[0], p[1] + 9, p[2], 2.4, p[0], p[1] + 9, p[2], 2.4, 1, .72, .2, 1.2, 0, 1, 0); } for (let i = -10; i < 10; i++) body.push(...at(i), 1.3, ...at(i + 1), 1.3, ...(i & 1 ? [.9, .9, .92] : [.85, .1, .04]), 0, 0, 1, 0); }   // the ribbon where your best run ended
  // what chases you, in the look of the season where it is now: rolling clouds of snow, water, fire or storm; their arms run ahead on both sides, so you see it at the edges before it is over you. White snow on white snow is hard to see: the avalanche is drawn nearer than it is, and half of its clouds are blue
  const foe = season(mount.leg(s.snow)), front = X + (s.snow - s.x) * (foe ? 1 : .35) - 26 + (s.over > 0 ? s.over * s.over * 700 : 0), wide = mount.half(s.x), way = add([X, Y + 14, Z], eye, -1), W0 = Math.sqrt(dot(way, way)); if (front > -420) for (let i = 0; i < 340; i++) {
    const h1 = hash(i, 1), h2 = hash(i, 2), h3 = hash(i, 3), u = lerp(-wide - 230, wide + 200, h1), life = (T * (s.calm ? .15 : .55) + h2) % 1, reach = Math.min(230, Math.max(0, Math.abs(u) - wide * .55) * 1.25), deep = h3 * h3 * 330, x = front + reach - deep + Math.sin(life * 6.28 + i) * (foe > 2 ? 46 : 11) + life * 16; if (x < eye[0] - 60 || x + ox < -900) continue;
    // an avalanche is two things: heavy snow that rolls along the ground, and a cloud of dust that runs ahead of it and climbs high above. A flood is drawn as water below; here is only its spray
    const core = !foe && i % 5 < 2, dust = !foe && !core, wave = foe === 1; if (wave && i % 3 > 1) continue;
    const side = ss(wide * .7, wide + 70, Math.abs(u)), go = dust ? (22 + life * 78) * side : core ? 20 * Math.sin(life * 6.28) : wave ? 24 * life - deep * .12 + 30 : 0, X1 = x + go + (wave ? deep * .7 : core ? deep * .3 : 0), z = middle(X1 + ox) + u + (foe > 2 ? Math.cos(life * 6.28 + i) * 46 : 0), crown = dust ? 46 + Math.min(150, deep * .8 + reach * .35) : core ? 10 + deep * .14 : wave ? 88 * flood(Math.max(0, front + 36 + reach - X1)) : (26 + Math.min(112, deep * .8 + reach * .2)) * [1, 1, 1.2, 2.2][foe];
    const h4 = hash(i, 4), h5 = hash(i, 5), r = dust ? (21 + 26 * h4 + deep * .07) * (.55 + .75 * life) : core ? 13 + 15 * h4 : wave ? 7 + 13 * h4 : 21 + 28 * h4 + deep * .075, y = land(X1 + ox, z) - oy + r * .35 + (dust ? crown * (.25 + .75 * h5) * (.45 + .6 * life) : core ? crown * h5 + 9 * Math.abs(Math.sin(life * 6.28 + i)) : wave ? crown + 26 * Math.sin(life * 3.14) * h5 : crown * h5 * (.5 + .5 * life)) + 5 * Math.sin(T * 5 + i);
    const q = add([X1, y, z], eye, -1), t = dot(q, way) / W0, open = ss(W0 + 40, W0 - 10, t) * (1 - ss(14, 60, Math.sqrt(Math.max(0, dot(q, q) - t * t)) - r * .6)) * (1 - Math.min(1, s.over * 4)) * .94, veil = s.over > 0 ? 1 : 1 - .8 * (1 - side) * ss(X - 20, X + 60, X1);   // never between the camera and the skier, and only thin over the way ahead, so you can still steer out
    const thick = Math.min(.985, Math.sin(life * 3.14) * (dust ? 1.1 : wave ? 1 : 2.4)) * (1 - open) * veil; if (thick > .07) puffs.push([X1, y, z, r * (.75 + .35 * Math.sin(life * 3.14)), ...(core ? h2 > .5 ? [.78, .84, .93] : [.36, .44, .6] : dust ? h2 > .3 ? [.95, .97, 1] : [.6, .7, .93] : wave ? [.8, .92, .94] : foe < 3 ? life < .3 ? [3.8, 1.4, .17] : life < .62 ? [2.7, .48, .04] : [.08, .06, .06] : h2 > .85 ? [.6, .26, .05] : [.13, .11, .17]), i + thick]);
    if (i < 110) { const b = (T * 1.6 + h2 * 3) % 1, lx = front + reach + 8 + b * 34, lz = z * .9 + middle(X1 + ox) * .1, lr = .9 + (foe ? 3 : 5.5) * hash(i, 6) ** 2, a = b * -9 - i, p = [lx, land(lx + ox, lz) - oy + lr * .5 + Math.sin(b * 3.14) * 24 * h3 * (foe ? 1 : .7), lz]; body.push(...p, lr, ...add(p, [lr * .8 * Math.cos(a), lr * .8 * Math.sin(a), lr * .3]), lr * .75, ...[[.8, .87, .96], [.75, .88, .9], [4, 1.2, .15], [.7, .26, .04]][foe], foe === 2 ? 3 : 0, 0, 1, 0); }   // lumps that turn over as they roll
  }
  const wet = foe === 1 && front > -420; if (wet) {                                  // the flood carries things: wood high, a car half under water, and boulders that roll along the bottom
    G.sea = [front + 36, wide, 1 - Math.min(1, s.over * 4), 0]; const reach = u => Math.min(230, Math.max(0, Math.abs(u) - wide * .55) * 1.25), top = (x, z, q) => { const h = flood(q), w = swell(x + ox, z, T); return h * (88 + w[1]) - 5; };
    if (!raft.length) raft = [...Array(11).keys()].map(i => ({ d: i ? i > 7 ? 2.6 : .5 + .12 * hash(i, 1) : .5, r: i ? i > 7 ? 9 : 3.4 : 7, l: i ? i > 7 ? 1 : 9 + 9 * hash(i, 2) : 9, u: (i % 2 ? 1 : -1) * (88 + 190 * hash(i, 3)), q: 40 + 120 * hash(i, 4), turn: i * 2, y: 70, vy: 0 }));
    raft.forEach((o, i) => { const x = G.sea[0] + reach(o.u) - o.q, z = middle(x + ox) + o.u, g = land(x + ox, z) - oy, a = o.turn + T * (.35 + .1 * i), D = [Math.cos(a), 0, Math.sin(a)], tilt = (top(x + D[0] * 12, z + D[2] * 12, o.q - D[0] * 12) - top(x - D[0] * 12, z - D[2] * 12, o.q + D[0] * 12)) / 24; buoy(o, top(x, z, o.q), 0, dt); if (x < eye[0] - 40) return;
      const F1 = unit([D[0], i > 7 ? -T * 3 % 1 : tilt, D[2]]), P1 = [x, g + o.y, z]; if (i) return body.push(...add(P1, F1, -o.l), o.r, ...add(P1, F1, o.l), o.r * .8, ...(i > 7 ? [.12, .12, .14] : [.14, .07, .03]), 0, 0, 1, 0);
      const S2 = unit(cross(F1, [0, 1, 0])), U2 = cross(S2, F1), at3 = (a, b, c) => add(add(add(P1, F1, a), U2, b), S2, c), rod = (a, b, r, c, k) => body.push(...at3(...a), r, ...at3(...b), r, ...c, k, ...U2); for (const e of [-3.4, 3.4]) { rod([-12, 0, e], [12, 0, e], 5, [.75, .08, .04], 1); rod([-7, 6, e * .8], [3, 6, e * .8], 3.6, [.03, .05, .08], 2); for (const w of [-8, 8]) rod([w, -4.5, e * 1.9 - .8], [w, -4.5, e * 1.9 + .8], 3.2, [.02, .02, .02], 0); rod([16.6, .5, e], [17, .5, e], 1.3, [3, 2.6, 1.6], 3); } });
  } else raft = [];
  for (const p of s.puffs) if (p.c && p.c[1] > 1) gems.push(p.x - ox, p.y - oy, p.z, 1.7 * p.t / p.life, p.t * 9 + p.id, p.c[0] > 1 ? 2 : 0); else puffs.push([p.x - ox, p.y - oy, p.z, p.r, ...(p.c || DUST[sea]), p.id + Math.min(.95, p.t / p.life) * p.a]);
  puffs.sort((a, b) => dot(b, F) - dot(a, F));

  // light behind the skier: two ribbons that open like wings, from every flight and from the booster
  if (s.dt > 0) { if ((s.air && alt > 12 || s.boosting) && !(s.over > 0)) ribbon.push({ x: s.x, y: s.y, z: s.z, t: T, a: s.boosting ? 1.2 : Math.min(1, alt / 40), c: HUES[s.combo], go: true }); else if (ribbon.length) ribbon[ribbon.length - 1].go = false; } while (ribbon.length && T - ribbon[0].t > 1.1) ribbon.shift();
  const up0 = add([X, Y + 24, Z], eye, -1), v0 = dot(up0, V) / dot(up0, F), trail = []; for (const e of [-1, 1]) for (let i = ribbon.length - 1, first = true; i >= 0; i--) {
    const p = ribbon[i], age = T - p.t, x = p.x - ox, end = i === 0 || !ribbon[i - 1].go, d = (x - eye[0]) * F[0] + (p.y - oy - eye[1]) * F[1] + (p.z - eye[2]) * F[2], a = p.a * Math.min(1, age * 14 + .25) * (1 - age / 1.1) ** 1.4 * ss(12, 80, d) * .8 * ss(v0 + .1, v0, dot(add([x, p.y - oy + 16 + age * 44, p.z], eye, -1), V) / Math.max(d, 1));   // not above the skier: after a jump it would shine forward
    for (const v of first && trail.length ? [0, 0, 1] : [0, 1]) trail.push(x, p.y - oy + 9 + v * (7 + age * 44), p.z + e * (2.2 + age * 5 + v * (3 + age * 62)), v, ...p.c, first || end ? 0 : a); first = end; if (end) { const l = trail.slice(-8); trail.push(...l); }
  }
  const band = (p, q, w, c, a) => { for (const e of [-1, 1]) { const v = [[p, 0], [p, e], [q, 0], [q, e]].map(([o, b]) => [...add(o, R, b * w), b ? 3 : 2, ...c, a]); trail.push(...v[0], ...v.flat(), ...v[3]); } };   // a strip of light that always faces you
  for (const q of zaps) { const t = T - q.t, k = s.calm ? (t < .3) * .5 : q.t === cam.lit ? pulse(t) : .5 * ss(.35, .1, t); if (k < .03) continue;
    const o = q.src, far = q.far, id = Math.abs(o.x) | 0, P1 = [q.x, q.y, q.z], S = Math.max(1, Math.hypot(q.x - X, q.z - Z) / 420); o.path = o.path || channel([0, 0, 0], [(hash(id, 1) - .5) * (far ? 700 : 260), far ? 1900 : 620, (hash(id, 2) - .5) * (far ? 700 : 260)], id); for (const [a, b, w] of o.path) { const A = add(P1, a), B = add(P1, b); band(A, B, (6 + 12 * w) * S, [.42, .3, 1.5], k * .9 * w); band(A, B, 2.4 * w * S, [5, 4.7, 7], k * 3); if (!far) body.push(...A, 1.5 * w * k, ...B, 1.5 * w * k, 13 * k, 12.4 * k, 17 * k, 3, 0, 0, 1); } }
  // who waits: a dark shape under a light until you come near, then it runs beside you; the fox, and everybody once you know them all, stays with you
  for (let i = 1; i < 7; i++) { const k = mount.way[i], x0 = mount.spot(i), hi = s.hi[i], a = hi ? (s.n - hi) / 120 : 0, side = s.all ? lerp(mount.side[i], k % 2 * 2 - 1, ss(.2, 1.4, a)) : mount.side[i], x = lerp(x0, s.x + 240 + (k > 5 || s.all ? k * 40 : -540 * ss(3, 5, a)), ss(0, 1.2, a)), x1 = x - s.x; if (!k || x1 < -300 || x1 > 1600) continue;   // look at the snow only where the mountain already exists
    const z = middle(x) + side * (mount.half(x) + 24), y = land(x, z) - oy - 1, lit = a || s.met.includes(k); guest(body, k, x - ox, y - sink(x - ox, z, 140, 24) + (a && !s.calm && Math.abs(Math.sin(a * 9 + k)) * 12), z, -side * lerp(1.9, .75, ss(0, .5, a)), lit);
    if (!lit) for (const e of [-1, 0, 1]) for (const v of [0, 1]) { const q = [x - ox, y + v * (290 + x1 * .3), z + e * (8 + x1 * .014), v, ...HUES[0], e ? 0 : 2.5 * ss(1600, 1200, x1)]; trail.push(...q); if (e + v < 0) trail.push(...q); } }
  fill(mesh.body.bufs[1], body); fill(mesh.pine.bufs[1], pines); fill(mesh.leafy.bufs[1], leafy); fill(mesh.hut.bufs[1], huts); fill(mesh.rock.bufs[1], rocks); fill(mesh.gem.bufs[1], gems); fill(mesh.puff.bufs[1], puffs.flat()); if (trail.length) fill(mesh.trail.bufs[0], trail); mesh.trail.n = trail.length / 8;
  const many = [body.length / 15, pines.length / 6, farPines.length / 6, huts.length / 6, rocks.length / 6, gems.length / 6], kickers = () => { for (const p of s.ramps) if (p.x > s.x - 260 && p.x < s.x + 1500) { const d = p.shape || (p.shape = kicker(p)); fill(mesh.ramp.bufs[0], d); fill(mesh.ramp.bufs[1], [p.x - ox, mount.hill.at(p.x) - oy, p.z, 72, 0, .5]); mesh.ramp.n = d.length / 10; paintShape(mesh.ramp, 1); } };

  for (const t of huts.length ? [...Array(huts.length / 6).keys()] : []) if (huts[t * 6] > X - 200 && huts[t * 6] < X + 900) spot(huts[t * 6], huts[t * 6 + 2], 0, 9);
  const distant = mir => { use('peaks', { mir }); paintShape(mesh.peaks); use('night', { mir, lens: [tx, ty] }); paintShape(mesh.none); gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); const span = lerp(1.25, tx * 1.02, k0); use('curtain', { mir, face: [FACE[0], FACE[2], span, tall ? 1.2 : 1], span: [tall ? 1 - .3 * k0 : 1 + .4 * k0, 1 + .35 * k0] }); gl.bindVertexArray(mesh.curtain.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, mesh.curtain.n, 3); };   // mountains, sky and aurora: once upside down for the lake, once for you
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.bindFramebuffer(gl.FRAMEBUFFER, view.shadeF); gl.viewport(0, 0, view.size, view.size); gl.clear(gl.DEPTH_BUFFER_BIT);
  use('depthSnow', { VP: SP, bend: 0 }); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); paintShape(mesh.snow, undefined, gl.TRIANGLES, 0, mesh.snow.dry * 6 / 11); gl.disable(gl.POLYGON_OFFSET_FILL); use('depth', { VP: SP, bend: 0 }); paintShape(mesh.body, many[0]); fill(mesh.far.bufs[1], pines); fill(mesh.leafyFar.bufs[1], leafy); use('depthThings', { VP: SP, bend: 0 }); paintShape(mesh.far, many[1]); paintShape(mesh.leafyFar, leafy.length / 6); paintShape(mesh.hut, many[3]); paintShape(mesh.rock, many[4]); kickers();

  const woods = [[mesh.pine, many[1]], [mesh.leafy, leafy.length / 6], [mesh.far, many[2]], [mesh.leafyFar, leafyFar.length / 6]], M = view.mir, water = Math.max(0, Math.min(1, .58 - (lean + F[1]) / V[1] / ty / 2)) * M.h | 0; bind(6, tex3.noise); bind(2, view.shadeT); bind(1, tex3.noise); gl.bindFramebuffer(gl.FRAMEBUFFER, M.f); gl.viewport(0, 0, M.w, M.h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, M.w, water); gl.clear(gl.DEPTH_BUFFER_BIT); if (water) distant(1); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.depthMask(true); bind(6, M.t);

  gl.bindFramebuffer(gl.FRAMEBUFFER, view.main); gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT); fill(mesh.far.bufs[1], farPines); fill(mesh.leafyFar.bufs[1], leafyFar);
  use('body'); paintShape(mesh.body, many[0]); use('things'); for (const [m, c] of woods) paintShape(m, c, gl.TRIANGLES, 0, m.body); paintShape(mesh.hut, many[3]); paintShape(mesh.rock, many[4]); kickers(); paintShape(mesh.gem, many[5]); use('leaf'); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); for (const [m, c] of woods) paintShape(m, c, gl.TRIANGLES, m.body); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); const tufts = LEVELS[level].grass; if (tufts) { use('grass'); gl.bindVertexArray(mesh.none.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 15, tufts); }
  use('snow'); paintShape(mesh.snow, undefined, gl.TRIANGLES, 0, mesh.snow.dry); use('shore'); paintShape(mesh.snow, undefined, gl.TRIANGLES, mesh.snow.dry); if (wet) { use('flood'); paintShape(mesh.flood); }
  distant(0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); if (tufts) { use('mist', { lens: [tx, ty] }); paintShape(mesh.none); } gl.blendFunc(gl.ONE, gl.ONE);
  if (trail.length) { use('trail'); paintShape(mesh.trail, undefined, gl.TRIANGLE_STRIP); }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use('puff'); paintShape(mesh.puff, puffs.length, gl.TRIANGLE_STRIP); use('flake', { size: h * .9 / ty / 2, lens: [w / 2, h / 2], vel: [s.vx, s.vy, s.vz].map(v => v * (s.over > 0 ? 0 : s.calm ? .002 : .012 + cam.rush * .02)) }); gl.bindVertexArray(mesh.none.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 420);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, view.main); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, view.flat.f); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);   // phones need not write these back

  const pass = (name, from, to, own) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height); bind(4, from.t); use(name, own); paintShape(mesh.none); }, b = view.glowP;
  pass('down', view.flat, b[0], { first: 1 }); for (let i = 1; i < 5; i++) pass('down', b[i - 1], b[i], { first: 0 }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 4; i > 0; i--) pass('up', b[i], b[i - 1]); gl.disable(gl.BLEND);
  const hot = s.whole || LEVELS[level].ms < 1 ? [0, 0, 0, 0] : [[(tall ? .35 : .75) + n1 * .5, 0, 0, 0], [0, 0, 0, .16], [0, s.calm ? 0 : .35 + n1 * .65, 0, 0], [0, 0, .75 + n1 * .25, 0]][sea]; cam.pane = cam.pane && !s.whole ? cam.pane.map((v, i) => lerp(v, hot[i], 1 - Math.exp(-dt * .9))) : hot; const face = dot(MOON, F);   // frost (less on a narrow screen, which has no room for it), hot air, rain on the glass, sunlight from the side
  const white = s.over > 0 ? Math.min(1, s.over * 3.2) * (1 - ss(.5, 1.7, s.over)) : 0, pane = [...cam.pane.slice(0, 3), s.calm ? 0 : 1]; if (pane[0] + pane[1] + pane[2] > .01) pass('glass', view.flat, view.glass, { pane }); bind(8, view.glass.t); bind(5, b[0].t); const last = { veil: [white, s.fade || 0, s.calm || s.title ? 0 : cam.rush, s.over > 0 ? 0 : n1 * .9], pane, sunAt: [.5 + dot(MOON, R) / face / tx / 2, .5 + dot(MOON, V) / face / ty / 2, face > .1 ? cam.pane[3] : 0, 0] }; pass('final', view.flat, view.out, { ...last, box: [0, 0, 0, 0], curve: [0, 0] });
  if (LEVELS[level].ms && !s.whole) { gl.enable(gl.SCISSOR_TEST); for (const [box, curve] of s.panes) { gl.scissor(box[0] - box[2], box[1] - box[3], box[2] * 2 + 1, box[3] * 2 + 1); pass('final', view.flat, view.out, { ...last, box, curve }); } gl.disable(gl.SCISSOR_TEST); }   // the frosted glass behind the panels. The browser can do it too (backdrop-filter), but that took a quarter of the frames
  if (view.out) pass('sharp', view.out);
}
function aimBolt(r) {                                    // storm lightning around you: mostly on the top of a hill across the lake, sometimes on the tallest tree near a random point beside the run
  const q = Math.random; if (q() < .6) { const [x, y, z] = tallest(mesh.tops, 2700, (q() - .5) * 2600, -999); return { far: 1, x, y, z }; }
  const x = r.x + 650 + 600 * q(), z = middle(x) + (q() < .12 ? -1 : 1) * (110 + 230 * q()), all = []; for (let c = (x - 90) / 60 | 0; c <= (x + 90) / 60; c++) { const s = slice(c); for (const t of s.trees) all.push([t[0], t[1] + t[3], t[2]]); for (const t of s.huts) all.push([t[0], t[1] + 50, t[2]]); }
  const p = tallest(all, x, z, land(x, z)), foot = land(p[0], p[2]); return { x: p[0], y: p[1], z: p[2], foot, tree: p[1] - foot > 9 };
}
