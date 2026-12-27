'use strict';
{
const $=i=>document.getElementById(i), cv=$('c');
const gl=cv.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
if(!gl){ $('fail').style.display='grid'; throw new Error('WebGL2 недоступен'); }

/* ---------- Материалы и палитра участков ---------- */
const MATS=[['Звёздная пыль','иногда падает звезда'],['Жидкий металл','переливается и дрожит'],['Цветы','прорастают и качаются'],
  ['Светящиеся рыбки','плавают стайкой'],['Пушистый мех','приминается от касания'],['Кристаллы','растут гранями и ловят свет']];
const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255);
// глубокий, основной, светлый тон для каждого участка: любой материал остаётся в гармонии с соседями
const PAL=['#000000','#000000','#000000', '#1a1260','#5b3be0','#ff9fe6', '#54186e','#e0529c','#ffd08a', '#8a3a10','#ffb02e','#fff4c8',
  '#5c1450','#ff5f7a','#ffd79c', '#12357a','#4a8cff','#c9f6ff', '#3a1270','#a04cf0','#ff9ccf', '#043a5e','#0bb0bf','#9dffe2',
  '#7a3412','#ff9a4d','#fff0ae', '#0a4540','#19b88a','#eaff8c', '#17501f','#5cc23c','#ffe75a','#000000','#000000','#000000'].map(hex);
const FLOWERS=[['#fff6ea','#ff8fb0'],['#ff4f6d','#ffb08a'],['#ffd24a','#ff7a3c'],['#c08bff','#5b46e8'],['#ff86cf','#ffe0f0'],['#7fd8ff','#4a63f0'],['#ff6a3d','#ffd84f'],['#f7f2ff','#b89bff']].map(a=>a.map(hex));
const NR=10, GH=400;

/* ---------- Рисунок: контуры ночного пейзажа (координаты в долях высоты) ---------- */
const hash=n=>{ const s=Math.sin(n*127.1+11.7)*43758.5453; return s-Math.floor(s); };
const smooth=x=>{ const i=Math.floor(x),f=x-i,u=f*f*(3-2*f); return hash(i)*(1-u)+hash(i+1)*u; };
function shape(c,r,A){
  const line=(f,low)=>{ c.beginPath(); const N=Math.ceil((A+.2)/.004), X=i=>-.1+i*.004; for(let i=0;i<=N;i++) c.lineTo(X(i),f(X(i))); if(low) for(let i=N;i>=0;i--) c.lineTo(X(i),low(X(i))); else { c.lineTo(A+.1,1.1); c.lineTo(-.1,1.1); } c.closePath(); c.fill(); };
  const mx=A*.66, my=.2, disc=(x,y,q)=>{ c.beginPath(); c.arc(x,y,q,0,7); c.fill(); };
  if(r===1) c.fillRect(-.1,-.1,A+.2,1.3);
  if(r===4) disc(mx,my,.122);
  if(r===3) disc(mx,my,.073);
  if(r===2){ // облако: гребень из завитков
    const top=x=>.325+.026*Math.sin(x*8.5+2.2)+.012*Math.sin(x*19), bot=x=>.392+.016*Math.sin(x*10+.4);
    line(top,bot); let x=-.03,i=0; while(x<A+.1){ const q=.022+.03*hash(i+3); disc(x,top(x)+.008,q); x+=q*1.45; i++; } }
  if(r===5){ // дальние горы
    line(x=>{ let h=0; for(let k=-1;k<A/.15+2;k++){ const px=.05+k*.15+.05*hash(k+20), hh=.07+.075*hash(k+41), w=.10+.05*hash(k+60), t=Math.max(0,1-Math.abs(x-px)/w); h=Math.max(h,hh*Math.pow(t,1.12)); } return .535-h-.007*smooth(x*60); }); }
  if(r===7) line(()=>.552);
  if(r===8){ // лунная дорожка
    const w=y=>{ const t=(y-.552)/.26; return .010+.075*t+(.006+.012*t)*Math.sin(y*150-t*30); }; c.beginPath(); for(let y=.5525;y<.83;y+=.002) c.lineTo(mx+w(y)+.008*Math.sin(y*40),y); for(let y=.83;y>.5525;y-=.002) c.lineTo(mx-w(y+.012)+.008*Math.sin(y*40),y); c.closePath(); c.fill(); }
  if(r===6){ // ближние горы: два мыса, между ними бухта
    const h=x=>{ const u=x/A, l=Math.max(0,1-u/.47), q=Math.max(0,(u-.8)/.24); return .185*Math.pow(l,.85)*(.72+.5*smooth(x*17+3))+.13*Math.pow(q,.8)*(.75+.4*smooth(x*21+9)); };
    const low=x=>{ const u=x/A; return .6+.006*Math.sin(x*37)+.012*Math.max(0,1-u/.4); };
    line(x=>{ const v=h(x); return v>0?Math.min(low(x),low(x)-v+.0):low(x); },low); }
  if(r===9) line(x=>{ const u=x/A; return .665+.135*u*u*(.6+.4*u)+.012*Math.sin(x*13+1)-.02*Math.exp(-Math.pow((u-.3)/.14,2)); });
  if(r===10) line(x=>{ const u=x/A; return .805-.05*u*u+.013*Math.sin(x*11+2.4); });
}
const ORDER=[1,4,3,5,2,7,8,6,9,10];

/* Точное расстояние до контура: преобразование Фельценшвальба */
function edt1(f,d,v,z,n,off,st){ let k=0; v[0]=0; z[0]=-1e20; z[1]=1e20; for(let q=0;q<n;q++) f[q]=d[off+q*st];
  for(let q=1;q<n;q++){ let s; do{ const r=v[k]; s=(f[q]-f[r]+q*q-r*r)/(q-r)/2; }while(s<=z[k]&&--k>-1); k++; v[k]=q; z[k]=s; z[k+1]=1e20; }
  k=0; for(let q=0;q<n;q++){ while(z[k+1]<q) k++; const r=v[k]; d[off+q*st]=f[r]+(q-r)*(q-r); } }

/* ---------- WebGL ---------- */
const halfOK=gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float');
const src=i=>$(i).textContent;
function prog(vs,fs){ const p=gl.createProgram();
  for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){ const h=gl.createShader(t); gl.shaderSource(h,src('common')+src(s)); gl.compileShader(h); if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost()) throw new Error(s+': '+gl.getShaderInfoLog(h)); gl.attachShader(p,h); }
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost()) throw new Error(fs+': '+gl.getProgramInfoLog(p));
  const u={}; for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){ const a=gl.getActiveUniform(p,i).name; u[a.replace('[0]','')]=gl.getUniformLocation(p,a); } return {p,u}; }
const P={scene:prog('quadV','scene'),spr:prog('sprV','sprF'),sim:prog('quadV','simF'),wave:prog('quadV','waveF'),blur:prog('quadV','blurF'),comp:prog('quadV','compF')};
function tex(w,h,int,fmt,type,data,filt=gl.LINEAR,wrap=gl.CLAMP_TO_EDGE){ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.texImage2D(gl.TEXTURE_2D,0,int,w,h,0,fmt,type,data);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filt); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filt); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap); return t; }
function fbo(w,h,n,half){ const f=gl.createFramebuffer(), t=[]; gl.bindFramebuffer(gl.FRAMEBUFFER,f);
  for(let i=0;i<n;i++){ t.push(half&&halfOK?tex(w,h,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,null):tex(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null)); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t[i],0); }
  gl.drawBuffers(t.map((_,i)=>gl.COLOR_ATTACHMENT0+i)); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); return {f,t,w,h}; }
const drop=o=>{ if(o){ gl.deleteFramebuffer(o.f); o.t.forEach(t=>gl.deleteTexture(t)); } };
const nd=new Uint8Array(256*256*4); { let s=1234567; for(let i=0;i<nd.length;i++){ s^=s<<13; s^=s>>>17; s^=s<<5; nd[i]=s&255; } }
const noise=tex(256,256,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,nd,gl.LINEAR,gl.REPEAT);
const qb=gl.createBuffer(), va=gl.createVertexArray(), vs=gl.createVertexArray(), ib=gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER,qb); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
for(const v of [va,vs]){ gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER,qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0); }
gl.bindBuffer(gl.ARRAY_BUFFER,ib); for(let i=0;i<4;i++){ gl.enableVertexAttribArray(i+1); gl.vertexAttribPointer(i+1,4,gl.FLOAT,false,64,i*16); gl.vertexAttribDivisor(i+1,1); }

/* ---------- Состояние ---------- */
let A=1,GW=1,G,M,cellT,tgtT,idT,distT,W0,W1,V0,V1,scene,b0,b1,atlas,Wc=0,Hc=0,dpr=1,q=1,T=0,cur=0,dirty=true;
let flowers=[],shards=[],fish=[],cells=[],meteors=[],drops=[],undo=[],swR=new Float32Array(6);
const tilt=[0,0],tiltTo=[0,0]; let sensor=false;
const finger={x:-9,y:-9,vx:0,vy:0,down:false,glow:0,reg:0};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;

function buildRegions(){
  let h=900; if(A*h*h>9e5) h=Math.round(Math.sqrt(9e5/A)); const w=Math.round(A*h), n=w*h;
  const c=Object.assign(document.createElement('canvas'),{width:w,height:h}).getContext('2d',{willReadFrequently:true}); c.fillStyle='#fff';
  const best=new Float32Array(n), id=new Uint8Array(n), dist=new Float32Array(n), d=new Float64Array(n), mx=Math.max(w,h), f=new Float64Array(mx), v=new Int32Array(mx), z=new Float64Array(mx+1);
  ORDER.forEach((r,i)=>{ c.setTransform(1,0,0,1,0,0); c.globalCompositeOperation='source-over'; c.clearRect(0,0,w,h); c.setTransform(h,0,0,h,0,0); shape(c,r,A);
    c.globalCompositeOperation='destination-out'; for(const o of ORDER.slice(i+1)) shape(c,o,A);
    const px=c.getImageData(0,0,w,h).data; for(let k=0;k<n;k++){ const a=px[k*4+3]/255; d[k]=a<=0?0:a>=1?1e12:Math.max(0,a-.5)**2; }
    for(let x=0;x<w;x++) edt1(f,d,v,z,h,x,w); for(let y=0;y<h;y++) edt1(f,d,v,z,w,y*w,1);
    for(let k=0;k<n;k++){ const a=px[k*4+3]/255; if(a>best[k]){ best[k]=a; id[k]=r; dist[k]=Math.sqrt(Math.min(d[k],1e7))/h; } } });
  for(const t of [idT,distT,cellT,tgtT]) if(t) gl.deleteTexture(t);
  idT=tex(w,h,gl.R8,gl.RED,gl.UNSIGNED_BYTE,id,gl.NEAREST); distT=tex(w,h,gl.R16F,gl.RED,gl.FLOAT,dist);
  const oM=M,oW=GW,oG=G; GW=Math.round(A*GH); G=new Uint8Array(GW*GH); M=new Uint8Array(GW*GH);
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){ const sx=Math.min(w-1,Math.floor((x+.5)/GW*w)), sy=Math.min(h-1,Math.floor((y+.5)/GH*h)); G[y*GW+x]=id[sy*w+sx]; }
  if(oM) carry(oM,oW,oG,lead(oM,oG));
  undo=[]; drops=[]; cellT=tex(GW,GH,gl.R8,gl.RED,gl.UNSIGNED_BYTE,G,gl.NEAREST); tgtT=tex(GW,GH,gl.R8,gl.RED,gl.UNSIGNED_BYTE,M,gl.NEAREST); dirty=true;
  for(const o of [W0,W1,V0,V1]) drop(o); W0=fbo(GW,GH,2,true); W1=fbo(GW,GH,2,true); const vw=Math.max(8,Math.round(A*200)); V0=fbo(vw,200,1,true); V1=fbo(vw,200,1,true);
  plant();
}
// главный материал каждого участка: по нему восстанавливаем картину, когда меняются пропорции экрана
function lead(m,g){ const n=new Int32Array((NR+1)*7), all=new Int32Array(NR+1); for(let c=0;c<m.length;c++){ all[g[c]]++; n[g[c]*7+m[c]]++; } return [...all].map((t,i)=>{ let b=0; for(let k=1;k<7;k++) if(n[i*7+k]>t*.4) b=k; return b; }); }
function carry(m,w,g,maj){ const same=Math.abs(w-GW)<3; for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){ const o=y*w+Math.min(w-1,Math.floor((x+.5)/GW*w)), c=y*GW+x; M[c]=g?(g[o]===G[c]&&(m[o]||!maj[G[c]])?m[o]:maj[G[c]]):same?m[o]:maj[G[c]]; } dirty=true; }
const at=(x,y)=>{ const i=Math.floor(x/A*GW), j=Math.floor(y*GH); return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i; };

/* Все места, где может что-то вырасти, известны заранее; растёт там, где лежит нужный материал */
function plant(){
  flowers=[]; shards=[]; fish=[]; let n=0;
  for(let y=.012,j=0;y<1.03;y+=.021,j++) for(let x=(j%2)*.014;x<A+.02;x+=.028){ n++; const X=x+(hash(n)-.5)*.02, Y=y+(hash(n+.3)-.5)*.014, c=at(X,Math.min(Y-.02,.999)); if(c<0) continue;
    const s=hash(n+.7), f=FLOWERS[Math.floor(hash(n*1.7)*FLOWERS.length)], near=.7+.6*Y; flowers.push({x:X,y:Y,c,r:G[c],s,size:(.052+.036*hash(n+5))*near,a:(hash(n+9)-.5)*.3,g:0,v:0,dl:hash(n+2)*.5,w:0,c1:f[0],c2:f[1],ph:s*6.28,t:0}); }
  for(let y=.02,j=0;y<1.05;y+=.034,j++) for(let x=(j%2)*.024-.01;x<A+.03;x+=.048){ n++; const X=x+(hash(n)-.5)*.03, Y=y+(hash(n+.3)-.5)*.02, c=at(X,Math.min(Y-.03,.999)); if(c<0) continue; const r=G[c], k=3+Math.floor(hash(n+4)*3);
    for(let i=0;i<k;i++){ const e=(i/(k-1)-.5), s=hash(n*3+i), m=i%2?PAL[r*3+1]:PAL[r*3+1].map((v,q)=>v*.55+PAL[(r%NR+1)*3+1][q]*.45); shards.push({x:X+e*.022,y:Y+Math.abs(e)*-.004+(i%2)*.002,c,r,s,size:(.085-Math.abs(e)*.05)*(.65+.6*s),a:e*1.35+(s-.5)*.25,g:0,v:0,dl:s*.45,w:0,c1:m,c2:PAL[r*3+2],ph:0,t:1}); } }
  flowers=flowers.concat(shards).sort((a,b)=>a.y-b.y); shards=[];
}

/* ---------- Кисть: капля растёт и после касания, но только внутри своего участка ---------- */
function blob(x,y,r,mat,reg,dur=.9,delay=0){ drops.push({x:x/A*GW,y:y*GH,r:r*GH,p:0,mat,reg,t:-delay,dur,s:Math.random()*9}); }
function runDrops(dt){
  drops=drops.filter(d=>{ d.t+=dt; if(d.t<0) return true; const k=Math.min(1,d.t/d.dur), e=1-(1-k)**2.4, r=d.r*(.35+.65*e), r0=d.p, R=Math.ceil(r*1.25);
    const x0=Math.max(0,Math.floor(d.x-R)),x1=Math.min(GW-1,Math.ceil(d.x+R)),y0=Math.max(0,Math.floor(d.y-R)),y1=Math.min(GH-1,Math.ceil(d.y+R));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){ const c=y*GW+x; if(G[c]!==d.reg||M[c]===d.mat) continue; const dx=x-d.x,dy=y-d.y,an=Math.atan2(dy,dx), l=Math.hypot(dx,dy)/(1+.13*Math.sin(an*3+d.s)+.08*Math.sin(an*7+d.s*2)); if(l<=r&&l>=r0-1){ M[c]=d.mat; dirty=true; } }
    d.p=r; return k<1; }); }
const snap=()=>{ undo.push(M.slice()); if(undo.length>24) undo.shift(); tools(); };
function setM(m){ drops=[]; M.set(m); dirty=true; }
function flood(reg,mat,delay=0,x=null,y=null,dur=2.6){ if(x===null){ let n=0; for(let c=0;c<G.length;c++) if(G[c]===reg&&Math.random()*++n<1){ x=(c%GW+.5)/GW*A; y=(Math.floor(c/GW)+.5)/GH; } if(x===null) return; }
  let far=0; for(let c=0;c<G.length;c+=3) if(G[c]===reg) far=Math.max(far,Math.hypot((c%GW)/GW*A-x,Math.floor(c/GW)/GH-y)); blob(x,y,far*1.3,mat,reg,dur,delay); }

/* ---------- Жизнь ---------- */
let pool=[],tick=0,nextStar=2,nextDrip=1;
function census(){ const n=new Int32Array(NR+1); pool=Array.from({length:NR+1},()=>[]); let dust=0,dp=null;
  for(let c=0;c<M.length;c++){ if(M[c]===4){ const r=G[c],k=++n[r],a=pool[r]; if(a.length<60) a.push(c); else if(Math.random()*k<60) a[Math.floor(Math.random()*60)]=c; } else if(M[c]===1&&Math.random()*++dust<1) dp=c; }
  for(let r=1;r<=NR;r++){ const want=n[r]?Math.min(34,Math.ceil(n[r]/(GH*GH)/.0019)):0; let have=fish.filter(f=>f.r===r&&!f.die); for(let i=have.length;i<want;i++){ const c=pool[r][Math.floor(Math.random()*pool[r].length)], s=Math.random(), lead=PAL[r*3+2]; const hot=[[1,.55,.35],[1,.85,.4],[.55,1,.85],[1,.5,.8]][Math.floor(Math.random()*4)];
      fish.push({x:(c%GW+.5)/GW*A,y:(Math.floor(c/GW)+.5)/GH,h:Math.random()*6.28,r,s,size:.026+.02*s,g:0,sp:.05,c1:s>.35?hot:lead,c2:lead,ph:s*30,t:2,wn:Math.random()*9}); } if(have.length>want) have.slice(want).forEach(f=>f.die=true); }
  return dp; }
const okF=(f,x,y)=>{ const c=at(x,y); return c>=0&&M[c]===4&&G[c]===f.r; };
function swim(dt){
  for(const f of fish){ f.g+=((f.die?0:1)-f.g)*Math.min(1,dt*2.5); let ax=0,ay=0,cx=0,cy=0,n=0;
    for(const o of fish) if(o!==f&&o.r===f.r){ const dx=o.x-f.x,dy=o.y-f.y,d=Math.hypot(dx,dy)+1e-5; if(d<.13){ cx+=dx;cy+=dy; ax+=Math.cos(o.h)*.05;ay+=Math.sin(o.h)*.05; n++; if(d<.048){ const e=(1-d/.048)*1.6; ax-=dx/d*e;ay-=dy/d*e; } } }
    if(n){ ax+=cx/n; ay+=cy/n; } let want=f.h+Math.sin(T*.7+f.wn)*.5; if(n) want=Math.atan2(Math.sin(f.h)*.35+ay+Math.sin(want)*.1,Math.cos(f.h)*.35+ax+Math.cos(want)*.1); want=Math.atan2(Math.sin(want)*.8,Math.cos(want)); let sp=.045+.03*f.s, k=2.2;
    if(finger.down){ const dx=f.x-finger.x,dy=f.y-finger.y,d=Math.hypot(dx,dy); if(d<.11){ want=Math.atan2(dy,dx); sp=.2; k=9; } }
    const see=(a,l)=>okF(f,f.x+Math.cos(a)*l,f.y+Math.sin(a)*l);
    if(!okF(f,f.x,f.y)){ const p=pool[f.r]; if(!p.length) f.die=true; else { let b=1e9; for(let i=0;i<12;i++){ const c=p[Math.floor(Math.random()*p.length)],X=(c%GW+.5)/GW*A,Y=(Math.floor(c/GW)+.5)/GH,d=Math.hypot(X-f.x,Y-f.y); if(d<b){ b=d; want=Math.atan2(Y-f.y,X-f.x); } } k=8; f.lost=(f.lost||0)+dt; if(f.lost>2.5) f.die=true; } }
    else { f.lost=0; if(!see(f.h,.045)||!see(want,.03)){ let best=null; for(let i=1;i<=6&&best===null;i++) for(const s of f.s>.5?[1,-1]:[-1,1]) if(see(f.h+s*i*.5,.045)){ best=f.h+s*i*.5; break; } want=best===null?f.h+2.6:best; k=6; if(!see(f.h,.02)) sp*=.35; } }
    const da=Math.atan2(Math.sin(want-f.h),Math.cos(want-f.h)); f.h+=da*Math.min(1,k*dt); f.sp+=(sp-f.sp)*Math.min(1,dt*3); f.x+=Math.cos(f.h)*f.sp*dt; f.y+=Math.sin(f.h)*f.sp*dt; }
  fish=fish.filter(f=>!f.die||f.g>.03); }
function live(dt){
  if(tick++%14===0){ const dp=census(); if(T>nextStar&&dp!==null&&!calm){ nextStar=T+1.6+Math.random()*3.6; const a=2.3+Math.random()*.6; meteors.push({x:(dp%GW)/GW*A-Math.cos(a)*.12,y:Math.floor(dp/GW)/GH-Math.sin(a)*.12,a,r:G[dp],age:0}); } }
  swim(dt);
  for(const f of flowers){ const on=M[f.c]===(f.t?6:3); if(on){ f.w+=dt; if(f.w>f.dl){ f.v+=((1-f.g)*(f.t?55:26)-f.v*(f.t?7:4.6))*dt; f.g+=f.v*dt; } } else if(f.g>0){ f.w=0; f.v=0; f.g-=dt*2.4; if(f.g<0) f.g=0; } else f.w=0; }
  meteors=meteors.filter(m=>(m.age+=dt)<1.1);
}
let buf=new Float32Array(16*4096),cnt=0;
function put(x,y,size,a,t,g,s,r,c1,c2,ph){ if((cnt+1)*16>buf.length){ const b=new Float32Array(buf.length*2); b.set(buf); buf=b; } const o=cnt++*16; buf[o]=x;buf[o+1]=y;buf[o+2]=size;buf[o+3]=a;buf[o+4]=t;buf[o+5]=g;buf[o+6]=s;buf[o+7]=r; buf.set(c1,o+8);buf[o+11]=ph;buf.set(c2,o+12);buf[o+15]=0; }
function drawSprites(){ if(!cnt) return; gl.bindVertexArray(vs); gl.bindBuffer(gl.ARRAY_BUFFER,ib); gl.bufferData(gl.ARRAY_BUFFER,buf.subarray(0,cnt*16),gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,cnt); gl.disable(gl.BLEND); gl.bindVertexArray(va); }

/* ---------- Кадр ---------- */
const palArr=new Float32Array(PAL.flat());
function use(p,binds){ gl.useProgram(p.p); let i=0; for(const [n,t] of Object.entries({uNoise:noise,uId:idT,uDist:distT,uWA:W0.t[0],uWB:W0.t[1],uWave:V0.t[0],...binds})) if(p.u[n]!==undefined){ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(p.u[n],i++); }
  const u=p.u; gl.uniform1f(u.uA||null,A); gl.uniform1f(u.uT||null,T); gl.uniform2f(u.uTilt||null,tilt[0],tilt[1]); if(u.uPal) gl.uniform3fv(u.uPal,palArr); return u; }
const into=o=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,o?o.f:null); gl.viewport(0,0,o?o.w:cv.width,o?o.h:cv.height); }, quad=()=>gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
let dockR=[0,0,1,1],swP=[];
function measure(){ const k=cv.width/innerWidth, r=$('dock').getBoundingClientRect(); dockR=[r.left*k,r.top*k,r.width*k,r.height*k]; swP=[...$('mats').children].map(b=>{ const e=b.getBoundingClientRect(); return [(e.left+e.width/2)*k,(e.top+e.height/2)*k,Math.min(23,e.width/2-6)*k]; }); }
function resize(){
  const w=innerWidth,h=innerHeight; if(!w||!h) return; dpr=Math.min(devicePixelRatio||1,3); cv.width=Math.round(w*dpr); cv.height=Math.round(h*dpr);
  const s=Math.min(1,2/dpr)*q; drop(scene);drop(b0);drop(b1); const sw=Math.max(8,Math.round(cv.width*s)),sh=Math.max(8,Math.round(cv.height*s)); scene=fbo(sw,sh,1); b0=fbo(Math.ceil(sw/4),Math.ceil(sh/4),1); b1=fbo(b0.w,b0.h,1);
  const a=Math.round(Math.min(56*dpr,140)); if(!atlas||atlas.h!==a){ drop(atlas); atlas=fbo(a*6,a,1); }
  const na=Math.min(3,Math.max(.4,w/h)); if(!G||Math.abs(na-A)>.02){ A=na; buildRegions(); } measure(); }
function simulate(){
  gl.bindVertexArray(va); gl.disable(gl.BLEND);
  if(dirty){ gl.bindTexture(gl.TEXTURE_2D,tgtT); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GW,GH,gl.RED,gl.UNSIGNED_BYTE,M); dirty=false; }
  use(P.sim,{uTarget:tgtT,uCell:cellT}); into(W1); quad(); [W0,W1]=[W1,W0];
  let u=use(P.wave); gl.uniform4f(u.uBr,finger.down?finger.x:-9,finger.y,finger.vx,finger.vy); let dz=0; if(T>nextDrip){ nextDrip=T+.7+Math.random()*1.5; dz=-.32; } gl.uniform4f(u.uDrop,Math.random()*A,Math.random(),dz,0); into(V1); quad(); [V0,V1]=[V1,V0];
}
function render(){
  // картина
  let u=use(P.scene); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); gl.uniform3f(u.uFinger,finger.x,finger.y,finger.glow); into(scene); quad();
  cnt=0; for(const f of fish) put(f.x,f.y,f.size,f.h,2,f.g,f.s,f.r,f.c1,f.c2,f.ph);
  for(const m of meteors) put(m.x+Math.cos(m.a)*.3*m.age,m.y+Math.sin(m.a)*.3*m.age,.17,m.a,3,Math.sin(Math.PI*Math.min(1,m.age/1.1)),0,m.r,PAL[m.r*3+2],PAL[m.r*3+2],0);
  for(const f of flowers) if(f.g>.01) put(f.x,f.y,f.size,f.a,f.t,f.g,f.s,f.r,f.c1,f.c2,f.ph);
  u=use(P.spr); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); drawSprites();
  // образцы
  if(tick%2||!render.once){ render.once=1; u=use(P.scene); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); into(atlas); quad(); cnt=0; const X=k=>3+k*.3;
    for(let i=0;i<7;i++){ const f=FLOWERS[(i*3+1)%8]; put(X(2)+[-.034,.03,0,-.045,.046,-.016,.018][i],.3+[.02,.018,.03,.052,.05,.062,.07][i],.062,0,0,1,hash(i+2),100,f[0],f[1],i); }
    for(let i=0;i<4;i++){ const a=T*(.7+.1*i)+i*1.6, R=.022+.007*(i%2); put(X(3)+Math.cos(a)*R,.3+Math.sin(a)*R*.8,.032,Math.atan2(Math.cos(a)*.8,-Math.sin(a)),2,1,i*.27,100,[[1,.6,.35],[1,.85,.45],[1,.5,.8],[.6,1,.9]][i],PAL[23],i); }
    for(let i=0;i<5;i++){ const e=[-.5,.5,-.25,.25,0][i]; put(X(5)+e*.05,.343,[.06,.062,.075,.07,.09][i],e*1.3,1,1,hash(i+8),100,i%2?PAL[16]:PAL[19],PAL[17],0); }
    u=use(P.spr); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); drawSprites(); }
  // свечение и сборка
  u=use(P.blur,{uSrc:scene.t[0]}); gl.uniform2f(u.uDir,2/scene.w,0); into(b0); quad();
  for(let i=0;i<2;i++){ u=use(P.blur,{uSrc:b0.t[0]}); gl.uniform2f(u.uDir,0,(1.3+i)/b0.h); into(b1); quad(); u=use(P.blur,{uSrc:b1.t[0]}); gl.uniform2f(u.uDir,(1.3+i)/b0.w,0); into(b0); quad(); }
  u=use(P.comp,{uSrc:scene.t[0],uBlur:b0.t[0],uAtlas:atlas.t[0]}); gl.uniform2f(u.uRes,cv.width,cv.height); gl.uniform4f(u.uDock,...dockR); gl.uniform1f(u.uPx,cv.width/innerWidth); gl.uniform1f(u.uActive,finger.glow>.3?finger.reg:-1);
  gl.uniform4fv(u.uSw,swP.flatMap((s,i)=>{ swR[i]+=((i===cur?1:0)-swR[i])*.18; return [s[0],s[1],s[2]*(.88+.12*swR[i]),swR[i]]; })); into(null); quad();
}
let last=0,slow=0,frames=0,prevA=0,prevQ=1,locked=false; // если от снижения не стало быстрее (30 к/с в энергосбережении), возвращаем чёткость
function frame(now){
  requestAnimationFrame(frame); if(lost) return; const real=(now-last)/1000; last=now; const dt=Math.min(.033,Math.max(.001,real)); T+=dt*(calm?.35:1);
  if(real<.3&&!window.FIXED){ slow+=real; if(++frames===45){ const a=slow/45; if(!locked&&a>.024){ if(prevA&&a>prevA*.93){ q=prevQ; locked=true; resize(); } else if(q>.45){ prevA=a; prevQ=q; q*=.8; resize(); } } slow=frames=0; } } // слабый GPU: снижаем разрешение картины
  for(let i=0;i<2;i++){ const idle=sensor?0:.22*Math.sin(T*(.31+.12*i)+i*2); tilt[i]+=((tiltTo[i]+idle)-tilt[i])*.09; }
  finger.glow+=((finger.down?1:0)-finger.glow)*.12; finger.vx*=.86; finger.vy*=.86; if(!sensor&&!finger.down){ tiltTo[0]*=.985; tiltTo[1]*=.985; }
  runDrops(dt); live(dt); simulate(); if(!window.HOLD) render(); }

/* ---------- Управление ---------- */
const BR=.042; let stroke=null,tap=null,used=false;
const pos=e=>[e.clientX/innerWidth*A,e.clientY/innerHeight];
function regionNear(x,y){ let c=at(x,y); return c<0?0:G[c]; }
cv.addEventListener('pointerdown',e=>{ if(stroke) return; e.preventDefault(); try{ cv.setPointerCapture(e.pointerId); }catch{} const [x,y]=pos(e), reg=regionNear(x,y); if(!reg) return; intro=[];
  const dbl=tap&&performance.now()-tap.t<330&&Math.hypot(x-tap.x,y-tap.y)<.05&&tap.reg===reg; tap={t:performance.now(),x,y,reg}; if(!dbl) snap();
  stroke={id:e.pointerId,x,y,reg}; Object.assign(finger,{x,y,vx:0,vy:0,down:true,reg}); if(dbl) flood(reg,cur+1,0,x,y,1.8); else blob(x,y,BR,cur+1,reg); if(!used){ used=true; label(); } });
cv.addEventListener('pointermove',e=>{ if(!stroke||e.pointerId!==stroke.id) return; const [x,y]=pos(e); const dx=x-finger.x,dy=y-finger.y; finger.vx=finger.vx*.6+dx*26; finger.vy=finger.vy*.6+dy*26; const l=Math.hypot(finger.vx,finger.vy); if(l>1){ finger.vx/=l; finger.vy/=l; } finger.x=x; finger.y=y;
  if(!sensor){ tiltTo[0]=(x/A-.5)*1.1; tiltTo[1]=(y-.5)*1.1; }
  const L=Math.hypot(x-stroke.x,y-stroke.y),n=Math.floor(L/(BR*.45)); for(let i=1;i<=n;i++){ const k=i*BR*.45/L; blob(stroke.x+(x-stroke.x)*k,stroke.y+(y-stroke.y)*k,BR*(.85+.3*Math.random()),cur+1,stroke.reg); } if(n){ stroke.x=x; stroke.y=y; } });
const up=e=>{ if(stroke&&e.pointerId===stroke.id){ stroke=null; finger.down=false; setTimeout(save,1200); } };
for(const n of ['pointerup','pointercancel','lostpointercapture']) cv.addEventListener(n,up);
for(const n of ['touchstart','touchmove','gesturestart']) document.addEventListener(n,e=>{ if(e.target===cv||n==='gesturestart') e.preventDefault(); },{passive:false});

$('mats').innerHTML=MATS.map((m,i)=>`<button data-i="${i}" aria-label="${m[0]}: ${m[1]}"></button>`).join('');
function label(){ $('name').innerHTML=used?`<b>${MATS[cur][0]}</b> ${MATS[cur][1]}`:'Веди пальцем. Двойной тап зальёт участок'; if(G) measure(); [...$('mats').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===cur)); }
$('mats').onclick=e=>{ const b=e.target.closest('button'); if(b){ cur=+b.dataset.i; used=true; label(); } };
function tools(){ $('undo').disabled=!undo.length; }
$('undo').onclick=()=>{ intro=[]; if(undo.length){ setM(undo.pop()); tools(); save(); } };
$('clear').onclick=()=>{ intro=[]; snap(); setM(new Uint8Array(M.length)); save(); };
let intro=[]; const SETS=[[0,1,5,2,6,6,5,4,2,5,3],[0,1,2,6,1,5,4,4,1,3,3],[0,4,1,2,1,2,6,1,4,5,3]]; let setN=0;
$('magic').onclick=()=>{ snap(); drops=[]; const s=SETS[setN++%SETS.length]; [1,4,3,2,5,6,7,8,9,10].forEach((r,i)=>flood(r,s[r],i*.28)); setTimeout(save,6500); };
addEventListener('keydown',e=>{ if(e.key>='1'&&e.key<='6'){ cur=+e.key-1; used=true; label(); } if((e.ctrlKey||e.metaKey)&&e.key==='z'){ e.preventDefault(); $('undo').click(); } });

/* Рисунок остаётся в этом браузере до следующего раза */
const KEY='living-coloring-1';
function save(){ try{ let s='',c=0; while(c<M.length){ let n=1; while(c+n<M.length&&M[c+n]===M[c]&&n<9999) n++; s+=M[c]+':'+n.toString(36)+','; c+=n; } localStorage.setItem(KEY,JSON.stringify({w:GW,h:GH,s,maj:lead(M,G)})); }catch{} }
function load(){ try{ const o=JSON.parse(localStorage.getItem(KEY)); if(!o||o.h!==GH) return false; const m=new Uint8Array(o.w*o.h); let c=0; for(const r of o.s.split(',')) if(r){ const [v,n]=r.split(':'),k=parseInt(n,36); m.fill(Math.min(6,+v||0),c,c+k); c+=k; } if(!m.some(v=>v)) return false;
  carry(m,o.w,null,o.maj||[]); return true; }catch{ return false; } }

/* Наклон: в Safari и Chrome по кнопке; где датчик закрыт, металл следует за пальцем и слегка дышит сам */
const DM=window.DeviceMotionEvent, touch=matchMedia('(pointer:coarse)').matches; let base=null, perms=null;
function orient(e){ if(e.beta===null||e.gamma===null) return; if(!base) base=[e.gamma,e.beta]; if(!sensor){ sensor=true; $('tilt').hidden=true; } base[0]+=(e.gamma-base[0])*.004; base[1]+=(e.beta-base[1])*.004; const c=v=>Math.max(-1,Math.min(1,v/32)); tiltTo[0]=c(e.gamma-base[0]); tiltTo[1]=c(e.beta-base[1]); }
const note=t=>{ $('name').textContent=t; setTimeout(label,3500); };
$('tilt').onclick=async()=>{ save(); try{ if(perms) await perms.request(['motion']); const O=window.DeviceOrientationEvent; if(O&&O.requestPermission) await O.requestPermission(); else if(DM&&DM.requestPermission) await DM.requestPermission(); addEventListener('deviceorientation',orient); setTimeout(()=>{ if(!sensor){ $('tilt').hidden=true; note('Наклон здесь недоступен, металл следует за пальцем'); } },1500); }catch{ $('tilt').hidden=true; note('Наклон здесь недоступен, металл следует за пальцем'); } };
if(touch&&window.DeviceOrientationEvent){ if(window.claude&&claude.use) claude.use('permissions').then(async p=>{ perms=p; const s=p&&p.state?await p.state('motion'):'unavailable'; $('tilt').hidden=s==='unavailable'; }).catch(()=>{}); else $('tilt').hidden=false; }

let lost=false; cv.addEventListener('webglcontextlost',e=>{ e.preventDefault(); lost=true; }); cv.addEventListener('webglcontextrestored',()=>{ save(); location.reload(); });
let rt; addEventListener('resize',()=>{ clearTimeout(rt); rt=setTimeout(resize,120); });
resize(); tools(); label(); document.fonts&&document.fonts.ready.then(measure);
if(!load()){ flood(1,1,.2,A*.2,.08,3.2); flood(3,2,.9,A*.66,.2,1.6); blob(A*.22,.71,.10,3,9,2,1.2); blob(A*.45,.74,.08,3,9,2,1.6); }
requestAnimationFrame(t=>{ last=t; frame(t); });
window.LC={ff(sec){ for(let i=0;i<sec*30;i++){ T+=1/30; runDrops(1/30); live(1/30); simulate(); } },finger,flood,blob,get M(){return M},get G(){return G},get A(){return A},get GW(){return GW},get fish(){return fish},set cur(v){cur=v},get T(){return T}};
}
