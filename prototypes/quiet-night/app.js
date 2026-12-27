'use strict';
{
const $=i=>document.getElementById(i), cv=$('c');
const gl=cv.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
if(!gl){ $('fail').style.display='grid'; throw new Error('WebGL2 недоступен'); }

/* Участки снизу вверх: 0 небо, 1 ореол, 2 луна, 3 облака, 4 дальние горы, 5 море, 6 лунная дорожка, 7 мыс, 8 холм, 9 луг */
const NR=10, GH=400, KEY='quiet-night-1';
const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255), css=c=>`rgb(${c.map(v=>Math.round(v*255))})`;
/* Гаммы: r цвета участков, s шесть цветов для кисти, l свет луны, a цветы в траве */
const GAMMA=[
 {n:'Сумерки',r:['#46597a','#566a8b','#f7e2bb','#c79f9c','#9c89a3','#3f7080','#ecd0a4','#5b6489','#4b7a72','#2d5253'],s:['#46597a','#c79f9c','#3f7080','#4b7a72','#d9a46c','#7d6a94'],l:'#fbeed6',a:['#e8a37e','#e9c9b8','#d9b56c','#b9a6cf'],g:'rgba(30,42,62,.62)'},
 {n:'Рассвет',r:['#efc8ae','#f5d9bd','#e2805f','#fbeadb','#d79c9b','#79a5ab','#f7d3b4','#a37a93','#7b9b86','#456d68'],s:['#efc8ae','#e2805f','#79a5ab','#a37a93','#7b9b86','#e9b45f'],l:'#fff6e8',a:['#f0a07f','#fbe3d3','#efc46f','#cfa3bb'],g:'rgba(72,62,78,.66)'},
 {n:'Шалфей',r:['#c6d3c4','#d8dfcc','#eeae62','#f4efe0','#a3bcae','#5a8d96','#ecd9ae','#76998c','#52776a','#2d5049'],s:['#c6d3c4','#eeae62','#5a8d96','#76998c','#cf8f7a','#2d5049'],l:'#fffaea',a:['#eeb36c','#f6eedb','#dd957d','#b7c8d6'],g:'rgba(38,62,58,.66)'},
 {n:'Тёплая ночь',r:['#2c3255','#3a4068','#f3c587','#7d6285','#5d5c8c','#2f5c79','#dfaa72','#434c7c','#73506a','#3f3350'],s:['#2c3255','#f3c587','#7d6285','#2f5c79','#b5677a','#5e8a83'],l:'#fbe3bd',a:['#ee9f77','#f0c9b2','#e3b765','#b799cf'],g:'rgba(24,24,46,.66)'}
].map(g=>({...g,r:g.r.map(hex),s:g.s.map(hex),l:hex(g.l),a:g.a.map(hex)}));
const MATS=[['Туман','стелется и почти стоит'],['Вода','ловит лунный свет'],['Травы','прорастают и клонятся на ветру'],['Мох','мягкий, приминается'],['Рыбки','их мало, они не спешат'],['Звёзды','редкие и тихие']];

/* ---------- Рисунок: большие плавные формы, координаты в долях высоты ---------- */
const hash=n=>{ const s=Math.sin(n*127.1+11.7)*43758.5453; return s-Math.floor(s); };
const ss=(a,b,x)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };
const moon=A=>[A*.6,.335];
function shape(c,r,A){
  const [mx,my]=moon(A), N=Math.ceil((A+.2)/.004), X=i=>-.1+i*.004;
  const land=(f,low)=>{ c.beginPath(); for(let i=0;i<=N;i++) c.lineTo(X(i),f(X(i))); if(low) for(let i=N;i>=0;i--) c.lineTo(X(i),low(X(i))); else { c.lineTo(A+.1,1.1); c.lineTo(-.1,1.1); } c.closePath(); c.fill(); };
  const disc=q=>{ c.beginPath(); c.arc(mx,my,q,0,7); c.fill(); };
  const lens=(x0,x1,y,up,dn,sk=.5)=>{ const m=x0+(x1-x0)*sk, k=(x1-x0)*.27; c.beginPath(); c.moveTo(x0,y); c.bezierCurveTo(x0+k*.7,y,m-k*.7,y-up,m,y-up); c.bezierCurveTo(m+k*.7,y-up,x1-k*.7,y,x1,y); c.bezierCurveTo(x1-k,y+dn*.2,m+k,y+dn,m,y+dn); c.bezierCurveTo(m-k,y+dn,x0+k,y+dn*.2,x0,y); c.closePath(); c.fill(); };
  if(r===0) c.fillRect(-.1,-.1,A+.2,1.3);
  if(r===1) disc(.168);
  if(r===2) disc(.098);
  if(r===3){ lens(mx-.17,mx+.30,.392,.028,.011,.42); lens(mx-.42,mx-.02,.318,.018,.008,.55); lens(mx+.02,mx+.24,.262,.011,.005,.5); if(A>.8){ lens(.05,.55,.42,.026,.010,.4); lens(A-.42,A-.05,.36,.020,.008,.6); lens(.2,.5,.2,.012,.005); } }
  if(r===4){ // дальние горы с вогнутыми склонами
    const pk=[[A*.27,.150,.105],[A*.86,.082,.10]]; if(A>.8) pk.push([A*.27+.36,.075,.12],[A*.27-.38,.09,.12],[A*.86+.3,.12,.1],[A*.86-.26,.05,.1]);
    land(x=>{ let h=0; for(const [px,H,w] of pk){ const d=Math.sqrt((x-px)**2+.00035); h+=H*Math.exp(-(d-.0187)/w); } return .592-h; }); }
  if(r===5) land(()=>.59);
  if(r===6) for(let i=0;i<8;i++){ const y=.607+.0165*i+.0009*i*i, w=(.026+.0095*i)*(.72+.55*hash(i+5)); lens(mx-w+.012*(hash(i+2)-.5),mx+w,y,.0030+.0005*i,.0030+.0005*i); }
  if(r===7){ const W=Math.min(A*.74,.5); land(x=>x>W?.6601:.660-.112*(1-ss(-.06,W,x))-.012*Math.sin(Math.max(0,1-x/W)*5)*ss(W,W*.6,x),x=>x>W?.6601:.660+.012*Math.sin(Math.max(0,Math.min(1,x/W))*3.14)); }
  if(r===8) land(x=>{ const u=x/A; return .815-.128*ss(-.02,1.02,u)+.012*Math.sin(u*6.28); });
  if(r===9) land(x=>{ const u=x/A; return .765+.105*ss(.02,1.05,u)-.010*Math.sin(u*6.28); });
}
function edt1(f,d,v,z,n,off,st){ let k=0; v[0]=0; z[0]=-1e20; z[1]=1e20; for(let q=0;q<n;q++) f[q]=d[off+q*st];
  for(let q=1;q<n;q++){ let s; do{ const r=v[k]; s=(f[q]-f[r]+q*q-r*r)/(q-r)/2; }while(s<=z[k]&&--k>-1); k++; v[k]=q; z[k]=s; z[k+1]=1e20; }
  k=0; for(let q=0;q<n;q++){ while(z[k+1]<q) k++; const r=v[k]; d[off+q*st]=f[r]+(q-r)*(q-r); } }

/* ---------- WebGL ---------- */
const halfOK=gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'), src=i=>$(i).textContent;
function prog(vs,fs){ const p=gl.createProgram(); for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){ const h=gl.createShader(t); gl.shaderSource(h,src('common')+src(s)); gl.compileShader(h); if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost()) throw new Error(s+': '+gl.getShaderInfoLog(h)); gl.attachShader(p,h); }
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost()) throw new Error(fs+': '+gl.getProgramInfoLog(p)); const u={}; for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){ const a=gl.getActiveUniform(p,i).name; u[a.replace('[0]','')]=gl.getUniformLocation(p,a); } return {p,u}; }
const P={scene:prog('quadV','scene'),spr:prog('sprV','sprF'),sim:prog('quadV','simF'),wave:prog('quadV','waveF'),comp:prog('quadV','compF')};
function tex(w,h,int,fmt,type,data,filt=gl.LINEAR,wrap=gl.CLAMP_TO_EDGE){ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); if(data instanceof HTMLCanvasElement) gl.texImage2D(gl.TEXTURE_2D,0,int,fmt,type,data); else gl.texImage2D(gl.TEXTURE_2D,0,int,w,h,0,fmt,type,data);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,filt],[gl.TEXTURE_MAG_FILTER,filt],[gl.TEXTURE_WRAP_S,wrap],[gl.TEXTURE_WRAP_T,wrap]]) gl.texParameteri(gl.TEXTURE_2D,k,v); return t; }
function fbo(w,h,n,half){ const f=gl.createFramebuffer(), t=[]; gl.bindFramebuffer(gl.FRAMEBUFFER,f); for(let i=0;i<n;i++){ t.push(half&&halfOK?tex(w,h,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,null):tex(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null)); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t[i],0); }
  gl.drawBuffers(t.map((_,i)=>gl.COLOR_ATTACHMENT0+i)); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); return {f,t,w,h}; }
const drop=o=>{ if(o){ gl.deleteFramebuffer(o.f); o.t.forEach(t=>gl.deleteTexture(t)); } };
const nd=new Uint8Array(262144); { let s=1234567; for(let i=0;i<nd.length;i++){ s^=s<<13; s^=s>>>17; s^=s<<5; nd[i]=s&255; } }
const noise=tex(256,256,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,nd,gl.LINEAR,gl.REPEAT);
const qb=gl.createBuffer(), va=gl.createVertexArray(), vs=gl.createVertexArray(), ib=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,qb); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
for(const v of [va,vs]){ gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER,qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0); }
gl.bindBuffer(gl.ARRAY_BUFFER,ib); for(let i=0;i<2;i++){ gl.enableVertexAttribArray(i+1); gl.vertexAttribPointer(i+1,4,gl.FLOAT,false,32,i*16); gl.vertexAttribDivisor(i+1,1); }

/* ---------- Состояние ---------- */
let A=1,CW=0,CH=0,GW=1,G,M,K=[],cellT,tgtT,distT,W0,W1,V0,V1,scene,atlas,q=1,T=0,dirty=true,yr=new Float32Array(20);
let plants=[],fish=[],meteors=[],drops=[],undo=[],pool=[];
let gam=0,mode='c',curC=1,curM=0; const reg=[...Array(NR)].map((_,i)=>({a:GAMMA[0].r[i],b:GAMMA[0].r[i],x:0,y:0,r:9,to:9})); let light=GAMMA[0].l.slice(), acc=GAMMA[0].a.map(c=>c.slice());
const tilt=[0,0],tiltTo=[0,0]; let sensor=false; const finger={x:-9,y:-9,vx:0,vy:0,down:false,glow:0};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;

function build(){
  const mk=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  for(const t of [...K,distT,cellT,tgtT]) if(t) gl.deleteTexture(t);
  K=[0,1,2].map(k=>{ const e=mk(CW,CH),c=e.getContext('2d'); c.fillStyle='#000'; c.fillRect(0,0,CW,CH); c.globalCompositeOperation='lighter'; c.setTransform(CH,0,0,CH,0,0); ['#f00','#0f0','#00f'].forEach((f,i)=>{ c.fillStyle=f; shape(c,k*3+i+1,A); }); const t=tex(0,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,e); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); e.width=0; return t; });
  let h=700; if(A*h*h>7e5) h=Math.round(Math.sqrt(7e5/A)); const w=Math.round(A*h),n=w*h,c=mk(w,h).getContext('2d',{willReadFrequently:true}); c.fillStyle='#fff';
  const best=new Float32Array(n),id=new Uint8Array(n),dist=new Float32Array(n),d=new Float64Array(n),mx=Math.max(w,h),f=new Float64Array(mx),v=new Int32Array(mx),z=new Float64Array(mx+1);
  for(let r=0;r<NR;r++){ c.setTransform(1,0,0,1,0,0); c.globalCompositeOperation='source-over'; c.clearRect(0,0,w,h); c.setTransform(h,0,0,h,0,0); shape(c,r,A); c.globalCompositeOperation='destination-out'; for(let o=r+1;o<NR;o++) shape(c,o,A);
    const px=c.getImageData(0,0,w,h).data; let y0=h,y1=0; for(let k=0;k<n;k++){ const a=px[k*4+3]/255; d[k]=a<=0?0:a>=1?1e12:Math.max(0,a-.5)**2; if(a>.5){ const y=k/w|0; if(y<y0)y0=y; if(y>y1)y1=y; } } yr[r*2]=y0/h; yr[r*2+1]=y1/h+.001;
    for(let x=0;x<w;x++) edt1(f,d,v,z,h,x,w); for(let y=0;y<h;y++) edt1(f,d,v,z,w,y*w,1); for(let k=0;k<n;k++){ const a=px[k*4+3]/255; if(a>best[k]){ best[k]=a; id[k]=r; dist[k]=Math.sqrt(Math.min(d[k],1e7))/h; } } }
  distT=tex(w,h,gl.R16F,gl.RED,gl.FLOAT,dist);
  const oM=M,oW=GW,oG=G; GW=Math.round(A*GH); G=new Uint8Array(GW*GH); M=new Uint8Array(GW*GH); for(let y=0;y<GH;y++)for(let x=0;x<GW;x++) G[y*GW+x]=id[Math.min(h-1,Math.floor((y+.5)/GH*h))*w+Math.min(w-1,Math.floor((x+.5)/GW*w))];
  if(oM) carry(oM,oW,oG,lead(oM,oG)); drops=[]; cellT=tex(GW,GH,gl.R8,gl.RED,gl.UNSIGNED_BYTE,G,gl.NEAREST); tgtT=tex(GW,GH,gl.R8,gl.RED,gl.UNSIGNED_BYTE,M,gl.NEAREST); dirty=true;
  for(const o of [W0,W1,V0,V1]) drop(o); W0=fbo(GW,GH,2,true); W1=fbo(GW,GH,2,true); const vw=Math.max(8,Math.round(A*200)); V0=fbo(vw,200,1,true); V1=fbo(vw,200,1,true);
  plants=[]; fish=[]; let i=0; for(let y=.02,j=0;y<1.04;y+=.0125,j++) for(let x=(j%2)*.008;x<A+.01;x+=.0165){ i++; const X=x+(hash(i)-.5)*.014,Y=y+(hash(i+.3)-.5)*.010,c=at(X,Math.min(Y-.008,.999)); if(c<0) continue; plants.push({x:X,y:Y,c,r:G[c],s:hash(i+.7),size:(.026+.026*hash(i+5))*(.6+.75*Y),a:(hash(i+9)-.5)*.22,g:0,dl:hash(i+2)*1.4,w:0}); }
}
// при смене пропорций экрана участки сохраняют свой материал
function lead(m,g){ const n=new Int32Array(NR*7),all=new Int32Array(NR); for(let c=0;c<m.length;c++){ all[g[c]]++; n[g[c]*7+m[c]]++; } return [...all].map((t,i)=>{ let b=0; for(let k=1;k<7;k++) if(n[i*7+k]>t*.4) b=k; return b; }); }
function carry(m,w,g,maj){ const same=Math.abs(w-GW)<3; for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){ const o=y*w+Math.min(w-1,Math.floor((x+.5)/GW*w)),c=y*GW+x; M[c]=g?(g[o]===G[c]&&(m[o]||!maj[G[c]])?m[o]:maj[G[c]]||0):same?m[o]:maj[G[c]]||0; } dirty=true; }
const at=(x,y)=>{ const i=Math.floor(x/A*GW),j=Math.floor(y*GH); return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i; };

/* ---------- Кисть: мягкая капля дорастает после касания, только внутри своего участка ---------- */
function blob(x,y,r,mat,rg,dur=1.8,delay=0){ drops.push({x:x/A*GW,y:y*GH,r:r*GH,p:0,mat,rg,t:-delay,dur,s:Math.random()*9}); }
function runDrops(dt){ drops=drops.filter(d=>{ d.t+=dt; if(d.t<0) return true; const k=Math.min(1,d.t/d.dur),r=d.r*(.3+.7*(1-(1-k)**2)),r0=d.p,R=Math.ceil(r*1.15),x0=Math.max(0,Math.floor(d.x-R)),x1=Math.min(GW-1,Math.ceil(d.x+R)),y0=Math.max(0,Math.floor(d.y-R)),y1=Math.min(GH-1,Math.ceil(d.y+R));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){ const c=y*GW+x; if(G[c]!==d.rg||M[c]===d.mat) continue; const dx=x-d.x,dy=y-d.y,l=Math.hypot(dx,dy)/(1+.09*Math.sin(Math.atan2(dy,dx)*3+d.s)); if(l<=r&&l>=r0-1){ M[c]=d.mat; dirty=true; } } d.p=r; return k<1; }); }
const reach=(rg,x,y)=>{ let f=0; for(let c=0;c<G.length;c+=3) if(G[c]===rg) f=Math.max(f,Math.hypot((c%GW)/GW*A-x,Math.floor(c/GW)/GH-y)); return f; };
function flood(rg,mat,x=null,y=null,dur=4,delay=0){ if(x===null){ let n=0; for(let c=0;c<G.length;c++) if(G[c]===rg&&Math.random()*++n<1){ x=(c%GW+.5)/GW*A; y=(Math.floor(c/GW)+.5)/GH; } if(x===null) return; } blob(x,y,reach(rg,x,y)*1.25,mat,rg,dur,delay); }
function tint(rg,c,x,y){ const g=reg[rg]; g.a=g.r>=g.to?g.b:g.a.map((v,i)=>(v+g.b[i])/2); g.b=c; g.x=x; g.y=y; g.r=0; g.to=reach(rg,x,y)+.25; }
const snap=()=>{ undo.push({gam,m:M.slice(),w:GW,c:reg.map(g=>g.b)}); if(undo.length>20) undo.shift(); $('undo').disabled=false; };

/* ---------- Жизнь: редкая, медленная ---------- */
let tick=0,nextStar=14;
function census(){ const n=new Int32Array(NR); pool=Array.from({length:NR},()=>[]); let dust=0,dp=null; for(let c=0;c<M.length;c++){ if(M[c]===5){ const r=G[c],k=++n[r]; if(pool[r].length<60) pool[r].push(c); else if(Math.random()*k<60) pool[r][Math.random()*60|0]=c; } else if(M[c]===6&&Math.random()*++dust<1) dp=c; }
  for(let r=0;r<NR;r++){ const want=n[r]>60?Math.min(7,Math.max(1,Math.round(n[r]/(GH*GH)/.011))):0,have=fish.filter(f=>f.r===r&&!f.die); for(let i=have.length;i<want;i++){ const c=pool[r][Math.random()*pool[r].length|0],s=(i*.38+.3*Math.random()+.1)%1; fish.push({x:(c%GW+.5)/GW*A,y:(Math.floor(c/GW)+.5)/GH,h:Math.random()<.5?.1:3.04,r,s,size:.036+.014*s,g:0,sp:.012,wn:Math.random()*9}); } if(have.length>want) have.slice(want).forEach(f=>f.die=true); } return dp; }
const okF=(f,x,y)=>{ const c=at(x,y); return c>=0&&M[c]===5&&G[c]===f.r; };
function swim(dt){ for(const f of fish){ f.g+=((f.die?0:1)-f.g)*Math.min(1,dt*.8); let ax=0,ay=0; for(const o of fish) if(o!==f&&o.r===f.r){ const dx=o.x-f.x,dy=o.y-f.y,d=Math.hypot(dx,dy)+1e-5; if(d<.06){ ax-=dx/d*(1-d/.06)*1.5; ay-=dy/d*(1-d/.06)*1.5; } else if(d<.2){ ax+=dx*.8+Math.cos(o.h)*.08; ay+=dy*.8+Math.sin(o.h)*.08; } }
    let want=Math.atan2((Math.sin(f.h)+ay)*.9+Math.sin(T*.17+f.wn)*.12,Math.cos(f.h)+ax),sp=.011+.007*f.s,k=.7; const see=(a,l)=>okF(f,f.x+Math.cos(a)*l,f.y+Math.sin(a)*l);
    if(finger.down){ const dx=f.x-finger.x,dy=f.y-finger.y; if(Math.hypot(dx,dy)<.08){ want=Math.atan2(dy,dx); sp=.045; k=2; } }
    if(!okF(f,f.x,f.y)){ const p=pool[f.r]; if(!p.length) f.die=true; else { let b=9; for(let i=0;i<12;i++){ const c=p[Math.random()*p.length|0],X=(c%GW+.5)/GW*A,Y=(Math.floor(c/GW)+.5)/GH,d=Math.hypot(X-f.x,Y-f.y); if(d<b){ b=d; want=Math.atan2(Y-f.y,X-f.x); } } k=2; f.lost=(f.lost||0)+dt; if(f.lost>5) f.die=true; } }
    else { f.lost=0; if(!see(f.h,.04)){ let b=null; for(let i=1;i<=6&&b===null;i++) for(const s of f.s>.5?[1,-1]:[-1,1]) if(see(f.h+s*i*.5,.04)){ b=f.h+s*i*.5; break; } want=b===null?f.h+2.6:b; k=1.6; if(!see(f.h,.018)) sp*=.3; } }
    f.h+=Math.atan2(Math.sin(want-f.h),Math.cos(want-f.h))*Math.min(1,k*dt); f.sp+=(sp-f.sp)*Math.min(1,dt*1.5); f.x+=Math.cos(f.h)*f.sp*dt; f.y+=Math.sin(f.h)*f.sp*dt; } fish=fish.filter(f=>!f.die||f.g>.03); }
function live(dt){ if(tick++%20===0){ const dp=census(); if(dp!==null&&T>nextStar&&!calm){ nextStar=T+22+Math.random()*25; meteors.push({x:(dp%GW)/GW*A,y:Math.floor(dp/GW)/GH,a:2.6,r:G[dp],age:0}); } } swim(dt);
  for(const f of plants){ if(M[f.c]===3){ f.w+=dt; if(f.w>f.dl) f.g+=(1-f.g)*Math.min(1,dt*1.1); } else { f.w=0; if(f.g>0) f.g=Math.max(0,f.g-dt*.8); } } meteors=meteors.filter(m=>(m.age+=dt)<2);
  for(const g of reg) if(g.r<g.to) g.r+=dt*Math.max(.12,(g.to-g.r)*.9+.05); const L=GAMMA[gam]; for(let i=0;i<3;i++){ light[i]+=(L.l[i]-light[i])*Math.min(1,dt*1.5); acc.forEach((c,k)=>c[i]+=(L.a[k][i]-c[i])*Math.min(1,dt*1.5)); } }
let buf=new Float32Array(8*8192),cnt=0;
function put(x,y,size,a,t,g,s,r){ if((cnt+1)*8>buf.length){ const b=new Float32Array(buf.length*2); b.set(buf); buf=b; } buf.set([x,y,size,a,t,g,s,r],cnt++*8); }
function sprites(){ if(!cnt) return; gl.bindVertexArray(vs); gl.bindBuffer(gl.ARRAY_BUFFER,ib); gl.bufferData(gl.ARRAY_BUFFER,buf.subarray(0,cnt*8),gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,cnt); gl.disable(gl.BLEND); gl.bindVertexArray(va); }

/* ---------- Кадр ---------- */
function use(p,binds){ gl.useProgram(p.p); let i=0; for(const [n,t] of Object.entries({uNoise:noise,uK1:K[0],uK2:K[1],uK3:K[2],uDist:distT,uCell:cellT,uWA:W0.t[0],uWB:W0.t[1],uWave:V0.t[0],...binds})) if(p.u[n]!==undefined){ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(p.u[n],i++); }
  const u=p.u; gl.uniform1f(u.uA||null,A); gl.uniform1f(u.uT||null,T); gl.uniform1f(u.uB||null,Math.sin(T*.628)); gl.uniform2f(u.uTilt||null,...tilt); gl.uniform2f(u.uMoon||null,...moon(A)); gl.uniform3fv(u.uLight||null,light);
  if(u.uAcc) gl.uniform3fv(u.uAcc,acc.flat()); if(u.uC0){ gl.uniform3fv(u.uC0,reg.flatMap(g=>g.a)); gl.uniform3fv(u.uC1,reg.flatMap(g=>g.b)); gl.uniform3fv(u.uFl,reg.flatMap(g=>[g.x,g.y,g.r])); } if(u.uY) gl.uniform2fv(u.uY,yr); if(u.uSwC){ const g=GAMMA[gam].r; gl.uniform3fv(u.uSwC,[g[7],g[5],g[8],g[8],g[5],g[0]].flat()); } return u; }
const into=o=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,o?o.f:null); gl.viewport(0,0,o?o.w:cv.width,o?o.h:cv.height); }, quad=()=>gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
function size(w,h){ CW=cv.width=w; CH=cv.height=h; drop(scene); const s=Math.min(1,q); scene=fbo(Math.max(8,Math.round(w*s)),Math.max(8,Math.round(h*s)),1); }
function resize(){ const w=innerWidth,h=innerHeight; if(!w||!h||busy) return; const d=Math.min(devicePixelRatio||1,3)*Math.min(1,2.2/(devicePixelRatio||1)); size(Math.round(w*d),Math.round(h*d)); const na=Math.min(3,Math.max(.4,w/h)); if(!G||Math.abs(na-A)>.004||shapedH!==CH){ A=na; shapedH=CH; build(); } }
let shapedH=0,busy=false;
function simulate(){ gl.bindVertexArray(va); gl.disable(gl.BLEND); if(dirty){ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tgtT); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GW,GH,gl.RED,gl.UNSIGNED_BYTE,M); dirty=false; }
  use(P.sim,{uTarget:tgtT,uCell:cellT}); into(W1); quad(); [W0,W1]=[W1,W0]; const u=use(P.wave); gl.uniform4f(u.uBr,finger.down?finger.x:-9,finger.y,finger.vx,finger.vy); into(V1); quad(); [V0,V1]=[V1,V0]; }
function render(){ gl.bindVertexArray(va); let u=use(P.scene); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); gl.uniform3f(u.uFinger,finger.x,finger.y,finger.glow); into(scene); quad();
  cnt=0; for(const f of fish) put(f.x,f.y,f.size,f.h,2,f.g,f.s,f.r); for(const m of meteors) put(m.x+Math.cos(m.a)*.09*m.age,m.y+Math.sin(m.a)*.09*m.age,.09,m.a,3,Math.sin(Math.PI*m.age/2),0,m.r); for(const f of plants) if(f.g>.02) put(f.x,f.y,f.size,f.a,0,f.g,f.s,f.r);
  u=use(P.spr); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); sprites(); u=use(P.comp,{uSrc:scene.t[0]}); gl.uniform2f(u.uRes,cv.width,cv.height); into(null); quad(); }
// живые образцы: рисуем в атлас и переносим в шесть маленьких холстов
const SW=96; atlas=fbo(SW*6,SW,1); const pix=new Uint8Array(SW*6*SW*4); let swC=[];
function samples(){ gl.bindVertexArray(va); let u=use(P.scene); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); into(atlas); quad(); cnt=0; const X=k=>moon(A)[0]+k*.3;
  for(let i=0;i<34;i++) put(X(2)+(hash(i)-.5)*.1,.31+.0014*i,.034+.012*hash(i+3),(hash(i+4)-.5)*.2,0,1,i%4===3?.63+.36*hash(i+8):hash(i+6)*.6,2); for(let i=0;i<2;i++) put(X(4)+[-.012,.014][i],.3+[-.014,.016][i],.045,[.3,2.9][i],2,1,[.8,.3][i],4);
  u=use(P.spr); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); sprites(); gl.bindFramebuffer(gl.FRAMEBUFFER,atlas.f); gl.readPixels(0,0,SW*6,SW,gl.RGBA,gl.UNSIGNED_BYTE,pix); const im=new ImageData(new Uint8ClampedArray(pix),SW*6,SW); swC.forEach((c,i)=>c.putImageData(im,-i*SW,0)); }
let last=0,slow=0,frames=0,prevA=0,prevQ=1,locked=false,swT=0;
function frame(now){ requestAnimationFrame(frame); if(lost||busy) return; const real=(now-last)/1000; last=now; const dt=Math.min(.033,Math.max(.001,real)); T+=dt*(calm?.4:1);
  if(real<.3&&!window.FIXED){ slow+=real; if(++frames===45){ const a=slow/45; if(!locked&&a>.024){ if(prevA&&a>prevA*.93){ q=prevQ; locked=true; size(CW,CH); } else if(q>.45){ prevA=a; prevQ=q; q*=.8; size(CW,CH); } } slow=frames=0; } } // слабый GPU: меньше точек; не помогло (30 к/с в энергосбережении) — возвращаем
  for(let i=0;i<2;i++) tilt[i]+=(tiltTo[i]+(sensor?0:.12*Math.sin(T*.2+i*2))-tilt[i])*.05; finger.glow+=((finger.down?1:0)-finger.glow)*.07; finger.vx*=.86; finger.vy*=.86; if(!sensor&&!finger.down){ tiltTo[0]*=.99; tiltTo[1]*=.99; }
  runDrops(dt); live(dt); simulate(); if(!window.HOLD){ render(); if(mode==='m'&&T>swT){ swT=T+30; samples(); } } }

/* ---------- Управление ---------- */
const BR=.045; let stroke=null,tap=null,idle=0; const pos=e=>[e.clientX/innerWidth*A,e.clientY/innerHeight], wake=()=>{ document.body.classList.remove('quiet'); clearTimeout(idle); idle=setTimeout(()=>{ if(!$('out').classList.contains('on')&&!window.FIXED) document.body.classList.add('quiet'); },12000); };
let ht; const hint=(t,ms=3600)=>{ $('hint').firstChild.textContent=t; $('hint').className='on'; clearTimeout(ht); ht=setTimeout(()=>$('hint').className='',ms); };
cv.addEventListener('pointerdown',e=>{ if(stroke) return; e.preventDefault(); const asleep=document.body.classList.contains('quiet'); wake(); if(asleep) return; try{ cv.setPointerCapture(e.pointerId); }catch{} const [x,y]=pos(e),c=at(x,y); if(c<0) return; const rg=G[c]; Object.assign(finger,{x,y,vx:0,vy:0,down:true}); $('hint').className='';
  if(mode==='c'){ snap(); tint(rg,GAMMA[gam].s[curC],x,y); stroke={id:e.pointerId,c:1}; return; }
  const dbl=tap&&performance.now()-tap.t<330&&Math.hypot(x-tap.x,y-tap.y)<.05&&tap.rg===rg; tap={t:performance.now(),x,y,rg}; if(!dbl) snap(); stroke={id:e.pointerId,x,y,rg}; if(dbl) flood(rg,curM+1,x,y,3); else blob(x,y,BR,curM+1,rg); });
cv.addEventListener('pointermove',e=>{ if(!stroke||e.pointerId!==stroke.id) return; const [x,y]=pos(e); finger.vx=finger.vx*.7+(x-finger.x)*18; finger.vy=finger.vy*.7+(y-finger.y)*18; const l=Math.hypot(finger.vx,finger.vy); if(l>1){ finger.vx/=l; finger.vy/=l; } finger.x=x; finger.y=y; if(!sensor){ tiltTo[0]=x/A-.5; tiltTo[1]=y-.5; } if(stroke.c) return;
  const L=Math.hypot(x-stroke.x,y-stroke.y),n=Math.floor(L/(BR*.45)); for(let i=1;i<=n;i++){ const k=i*BR*.45/L; blob(stroke.x+(x-stroke.x)*k,stroke.y+(y-stroke.y)*k,BR*(.9+.2*Math.random()),curM+1,stroke.rg); } if(n){ stroke.x=x; stroke.y=y; } });
const up=e=>{ if(stroke&&e.pointerId===stroke.id){ stroke=null; finger.down=false; setTimeout(keep,2200); } }; for(const n of ['pointerup','pointercancel','lostpointercapture']) cv.addEventListener(n,up);
for(const n of ['touchstart','touchmove','gesturestart']) document.addEventListener(n,e=>{ if(e.target===cv||n==='gesturestart') e.preventDefault(); },{passive:false}); document.addEventListener('pointerdown',wake,true);
$('mats').innerHTML=MATS.map((m,i)=>`<button data-i="${i}" aria-label="${m[0]}: ${m[1]}"><canvas width="${SW}" height="${SW}"></canvas></button>`).join(''); swC=[...$('mats').querySelectorAll('canvas')].map(c=>c.getContext('2d')); $('cols').innerHTML=GAMMA[0].s.map((_,i)=>`<button data-i="${i}" aria-label="Цвет ${i+1}"><span></span></button>`).join('');
function ui(){ const g=GAMMA[gam]; $('mC').setAttribute('aria-pressed',mode==='c'); $('mM').setAttribute('aria-pressed',mode==='m'); $('cols').hidden=mode!=='c'; $('mats').hidden=mode!=='m'; $('all').textContent=mode==='c'?'Другая гамма':'Оживить всё';
  [...$('cols').children].forEach((b,i)=>{ b.setAttribute('aria-pressed',i===curC); b.firstChild.style.background=css(g.s[i]); }); [...$('mats').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===curM)); const s=reg[0].b,lum=s[0]*.3+s[1]*.59+s[2]*.11; document.documentElement.style.setProperty('--ink',lum>.58?'#33424a':'#f6ecdc'); document.documentElement.style.setProperty('--glass',g.g); swT=0; }
$('mC').onclick=()=>{ mode='c'; ui(); }; $('mM').onclick=()=>{ mode='m'; ui(); hint('Веди пальцем, двойной тап оживит участок'); };
$('cols').onclick=e=>{ const b=e.target.closest('button'); if(b){ curC=+b.dataset.i; ui(); } }; $('mats').onclick=e=>{ const b=e.target.closest('button'); if(b){ curM=+b.dataset.i; ui(); hint(MATS[curM].join(': ').replace(/: (.)/,': $1'),2400); } };
const SETS=[[6,0,0,1,1,2,0,4,3,3],[1,0,0,0,1,5,0,4,4,3],[6,0,0,0,0,2,0,1,3,4]]; let setN=0;
$('all').onclick=()=>{ snap(); if(mode==='c'){ gam=(gam+1)%GAMMA.length; const [x,y]=moon(A); GAMMA[gam].r.forEach((c,i)=>tint(i,c,x,y)); ui(); hint(GAMMA[gam].n,2000); } else { drops=[]; const s=SETS[setN++%SETS.length]; M.fill(0); s.forEach((m,r)=>m&&flood(r,m,null,null,4.5,r*.45)); } setTimeout(keep,9000); };
$('undo').onclick=()=>{ const o=undo.pop(); if(o){ drops=[]; gam=o.gam; if(o.w===GW){ M.set(o.m); dirty=true; } o.c.forEach((c,i)=>{ if(c!==reg[i].b) tint(i,c,...moon(A)); }); keep(); setTimeout(ui,50); } $('undo').disabled=!undo.length; };
$('clear').onclick=()=>{ snap(); drops=[]; M.fill(0); dirty=true; keep(); };
addEventListener('keydown',e=>{ wake(); if(e.key>='1'&&e.key<='6'){ if(mode==='c') curC=+e.key-1; else curM=+e.key-1; ui(); } if((e.ctrlKey||e.metaKey)&&e.key==='z'){ e.preventDefault(); $('undo').click(); } });

/* Картина хранится в этом браузере */
function keep(){ if(busy) return; try{ let s='',c=0; while(c<M.length){ let n=1; while(c+n<M.length&&M[c+n]===M[c]) n++; s+=M[c]+':'+n.toString(36)+','; c+=n; } localStorage.setItem(KEY,JSON.stringify({w:GW,h:GH,s,maj:lead(M,G),gam,c:reg.map(g=>g.b)})); }catch{} }
function load(){ try{ const o=JSON.parse(localStorage.getItem(KEY)); if(!o||o.h!==GH) return; const m=new Uint8Array(o.w*o.h); let c=0; for(const r of o.s.split(',')) if(r){ const [v,n]=r.split(':'),k=parseInt(n,36); m.fill(Math.min(6,+v||0),c,c+k); c+=k; } carry(m,o.w,null,o.maj||[]); gam=(o.gam|0)%GAMMA.length; if(o.c.length===NR&&o.c.flat().every(Number.isFinite)) o.c.forEach((k,i)=>{ reg[i].a=reg[i].b=k; }); light=GAMMA[gam].l.slice(); acc=GAMMA[gam].a.map(k=>k.slice()); }catch{} }

/* Обои: та же картина в пропорциях iPhone, без кнопок */
let dls=null,file=null; if(window.claude&&claude.use) claude.use('downloads').then(d=>{ dls=d; if(file&&d) $('dl').hidden=false; }).catch(()=>{});
async function paper(w=1290,h=2796){ const o={A,q,CW,CH,m:M.slice(),w:GW,f:fish,p:plants}; keep(); busy=true; try{ A=w/h; q=1; size(w,h); build(); fish=[]; for(const p of plants) p.g=M[p.c]===3?1:0; for(let i=0;i<12;i++){ tick=0; live(1/30); } for(const f of fish) f.g=1; for(let i=0;i<90;i++) simulate(); finger.glow=0; meteors=[]; render(); return await new Promise(r=>cv.toBlob(r,'image/jpeg',.95)); }
  finally { A=o.A; q=o.q; size(o.CW,o.CH); build(); M.set(o.m); dirty=true; for(const p of plants) p.g=M[p.c]===3?1:0; for(let i=0;i<90;i++) simulate(); busy=false; render(); } }
$('save').onclick=async()=>{ $('out').classList.add('on'); $('outT').textContent='Готовлю обои…'; $('outI').removeAttribute('src'); $('dl').hidden=true; await new Promise(r=>setTimeout(r,60)); try{ file=await paper(); if(!file) throw 0; if($('outI').dataset.u) URL.revokeObjectURL($('outI').dataset.u); $('outI').src=$('outI').dataset.u=URL.createObjectURL(file); $('dl').hidden=!dls; $('outT').textContent=dls?'Обои готовы':'Удерживай картинку, чтобы сохранить в Фото'; }catch(e){ $('outT').textContent='Не получилось собрать картинку. Попробуй ещё раз'; } };
$('dl').onclick=async()=>{ try{ await dls.save({filename:'tihaya-noch.jpg',data:file}); $('outT').textContent='Готово'; }catch(e){ if(e&&e.code!=='declined'){ $('dl').hidden=true; $('outT').textContent='Удерживай картинку, чтобы сохранить в Фото'; } } };
$('back').onclick=()=>{ $('out').classList.remove('on'); wake(); };

/* Наклон телефона двигает лунный отблеск на воде */
const DM=window.DeviceMotionEvent; let base=null,perms=null; function orient(e){ if(e.beta===null||e.gamma===null) return; if(!base) base=[e.gamma,e.beta]; if(!sensor){ sensor=true; $('tilt').hidden=true; } base[0]+=(e.gamma-base[0])*.003; base[1]+=(e.beta-base[1])*.003; const c=v=>Math.max(-1,Math.min(1,v/35)); tiltTo[0]=c(e.gamma-base[0]); tiltTo[1]=c(e.beta-base[1]); }
const no=()=>{ $('tilt').hidden=true; hint('Наклон здесь недоступен'); }; $('tilt').onclick=async()=>{ keep(); try{ if(perms) await perms.request(['motion']); const O=window.DeviceOrientationEvent; if(O&&O.requestPermission) await O.requestPermission(); else if(DM&&DM.requestPermission) await DM.requestPermission(); addEventListener('deviceorientation',orient); setTimeout(()=>{ if(!sensor) no(); },1500); }catch{ no(); } };
if(matchMedia('(pointer:coarse)').matches&&window.DeviceOrientationEvent){ if(window.claude&&claude.use) claude.use('permissions').then(async p=>{ perms=p; $('tilt').hidden=(p&&p.state?await p.state('motion'):'unavailable')==='unavailable'; }).catch(()=>{}); else $('tilt').hidden=false; }

let lost=false; cv.addEventListener('webglcontextlost',e=>{ e.preventDefault(); lost=true; }); cv.addEventListener('webglcontextrestored',()=>{ keep(); location.reload(); }); let rt; addEventListener('resize',()=>{ clearTimeout(rt); rt=setTimeout(resize,150); });
resize(); load(); $('undo').disabled=true; ui(); wake(); hint('Выбери цвет и коснись участка',5000); requestAnimationFrame(t=>{ last=t; frame(t); });
window.LC={ff(s){ for(let i=0;i<s*30;i++){ T+=1/30; runDrops(1/30); live(1/30); simulate(); } },finger,flood,blob,paper,samples,get M(){return M},get G(){return G},get A(){return A},get GW(){return GW},get fish(){return fish},get T(){return T}};
}
