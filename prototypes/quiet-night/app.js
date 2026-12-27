'use strict';
{
const $=i=>document.getElementById(i), cv=$('c');
const gl=cv.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
if(!gl){ $('fail').style.display='grid'; throw new Error('WebGL2 unavailable'); }

const KEY='shimmer-1', CU=600, PX=2, hex=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255); // CU: paint cells per sheet height; PX: line-art pixels per sheet unit
/* Materials: name, id in the shader, eight shades, how it feels (native.js). New ones go to the end: saved pictures keep the index */
const MATS=[
 ['Opal',1,'#ecc6cf #d2bcec #bfe2da #bcd6f2 #f8cdb6 #f1ebe6 #f3a9c6 #a9a3dc'],
 ['Glitter',5,'#cfa3cf #f08abb #e9a597 #84cfdf #9a7fe6 #c6c6dc #f2c46c #e0567f'],
 ['Stardust',6,'#18205c #3b2378 #5c1a55 #0f4759 #17483a #1c1826 #6a1f36 #2c4a8c'],
 ['Gold',7,'#f2b63c #eda18b #d9793f #ecd6a2 #c2c8d8 #58bd98 #e27fb0 #8c86e8'],
 ['Sea',8,'#19b4d0 #5fe0cf #1b78cc #f2b547 #f79ac2 #8c84f0 #2fae8a #243f9c'],
 ['Sand',9,'#f5dba8 #fbf1e0 #f8c8c2 #edbd78 #dbc9e8 #c9ecdf #c7a58a #77708c'],
 ['Fur',4,'#f7a3c6 #b59cf2 #f6e3c8 #f0a45c #a9aec4 #8f5f4e #7fd3e0 #ffffff'],
 ['Meadow',3,'#5fca8a #9fd868 #3cb09c #f3bd50 #ec92c4 #8792ea #2f8f5e #f5e6b0'],
 ['Paint',2,'#ff8fc0 #ff9a7d #ffd35c #7fe0bd #6fc6f5 #a58bf7 #fff1dc #4a3a78'],
 ['Fish',0,''],['Wings',0,''],
 ['Snow',9,'#eff5ff #dfecff #f2eaff #e2f7fc #fdf0fd #dcdefc #dff5ee #ffffff','s']].map(([n,id,s,f=id])=>({n,id,f,s:s?s.split(' ').map(hex):[]}));
const NS=8, FISH=9, WINGS=10, alive=()=>curM===FISH||curM===WINGS, val=(m,s)=>1+m*NS+s, matOf=new Uint8Array(256), feelOf=[], colOf=[]; MATS.forEach((m,i)=>m.s.forEach((c,s)=>{ matOf[val(i,s)]=m.id; feelOf[val(i,s)]=m.f; colOf[val(i,s)]=c.map(v=>Math.round(v*255)); }));
/* Creatures: name, kind in the shader, size, speed. New ones go to the end: saved pictures keep the index */
const SEA=[['Manta ray',5,.105,.024],['Spotted ray',6,.082,.028],['Goldfish',1,.050,.026],['Clownfish',2,.036,.034],['Blue tang',3,.042,.036],['Little shoal',4,.021,.045],['Sea turtle',7,.088,.017],['Jellyfish',8,.075,.010],['Dolphin',9,.088,.046],['Seahorse',10,.058,.010],['Baby whale',11,.115,.020],
 ['Blue butterfly',12,.050,.040],['Orange butterfly',13,.046,.044],['Pink butterfly',14,.042,.038],['Hummingbird',15,.056,.075],['Dragonfly',16,.056,.070],['Fireflies',17,.021,.022]];
const ROW={[FISH]:[0,1,6,10,8,7,9,2,3,4,5],[WINGS]:[11,12,13,14,15,16]}, chosen={[FISH]:0,[WINGS]:11}, big=k=>k===5||k===6||k===7||k===9||k===11, spriteOf=k=>k>6?6:k>4?5:2;
const RECENT=-1, TABS=[RECENT,0,1,2,3,4,5,11,6,7,8,FISH,WINGS], JARS=TABS.length, NC=JARS+11; // the row of jars; NC: cells in the atlas of live swatches
const hash=n=>{ const s=Math.sin(n*127.1+11.7)*43758.5453; return s-Math.floor(s); };

/* ---------- WebGL ---------- */
const halfOK=gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'), src=i=>$(i).textContent, PRE=src('common').replace('\n',`\n#define NC ${NC}\n#define JARS ${JARS}\n`);
function prog(vs,fs){ const p=gl.createProgram(); for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){ const h=gl.createShader(t); gl.shaderSource(h,PRE+src(s)); gl.compileShader(h); if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost()) throw new Error(s+': '+gl.getShaderInfoLog(h)); gl.attachShader(p,h); }
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost()) throw new Error(fs+': '+gl.getProgramInfoLog(p)); const u={}; for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){ const a=gl.getActiveUniform(p,i).name; u[a.replace('[0]','')]=gl.getUniformLocation(p,a); } return {p,u}; }
const P={scene:prog('quadV','scene'),spr:prog('sprV','sprF'),sim:prog('quadV','simF'),wave:prog('quadV','waveF'),comb:prog('quadV','combF'),comp:prog('quadV','compF'),blur:prog('quadV','blurF')};
function tex(w,h,int,fmt,type,data,filt=gl.LINEAR,wrap=gl.CLAMP_TO_EDGE){ const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.texImage2D(gl.TEXTURE_2D,0,int,w,h,0,fmt,type,data);
  for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,filt],[gl.TEXTURE_MAG_FILTER,filt],[gl.TEXTURE_WRAP_S,wrap],[gl.TEXTURE_WRAP_T,wrap]]) gl.texParameteri(gl.TEXTURE_2D,k,v); return t; }
function fbo(w,h,n,half){ const f=gl.createFramebuffer(), t=[]; gl.bindFramebuffer(gl.FRAMEBUFFER,f); for(let i=0;i<n;i++){ t.push(half&&halfOK?tex(w,h,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,null):tex(w,h,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null)); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t[i],0); }
  gl.drawBuffers(t.map((_,i)=>gl.COLOR_ATTACHMENT0+i)); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); return {f,t,w,h}; }
const drop=o=>{ if(o){ gl.deleteFramebuffer(o.f); o.t.forEach(t=>gl.deleteTexture(t)); } };
const nd=new Uint8Array(262144); { let s=1234567; for(let i=0;i<nd.length;i++){ s^=s<<13; s^=s>>>17; s^=s<<5; nd[i]=s&255; } }
const noise=tex(256,256,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,nd,gl.LINEAR,gl.REPEAT);
const doneT=tex(256,1,gl.R8,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(256),gl.NEAREST);
const qb=gl.createBuffer(), va=gl.createVertexArray(), vs=gl.createVertexArray(), ib=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,qb); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
for(const v of [va,vs]){ gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER,qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0); }
gl.bindBuffer(gl.ARRAY_BUFFER,ib); for(let i=0;i<2;i++){ gl.enableVertexAttribArray(i+1); gl.vertexAttribPointer(i+1,4,gl.FLOAT,false,32,i*16); gl.vertexAttribDivisor(i+1,1); }

/* ---------- State. All positions are in sheet heights: the page is .667 wide and 1 tall ---------- */
const SW0=.667; let So=[0,0],Sh=[SW0,1]; // the sheet; a wallpaper stretches it up and down
let pic=null,GW=1,GH=1,G=null,V=null,Wtr=[],idT,lnT,cellT,tgtT,colT,W0,W1,V0,V1,C0,C1,scene,b0,b1,atlas,q=1,T=0,dirty=true,snapN=2;
let plants=[],fish=[],meteors=[],sparks=[],drops=[],undo=[],grass=[];
let curM=0,tab=0,erase=false,hand=false,brush=1,recent=[]; const shade=MATS.map(()=>0), BRUSH=[17,34,60];
const tilt=[0,0],tiltTo=[0,0]; let sensor=false; const finger={x:-9,y:-9,vx:0,vy:0,down:false,glow:0}, sel={id:0,k:0};
const mood={back:'pic',vib:2,night:false,snd:true}; let night=0,bgc=[.992,.961,.914];
const view={z:1,x:SW0/2,y:.5,ppu:500,w:1,h:1}, calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const at=(x,y)=>{ const i=Math.floor((x-So[0])*CU),j=Math.floor((y-So[1])*CU); return i<0||j<0||i>=GW||j>=GH?-1:j*GW+i; }, cx=c=>So[0]+(c%GW+.5)/CU, cy=c=>So[1]+(Math.floor(c/GW)+.5)/CU;

/* Line art becomes two textures (region ids and ink) and a grid of paint cells */
function build(old){
  const w=Math.round(Sh[0]*1000*PX),h=Math.round(Sh[1]*1000*PX),n=w*h, mk=()=>{ const c=Object.assign(document.createElement('canvas'),{width:w,height:h}).getContext('2d',{willReadFrequently:true}); c.setTransform(PX,0,0,PX,-So[0]*1000*PX,-So[1]*1000*PX); return c; };
  const ci=mk(),cl=mk(); cl.fillStyle='#000'; cl.fillRect(-500,-1000,2000,3000); Wtr=[]; const count=drawPicture(pic,{ids:ci,lines:cl,water:Wtr}); const a=ci.getImageData(0,0,w,h).data,b=cl.getImageData(0,0,w,h).data,id=new Uint8Array(n*2),ln=new Uint8Array(n);
  let prev=1; const fix=k=>{ const r=a[k*4]; if(r>0&&r<=count&&a[k*4+1]===(r*97&255)&&a[k*4+2]===(r*53&255)) return r; return 0; }; // blended edge pixels take the id next to them, they are under the ink anyway
  for(let k=0;k<n;k++){ if(k%w===0) prev=k?id[(k-w)*2]:fix(0)||1; prev=fix(k)||prev; id[k*2]=prev; id[k*2+1]=Wtr[prev]?255:0; ln[k]=b[k*4]; } ci.canvas.width=cl.canvas.width=0;
  for(const t of [idT,lnT,cellT,tgtT,colT]) if(t) gl.deleteTexture(t); idT=tex(w,h,gl.RG8,gl.RG,gl.UNSIGNED_BYTE,id,gl.NEAREST); lnT=tex(w,h,gl.R8,gl.RED,gl.UNSIGNED_BYTE,ln); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  GW=Math.round(Sh[0]*CU); GH=Math.round(Sh[1]*CU); G=new Uint8Array(GW*GH); V=new Uint8Array(GW*GH); const cell=new Uint8Array(GW*GH*2);
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++) G[y*GW+x]=id[(Math.min(h-1,Math.floor((y+.5)/GH*h))*w+Math.min(w-1,Math.floor((x+.5)/GW*w)))*2];
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){ const c=y*GW+x; let ok=1; for(let j=-1;j<=1&&ok;j++)for(let i=-1;i<=1;i++){ const X=x+i,Y=y+j; if(X>=0&&Y>=0&&X<GW&&Y<GH&&G[Y*GW+X]!==G[c]){ ok=0; break; } } cell[c*2]=G[c]; cell[c*2+1]=ok*255; }
  if(old){ // keep the paint; beyond the old page a region continues with whatever covers most of it
    const all=new Int32Array(256),cnt=new Int32Array(65536),top=new Uint8Array(256); for(let c=0;c<old.V.length;c++){ all[old.G[c]]++; cnt[old.G[c]*256+old.V[c]]++; } for(let r=1;r<256;r++) for(let v=1;v<256;v++) if(cnt[r*256+v]>all[r]*.35&&cnt[r*256+v]>cnt[r*256+top[r]]*(top[r]?1:0)) top[r]=v;
    const oy=Math.round((So[1]-old.So[1])*CU); for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){ const Y=y+oy,c=y*GW+x; V[c]=Y>=0&&Y<old.GH&&x<old.GW?old.V[Y*old.GW+x]:top[G[c]]; } }
  cellT=tex(GW,GH,gl.RG8,gl.RG,gl.UNSIGNED_BYTE,cell,gl.NEAREST); tgtT=tex(GW,GH,gl.R8,gl.RED,gl.UNSIGNED_BYTE,V,gl.NEAREST); colT=tex(GW,GH,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.NEAREST);
  const c0=fbo(GW,GH,1,true),c1=fbo(GW,GH,1,true); if(old&&C0){ // the combed surface moves along with the paint
    const oy=Math.round((So[1]-old.So[1])*CU),a=Math.max(0,oy),b=Math.max(0,-oy),h=Math.min(C0.h-a,GH-b); gl.bindFramebuffer(gl.READ_FRAMEBUFFER,C0.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,c0.f); gl.blitFramebuffer(0,a,GW,a+h,0,b,GW,b+h,gl.COLOR_BUFFER_BIT,gl.NEAREST); }
  drop(C0); drop(C1); C0=c0; C1=c1; measure();
  for(const o of [W0,W1,V0,V1]) drop(o); W0=fbo(GW,GH,3,true); W1=fbo(GW,GH,3,true); const vh=Math.round(260*Sh[1]),vw=Math.round(260*Sh[0]); V0=fbo(vw,vh,1,true); V1=fbo(vw,vh,1,true); drops=[]; dirty=true; snapN=2;
  plants=[]; let i=0; for(let y=So[1]+.01,j=0;y<So[1]+Sh[1]+.03;y+=.0105,j++) for(let x=(j%2)*.007;x<SW0;x+=.0140){ i++; const X=x+(hash(i)-.5)*.012,Y=y+(hash(i+.3)-.5)*.009,c=at(X,Math.min(Y-.006,So[1]+Sh[1]-.001)); if(c>=0) plants.push({x:X,y:Y,c,r:G[c],s:hash(i+.7),size:(.022+.022*hash(i+5))*(.7+.5*Math.max(0,Math.min(1,Y))),a:(hash(i+9)-.5)*.22,g:0,dl:hash(i+2)*1.2,w:0}); }
}

/* ---------- Brush: a soft drop grows after the touch, only inside its own region ---------- */
function blob(x,y,r,v,rg,dur=.55){ drops.push({x:(x-So[0])*CU,y:(y-So[1])*CU,r:r*CU,p:0,v,rg,t:0,dur,s:Math.random()*9}); }
function runDrops(dt){ drops=drops.filter(d=>{ d.t+=dt; const k=Math.min(1,d.t/d.dur),r=d.r*(.7+.3*(1-(1-k)**2)),r0=d.p,R=Math.ceil(r*1.15),x0=Math.max(0,Math.floor(d.x-R)),x1=Math.min(GW-1,Math.ceil(d.x+R)),y0=Math.max(0,Math.floor(d.y-R)),y1=Math.min(GH-1,Math.ceil(d.y+R));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){ const c=y*GW+x; if(G[c]!==d.rg||V[c]===d.v) continue; const dx=x-d.x,dy=y-d.y,l=Math.hypot(dx,dy)/(1+.07*Math.sin(Math.atan2(dy,dx)*3+d.s)); if(l<=r&&l>=r0-1){ if(!V[c]) fil[d.rg]++; if(!d.v){ fil[d.rg]--; flood.delete(d.rg); } V[c]=d.v; dirty=true; } } d.p=r; hot.add(d.rg); return k<1; });
  if(!full&&!busy){ for(const rg of hot) grown(rg); hot.clear(); for(const rg of flood){ pour(rg); pour(rg); } } else hot.clear(); }
/* How far every shape has come. When nearly all of it is covered, the last crumbs along the edge flow in by themselves */
const tot=new Int32Array(256),fil=new Int32Array(256),done=new Uint8Array(256),mark=new Uint8Array(256),hot=new Set(),flood=new Set(); let bb=[],need=0,fin=false,sweeps=[],hint=0;
const goal=rg=>tot[rg]*(tot[rg]<600?.85:.93), left=()=>{ let n=0; for(let i=1;i<256;i++) if(tot[i]>=60&&!done[i]) n++; return n; };
function measure(){ tot.fill(0); bb=[]; flood.clear(); need=0; for(let c=0;c<G.length;c++){ const g=G[c],x=c%GW,y=(c/GW)|0; tot[g]++; const b=bb[g]||(bb[g]=[x,y,x,y]); if(x<b[0]) b[0]=x; if(x>b[2]) b[2]=x; if(y>b[3]) b[3]=y; } for(let i=1;i<256;i++) if(tot[i]>=60) need++; recount(); }
function recount(){ fil.fill(0); for(let c=0;c<V.length;c++) if(V[c]) fil[G[c]]++; for(let i=1;i<256;i++){ done[i]=tot[i]>=60&&fil[i]>=goal(i)?1:0; mark[i]=done[i]?3:Math.min(3,fil[i]/Math.max(1,tot[i])*4); } sweeps=sweeps.filter(w=>done[w.r]); ring(); }
function ring(){ const n=new Uint8Array(256); for(let i=0;i<256;i++) n[i]=done[i]||tot[i]<60?255:0; gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.bindTexture(gl.TEXTURE_2D,doneT); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,1,gl.RED,gl.UNSIGNED_BYTE,n); if(full||busy) return; const l=left(),k=need?1-l/need:0; $('arc').style.strokeDashoffset=(1-k)*56.55; $('ring').classList.toggle('all',!l); $('ring').setAttribute('aria-label',l?`${need-l} of ${need} shapes colored. Show what is left`:'All shapes colored'); if(l>need*.3) fin=false; }
function grown(rg){ const n=tot[rg]; if(n<60) return; if(done[rg]){ if(fil[rg]<n*.6){ done[rg]=0; mark[rg]=0; ring(); } return; } if(fil[rg]>=goal(rg)) return finish(rg); if(n>12000&&!erase){ const m=Math.min(3,Math.floor(fil[rg]/n*4)); if(m>mark[rg]){ mark[rg]=m; Sound.step(m,finger.x/SW0); Feel.play('step'); } } }
function finish(rg){ done[rg]=1; mark[rg]=3; flood.add(rg); const b=bb[rg],X=So[0]+(b[0]+b[2])/2/CU,Y=So[1]+(b[1]+b[3])/2/CU,w=(b[2]-b[0])/CU,h=(b[3]-b[1])/CU; if(sweeps.length>2) sweeps.shift(); const m=X*.8+Y*.6,e=(w*.8+h*.6)/2; sweeps.push({r:rg,t:0,a:m-e-.06,b:m+e+.14,z:.03+.05*Math.min(1,e*2),d:.8+1.1*Math.min(1,e)});
  Sound.chord(X/SW0); Feel.play('shape'); for(let i=0,k=0;i<60&&k<14;i++){ const x=X+(Math.random()-.5)*w,y=Y+(Math.random()-.5)*h,c=at(x,y); if(c>=0&&G[c]===rg){ twk(x,y,1); k++; } } ring(); if(zoomed===rg) setTimeout(()=>{ if(zoomed===rg&&!stroke) fly(1,SW0/2,.5); },1300); if(!left()) setTimeout(celebrate,1500); }
function pour(rg){ const b=bb[rg],add=[]; let blank=0; for(let y=b[1];y<=b[3];y++) for(let c=y*GW+b[0],e=y*GW+b[2];c<=e;c++) if(G[c]===rg&&!V[c]){ blank++; const x=c%GW; for(const n of [x?c-1:-1,x<GW-1?c+1:-1,c-GW,c+GW]) if(n>=0&&n<V.length&&V[n]&&G[n]===rg){ add.push(c,V[n]); break; } }
  if(blank&&!add.length){ const k=new Map(); for(let c=0;c<V.length;c++) if(G[c]===rg&&V[c]) k.set(V[c],(k.get(V[c])||0)+1); const v=[...k].sort((a,b)=>b[1]-a[1])[0]; if(v) for(let c=0;c<V.length;c++) if(G[c]===rg&&!V[c]) add.push(c,v[0]); } // islands take what covers most of the shape
  for(let i=0;i<add.length;i+=2) V[add[i]]=add[i+1]; fil[rg]+=add.length/2; if(add.length) dirty=true; if(add.length/2>=blank) flood.delete(rg); }
const settle=()=>{ for(const rg of [...flood]) for(let i=0;i<900&&flood.has(rg);i++) pour(rg); };
function celebrate(){ if(fin||!pic||left()) return; fin=true; hand=true; erase=false; fly(1,SW0/2,.5); ui(); Sound.finale(); Feel.play('done'); say('It is alive! Now you can just stroke it',5200); for(let j=0;j<6;j++) setTimeout(()=>{ if(pic) for(let i=0;i<16;i++) twk(Math.random()*SW0,Math.random(),1); },j*420); }
const snap=()=>{ settle(); undo.push({v:V.slice(),f:fish.filter(f=>!f.die)}); if(undo.length>20) undo.shift(); $('undo').disabled=false; };
function back(){ const o=undo.pop(); if(o){ drops=[]; flood.clear(); V.set(o.v); const had=new Set(o.f); fish.forEach(f=>f.die=!had.has(f)); o.f.forEach(f=>{ if(!fish.includes(f)) fish.push(f); f.die=false; }); dirty=true; recount(); } $('undo').disabled=!undo.length; }

/* ---------- Life ---------- */
const twk=(x,y,n=2)=>{ const z=1/Math.sqrt(view.z); for(let i=0;i<n&&sparks.length<220;i++){ const a=Math.random()*6.28,v=.01+.05*Math.random(); sparks.push({x:x+Math.cos(a)*.022*Math.random()*z,y:y+Math.sin(a)*.022*Math.random()*z,vx:Math.cos(a)*v+finger.vx*.05,vy:Math.sin(a)*v+finger.vy*.05-.01,life:.8+1.4*Math.random(),t:0,r:999,s:Math.random(),z:(.009+.018*Math.random()**2)*z,wn:Math.random()*9}); } };
let tick=0,nextStar=5;
function census(){ let dust=0,dp=null,gn=0; grass=[]; for(let c=(Math.random()*7)|0;c<V.length;c+=7){ const m=matOf[V[c]]; if(m===3){ gn++; if(grass.length<80) grass.push(c); else if(Math.random()*gn<80) grass[Math.random()*80|0]=c; } else if(m===6&&Math.random()*++dust<1) dp=c; } return dust>400?dp:null; }
const okF=(f,x,y)=>{ const c=at(x,y); if(f.r===998) return x>.03&&x<SW0-.03&&y>So[1]+.03&&y<So[1]+Sh[1]-.03; return c>=0&&(f.r===500?!!Wtr[G[c]]:G[c]===f.r); }; // open water is one pool, any other region keeps its own fish
function addFish(x,y,i,quiet){ const c=at(x,y); if(c<0||!SEA[i]) return; const [,k,z,v]=SEA[i],n=quiet?1:k===4?6:k===17?7:1,h=Math.random()*6.28,r=k>11?998:Wtr[G[c]]?500:G[c]; for(let j=0;j<n;j++){ if(fish.length>=60) fish.shift(); fish.push({k,i,x:x+(n>1?(Math.random()-.5)*.05:0),y:y+(n>1?(Math.random()-.5)*.05:0),h:h+(Math.random()-.5)*.4,r,s:Math.random()*.99,size:z*(.88+.28*Math.random()),v,g:quiet?1:0,sp:v,wn:Math.random()*9,face:Math.cos(h)<0?-1:1}); } }
function swim(dt){ for(const f of fish){ f.g+=((f.die?0:1)-f.g)*Math.min(1,dt*.9); let ax=0,ay=0; for(const o of fish) if(o!==f&&o.k===f.k&&o.r===f.r){ const dx=o.x-f.x,dy=o.y-f.y,d=Math.hypot(dx,dy)+1e-5; if(d<.06){ ax-=dx/d*(1-d/.06)*1.5; ay-=dy/d*(1-d/.06)*1.5; } else if(d<.2&&f.k<6&&f.k!==5){ ax+=dx*.8+Math.cos(o.h)*.08; ay+=dy*.8+Math.sin(o.h)*.08; } }
    let want=Math.atan2((Math.sin(f.h)+ay)*.9+Math.sin(T*.4+f.wn)*.3,Math.cos(f.h)+ax),sp=f.v*(.8+.4*f.s),k=big(f.k)?.7:1.5; const fly=f.k>11,far=big(f.k)?.070:.035, see=(a,l)=>okF(f,f.x+Math.cos(a)*l,f.y+Math.sin(a)*l);
    if(fly){ want=f.h+Math.sin(T*1.7+f.wn)*1.1+Math.sin(T*.63+f.wn*3)*.9; const dart=f.k===15||f.k===16?Math.max(0,Math.sin(T*.9+f.wn)):.55+.45*Math.sin(T*1.3+f.wn); sp*=.10+1.5*dart; k=1.6; } else if(f.k===8){ want=f.h+Math.sin(T*.3+f.wn)*.5; sp*=.5+1.4*Math.max(0,Math.sin(T*1.7+f.s*20)); }
    if(finger.down&&hand){ const dx=finger.x-f.x,dy=finger.y-f.y,d=Math.hypot(dx,dy); if(d<.42){ want=Math.atan2(dy,dx)+(d<.05?1.5:Math.sin(T*1.3+f.wn)*.35); sp=.03+.10*Math.min(1,d/.12); k=2.6; } } // come and be petted
    else if(finger.down&&!alive()){ const dx=f.x-finger.x,dy=f.y-finger.y; if(Math.hypot(dx,dy)<.08){ want=Math.atan2(dy,dx); sp=.14; k=5; } }
    if(!okF(f,f.x,f.y)){ let b=9; for(let i=0;i<40;i++){ const a=i*.63,R=.02+.008*i,X=f.x+Math.cos(a)*R,Y=f.y+Math.sin(a)*R; if(R<b&&okF(f,X,Y)){ b=R; want=a; } } k=4; }
    else if(!see(f.h,far)){ let b=null; for(let i=1;i<=6&&b===null;i++) for(const s of f.s>.5?[1,-1]:[-1,1]) if(see(f.h+s*i*.5,far)){ b=f.h+s*i*.5; break; } want=b===null?f.h+2.6:b; k=big(f.k)?1.7:3.2; if(!see(f.h,.018)) sp*=.3; }
    f.h+=Math.atan2(Math.sin(want-f.h),Math.cos(want-f.h))*Math.min(1,k*dt); f.sp+=(sp-f.sp)*Math.min(1,dt*1.5); f.face+=((Math.cos(f.h)<0?-1:1)-f.face)*Math.min(1,dt*2.5); f.x+=Math.cos(f.h)*f.sp*dt; f.y+=Math.sin(f.h)*f.sp*dt; } fish=fish.filter(f=>!f.die||f.g>.03); }
function live(dt){ if(tick%40===0) Sound.rays(fish.filter(f=>f.k===5||f.k===6||f.k===11).length); if(tick++%20===0){ const dp=census(); if(dp!==null&&T>nextStar&&!calm){ nextStar=T+5+Math.random()*6; meteors.push({x:cx(dp),y:cy(dp),a:2.6,r:G[dp],age:0}); } } swim(dt);
  for(const f of plants){ if(matOf[V[f.c]]===3){ f.w+=dt; if(f.w>f.dl) f.g+=(1-f.g)*Math.min(1,dt*1.3); } else { f.w=0; if(f.g>0) f.g=Math.max(0,f.g-dt*1.2); } } meteors=meteors.filter(m=>(m.age+=dt)<1.6);
  if(tick%5===0&&grass.length&&sparks.length<90){ const c=grass[Math.random()*grass.length|0]; if(matOf[V[c]]===3) sparks.push({x:cx(c),y:cy(c),vx:(Math.random()-.5)*.012,vy:-.006-.010*Math.random(),life:4+3*Math.random(),t:0,r:G[c],s:Math.random()*.49,z:.010+.007*Math.random(),wn:Math.random()*9}); }
  sparks=sparks.filter(p=>{ p.t+=dt; if(p.r===999){ p.vx*=1-dt*1.6; p.vy*=1-dt*1.6; } p.x+=(p.vx+Math.sin(T*1.3+p.wn)*.008)*dt; p.y+=(p.vy+Math.cos(T*.9+p.wn)*.005)*dt; return p.t<p.life; }); }
let buf=new Float32Array(8*4096),cnt=0;
function put(x,y,size,a,t,g,s,r){ s=Math.min(s,Math.floor(s)+.995); if((cnt+1)*8>buf.length){ const b=new Float32Array(buf.length*2); b.set(buf); buf=b; } buf.set([x,y,size,a,t,g,s,r],cnt++*8); }
function sprites(){ if(!cnt) return; gl.bindVertexArray(vs); gl.bindBuffer(gl.ARRAY_BUFFER,ib); gl.bufferData(gl.ARRAY_BUFFER,buf.subarray(0,cnt*8),gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,cnt); gl.disable(gl.BLEND); gl.bindVertexArray(va); }

/* ---------- Frame ---------- */
let swCol=new Float32Array(NC*3),swMat=new Int32Array(NC),rcCol=new Float32Array(9),rcMat=new Int32Array(3),live01=0,full=false; // full: wallpaper, the sheet fills the image
const box=()=>full?[So,Sh]:[[view.x-view.w/2,view.y-view.h/2],[view.w,view.h]];
function use(p,binds){ gl.useProgram(p.p); let i=0; for(const [n,t] of Object.entries({uNoise:noise,uId:idT,uLn:lnT,uCell:cellT,uWA:W0.t[0],uWB:W0.t[1],uWC:W0.t[2],uWave:V0.t[0],uComb:C0.t[0],...binds})) if(p.u[n]!==undefined){ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); gl.uniform1i(p.u[n],i++); }
  const u=p.u,[o,e]=box(); gl.uniform1f(u.uT||null,T); gl.uniform2f(u.uTilt||null,...tilt); gl.uniform2f(u.uO||null,...o); gl.uniform2f(u.uE||null,...e); gl.uniform2f(u.uSo||null,...So); gl.uniform2f(u.uSh||null,...Sh); if(u.uSwC) gl.uniform3fv(u.uSwC,swCol); if(u.uSwM){ gl.uniform1iv(u.uSwM,swMat); gl.uniform3fv(u.uRcC,rcCol); gl.uniform1iv(u.uRcM,rcMat); } return u; }
const into=o=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,o?o.f:null); gl.viewport(0,0,o?o.w:cv.width,o?o.h:cv.height); }, quad=()=>gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
function size(w,h){ cv.width=w; cv.height=h; drop(scene); scene=fbo(Math.max(8,Math.round(w*q)),Math.max(8,Math.round(h*q)),1); drop(b0); drop(b1); b0=fbo(Math.ceil(scene.w/3),Math.ceil(scene.h/3),1); b1=fbo(b0.w,b0.h,1); }
let busy=false,cssW=0,cssH=0;
function look(){ const base=Math.min((cssW-20)/SW0,cssH-16); view.ppu=base*view.z; view.w=cssW/view.ppu; view.h=cssH/view.ppu; const lim=(v,half,max)=>max<=2*half?max/2:Math.max(half-.02,Math.min(max-half+.02,v)); view.x=lim(view.x,view.w/2,SW0); view.y=lim(view.y,view.h/2,1); $('fit').hidden=view.z<1.05; }
function resize(){ const r=$('stage').getBoundingClientRect(); if(r.width<9||r.height<9||busy) return; cssW=r.width; cssH=r.height; const d=Math.min(devicePixelRatio||1,2.2); size(Math.round(cssW*d),Math.round(cssH*d)); look(); }
function simulate(){ gl.bindVertexArray(va); gl.disable(gl.BLEND); if(dirty){ const n=V.length,m=new Uint8Array(n),b=new Uint8Array(n*4); for(let c=0;c<n;c++){ const v=V[c]; if(v){ m[c]=matOf[v]; const k=colOf[v]; b[c*4]=k[0]; b[c*4+1]=k[1]; b[c*4+2]=k[2]; } } gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1); gl.bindTexture(gl.TEXTURE_2D,tgtT); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GW,GH,gl.RED,gl.UNSIGNED_BYTE,m); gl.bindTexture(gl.TEXTURE_2D,colT); gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GW,GH,gl.RGBA,gl.UNSIGNED_BYTE,b); dirty=false; }
  const su=use(P.sim,{uTarget:tgtT,uCT:colT}); gl.uniform1f(su.uSnap,snapN>0?1:0); if(snapN) snapN--; into(W1); quad(); [W0,W1]=[W1,W0]; const u=use(P.wave); gl.uniform4f(u.uBr,finger.down?finger.x:-9,finger.y,finger.vx,finger.vy); into(V1); quad(); [V0,V1]=[V1,V0];
  if(!halfOK) return; const pen=stroke&&!stroke.f&&finger.down,rg=pen?(stroke.h?at(finger.x,finger.y):-2):-1; const c=use(P.comb); gl.uniform4f(c.uSeg,pen?stroke.cx:0,pen?stroke.cy:0,finger.x,finger.y); gl.uniform4f(c.uPen,hand?.040/Math.pow(view.z,.8):radius()*1.02,rg===-2?stroke.rg:rg>=0?G[rg]:0,pen&&rg!==-1?(erase&&!hand?-1:1):0,.986); into(C1); quad(); [C0,C1]=[C1,C0]; if(pen){ stroke.cx=finger.x; stroke.cy=finger.y; } }
function render(){ gl.bindVertexArray(va); let u=use(P.scene); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); gl.uniform3f(u.uFinger,finger.x,finger.y,finger.glow); into(scene); quad();
  cnt=0; for(const f of plants) if(f.g>.02) put(f.x,f.y,f.size,f.a,0,f.g,f.s,f.r); const lifeOf=(t)=>{ for(const f of [...fish].filter(f=>(f.k>11)===t).sort((a,b)=>b.size-a.size)) put(f.x,f.y,f.size,f.k===10?f.face:f.h,spriteOf(f.k),f.g,f.k+f.s,f.r); }; lifeOf(false); for(const m of meteors) put(m.x+Math.cos(m.a)*.17*m.age,m.y+Math.sin(m.a)*.17*m.age,.13,m.a,3,Math.sin(Math.PI*m.age/1.6),0,m.r); for(const p of sparks) put(p.x,p.y,p.z,0,4,Math.sin(Math.PI*p.t/p.life)*(.55+.45*Math.sin(T*5+p.wn*3)),p.s,p.r);
  u=use(P.spr); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,scene.w,scene.h); gl.uniform1f(u.uFlip,1); gl.uniform1f(u.uNight,0); sprites();
  const bl=(from,to,x,y,al)=>{ const u=use(P.blur,{uSrc:from.t[0]}); gl.uniform2f(u.uRes,to.w,to.h); gl.uniform2f(u.uDir,x/to.w,y/to.h); gl.uniform1f(u.uAl,al); into(to); quad(); }; bl(scene,b0,.7,0,1); bl(b0,b1,0,1,0); bl(b1,b0,1.6,0,0); bl(b0,b1,0,1.6,0);
  u=use(P.comp,{uSrc:scene.t[0],uGlow:b1.t[0],uDone:doneT}); const sw=new Float32Array(12),la=new Float32Array(32),lb=new Float32Array(32); sweeps.forEach((w,i)=>{ const k=w.t/w.d; sw.set([w.r,w.a+(w.b-w.a)*k,w.z,Math.min(1,Math.sin(Math.PI*Math.min(1,k))*1.6)],i*4); }); (pic&&pic.alive||[]).slice(0,8).forEach(([k,x,y,rx,ry,a,v,f=0],i)=>{ la.set([x/1000,y/1000,rx/1000,ry/1000],i*4); lb.set([k,a,v,f],i*4); });
  gl.uniform4fv(u.uSwp,sw); gl.uniform4fv(u.uLA,la); gl.uniform4fv(u.uLB,lb); gl.uniform1f(u.uLive,full?0:live01); gl.uniform1f(u.uHint,full?0:.34*Math.max(0,hint)*(.5+.5*Math.sin(hint*9.4))); gl.uniform1f(u.uNight,full?0:night); gl.uniform3f(u.uBg,...bgc); gl.uniform2f(u.uRes,cv.width,cv.height); gl.uniform2f(u.uSel,sel.id,sel.k); gl.uniform1f(u.uRnd,full?0:.018); into(null); quad();
  cnt=0; lifeOf(true); if(cnt){ u=use(P.spr); gl.uniform1i(u.uMode,0); gl.uniform2f(u.uRes,cv.width,cv.height); gl.uniform1f(u.uFlip,-1); gl.uniform1f(u.uNight,full?0:night); sprites(); } } // wings fly above the ink
// live swatches: the jars, then what is in the open one, drawn into one atlas
const SW=96; atlas=fbo(SW*NC,SW,1); const pix=new Uint8Array(SW*NC*SW*4), pbo=gl.createBuffer(); let swC=[],pend=false; gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER,pix.length,gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
const SHOW={5:[.046,-1.1,.006,.2],6:[.045,-.6,.006,.3],1:[.056,-.5,.010,.3],2:[.060,-.4,.002,.4],3:[.056,-.5,.004,.2],7:[.054,-.7,-.004,.1],8:[.050,0,0,.2],9:[.058,-.6,.002,.2],10:[.058,1,-.002,.1],11:[.060,-.55,.004,.2],12:[.054,-1.3,.002,.4],13:[.054,-1.3,.002,.4],14:[.054,-1.3,.002,.4],15:[.062,-.7,-.002,.2],16:[.058,-.8,.008,.2]};
function portrait(cell,id){ const k=SEA[id][1],X=.4+cell*.3; if(k===4) [[-.018,-.016],[.016,-.02],[0,.002],[-.02,.02],[.022,.016]].forEach((q,j)=>put(X+q[0],.3+q[1],.026,-.4,2,1,4+j*.19,cell)); else if(k===17) [[-.018,-.014,.0],[.020,-.012,.3],[.002,.020,.6]].forEach(q=>put(X+q[0],.3+q[1],.026,-.6,6,1,17+q[2],cell)); else { const [z,a,dx,s]=SHOW[k]; put(X+dx,.3,z,a,spriteOf(k),1,k+s,cell); } }
function samples(){ if(pend){ gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pix); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null); const im=new ImageData(new Uint8ClampedArray(pix),SW*NC,SW); for(let i=3;i<im.data.length;i+=4) im.data[i]=255; swC.forEach((c,i)=>c.putImageData(im,-i*SW,0)); }
  const sea=MATS[4].s[0],sky=[1,.93,.80],set=(i,m,s)=>{ const f=m===FISH||m===WINGS; swCol.set(f?(m===FISH?sea:sky):MATS[m].s[s]||sea,i*3); swMat[i]=f?(m===FISH?8:2):MATS[m].id; };
  for(let i=0;i<NC;i++){ const j=i-JARS; if(i===0) set(0,0,0); else if(j<0) set(i,TABS[i],shade[TABS[i]]); else if(tab===RECENT) set(i,...(recent[j]||[0,0])); else set(i,curM,j); } for(let i=0;i<3;i++){ const [m,s]=recent[i]||recent[0]||[0,0]; rcCol.set(MATS[m].s[s],i*3); rcMat[i]=MATS[m].id; }
  gl.bindVertexArray(va); let u=use(P.scene); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); into(atlas); quad(); cnt=0; const X=k=>.4+k*.3, cellOf=m=>TABS.indexOf(m), MD=cellOf(7);
  for(let i=0;i<34;i++) put(X(MD)+(hash(i)-.5)*.1,.312+.0013*i,.030+.010*hash(i+3),(hash(i+4)-.5)*.2,0,1,i%4===3?.63+.36*hash(i+8):hash(i+6)*.6,MD); portrait(cellOf(FISH),chosen[FISH]); portrait(cellOf(WINGS),chosen[WINGS]); if(alive()&&tab!==RECENT) lifeRow().forEach((id,i)=>portrait(JARS+i,id));
  u=use(P.spr); gl.uniform1i(u.uMode,1); gl.uniform2f(u.uRes,atlas.w,atlas.h); gl.uniform1f(u.uFlip,1); gl.uniform1f(u.uNight,0); sprites(); gl.bindFramebuffer(gl.FRAMEBUFFER,atlas.f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo); gl.readPixels(0,0,SW*NC,SW,gl.RGBA,gl.UNSIGNED_BYTE,0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null); pend=true; }
let last=0,slow=0,frames=0,prevA=0,prevQ=1,locked=false,swT=0;
function frame(now){ requestAnimationFrame(frame); if(lost||busy||!pic||nap.out) return; const real=(now-last)/1000; last=now; const dt=Math.min(.033,Math.max(.001,real)); T+=dt*(calm?.4:1)*(1-.38*night);
  if(real<.3&&!window.FIXED){ slow+=real; if(++frames===45){ const a=slow/45; if(!locked&&a>.024){ if(prevA&&a>prevA*.93){ q=prevQ; locked=true; resize(); } else if(q>.5){ prevA=a; prevQ=q; q*=.8; resize(); } } slow=frames=0; } } // weak GPU: fewer material pixels, the ink stays sharp
  step(dt); if(!window.HOLD){ render(); if(T>swT){ swT=T+.12; samples(); } } }
function step(dt){ for(let i=0;i<2;i++) tilt[i]+=(tiltTo[i]+(sensor?0:.12*Math.sin(T*.2+i*2))-tilt[i])*.05; finger.glow+=((finger.down?1:0)-finger.glow)*.09; sel.k+=((finger.down&&stroke&&!stroke.f?1:0)-sel.k)*.12; finger.vx*=.86; finger.vy*=.86; if(!sensor&&!finger.down){ tiltTo[0]*=.99; tiltTo[1]*=.99; } runDrops(dt); live(dt); breathe(dt); simulate(); }
function breathe(dt){ // everything that follows the finger, the clock or the mood slowly
  if(flight){ flight.t=Math.min(1,flight.t+dt/.6); const k=flight.t*flight.t*(3-2*flight.t),f=flight; view.z=f.z0*Math.pow(f.z/f.z0,k); view.x=f.x0+(f.x-f.x0)*k; view.y=f.y0+(f.y-f.y0)*k; look(); if(f.t===1) flight=null; }
  sweeps=sweeps.filter(w=>(w.t+=dt)<w.d); if(hint>0) hint-=dt/2.8; const want=pic&&fin&&!left()&&!(stroke&&!stroke.h)?1:0; live01+=(want-live01)*Math.min(1,dt*1.1); night+=((mood.night?1:0)-night)*Math.min(1,dt*2.5); for(let i=0;i<3;i++) bgc[i]=[.992,.961,.914][i]+([.125,.086,.180][i]-[.992,.961,.914][i])*night;
  const pu=pic&&pic.purr; let on=false; if(pu&&stroke&&stroke.h&&finger.down){ const a=(finger.x*1000-pu[0])/pu[2],b=(finger.y*1000-pu[1])/pu[3]; on=a*a+b*b<1; } if(on) purrs=1.6; else purrs-=dt; if(purrs>0!==purring){ purring=purrs>0; Sound.purr(purring?1:0); } if(on) Feel.purr(dt);
  if(stroke&&!stroke.f&&!stroke.still&&performance.now()-stroke.pt>90){ stroke.still=true; Feel.move(stroke.k,0); } }

/* ---------- Touch: one finger colours, two fingers zoom and move the page ---------- */
let stroke=null,pinch=null,flight=null,zoomed=0,hold=0,purrs=0,purring=false,lastG=0,hide=0; const touch=new Map(), rect=()=>$('stage').getBoundingClientRect(), pos=e=>{ const r=rect(); return [view.x-view.w/2+(e.clientX-r.left)/view.ppu,view.y-view.h/2+(e.clientY-r.top)/view.ppu]; };
const radius=()=>BRUSH[brush]/1000/Math.pow(view.z,.8), keyAt=(x,y)=>{ const c=at(x,y); return c>=0&&V[c]?feelOf[V[c]]:'e'; }; // what lies under the finger
const dab=(x,y,rg)=>{ const r=radius(); blob(x,y,r*(.94+.12*Math.random()),erase?0:val(curM,shade[curM]),rg); if(erase) for(const f of fish) if(Math.hypot(f.x-x,f.y-y)<Math.max(r,f.size*.6)) f.die=true; };
let ht; const say=(t,ms=2600)=>{ $('say').firstChild.textContent=t; $('say').className='on'; clearTimeout(ht); ht=setTimeout(()=>$('say').className='',ms); }, untip=()=>{ $('tip').className=''; $('say').className=''; };
const mid=()=>{ const [a,b]=[...touch.values()]; return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}; };
const zoomAt=(z,X,Y,px,py)=>{ flight=null; zoomed=0; view.z=Math.max(1,Math.min(5,z)); look(); const r=rect(); view.x=px-(X-r.left)/view.ppu+view.w/2; view.y=py-(Y-r.top)/view.ppu+view.h/2; look(); };
function fly(z,x,y){ if(z===1) zoomed=0; if(z===1&&view.z<1.02) return; flight={z0:view.z,x0:view.x,y0:view.y,z,x,y,t:calm?.999:0}; }
/* a long press opens one shape over the whole screen, another one goes back */
function press(){ const s=stroke; if(!s||s.f||s.h||s.far||erase) return; const b=bb[s.rg],w=(b[2]-b[0]+8)/CU,h=(b[3]-b[1]+8)/CU,ppu=view.ppu/view.z,z=Math.min(5,Math.max(1,.90*Math.min(cssW/w,cssH/h)/ppu)),out=zoomed||view.z>1.2&&view.z>z*.8; if(!out&&z<1.3) return;
  back(); lift(); Feel.play('zoom'); if(out) return fly(1,SW0/2,.5); zoomed=s.rg; fly(z,So[0]+(b[0]+b[2]+1)/2/CU,So[1]+(b[1]+b[3]+1)/2/CU); say('Press and hold again to see the whole page',2200); }
const away=on=>{ clearTimeout(hide); hide=setTimeout(()=>document.body.classList.toggle('rub',on),on?320:750); };
cv.addEventListener('pointerdown',e=>{ e.preventDefault(); if(touch.size>1) return; touch.set(e.pointerId,e); try{ cv.setPointerCapture(e.pointerId); }catch{} untip(); Sound.start(pic.amb); clearTimeout(hold);
  if(touch.size===2){ if(stroke){ if(!stroke.h&&performance.now()-stroke.t<350) back(); lift(); } const m=mid(),[px,py]=pos({clientX:m.x,clientY:m.y}); pinch={d:m.d,z:view.z,px,py}; return; }
  const [x,y]=pos(e),c=at(x,y); if(c<0) return; const rg=G[c],now=performance.now(); Object.assign(finger,{x,y,vx:0,vy:0,down:true}); away(true);
  stroke={id:e.pointerId,x,y,px:x,py:y,pt:now,cx:x,cy:y,sx:e.clientX,sy:e.clientY,rg,t:now,v:.1,a:0,h:hand,f:alive()&&!erase&&!hand,k:hand?keyAt(x,y):erase?'e':MATS[curM].f};
  if(stroke.f){ snap(); addFish(x,y,chosen[curM]); Sound.life(SEA[chosen[curM]][1],x/SW0); Feel.play('drop'); twk(x,y,16); return; }
  Feel.down(stroke.k); Sound.down(FEEL[stroke.k].n,x/SW0); if(stroke.k==='s') Feel.play('snow'); if(stroke.h) return twk(x,y,3);
  snap(); sel.id=rg; dab(x,y,rg); if(!erase){ twk(x,y,12); if(tab!==RECENT||!recent.some(([m,s])=>m===curM&&s===shade[curM])) remember(); hold=setTimeout(press,490); } });
function rub(x,y){ const s=stroke,t=performance.now(),d=Math.hypot(x-s.px,y-s.py)*view.z,v=Math.min(1,d/Math.max(.004,(t-s.pt)/1000)/1.2); s.v+=(v-s.v)*.35; s.px=x; s.py=y; s.pt=t; s.still=false; if(s.h) s.k=keyAt(x,y); const f=FEEL[s.k]; Sound.move(f.n,x/SW0,s.v); Feel.move(s.k,s.v); s.a+=d; if(s.a>=f.d&&t-lastG>=22){ s.a=0; lastG=t; Sound.grain(f.n,x/SW0,s.v); Feel.grain(s.k,s.v); } } // sound and vibration come from the same grain of sand
cv.addEventListener('pointermove',e=>{ if(!touch.has(e.pointerId)) return; touch.set(e.pointerId,e); if(pinch&&touch.size===2){ const m=mid(); zoomAt(pinch.z*m.d/Math.max(20,pinch.d),m.x,m.y,pinch.px,pinch.py); return; } if(!stroke||e.pointerId!==stroke.id) return;
  if(!stroke.far&&Math.hypot(e.clientX-stroke.sx,e.clientY-stroke.sy)>9){ stroke.far=true; clearTimeout(hold); }
  const [x,y]=pos(e); finger.vx=finger.vx*.7+(x-finger.x)*18; finger.vy=finger.vy*.7+(y-finger.y)*18; const l=Math.hypot(finger.vx,finger.vy); if(l>1){ finger.vx/=l; finger.vy/=l; } finger.x=x; finger.y=y; if(!sensor){ tiltTo[0]=x/SW0-.5; tiltTo[1]=y-.5; }
  if(stroke.f){ twk(x,y,2); return; } rub(x,y); if(stroke.h){ if(stroke.k!=='e'&&Math.random()<.5) twk(x,y,1); return; } if(!erase) twk(x,y,2);
  const st=radius()*.42,L=Math.hypot(x-stroke.x,y-stroke.y),n=Math.floor(L/st); for(let i=1;i<=n;i++){ const k=i*st/L; dab(stroke.x+(x-stroke.x)*k,stroke.y+(y-stroke.y)*k,stroke.rg); } if(n){ stroke.x=x; stroke.y=y; } });
let kt; const lift=()=>{ stroke=null; finger.down=false; clearTimeout(hold); away(false); Sound.up(); Feel.up(); clearTimeout(kt); kt=setTimeout(keep,900); }; const up=e=>{ if(!touch.delete(e.pointerId)) return; if(touch.size<2) pinch=null; if(stroke&&e.pointerId===stroke.id) lift(); }; for(const n of ['pointerup','pointercancel','lostpointercapture']) cv.addEventListener(n,up);
cv.addEventListener('wheel',e=>{ e.preventDefault(); const [px,py]=pos(e); zoomAt(view.z*Math.exp(-e.deltaY*.0022),e.clientX,e.clientY,px,py); },{passive:false});
for(const n of ['touchstart','touchmove','gesturestart']) document.addEventListener(n,e=>{ if(e.target===cv||n==='gesturestart') e.preventDefault(); },{passive:false});
$('fit').onclick=()=>fly(1,SW0/2,.5);

/* ---------- Controls ---------- */
$('mats').innerHTML=TABS.map((m,i)=>`<button data-i="${i}"${m===RECENT?' hidden':''}><span class="jar"><i></i><canvas width="${SW}" height="${SW}"></canvas></span>${m===RECENT?'Recent':MATS[m].n}</button>`).join('');
const lifeRow=()=>ROW[curM], fauna=()=>alive()&&tab!==RECENT;
function shades(){ const f=fauna(); $('shades').className=f?'big':''; $('shades').innerHTML=(tab===RECENT?recent.map(([m,s])=>MATS[m].n+' shade '+(s+1)):f?lifeRow().map(i=>SEA[i][0]):MATS[curM].s.map((_,i)=>MATS[curM].n+' shade '+(i+1))).map((n,i)=>`<button data-i="${i}" aria-label="${n}"><canvas width="${SW}" height="${SW}"></canvas></button>`).join(''); $('shades').scrollLeft=0; swC=[...$('mats').querySelectorAll('canvas'),...$('shades').querySelectorAll('canvas')].map(c=>c.getContext('2d')); pend=false; }
function ui(){ const free=!erase&&!hand,on=tab===RECENT?recent.findIndex(([m,s])=>m===curM&&s===shade[curM]):alive()?lifeRow().indexOf(chosen[curM]):shade[curM]; [...$('mats').children].forEach((b,i)=>b.setAttribute('aria-pressed',TABS[i]===tab&&free)); [...$('shades').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===on&&free)); $('erase').setAttribute('aria-pressed',erase); $('hand').setAttribute('aria-pressed',hand); $('shades').hidden=!free; $('clear').hidden=!erase; $('note').hidden=!hand; $('size').hidden=hand; const d=[8,14,22][brush]; $('size').firstChild.style.cssText=`width:${d}px;height:${d}px`; $('size').setAttribute('aria-label','Brush size: '+['small','medium','large'][brush]); swT=0; }
function remember(){ if(alive()) return; const k=[curM,shade[curM]]; recent=[k,...recent.filter(([m,s])=>m!==k[0]||s!==k[1])].slice(0,8); $('mats').firstChild.hidden=false; Store.set('shimmer-recent',JSON.stringify(recent)); }
function pick(t){ tab=t; if(t===RECENT){ if(!recent.length) return pick(0); [curM,shade[recent[0][0]]]=recent[0]; } else curM=t; erase=hand=false; shades(); ui(); if(!window.HOLD&&pic){ samples(); } $('mats').children[TABS.indexOf(t)].scrollIntoView({block:'nearest',inline:'center',behavior:calm?'auto':'smooth'}); if(t===FISH) say('Tap the picture to let one swim'); if(t===WINGS) say('Tap the picture to let one fly'); }
const touchOf=e=>e.target.closest('button');
$('mats').onclick=e=>{ const b=touchOf(e); if(b){ Feel.play('pick'); pick(TABS[+b.dataset.i]); } };
$('shades').onclick=e=>{ const b=touchOf(e); if(!b) return; Feel.play('tap'); erase=hand=false; const i=+b.dataset.i; if(tab===RECENT){ curM=recent[i][0]; shade[curM]=recent[i][1]; } else if(alive()){ chosen[curM]=lifeRow()[i]; say(SEA[chosen[curM]][0],1300); } else shade[curM]=i; ui(); };
$('size').onclick=()=>{ Feel.play('tap'); brush=(brush+1)%3; ui(); say(['Small','Medium','Large'][brush]+' brush',1100); }; $('erase').onclick=()=>{ Feel.play('tap'); erase=!erase; hand=false; ui(); if(erase) say('Eraser: rub to wipe clean',1800); };
$('hand').onclick=()=>{ Feel.play('tap'); hand=!hand; erase=false; ui(); };
$('undo').onclick=()=>{ Feel.play('tap'); back(); keep(); }; $('clear').onclick=()=>{ snap(); drops=[]; sparks=[]; V.fill(0); fish.forEach(f=>f.die=true); dirty=true; fin=false; recount(); keep(); erase=false; ui(); say('Blank page. Undo brings it back'); };
$('ring').onclick=()=>{ Feel.play('tap'); const n=left(); if(!n) return say('Every shape is colored',1800); hint=1; say(n===1?'One shape left':`${n} shapes left`,2400); if(n<13) for(let c=(Math.random()*37)|0,k={};c<G.length;c+=37){ const g=G[c]; if(tot[g]>=60&&!done[g]&&(k[g]=(k[g]||0)+1)<9) twk(cx(c),cy(c),1); } };

/* ---------- Mood: sound, vibration, night light, sleep ---------- */
const saveMood=()=>Store.set('shimmer-mood',JSON.stringify(mood)), nap={end:0,min:0,out:false}, chips=(id,v)=>$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===String(v)));
function moods(){ $('snd').setAttribute('aria-checked',mood.snd); $('night').setAttribute('aria-checked',mood.night); chips('backs',mood.snd?mood.back:''); chips('vibs',mood.vib); chips('naps',nap.min); document.body.classList.toggle('night',mood.night); $('vibR').hidden=!Feel.can; const l=nap.end?Math.max(1,Math.ceil((nap.end-Date.now())/60000)):0; $('napN').textContent=l?`Everything fades out in ${l} min`:''; $('mood').classList.toggle('nap',!!l); }
const sleepNative=()=>{ const k=Sound.now||'',n=NATURE[k]||{n:0,v:0}; Native.send('sleep',{s:nap.end?Math.max(0,(nap.end-Date.now())/1000):0,k,n:n.n,v:n.v}); };
$('mood').onclick=()=>{ Feel.play('tap'); moods(); $('sheet').classList.add('on'); }; $('sheet').onclick=e=>{ if(e.target===$('sheet')||e.target===$('close')) $('sheet').classList.remove('on'); };
$('snd').onclick=()=>{ mood.snd=!mood.snd; Sound.toggle(pic&&pic.amb,mood.snd); saveMood(); moods(); Feel.play('tap'); };
$('night').onclick=()=>{ mood.night=!mood.night; saveMood(); moods(); Feel.play('tap'); };
$('backs').onclick=e=>{ const b=touchOf(e); if(!b) return; mood.back=b.dataset.v; if(!mood.snd){ mood.snd=true; Sound.toggle(pic&&pic.amb,true); } Sound.start(pic&&pic.amb); Sound.setBack(mood.back,pic?pic.amb:null); saveMood(); moods(); sleepNative(); Feel.play('tap'); };
$('vibs').onclick=e=>{ const b=touchOf(e); if(!b) return; mood.vib=Feel.level=+b.dataset.v; saveMood(); moods(); Feel.play('shape'); };
$('naps').onclick=e=>{ const b=touchOf(e); if(!b) return; nap.min=+b.dataset.v; nap.end=nap.min?Date.now()+nap.min*60000:0; doze(); moods(); sleepNative(); Feel.play('tap'); };
function doze(){ if(nap.out) return; const l=nap.end?(nap.end-Date.now())/1000:99,k=Math.max(0,Math.min(1,l/60)); $('dim').style.opacity=(1-k)*.94; Sound.volume(k); if(nap.end&&l<=0){ nap.out=true; nap.end=nap.min=0; keep(true); Sound.rest(); Feel.up(); $('sheet').classList.remove('on'); $('dim').classList.add('on'); Native.send('awake',{on:false}); } } // then the phone may lock itself
setInterval(()=>{ if(nap.end){ doze(); if($('sheet').classList.contains('on')) moods(); } },500);
$('dim').onclick=()=>{ nap.out=false; $('dim').classList.remove('on'); $('dim').style.opacity=0; Sound.volume(1); if(pic) Sound.start(pic.amb); moods(); Native.send('awake',{on:!!pic}); };
addEventListener('keydown',e=>{ if(!pic) return; if((e.ctrlKey||e.metaKey)&&e.key==='z'){ e.preventDefault(); $('undo').click(); } else if(e.key>='0'&&e.key<='9'&&!e.metaKey&&!e.ctrlKey) pick(TABS[e.key==='0'?10:+e.key]); });

/* ---------- Saved in this browser ---------- */
const pack=a=>{ let s='',c=0; while(c<a.length){ let n=1; while(c+n<a.length&&a[c+n]===a[c]) n++; s+=a[c].toString(36)+':'+n.toString(36)+','; c+=n; } return s; };
const unpack=(s,m)=>{ let c=0; for(const r of s.split(',')) if(r){ const [v,k]=r.split(':'),x=parseInt(v,36)||0,n=parseInt(k,36)||0; m.fill(colOf[x]?x:0,c,c+n); c+=n; } };
const read=id=>{ try{ return JSON.parse(Store.get(KEY+'-'+id)||'null'); }catch{ return null; } };
function thumb(){ const z={...view},f=fish; if(cssW<9) return ''; view.z=1; look(); render(); const k=cv.width/cssW,w=SW0*view.ppu*k,h=view.ppu*k,c=Object.assign(document.createElement('canvas'),{width:360,height:540}); c.getContext('2d').drawImage(cv,(cv.width-w)/2,(cv.height-h)/2,w,h,0,0,360,540); Object.assign(view,z); look(); return c.toDataURL('image/jpeg',.8); }
function keep(shot){ if(busy||!pic) return; clearTimeout(kt); settle(); const blank=!V.some(v=>v)&&!fish.some(f=>!f.die); try{ if(blank){ Store.del(KEY+'-'+pic.id); return; } const old=shot===true?null:read(pic.id); Store.set(KEY+'-'+pic.id,JSON.stringify({w:GW,h:GH,v:pack(V),f:fish.filter(f=>!f.die).map(f=>[+f.x.toFixed(4),+f.y.toFixed(4),f.i]),t:shot===true?thumb():old&&old.t||''})); }catch{} }

/* ---------- Gallery ---------- */
let laid=false; function cards(){ const box=$('cards'); if(!laid){ laid=true; box.innerHTML=[...new Set(PICS.map(p=>p.set))].map(n=>`<section><h2>${n}</h2><div class="set">${PICS.map((p,i)=>p.set===n?`<button data-i="${i}"><span class="pg"><canvas width="400" height="600"></canvas></span><b>${p.name}</b></button>`:'').join('')}</div></section>`).join('');
    const todo=[...box.querySelectorAll('button')], next=()=>{ const b=todo.shift(); if(!b) return; const p=PICS[+b.dataset.i],x=b.querySelector('canvas').getContext('2d'); x.setTransform(.6,0,0,.6,0,0); x.paper='#fffdf9'; x.ink='#9d89ca'; drawPicture(p,{lines:x}); setTimeout(next,0); }; next(); }
  box.querySelectorAll('button').forEach(b=>{ const p=PICS[+b.dataset.i],s=read(p.id),pg=b.firstChild,im=pg.querySelector('img'); if(im) im.remove(); if(s&&s.t&&s.t.startsWith('data:image/')){ const n=new Image(); n.src=s.t; n.alt=''; pg.append(n); } b.setAttribute('aria-label',p.name+(s?', in progress':', blank page')); }); }
function open(i){ pic=PICS[i]; So=[0,0]; Sh=[SW0,1]; Object.assign(view,{z:1,x:SW0/2,y:.5}); undo=[]; fish=[]; sparks=[]; meteors=[]; sweeps=[]; flight=null; zoomed=0; hint=0; live01=0; fin=false; hand=erase=false; $('undo').disabled=true; $('gal').hidden=true; $('work').style.visibility=''; resize(); build(); const s=read(pic.id); if(s&&s.w===GW&&s.h===GH){ unpack(s.v,V); for(const [x,y,k] of s.f||[]) addFish(x,y,k,true); dirty=true; recount(); if(!left()){ fin=hand=true; } } else { $('tip').className='on'; say('Pick a material, then rub inside a shape',9000); } for(const p of plants) p.g=matOf[V[p.c]]===3?1:0;
  ui(); Sound.start(pic.amb); Store.set('shimmer-last',pic.id); Native.send('awake',{on:true}); if(!window.HOLD) samples(); }
$('cards').onclick=e=>{ const b=e.target.closest('button'); if(b){ Feel.play('pick'); open(+b.dataset.i); } };
$('home').onclick=()=>{ Feel.play('tap'); keep(true); pic=null; Sound.rest(); Feel.up(); Store.del('shimmer-last'); Native.send('awake',{on:false}); untip(); $('work').style.visibility='hidden'; $('gal').hidden=false; cards(); };
document.addEventListener('visibilitychange',()=>{ if(document.hidden) keep(true); });

/* ---------- Wallpaper: the same picture in phone proportions, without the controls ---------- */
let dls=Native.on?{save:async o=>{ const b=await new Promise((r,x)=>{ const f=new FileReader(); f.onload=()=>r(f.result.split(',')[1]); f.onerror=x; f.readAsDataURL(o.data); }); if(!await Native.send('photo',{b64:b})) throw 0; }}:location.protocol==='file:'?{save:async o=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(o.data); a.download=o.filename; a.click(); }}:null,file=null; // the offline copy has no host to ask, so it saves by link
 if(window.claude&&claude.use) claude.use('downloads').then(d=>{ dls=d; if(file&&d) $('dl').hidden=false; }).catch(()=>{});
async function paper(w=1290,h=2796){ keep(true); const o={q,G,V,GW,GH,So,Sh,cw:cv.width,ch:cv.height}; busy=true; const grow=()=>{ for(const p of plants) p.g=matOf[V[p.c]]===3?1:0; }; try{ q=1; full=true; Sh=[SW0,SW0*h/w]; So=[0,(1-Sh[1])/2]; size(w,h); build(o); grow(); sparks=[]; meteors=[]; for(let i=0;i<30;i++) live(1/30); sparks.forEach(p=>p.t=p.life*(.3+.4*Math.random())); for(const f of fish) f.g=1; finger.glow=sel.k=0; for(let i=0;i<24;i++) simulate(); render(); return await new Promise(r=>cv.toBlob(r,'image/jpeg',.95)); }
  finally { const big={G,V,GW,GH,So,Sh}; full=false; q=o.q; So=o.So; Sh=o.Sh; size(o.cw,o.ch); build(big); V.set(o.V); busy=false; recount(); busy=true; dirty=true; grow(); for(let i=0;i<24;i++) simulate(); busy=false; render(); } }
$('save').onclick=async()=>{ $('out').classList.add('on'); $('outT').textContent='Making your wallpaper…'; $('outI').removeAttribute('src'); $('dl').hidden=true; await new Promise(r=>setTimeout(r,60)); try{ file=await paper(); if(!file) throw 0; if($('outI').dataset.u) URL.revokeObjectURL($('outI').dataset.u); $('outI').src=$('outI').dataset.u=URL.createObjectURL(file); $('dl').hidden=!dls; $('outT').textContent=dls?'Your wallpaper is ready':'Press and hold the picture to save it to Photos'; }catch(e){ $('outT').textContent='The wallpaper could not be made. Please try again'; } };
$('dl').onclick=async()=>{ try{ await dls.save({filename:'shimmer-'+pic.id+'.jpg',data:file}); $('outT').textContent=Native.on?'Saved to Photos':'Saved'; Feel.play('shape'); }catch(e){ if(e&&e.code!=='declined'){ if(Native.on) return $('outT').textContent='Shimmer may not add photos yet. Allow it in Settings, Apps, Shimmer, Photos'; $('dl').hidden=true; $('outT').textContent='Press and hold the picture to save it to Photos'; } } };
$('back').onclick=()=>$('out').classList.remove('on');

/* ---------- Tilting the phone moves the light ---------- */
const DM=window.DeviceMotionEvent; let base=null,perms=null; function orient(e){ if(e.beta===null||e.gamma===null) return; if(!base) base=[e.gamma,e.beta]; if(!sensor){ sensor=true; $('tilt').hidden=true; } base[0]+=(e.gamma-base[0])*.003; base[1]+=(e.beta-base[1])*.003; const c=v=>Math.max(-1,Math.min(1,v/35)); tiltTo[0]=c(e.gamma-base[0]); tiltTo[1]=c(e.beta-base[1]); }
const no=()=>{ $('tilt').hidden=true; say('Tilt is not available here'); }; $('tilt').onclick=async()=>{ keep(); try{ if(perms) await perms.request(['motion']); const O=window.DeviceOrientationEvent; if(O&&O.requestPermission) await O.requestPermission(); else if(DM&&DM.requestPermission) await DM.requestPermission(); addEventListener('deviceorientation',orient); setTimeout(()=>{ if(!sensor) no(); },1500); }catch{ no(); } };
window.shimmerTilt=(gamma,beta)=>orient({gamma,beta}); // the iPhone app sends the angles itself
if(!Native.on&&matchMedia('(pointer:coarse)').matches&&window.DeviceOrientationEvent){ if(window.claude&&claude.use) claude.use('permissions').then(async p=>{ perms=p; $('tilt').hidden=(p&&p.state?await p.state('motion'):'unavailable')==='unavailable'; }).catch(()=>{}); else $('tilt').hidden=false; }

let lost=false; cv.addEventListener('webglcontextlost',e=>{ e.preventDefault(); lost=true; }); cv.addEventListener('webglcontextrestored',()=>location.reload()); let rt; addEventListener('resize',()=>{ clearTimeout(rt); rt=setTimeout(()=>{ if(pic) resize(); },150); });
const parse=k=>{ try{ return JSON.parse(Store.get(k)||'null'); }catch{ return null; } };
function begin(){ const m=parse('shimmer-mood'),q=parse('shimmer-recent'); if(m) for(const k in mood) if(typeof m[k]===typeof mood[k]) mood[k]=m[k]; if(!NATURE[mood.back]&&mood.back!=='quiet') mood.back='pic'; if(Array.isArray(q)) recent=q.filter(k=>Array.isArray(k)&&MATS[k[0]]&&MATS[k[0]].s[k[1]]).slice(0,8); $('mats').firstChild.hidden=!recent.length;
  night=mood.night?1:0; Feel.level=mood.vib; Sound.setBack(mood.back,null); if(!mood.snd) Sound.toggle(null,false); moods(); cards(); shades(); ui(); requestAnimationFrame(t=>{ last=t; frame(t); }); if(Store.crashed){ const i=PICS.findIndex(p=>p.id===Store.get('shimmer-last')); if(i>=0) open(i); } Native.send('ready'); }
if(Native.on) Store.load().then(begin); else begin();
window.LC={ff(s){ for(let i=0;i<s*30;i++){ T+=1/30; step(1/30); } },sea:SEA,fill(rg,m,s=0){ for(let c=0;c<V.length;c++) if(!rg||G[c]===rg) V[c]=val(m,s); dirty=true; recount(); },mood,nap,press,celebrate,settle,left,doze,get done(){return done},get tot(){return tot},get fil(){return fil},get bb(){return bb},get hand(){return hand},get zoomed(){return zoomed},get live(){return live01},set live(v){live01=v;fin=!!v},get recent(){return recent},snapNow(){ snapN=2; },open,pick,addFish,paper,samples,render,twk,view,finger,get V(){return V},get G(){return G},get GW(){return GW},get fish(){return fish},get undo(){return undo},water:r=>Wtr[r],at};
}
