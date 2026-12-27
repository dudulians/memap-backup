'use strict';
{
const $=i=>document.getElementById(i), cv=$('c');
const gl=cv.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
if(!gl){ $('fail').style.display='grid'; throw new Error('WebGL2 недоступен'); }

/* Участки снизу вверх: 0 небо, 1 ореол, 2 луна, 3 облака, 4 дальние горы, 5 море, 6 лунная дорожка, 7 мыс, 8 холм, 9 луг */
const NR=10, GH=400, KEY='quiet-night-2';
const hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255), css=c=>`rgb(${c.map(v=>Math.round(v*255))})`;
/* Гаммы: r цвета участков, s шесть цветов для кисти, l свет луны, a цветы в траве */
const GAMMA=[
 {n:'Мечта',r:['#c3a0f2','#f6b4de','#fff2c9','#ffe4f2','#f893c6','#5fcfe8','#fff0b3','#9c84f5','#7fe3c4','#3fc2b4'],s:['#ff86bf','#b093ff','#66d3f2','#84ebc6','#ffd45f','#ff9a80'],l:'#fffaf2',a:['#ff86b4','#ffdcee','#ffd05c','#bda0ff'],w:['#35c3e6','#c2fbf0','#fff1d2','#ffd6bd']},
 {n:'Мальдивы',r:['#7edcf2','#b6f1ee','#fff3c4','#ffd3dd','#ffa3b6','#12b3cf','#fff2b8','#4cc4d6','#ffe1a0','#5fdcb4'],s:['#12b6d6','#84f0df','#ffecc2','#ff9d93','#ffcf5c','#8f9bff'],l:'#fffdf5',a:['#ff8f86','#fff0dc','#ffcb52','#a9b4ff'],w:['#08a9d2','#a4f7e8','#fff2d4','#f8dba6']},
 {n:'Закат',r:['#ff9fb4','#ffc09c','#fff0b0','#ffdfe4','#c48bf6','#5c8ff5','#ffe28c','#8a72f7','#ff86ab','#7a55e0'],s:['#ff8a7a','#ffb65c','#ff7fb4','#b57ff5','#6f9dff','#ffe07a'],l:'#fff7e4',a:['#ff8a6b','#ffe3d6','#ffd152','#d3a0ff'],w:['#4f9cf5','#ffc9d6','#ffeccb','#ffc49e']},
 {n:'Полночь и золото',r:['#1b2068','#2f379c','#ffe19a','#9a82ff','#6a5cf0','#1c63d6','#ffd36a','#4535c4','#2a3aa8','#1a2a80'],s:['#2a35a6','#ffcf66','#8d74ff','#2f86f0','#ff8fc6','#35c9c4'],l:'#fff1c4',a:['#ffb45e','#ffe2ee','#ffcb4d','#b39bff'],w:['#1a3fae','#4fb4f0','#ffe3a6','#d99f74']}
].map(g=>({...g,w:g.w.map(hex),r:g.r.map(hex),s:g.s.map(hex),l:hex(g.l),a:g.a.map(hex)}));
const MATS=[['Мальдивское море','бирюза и солнечная сетка на дне',8],['Песок','искрится, палец оставляет след',9],['Жемчужный перламутр','течёт и мягко отливает',1],['Блёстки','густо искрятся волнами',5],['Жидкое золото','тягучее, под пальцем идёт рябь',7],['Вода','бежит золотыми волнами',2],['Травы','качаются, над ними светлячки',3],['Мех','блестит и приминается',4],['Звёзды','мерцают, иногда одна падает',6]]; // третье число: номер материала в шейдере
// обитатели: вид, размер, скорость
const SEA=[['Манта',5,.115,.024],['Пятнистый скат',6,.088,.028],['Золотая рыбка',1,.052,.026],['Рыба-клоун',2,.036,.034],['Синий хирург',3,.042,.036],['Стайка',4,.021,.045]];
// рисунки: 0 ночной пейзаж, 1 круг; map связывает участки круга с цветами гаммы
const mix3=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
const MAP=[[0,1,2,3,4,5,6,7,8,9],[0,1,3,2,4,7,5,8,6,3]]; let pic=2; const gams=[0,0,1], NAMES=['Ночь','Круг','Лагуна'];

/* ---------- Рисунок: большие плавные формы, координаты в долях высоты ---------- */
const hash=n=>{ const s=Math.sin(n*127.1+11.7)*43758.5453; return s-Math.floor(s); };
const ss=(a,b,x)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };
const moon=A=>pic===2?[A*.6,.29]:pic?[A*.5,.40]:[A*.6,.335];
function shape(c,r,A){
  const [mx,my]=moon(A), N=Math.ceil((A+.2)/.004), X=i=>-.1+i*.004;
  const land=(f,low)=>{ c.beginPath(); for(let i=0;i<=N;i++) c.lineTo(X(i),f(X(i))); if(low) for(let i=N;i>=0;i--) c.lineTo(X(i),low(X(i))); else { c.lineTo(A+.1,1.1); c.lineTo(-.1,1.1); } c.closePath(); c.fill(); };
  const disc=q=>{ c.beginPath(); c.arc(mx,my,q,0,7); c.fill(); };
  const lens=(x0,x1,y,up,dn,sk=.5)=>{ const m=x0+(x1-x0)*sk, k=(x1-x0)*.27; c.beginPath(); c.moveTo(x0,y); c.bezierCurveTo(x0+k*.7,y,m-k*.7,y-up,m,y-up); c.bezierCurveTo(m+k*.7,y-up,x1-k*.7,y,x1,y); c.bezierCurveTo(x1-k,y+dn*.2,m+k,y+dn,m,y+dn); c.bezierCurveTo(m-k,y+dn,x0+k,y+dn*.2,x0,y); c.closePath(); c.fill(); };
  if(r===0){ c.fillRect(-.1,-.1,A+.2,1.3); return; }
  if(pic===2){ const bl=(x,y,q,s,e=.8)=>{ c.beginPath(); for(let i=0;i<140;i++){ const a=i/140*6.2832,k=q*(1+.10*Math.sin(2*a+s)+.065*Math.sin(3*a+2*s)+.03*Math.sin(5*a+3*s)); c.lineTo(x+Math.cos(a)*k,y+Math.sin(a)*k*e); } c.closePath(); c.fill(); };
    if(r===1) bl(mx,my,.205,1.0,.86); if(r===2) bl(mx+.004,my-.004,.145,1.5,.84); if(r===3) bl(mx+.012,my-.008,.074,2.1,.80); if(r===4) bl(A*.19,.505,.088,4.0,.78); if(r===5) bl(A*.19+.004,.503,.036,4.6,.78);
    if(A>.8&&r===1) bl(A*.2,.2,.12,3,.8); if(A>.8&&r===3) bl(A*.2,.2,.05,5,.8);
    if(r>5) land(x=>{ const f=.800-.165*ss(0,1,x/A)+.012*Math.sin(x*9+1); return f+[-.118+.016*Math.sin(x*11),-.055+.010*Math.sin(x*13+2),0,.034+.004*Math.sin(x*15)][r-6]; }); return; }
  if(pic){ const R=Math.min(A*.405,.235), o=(x,y,q)=>{ c.beginPath(); c.arc(mx+x*R,my+y*R,q*R,0,7); c.fill(); };
    if(r===1) o(0,0,1.13); if(r===2) o(0,0,1); if(r===3) o(.30,-.42,.27);
    if(r>3&&r<7){ c.save(); c.beginPath(); c.arc(mx,my,R,0,7); c.clip(); const k=r-4; land(x=>{ const u=(x-mx)/R; return my+R*([.02,.36,.66][k]+[.17,.12,.09][k]*Math.sin(u*[2.3,2.9,3.4][k]+[.6,3.3,.9][k])); }); c.restore(); }
    if(r===7) o(-.66,1.60,.17); if(r===8) o(.02,1.66,.27); if(r===9) o(.72,1.56,.14); return; }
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
const P={scene:prog('quadV','scene'),spr:prog('sprV','sprF'),sim:prog('quadV','simF'),wave:prog('quadV','waveF'),comp:prog('quadV','compF'),blur:prog('quadV','blurF')};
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
let A=1,CW=0,CH=0,GW=1,G,M,K=[],cellT,tgtT,distT,W0,W1,V0,V1,scene,b0,b1,sparks=[],atlas,q=1,T=0,dirty=true,yr=new Float32Array(20);
let plants=[],fish=[],meteors=[],drops=[],undo=[],pool=null;
let gam=0,mode='c',curC=0,curM=0,curF=0; let C,colT; // C: цвет клетки, 0 исходный, 1-6 из гаммы
const LAG=[[0,1,0],[0,1,.38],[0,1,.80],[2,2,0],[0,1,.62],[2,2,0],[0,1,.42],[0,1,.85],[3,3,0],[2,2,0]], baseC=r=>{ const g=GAMMA[gam]; if(pic<2) return g.r[MAP[pic][r]]; const [a,b,k]=LAG[r]; return mix3(g.w[a],g.w[b],k); }, cellC=c=>C[c]?GAMMA[gam].s[C[c]-1]:baseC(G[c]); let cDirty=true,snapN=1; let light=GAMMA[0].l.slice(), acc=GAMMA[0].a.map(c=>c.slice());
const tilt=[0,0],tiltTo=[0,0]; let sensor=false; const finger={x:-9,y:-9,vx:0,vy:0,down:false,glow:0};
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;

let builtA=1;
function build(fresh){
  const mk=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
  for(const t of [...K,distT,cellT,tgtT,colT]) if(t) gl.deleteTexture(t);
  K=[0,1,2].map(k=>{ const e=mk(CW,CH),c=e.getContext('2d'); c.fillStyle='#000'; c.fillRect(0,0,CW,CH); c.globalCompositeOperation='lighter'; c.setTransform(CH,0,0,CH,0,0); ['#f00','#0f0','#00f'].forEach((f,i)=>{ c.fillStyle=f; shape(c,k*3+i+1,A); }); const t=tex(0,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,e); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); e.width=0; return t; });
  let h=700; if(A*h*h>7e5) h=Math.round(Math.sqrt(7e5/A)); const w=Math.round(A*h),n=w*h,c=mk(w,h).getContext('2d',{willReadFrequently:true}); c.fillStyle='#fff';
  const best=new Float32Array(n),id=new Uint8Array(n),dist=new Float32Array(n),d=new Float64Array(n),mx=Math.max(w,h),f=new Float64Array(mx),v=new Int32Array(mx),z=new Float64Array(mx+1);
  for(let r=0;r<NR;r++){ c.setTransform(1,0,0,1,0,0); c.globalCompositeOperation='source-over'; c.clearRect(0,0,w,h); c.setTransform(h,0,0,h,0,0); shape(c,r,A); c.globalCompositeOperation='destination-out'; for(let o=r+1;o<NR;o++) shape(c,o,A);
    const px=c.getImageData(0,0,w,h).data; let y0=h,y1=0; for(let k=0;k<n;k++){ const a=px[k*4+3]/255; d[k]=a<=0?0:a>=1?1e12:Math.max(0,a-.5)**2; if(a>.5){ const y=k/w|0; if(y<y0)y0=y; if(y>y1)y1=y; } } yr[r*2]=y0/h; yr[r*2+1]=y1/h+.001;
    for(let x=0;x<w;x++) edt1(f,d,v,z,h,x,w); for(let y=0;y<h;y++) edt1(f,d,v,z,w,y*w,1); for(let k=0;k<n;k++){ const a=px[k*4+3]/255; if(a>best[k]){ best[k]=a; id[k]=r; dist[k]=Math.sqrt(Math.min(d[k],1e7))/h; } } }
  distT=tex(w,h,gl.R16F,gl.RED,gl.FLOAT,dist);
  const oM=M,oC=C,oW=GW,oG=G; GW=Math.round(A*GH); G=new Uint8Array(GW*GH); M=new Uint8Array(GW*GH); C=new Uint8Array(GW*GH); for(let y=0;y<GH;y++)for(let x=0;x<GW;x++) G[y*GW+x]=id[Math.min(h-1,Math.floor((y+.5)/GH*h))*w+Math.min(w-1,Math.floor((x+.5)/GW*w))];
  if(oM&&!fresh){ carry(M,oM,oW,oG,lead(oM,oG)); carry(C,oC,oW,oG,lead(oC,oG)); } drops=[]; cellT=tex(GW,GH,gl.R8,gl.RED,gl.UNSIGNED_BYTE,G,gl.NEAREST); tgtT=tex(GW,GH,gl.R8,gl.RED,gl.UNSIGNED_BYTE,M,gl.NEAREST); colT=tex(GW,GH,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.NEAREST); dirty=cDirty=true; snapN=2;
  for(const o of [W0,W1,V0,V1]) drop(o); W0=fbo(GW,GH,3,true); W1=fbo(GW,GH,3,true); const vw=Math.max(8,Math.round(A*200)); V0=fbo(vw,200,1,true); V1=fbo(vw,200,1,true);
  plants=[]; fish=fresh?[]:fish.filter(f=>f.own).map(f=>({...f,x:f.x*A/builtA})); builtA=A; let i=0; for(let y=.02,j=0;y<1.04;y+=.0125,j++) for(let x=(j%2)*.008;x<A+.01;x+=.0165){ i++; const X=x+(hash(i)-.5)*.014,Y=y+(hash(i+.3)-.5)*.010,c=at(X,Math.min(Y-.008,.999)); if(c<0) continue; plants.push({x:X,y:Y,c,r:G[c],s:hash(i+.7),size:(.026+.026*hash(i+5))*(.6+.75*Y),a:(hash(i+9)-.5)*.22,g:0,dl:hash(i+2)*1.4,w:0}); }
}
// при смене пропорций экрана участки сохраняют свой материал
function lead(m,g){ const n=new Int32Array(NR*10),all=new Int32Array(NR); for(let c=0;c<m.length;c++){ all[g[c]]++; n[g[c]*10+m[c]]++; } return [...all].map((t,i)=>{ let b=0; for(let k=1;k<10;k++) if(n[i*10+k]>t*.4) b=k; return b; }); }
function carry(to,m,w,g,maj){ const same=Math.abs(w-GW)<3; for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){ const o=y*w+Math.min(w-1,Math.floor((x+.5)/GW*w)),c=y*GW+x; to[c]=g?(g[o]===G[c]&&(m[o]||!maj[G[c]])?m[o]:maj[G[c]]||0):same?m[o]:maj[G[c]]||0; } dirty=cDirty=true; }
const at=(x,y)=>{ const i=Math.floor(x/A*GW),j=Math.floor(y*GH); return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i; };

/* ---------- Кисть: мягкая капля дорастает после касания, только внутри своего участка ---------- */
function blob(x,y,r,val,rg,col=false,dur=.7){ drops.push({x:x/A*GW,y:y*GH,r:r*GH,p:0,val,rg,col,t:0,dur,s:Math.random()*9}); }
function runDrops(dt){ drops=drops.filter(d=>{ d.t+=dt; const F=d.col?C:M,k=Math.min(1,d.t/d.dur),r=d.r*(.6+.4*(1-(1-k)**2)),r0=d.p,R=Math.ceil(r*1.15),x0=Math.max(0,Math.floor(d.x-R)),x1=Math.min(GW-1,Math.ceil(d.x+R)),y0=Math.max(0,Math.floor(d.y-R)),y1=Math.min(GH-1,Math.ceil(d.y+R));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){ const c=y*GW+x; if(G[c]!==d.rg||F[c]===d.val) continue; const dx=x-d.x,dy=y-d.y,l=Math.hypot(dx,dy)/(1+.09*Math.sin(Math.atan2(dy,dx)*3+d.s)); if(l<=r&&l>=r0-1){ F[c]=d.val; if(d.col) cDirty=true; else dirty=true; } } d.p=r; return k<1; }); }
const snap=()=>{ undo.push({gam,m:M.slice(),c:C.slice(),w:GW,f:fish.filter(f=>f.own&&!f.die)}); if(undo.length>20) undo.shift(); $('undo').disabled=false; };

/* ---------- Жизнь: редкая, медленная ---------- */
let grass=[]; const twk=(x,y,n=2)=>{ for(let i=0;i<n&&sparks.length<260;i++){ const a=Math.random()*6.28,v=.01+.05*Math.random(); sparks.push({x:x+Math.cos(a)*.022*Math.random(),y:y+Math.sin(a)*.022*Math.random(),vx:Math.cos(a)*v+finger.vx*.05,vy:Math.sin(a)*v+finger.vy*.05-.01,life:.8+1.5*Math.random(),t:0,r:15,s:Math.random(),z:.010+.020*Math.random()**2,wn:Math.random()*9}); } }; // искры летят из-под пальца
let tick=0,nextStar=5;
function census(){ let dust=0,dp=null,gn=0; grass=[]; for(let c=0;c<M.length;c++){ if(M[c]===3){ gn++; if(grass.length<80) grass.push(c); else if(Math.random()*gn<80) grass[Math.random()*80|0]=c; } else if(M[c]===6&&Math.random()*++dust<1) dp=c; } return dp; }
const okF=(f,x,y)=>{ const c=at(x,y); return c>=0&&(f.m>>G[c]&1)===1; };
// где можно плавать: вся вода рисунка целиком, а на суше и в небе только свой участок
const WATER=[(1<<5)|(1<<6),0,1|2|4|16|64|128]; const area=r=>WATER[pic]>>r&1?WATER[pic]:1<<r;
function addFish(x,y,i,quiet){ const c=at(x,y); if(c<0) return; const [,k,z,v]=SEA[i],n=k===4?6:1,h=Math.random()*6.28; for(let j=0;j<n;j++){ const own=fish.filter(f=>f.own); if(own.length>=48) own[0].die=own[0].gone=true; fish.push({own:true,k,i,x:x+(n>1?(Math.random()-.5)*.05:0),y:y+(n>1?(Math.random()-.5)*.05:0),h:h+(Math.random()-.5)*.4,r:G[c],m:area(G[c]),s:Math.random()*.99,size:z*(.88+.28*Math.random()),v,g:quiet?1:0,sp:v,wn:Math.random()*9}); } }
function swim(dt){ for(const f of fish){ f.g+=((f.die?0:1)-f.g)*Math.min(1,dt*.8); let ax=0,ay=0; for(const o of fish) if(o!==f&&o.k===f.k&&(f.own?o.own:o.r===f.r)){ const dx=o.x-f.x,dy=o.y-f.y,d=Math.hypot(dx,dy)+1e-5; if(d<.06){ ax-=dx/d*(1-d/.06)*1.5; ay-=dy/d*(1-d/.06)*1.5; } else if(d<.2&&f.k<5){ ax+=dx*.8+Math.cos(o.h)*.08; ay+=dy*.8+Math.sin(o.h)*.08; } }
    let want=Math.atan2((Math.sin(f.h)+ay)*.9+Math.sin(T*.4+f.wn)*.3,Math.cos(f.h)+ax),sp=f.own?f.v*(.8+.4*f.s):.030+.018*f.s,k=f.k>4?.7:1.5; const far=f.k>4?.075:.04; const see=(a,l)=>okF(f,f.x+Math.cos(a)*l,f.y+Math.sin(a)*l);
    if(finger.down&&mode!=='f'){ const dx=f.x-finger.x,dy=f.y-finger.y; if(Math.hypot(dx,dy)<.08){ want=Math.atan2(dy,dx); sp=.14; k=5; } }
    if(!okF(f,f.x,f.y)){ let b=9; for(let i=0;i<40;i++){ const a=i*.63,R=.02+.008*i,X=f.x+Math.cos(a)*R,Y=f.y+Math.sin(a)*R; if(R<b&&okF(f,X,Y)){ b=R; want=a; } } k=4; }
    else { f.lost=0; if(!see(f.h,far)){ let b=null; for(let i=1;i<=6&&b===null;i++) for(const s of f.s>.5?[1,-1]:[-1,1]) if(see(f.h+s*i*.5,far)){ b=f.h+s*i*.5; break; } want=b===null?f.h+2.6:b; k=f.k>4?1.7:3.2; if(!see(f.h,.018)) sp*=.3; } }
    f.h+=Math.atan2(Math.sin(want-f.h),Math.cos(want-f.h))*Math.min(1,k*dt); f.sp+=(sp-f.sp)*Math.min(1,dt*1.5); f.x+=Math.cos(f.h)*f.sp*dt; f.y+=Math.sin(f.h)*f.sp*dt; } fish=fish.filter(f=>!f.die||f.g>.03); }
function live(dt){ if(tick%40===0) Sound.rays(fish.filter(f=>f.k>4).length); if(tick++%20===0){ const dp=census(); if(dp!==null&&T>nextStar&&!calm){ nextStar=T+5+Math.random()*6; meteors.push({x:(dp%GW)/GW*A,y:Math.floor(dp/GW)/GH,a:2.6,r:G[dp],age:0}); } } swim(dt);
  for(const f of plants){ if(M[f.c]===3){ f.w+=dt; if(f.w>f.dl) f.g+=(1-f.g)*Math.min(1,dt*1.1); } else { f.w=0; if(f.g>0) f.g=Math.max(0,f.g-dt*.8); } } meteors=meteors.filter(m=>(m.age+=dt)<1.6);
  if(tick%5===0&&grass.length&&sparks.length<90){ const c=grass[Math.random()*grass.length|0]; if(M[c]===3) sparks.push({x:(c%GW+.5)/GW*A,y:Math.floor(c/GW)/GH,vx:(Math.random()-.5)*.012,vy:-.006-.010*Math.random(),life:4+3*Math.random(),t:0,r:G[c],s:Math.random()*.49,z:.011+.007*Math.random(),wn:Math.random()*9}); }
  sparks=sparks.filter(p=>{ p.t+=dt; if(p.r===15){ p.vx*=1-dt*1.6; p.vy*=1-dt*1.6; } p.x+=(p.vx+Math.sin(T*1.3+p.wn)*.008)*dt; p.y+=(p.vy+Math.cos(T*.9+p.wn)*.005)*dt; return p.t<p.life; });
  const L=GAMMA[gam]; for(let i=0;i<3;i++){ light[i]+=(L.l[i]-light[i])*Math.min(1,dt*1.5); acc.forEach((c,k)=>c[i]+=(L.a[k][i]-c[i])*Math.min(1,dt*1.5)); } }
let buf=new Float32Array(8*8192),cnt=0;
function put(x,y,size,a,t,g,s,r){ s=Math.min(s,Math.floor(s)+.995); if((cnt+1)*8>buf.length){ const b=new Float32Array(buf.length*2); b.set(buf); buf=b; } buf.set([x,y,size,a,t,g,s,r],cnt++*8); }
function sprites(){ if(!cnt) return; gl.bindVertexArray(vs); gl.bindBuffer(gl.ARRAY_BUFFER,ib); gl.bufferData(gl.ARRAY_BUFFER,buf.subarray(0,cnt*8),gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,cnt); gl.disable(gl.BLEND); gl.bindVertexArray(va); }

/* ---------- Кадр ---------- */
function use(p,binds){ gl.useProgram(p.p); let i=0; for(const [n,t] of Object.entries({uNoise:noise,uK1:K[0],uK2:K[1],uK3:K[2],uDist:distT,uCell:cellT,uWA:W0.t[0],uWB:W0.t[1],uWC:W0.t[2],uWave:V0.t[0],...binds})) if(p.u[n]!==undefined){ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(p.u[n],i++); }
  const u=p.u; gl.uniform1f(u.uA||null,A); gl.uniform1f(u.uT||null,T); gl.uniform1f(u.uB||null,Math.sin(T*.628)); gl.uniform2f(u.uTilt||null,...tilt); gl.uniform2f(u.uMoon||null,...moon(A)); gl.uniform3fv(u.uLight||null,light);
  if(u.uAcc) gl.uniform3fv(u.uAcc,acc.flat()); gl.uniform1i(u.uPic||null,pic); if(u.uY) gl.uniform2fv(u.uY,yr); if(u.uSwC){ const g=GAMMA[gam].r; gl.uniform3fv(u.uSwC,[g[7],g[5],g[8],g[8],g[5],g[0],g[2],GAMMA[gam].w[0],GAMMA[gam].w[2],...Array(6).fill(GAMMA[gam].w[0])].flat()); } return u; }
const into=o=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,o?o.f:null); gl.viewport(0,0,o?o.w:cv.width,o?o.h:cv.height); }, quad=()=>gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
function size(w,h){ CW=cv.width=w; CH=cv.height=h; drop(scene); const s=Math.min(1,q); scene=fbo(Math.max(8,Math.round(w*s)),Math.max(8,Math.round(h*s)),1); drop(b0); drop(b1); b0=fbo(Math.ceil(scene.w/3),Math.ceil(scene.h/3),1); b1=fbo(b0.w,b0.h,1); }
function resize(){ const w=innerWidth,h=innerHeight; if(!w||!h||busy) return; const d=Math.min(devicePixelRatio||1,3)*Math.min(1,2.2/(devicePixelRatio||1)); size(Math.round(w*d),Math.round(h*d)); const na=Math.min(3,Math.max(.4,w/h)); if(!G||Math.abs(na-A)>.004||shapedH!==CH){ A=na; shapedH=CH; build(); } }
let shapedH=0,busy=false;
function simulate(){ gl.bindVertexArray(va); gl.disable(gl.BLEND); if(dirty){ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,tgtT); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GW,GH,gl.RED,gl.UNSIGNED_BYTE,M); dirty=false; }
  if(cDirty){ const b=new Uint8Array(GW*GH*4),pb=[...Array(NR)].map((_,i)=>baseC(i).map(v=>v*255)),ps=GAMMA[gam].s.map(k=>k.map(v=>v*255)); for(let c=0;c<C.length;c++){ const k=C[c]?ps[C[c]-1]:pb[G[c]]; b[c*4]=k[0]+.5; b[c*4+1]=k[1]+.5; b[c*4+2]=k[2]+.5; b[c*4+3]=255; } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,colT); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GW,GH,gl.RGBA,gl.UNSIGNED_BYTE,b); cDirty=false; }
  const su=use(P.sim,{uTarget:tgtT,uCell:cellT,uCT:colT}); gl.uniform1f(su.uSnap,snapN>0?1:0); if(snapN) snapN--; into(W1); quad(); [W0,W1]=[W1,W0]; const u=use(P.wave); gl.uniform4f(u.uBr,finger.down?finger.x:-9,finger.y,finger.vx,finger.vy); into(V1); quad(); [V0,V1]=[V1,V0]; }
function render(){ gl.bindVertexArray(va); let u=use(P.scene); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); gl.uniform3f(u.uFinger,finger.x,finger.y,finger.glow); into(scene); quad();
  cnt=0; for(const f of [...fish].sort((a,b)=>(b.k>4)-(a.k>4))) put(f.x,f.y,f.size,f.h,f.k>4?5:2,f.g,f.k+f.s,f.own?100+f.m:f.r); for(const m of meteors) put(m.x+Math.cos(m.a)*.17*m.age,m.y+Math.sin(m.a)*.17*m.age,.13,m.a,3,Math.sin(Math.PI*m.age/1.6),0,m.r); for(const f of plants) if(f.g>.02) put(f.x,f.y,f.size,f.a,0,f.g,f.s,f.r); for(const p of sparks) put(p.x,p.y,p.z,0,4,Math.sin(Math.PI*p.t/p.life)*(.55+.45*Math.sin(T*5+p.wn*3)),p.s,p.r);
  u=use(P.spr); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); sprites();
  const bl=(from,to,x,y,al)=>{ const u=use(P.blur,{uSrc:from.t[0]}); gl.uniform2f(u.uRes,to.w,to.h); gl.uniform2f(u.uDir,x/to.w,y/to.h); gl.uniform1f(u.uAl,al); into(to); quad(); }; bl(scene,b0,.7,0,1); bl(b0,b1,0,1,0); bl(b1,b0,1.6,0,0); bl(b0,b1,0,1.6,0);
  u=use(P.comp,{uSrc:scene.t[0],uGlow:b1.t[0]}); gl.uniform2f(u.uRes,cv.width,cv.height); into(null); quad(); }
// живые образцы: рисуем в атлас и переносим в шесть маленьких холстов
const SW=96, NC=15; atlas=fbo(SW*NC,SW,1); const pix=new Uint8Array(SW*NC*SW*4), pbo=gl.createBuffer(); let swC=[],pend=false; gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER,pix.length,gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
function samples(){ if(pend){ gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pix); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null); const im=new ImageData(new Uint8ClampedArray(pix),SW*NC,SW); for(let i=3;i<im.data.length;i+=4) im.data[i]=255; swC.forEach((c,i)=>c.putImageData(im,-(i<MATS.length?MATS[i][2]-1:9+i-MATS.length)*SW,0)); }
  gl.bindVertexArray(va); let u=use(P.scene); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); into(atlas); quad(); cnt=0; const X=k=>moon(A)[0]+k*.3;
  for(let i=0;i<34;i++) put(X(2)+(hash(i)-.5)*.1,.31+.0014*i,.034+.012*hash(i+3),(hash(i+4)-.5)*.2,0,1,i%4===3?.63+.36*hash(i+8):hash(i+6)*.6,2);
  const D=(i,x,y,z,a,k,s)=>put(X(9+i)+x,.3+y,z,a,k>4?5:2,1,k+s,9+i); D(0,.006,0,.046,-1.1,5,.2); D(1,.006,.002,.045,-.6,6,.3); D(2,.010,0,.056,-.5,1,.3); D(3,.002,0,.060,-.4,2,.4); D(4,.004,0,.056,-.5,3,.2); [[-.018,-.016],[.016,-.02],[0,.002],[-.02,.02],[.022,.016]].forEach((q,j)=>D(5,q[0],q[1],.026,-.4,4,j*.19));
  u=use(P.spr); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); sprites(); gl.bindFramebuffer(gl.FRAMEBUFFER,atlas.f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo); gl.readPixels(0,0,SW*NC,SW,gl.RGBA,gl.UNSIGNED_BYTE,0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null); pend=true; }
let last=0,slow=0,frames=0,prevA=0,prevQ=1,locked=false,swT=0;
function frame(now){ requestAnimationFrame(frame); if(lost||busy) return; const real=(now-last)/1000; last=now; const dt=Math.min(.033,Math.max(.001,real)); T+=dt*(calm?.4:1);
  if(real<.3&&!window.FIXED){ slow+=real; if(++frames===45){ const a=slow/45; if(!locked&&a>.024){ if(prevA&&a>prevA*.93){ q=prevQ; locked=true; size(CW,CH); } else if(q>.45){ prevA=a; prevQ=q; q*=.8; size(CW,CH); } } slow=frames=0; } } // слабый GPU: меньше точек; не помогло (30 к/с в энергосбережении) — возвращаем
  for(let i=0;i<2;i++) tilt[i]+=(tiltTo[i]+(sensor?0:.12*Math.sin(T*.2+i*2))-tilt[i])*.05; finger.glow+=((finger.down?1:0)-finger.glow)*.07; finger.vx*=.86; finger.vy*=.86; if(!sensor&&!finger.down){ tiltTo[0]*=.99; tiltTo[1]*=.99; }
  runDrops(dt); live(dt); simulate(); if(!window.HOLD){ render(); if(mode!=='c'&&T>swT){ swT=T+.12; samples(); } } }

/* ---------- Управление ---------- */
const BR=.040; let stroke=null,idle=0; const pos=e=>[e.clientX/innerWidth*A,e.clientY/innerHeight], wake=()=>{ document.body.classList.remove('quiet'); clearTimeout(idle); idle=setTimeout(()=>{ if(!$('out').classList.contains('on')&&!window.FIXED) document.body.classList.add('quiet'); },12000); };
const dab=(x,y,rg)=>mode==='c'?blob(x,y,BR*(.95+.1*Math.random()),curC+1,rg,true):blob(x,y,BR*(.9+.2*Math.random()),MATS[curM][2],rg);
let ht; const hint=(t,ms=3600)=>{ $('hint').firstChild.textContent=t; $('hint').className='on'; clearTimeout(ht); ht=setTimeout(()=>$('hint').className='',ms); };
cv.addEventListener('pointerdown',e=>{ if(stroke) return; e.preventDefault(); const asleep=document.body.classList.contains('quiet'); wake(); if(asleep) return; try{ cv.setPointerCapture(e.pointerId); }catch{} const [x,y]=pos(e),c=at(x,y); if(c<0) return; const rg=G[c]; Object.assign(finger,{x,y,vx:0,vy:0,down:true}); $('hint').className='';
  Sound.start(pic); Sound.touch(mode==='f'?'f'+SEA[curF][1]:mode==='c'?'c':MATS[curM][2],x/A,y,1);
  snap(); if(mode==='f'){ addFish(x,y,curF); twk(x,y,16); stroke={id:e.pointerId,f:1}; return; }
  stroke={id:e.pointerId,x,y,rg}; dab(x,y,rg); twk(x,y,14); });
cv.addEventListener('pointermove',e=>{ if(!stroke||e.pointerId!==stroke.id) return; const [x,y]=pos(e); finger.vx=finger.vx*.7+(x-finger.x)*18; finger.vy=finger.vy*.7+(y-finger.y)*18; const l=Math.hypot(finger.vx,finger.vy); if(l>1){ finger.vx/=l; finger.vy/=l; } finger.x=x; finger.y=y; if(!sensor){ tiltTo[0]=x/A-.5; tiltTo[1]=y-.5; }
  twk(x,y,2); if(stroke.f) return; Sound.move(mode==='c'?'c':MATS[curM][2],x/A,y,Math.hypot(finger.vx,finger.vy));
  const L=Math.hypot(x-stroke.x,y-stroke.y),n=Math.floor(L/(BR*.45)); for(let i=1;i<=n;i++){ const k=i*BR*.45/L; dab(stroke.x+(x-stroke.x)*k,stroke.y+(y-stroke.y)*k,stroke.rg); } if(n){ stroke.x=x; stroke.y=y; } });
const up=e=>{ if(stroke&&e.pointerId===stroke.id){ stroke=null; finger.down=false; Sound.up(); setTimeout(keep,2200); } }; for(const n of ['pointerup','pointercancel','lostpointercapture']) cv.addEventListener(n,up);
for(const n of ['touchstart','touchmove','gesturestart']) document.addEventListener(n,e=>{ if(e.target===cv||n==='gesturestart') e.preventDefault(); },{passive:false}); document.addEventListener('pointerdown',wake,true);
$('mats').innerHTML=MATS.map((m,i)=>`<button data-i="${i}" aria-label="${m[0]}: ${m[1]}"><canvas width="${SW}" height="${SW}"></canvas></button>`).join(''); $('fsh').innerHTML=SEA.map((m,i)=>`<button data-i="${i}" aria-label="${m[0]}"><canvas width="${SW}" height="${SW}"></canvas></button>`).join(''); swC=[...$('mats').querySelectorAll('canvas'),...$('fsh').querySelectorAll('canvas')].map(c=>c.getContext('2d')); $('cols').innerHTML=GAMMA[0].s.map((_,i)=>`<button data-i="${i}" aria-label="Цвет ${i+1}"><span></span></button>`).join('');
function ui(){ const g=GAMMA[gam]; $('mC').setAttribute('aria-pressed',mode==='c'); $('mM').setAttribute('aria-pressed',mode==='m'); $('cols').hidden=mode!=='c'; $('mats').hidden=mode!=='m'; $('mF').setAttribute('aria-pressed',mode==='f'); $('fsh').hidden=mode!=='f'; $('ttl').textContent=NAMES[pic]; [...$('fsh').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===curF)); 
  [...$('cols').children].forEach((b,i)=>{ b.setAttribute('aria-pressed',i===curC); b.firstChild.style.background=css(g.s[i]); }); [...$('mats').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===curM)); swT=0; }
$('mC').onclick=()=>{ mode='c'; ui(); }; $('mM').onclick=()=>{ mode='m'; ui(); hint('Води пальцем: материя появится под ним'); };
$('mF').onclick=()=>{ mode='f'; ui(); hint('Коснись воды, и рыба поплывёт'); }; $('fsh').onclick=e=>{ const b=e.target.closest('button'); if(b){ curF=+b.dataset.i; ui(); hint(SEA[curF][0],1600); } };
$('cols').onclick=e=>{ const b=e.target.closest('button'); if(b){ curC=+b.dataset.i; ui(); } }; $('mats').onclick=e=>{ const b=e.target.closest('button'); if(b){ curM=+b.dataset.i; ui(); hint(MATS[curM].slice(0,2).join(': '),2400); } };
$('all').onclick=()=>{ snap(); gam=(gam+1)%GAMMA.length; cDirty=true; ui(); hint(GAMMA[gam].n,2000); keep(); };
$('pic').onclick=()=>{ keep(); gams[pic]=gam; pic=[1,2,0][pic]; gam=gams[pic]; undo=[]; Sound.scene(pic); $('undo').disabled=true; sparks=[]; drops=[]; build(true); load(); ui(); keep(); hint(NAMES[pic],1600); };
$('undo').onclick=()=>{ const o=undo.pop(); if(o){ drops=[]; gam=o.gam; if(o.w===GW){ M.set(o.m); C.set(o.c); } const had=new Set(o.f); fish.forEach(f=>{ if(f.own) f.die=!had.has(f); }); o.f.forEach(f=>{ if(!fish.includes(f)) fish.push(f); f.die=false; }); dirty=cDirty=true; keep(); setTimeout(ui,50); } $('undo').disabled=!undo.length; };
$('snd').onclick=()=>{ const on=Sound.toggle(pic); $('snd').setAttribute('aria-pressed',on); hint(on?'Звук включён':'Звук выключен',1400); };
$('clear').onclick=()=>{ sparks=[]; snap(); drops=[]; M.fill(0); C.fill(0); fish.forEach(f=>f.die=true); dirty=cDirty=true; keep(); };
addEventListener('keydown',e=>{ wake(); if(e.key>='1'&&e.key<='7'){ if(mode==='c'){ if(e.key<'7') curC=+e.key-1; } else if(mode==='m') curM=+e.key-1; else if(e.key<'7') curF=+e.key-1; ui(); } if((e.ctrlKey||e.metaKey)&&e.key==='z'){ e.preventDefault(); $('undo').click(); } });

/* Картина хранится в этом браузере */
const pack=a=>{ let s='',c=0; while(c<a.length){ let n=1; while(c+n<a.length&&a[c+n]===a[c]) n++; s+=a[c]+':'+n.toString(36)+','; c+=n; } return s; };
const unpack=(s,n,top)=>{ const m=new Uint8Array(n); let c=0; for(const r of s.split(',')) if(r){ const [v,k]=r.split(':'),q=parseInt(k,36); m.fill(Math.min(top,+v||0),c,c+q); c+=q; } return m; };
function keep(){ if(busy) return; try{ const o=JSON.parse(localStorage.getItem(KEY)||'{}'); o.pic=pic; gams[pic]=gam; o.gams=gams; o['p'+pic]={w:GW,h:GH,m:pack(M),c:pack(C),lm:lead(M,G),lc:lead(C,G),f:fish.filter(f=>f.own&&!f.die).map(f=>[f.x/A,f.y,f.i])}; localStorage.setItem(KEY,JSON.stringify(o)); }catch{} }
function load(){ try{ const o=JSON.parse(localStorage.getItem(KEY)||'{}'),p=o['p'+pic]; if(p&&p.h===GH){ carry(M,unpack(p.m,p.w*p.h,9),p.w,null,p.lm||[]); carry(C,unpack(p.c,p.w*p.h,6),p.w,null,p.lc||[]); for(const [x,y,i] of p.f||[]) if(SEA[i]){ const c=at(x*A,y); if(c<0) continue; const k=SEA[i]; if(k[1]===4){ fish.push({own:true,k:4,i,x:x*A,y,h:Math.random()*6.28,r:G[c],m:area(G[c]),s:Math.random()*.99,size:k[2],v:k[3],g:1,sp:k[3],wn:Math.random()*9}); } else addFish(x*A,y,i,true); } }
  else if(!pic){ const v=JSON.parse(localStorage.getItem('quiet-night-1')||'null'); if(v&&v.h===GH){ carry(M,unpack(v.s,v.w*v.h,6).map(k=>k===5?8:k),v.w,null,(v.maj||[]).map(k=>k===5?8:k)); gam=gams[0]=0;  } } snapN=2; dirty=cDirty=true; }catch{} } // рисунок из прошлой версии тоже открывается

/* Обои: та же картина в пропорциях iPhone, без кнопок */
let dls=null,file=null; if(window.claude&&claude.use) claude.use('downloads').then(d=>{ dls=d; if(file&&d) $('dl').hidden=false; }).catch(()=>{});
async function paper(w=1290,h=2796){ const o={A,q,CW,CH,m:M.slice(),c:C.slice(),w:GW,f:fish,p:plants}; keep(); busy=true; try{ A=w/h; q=1; size(w,h); build(); sparks=[]; for(const p of plants) p.g=M[p.c]===3?1:0; for(let i=0;i<40;i++){ tick=i%5?1:0; live(1/30); } sparks.forEach(p=>p.t=p.life*(.3+.4*Math.random())); for(const f of fish) f.g=1; for(let i=0;i<90;i++) simulate(); finger.glow=0; meteors=[]; render(); return await new Promise(r=>cv.toBlob(r,'image/jpeg',.95)); }
  finally { A=o.A; q=o.q; size(o.CW,o.CH); build(); M.set(o.m); C.set(o.c); dirty=cDirty=true; snapN=2; for(const p of plants) p.g=M[p.c]===3?1:0; for(let i=0;i<90;i++) simulate(); busy=false; render(); } }
$('save').onclick=async()=>{ $('out').classList.add('on'); $('outT').textContent='Готовлю обои…'; $('outI').removeAttribute('src'); $('dl').hidden=true; await new Promise(r=>setTimeout(r,60)); try{ file=await paper(); if(!file) throw 0; if($('outI').dataset.u) URL.revokeObjectURL($('outI').dataset.u); $('outI').src=$('outI').dataset.u=URL.createObjectURL(file); $('dl').hidden=!dls; $('outT').textContent=dls?'Обои готовы':'Удерживай картинку, чтобы сохранить в Фото'; }catch(e){ $('outT').textContent='Не получилось собрать картинку. Попробуй ещё раз'; } };
$('dl').onclick=async()=>{ try{ await dls.save({filename:'tihaya-noch.jpg',data:file}); $('outT').textContent='Готово'; }catch(e){ if(e&&e.code!=='declined'){ $('dl').hidden=true; $('outT').textContent='Удерживай картинку, чтобы сохранить в Фото'; } } };
$('back').onclick=()=>{ $('out').classList.remove('on'); wake(); };

/* Наклон телефона двигает лунный отблеск на воде */
const DM=window.DeviceMotionEvent; let base=null,perms=null; function orient(e){ if(e.beta===null||e.gamma===null) return; if(!base) base=[e.gamma,e.beta]; if(!sensor){ sensor=true; $('tilt').hidden=true; } base[0]+=(e.gamma-base[0])*.003; base[1]+=(e.beta-base[1])*.003; const c=v=>Math.max(-1,Math.min(1,v/35)); tiltTo[0]=c(e.gamma-base[0]); tiltTo[1]=c(e.beta-base[1]); }
const no=()=>{ $('tilt').hidden=true; hint('Наклон здесь недоступен'); }; $('tilt').onclick=async()=>{ keep(); try{ if(perms) await perms.request(['motion']); const O=window.DeviceOrientationEvent; if(O&&O.requestPermission) await O.requestPermission(); else if(DM&&DM.requestPermission) await DM.requestPermission(); addEventListener('deviceorientation',orient); setTimeout(()=>{ if(!sensor) no(); },1500); }catch{ no(); } };
if(matchMedia('(pointer:coarse)').matches&&window.DeviceOrientationEvent){ if(window.claude&&claude.use) claude.use('permissions').then(async p=>{ perms=p; $('tilt').hidden=(p&&p.state?await p.state('motion'):'unavailable')==='unavailable'; }).catch(()=>{}); else $('tilt').hidden=false; }

let lost=false; cv.addEventListener('webglcontextlost',e=>{ e.preventDefault(); lost=true; }); cv.addEventListener('webglcontextrestored',()=>{ keep(); location.reload(); }); let rt; addEventListener('resize',()=>{ clearTimeout(rt); rt=setTimeout(resize,150); });
try{ const o=JSON.parse(localStorage.getItem(KEY)||'{}'); if([0,1,2].includes(o.pic)) pic=o.pic; if(Array.isArray(o.gams)) o.gams.forEach((v,i)=>{ if(i<3) gams[i]=(v|0)%GAMMA.length; }); gam=gams[pic]; }catch{} resize(); load(); light=GAMMA[gam].l.slice(); acc=GAMMA[gam].a.map(k=>k.slice()); $('undo').disabled=true; ui(); wake(); hint('Выбери цвет и води пальцем по участку',5000); requestAnimationFrame(t=>{ last=t; frame(t); });
window.LC={ff(s){ for(let i=0;i<s*30;i++){ T+=1/30; runDrops(1/30); live(1/30); simulate(); } },finger,twk,blob,addFish,set pic(v){ gams[pic]=gam; pic=v; gam=gams[v]; undo=[]; build(true); load(); ui(); },fill(rg,val,col){ (col?C:M).forEach((_,c,a)=>{ if(G[c]===rg) a[c]=val; }); dirty=cDirty=true; },get C(){return C},paper,samples,get M(){return M},get G(){return G},get A(){return A},get GW(){return GW},get fish(){return fish},get T(){return T}};
}
