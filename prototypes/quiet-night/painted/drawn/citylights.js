// the page "City of Lights": every shape is a path and the way it is painted. Runs in a browser page; ink=true gives the outline only
window.city=function(c,ink,mats){ const MA=[]; let mm=''; const M=m=>{ mm=m; }; const x=c.getContext('2d'),K=c.width/667; x.setTransform(K,0,0,K,0,167*K); x.lineJoin=x.lineCap='round'; const INK='#2a1e3c',LW=2.5; let seed=7; const R=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
 const g=(y0,y1,...cs)=>{ const q=x.createLinearGradient(0,y0,0,y1); cs.forEach((c,i)=>q.addColorStop(i/(cs.length-1),c)); return q; }, gh=(x0,x1,...cs)=>{ const q=x.createLinearGradient(x0,0,x1,0); cs.forEach((c,i)=>q.addColorStop(i/(cs.length-1),c)); return q; }, rg=(X,Y,r,...cs)=>{ const q=x.createRadialGradient(X,Y,0,X,Y,r); cs.forEach((c,i)=>q.addColorStop(i/(cs.length-1),c)); return q; };
 // one shape: d path, f fill, inside(x): details of the painting, clip: only inside this path, lw
 const S=(d,f,inside,o={})=>{ const p=new Path2D(d); x.save(); if(o.clip) x.clip(new Path2D(o.clip)); if(mats){ if(f){ const m=o.m||mm; let i=MA.indexOf(m); if(i<0) i=MA.push(m)-1; x.fillStyle=`rgb(${i+1},0,0)`; x.fill(p); } x.restore(); return; } x.fillStyle=ink?'#fff':f; if(f) x.fill(p); if(!ink&&inside){ x.save(); x.clip(p); inside(x); x.restore(); } x.lineWidth=o.lw||LW; x.strokeStyle=ink?'#000':INK; if(!o.bare) x.stroke(p); x.restore(); };
 const poly=(...p)=>'M'+p.map(q=>q.map(v=>+v.toFixed(2)).join(' ')).join('L')+'z', col=(a,b,t,y,r=9)=>`M${a} ${y}V${t+r}Q${a} ${t} ${a+r} ${t}H${b-r}Q${b} ${t} ${b} ${t+r}V${y}z`;
 const wins=(x0,x1,y0,y1,dx,dy,cs,p=.6)=>()=>{ for(let y=y0;y<y1;y+=dy) for(let X=x0;X<x1;X+=dx) if(R()<p){ x.globalAlpha=.55+.45*R(); x.fillStyle=cs[R()*cs.length|0]; x.fillRect(X,y,dx*.55,dy*.45); } x.globalAlpha=1; };
 M('galaxy #6f7bff');
 // sky with the glow of the city
 S('M-20-190H690V1190H-20z',g(-167,860,'#0d1546','#1d2470','#45349a','#a0509f','#f0899a'),()=>{ x.fillStyle=rg(333,420,420,'rgba(150,140,255,.42)','rgba(120,110,240,0)'); x.fillRect(0,-167,667,1100); for(let i=0;i<150;i++){ x.globalAlpha=.3+.7*R(); x.fillStyle='#fff'; const r=.5+R()*R()*1.5; x.beginPath(); x.arc(R()*667,-167+R()*720,r,0,7); x.fill(); } x.globalAlpha=1; });
 // soft night clouds behind the towers
 M('cloud #d9c6ff'); const cloud=(X,Y,k,f)=>S(`M${X-95*k} ${Y}C${X-122*k} ${Y-34*k} ${X-72*k} ${Y-58*k} ${X-52*k} ${Y-38*k}C${X-40*k} ${Y-80*k} ${X+24*k} ${Y-80*k} ${X+34*k} ${Y-40*k}C${X+62*k} ${Y-60*k} ${X+112*k} ${Y-34*k} ${X+92*k} ${Y}z`,f);
 cloud(150,392,.8,g(330,392,'#c9b2f2','#8d74cf')); cloud(520,352,.8,g(290,352,'#c9b2f2','#8d74cf'));
 // fireworks: petals of light
 const burst=(X,Y,r,n,c1,c2,t=0)=>{ for(let i=0;i<n;i++){ const a=t+i*6.28318/n,q=(u,v)=>`${(X+u*Math.cos(a)-v*Math.sin(a)).toFixed(1)} ${(Y+u*Math.sin(a)+v*Math.cos(a)).toFixed(1)}`,L=r*(i%2?1:.78); S(`M${q(r*.27,0)}C${q(r*.5,-r*.03)} ${q(L*.8,-r*.115)} ${q(L,0)}C${q(L*.8,r*.115)} ${q(r*.5,r*.03)} ${q(r*.27,0)}z`,rg(X,Y,r,'#fff',c1,i%2?c2:c1),null,{m:(i%2?'glitter ':'sequins ')+c2}); if(i%2===0){ const [u,v]=q(r*1.02,0).split(' '); S(`M${u-5} ${v}a5 5 0 1 0 10 0a5 5 0 1 0-10 0z`,'#fff3c4',null,{m:'glow #fff4d6'}); } } S(`M${X-r*.17} ${Y}a${r*.17} ${r*.17} 0 1 0 ${r*.34} 0a${r*.17} ${r*.17} 0 1 0 ${-r*.34} 0z`,rg(X,Y,r*.2,'#fff','#ffe08a'),null,{m:'diamonds #fbe3c0'}); };
 burst(130,98,100,14,'#ff9ac2','#ff4f93'); burst(538,40,108,16,'#8fe9ff','#36b3f0',.1); burst(590,212,54,10,'#ffe39a','#ffb02e',.2);
 M('glow #ffe9a8'); for(const [X,Y,r] of [[40,-105,13],[232,-62,10],[222,232,11],[52,282,12],[424,-122,12],[640,-96,11],[446,196,10],[470,430,9],[300,-128,8]]) S(`M${X} ${Y-r}Q${X+r*.18} ${Y-r*.18} ${X+r} ${Y}Q${X+r*.18} ${Y+r*.18} ${X} ${Y+r}Q${X-r*.18} ${Y+r*.18} ${X-r} ${Y}Q${X-r*.18} ${Y-r*.18} ${X} ${Y-r}z`,'#fff6cf');
 const W=['#ffe9a8','#fff6d8','#ffcf6a','#bfe2ff'], B=870;
 // the far row of houses
 M('glass #6a5cc8'); const far=(a,b,t,f)=>S(poly([a,B],[a,t],[b,t],[b,B]),g(t,B,...f),wins(a+5,b-4,t+8,B,7,9,W,.5));
 far(150,196,640,['#4c4aa6','#6a5cb8']); far(470,512,668,['#4c4aa6','#6a5cb8']); far(196,232,700,['#5a4fae','#7a62bd']); far(436,474,716,['#5a4fae','#7a62bd']);
 // left: the tall one with bright ribs and a golden crown
 M('glass #4a58c8'); S(col(20,104,452,B,12),g(452,B,'#2f3a8e','#4a4fae','#5f58b6'),wins(26,100,515,B,8,10,W,.55));
 M('molten #eab43c'); S(col(20,104,452,508,12),g(452,508,'#fff0b8','#f0b23e'),()=>{ x.strokeStyle='rgba(150,84,20,.5)'; x.lineWidth=1.2; for(let X=26;X<104;X+=6){ x.beginPath(); x.moveTo(X,452); x.lineTo(X,508); x.stroke(); } });
 M('glow #ffe9a8'); for(const a of [36,57,78]) S(poly([a,508],[a+10,508],[a+10,B],[a,B]),g(508,B,'#fffbe6','#ffe08a'));
 M('glass #7f63d8'); S(col(104,158,560,B,20),g(560,B,'#3d3d9c','#6659b4'),wins(109,155,588,B,7,8,W,.7)); M('glow #cfe6ff'); for(const y of [600,652,704,756]) S(poly([104,y],[158,y],[158,y+13],[104,y+13]),'#d9ecff');
 // right: the sail and the crown
 M('glass #3f78d8'); S(`M506 ${B}V600Q512 470 592 420Q584 520 586 ${B}z`,g(420,B,'#3a57b8','#5a68c8','#6b62bd'),wins(510,586,470,B,8,10,W,.45)); M('crystal #8fe4ff'); S(`M548 ${B}V492Q566 446 592 420Q580 540 582 ${B}z`,g(420,B,'#b9f0ff','#5ec4e8','#3f8fd2'),()=>{ x.strokeStyle='rgba(20,50,120,.35)'; x.lineWidth=1.3; for(let y=430;y<B;y+=9){ x.beginPath(); x.moveTo(540,y); x.lineTo(600,y); x.stroke(); } });
 M('glass #7f63d8'); S(poly([596,B],[596,590],[654,590],[654,B]),g(590,B,'#3d3d9c','#6659b4'),wins(600,652,604,B,8,9,W,.6)); M('molten #eab43c'); S(`M596 590L604 546L614 578L625 512L636 578L646 546L654 590z`,g(512,590,'#fff3c0','#f3b53c')); M('glow #ffe9a8'); for(const y of [640,694,748]) S(poly([596,y],[654,y],[654,y+12],[596,y+12]),'#ffe7a0');
 // the tower: metal wings on the left, the bright face to the right
 M('molten #c9ccd8'); const T=850, metal=(a,b,t)=>S(col(a,b,t,T,8),gh(a,b,'#8f98c4','#eef1ff','#aab2da'),()=>{ for(let y=t+6;y<T;y+=6){ x.fillStyle='rgba(50,56,110,.34)'; x.fillRect(a,y,b-a,1.6); } });
 S('M333-158L339-92H327z','#f4f6ff'); S(col(318,348,-96,T,9),gh(318,348,'#a9b2dc','#fff','#a9b2dc'),()=>{ for(let y=-90;y<0;y+=6){ x.fillStyle='rgba(50,56,110,.3)'; x.fillRect(310,y,50,1.6); } });
 metal(212,242,620); metal(236,264,436); metal(258,286,258); metal(280,310,92);
 const steps=[[358,-34],[380,118],[402,296],[426,486],[450,668]], face=()=>{ let d=`M304 ${T}V-24Q304-34 314-34`; steps.forEach(([X,t],i)=>{ d+=`${i?`V${t}`:''}H${X-14}Q${X} ${t} ${X} ${t+14}`; }); return d+`V${T}z`; }, F=face(), right=y=>{ let r=358; for(const [X,t] of steps) if(y>=t) r=X; return r; };
 S(F,'#1b1f63'); const hx=h=>{ x.fillStyle=`hsl(${((h%360)+360)%360} 95% 58%)`; return x.fillStyle; }, HUE=(h,l=60)=>`hsl(${((h%360)+360)%360} 92% ${l}%)`, bands=[[-34,104],[116,282],[294,472],[484,654],[666,T]]; let n=0;
 for(const [y0,y1] of bands){ const clip=F, lim=`M290 ${y0}H470V${y1}H290z`, k=Math.round((y1-y0)/33), H=y1-y0, dir=bands.findIndex(b=>b[0]===y0)%2?-1:1, curve=(i)=>{ const p=[]; for(let X=286;X<=474;X+=6) p.push([X,y0+H*i/k+dir*(X-370)*.16+11*Math.sin(X*.045+i*1.05+y0)]); return p; };
   x.save(); x.clip(new Path2D(lim)); for(let i=-1;i<=k;i++){ const a=i<0?curve(0).map(([X])=>[X,y0-60]):curve(i), b=i>=k?curve(k).map(([X])=>[X,y1+60]):curve(i+1), h=205+(y0+H*(i+.5)/k)*.62; S(poly(...a,...b.reverse()),gh(300,460,HUE(h-16,66),HUE(h+18,56)),()=>{ x.fillStyle=gh(304,450,'rgba(255,255,255,.22)','rgba(255,255,255,0)','rgba(20,10,60,.16)'); x.fillRect(300,-50,170,920); },{clip,m:'show '+hx(h)}); n++; } x.restore(); }
 S(F,null,null,{lw:LW+.4}); // its edge again
 M('molten #eab43c'); for(const [y0,y1] of [[104,116],[282,294],[472,484],[654,666]]) S(poly([304,y0],[right(y0-1),y0],[right(y0-1),y1],[304,y1]),g(y0,y1,'#fff3c9','#f0b845'));
 // the old town at the foot, with arches
 M('sand #f0bfa0'); S(`M-10 ${B+22}V806H70V790H150V812H214V832H462V812H520V792H604V808H680V${B+22}z`,g(790,B+22,'#ffd9a0','#e79a5c'),()=>{ x.fillStyle=g(790,892,'rgba(255,250,210,.7)','rgba(255,220,150,0)'); x.fillRect(0,780,667,120); });
 M('glow #ffc98a'); for(const X of [14,46,84,116,170,236,274,312,350,388,426,484,538,570,622]) S(`M${X} ${B+22}V${B-12}Q${X+11} ${B-36} ${X+22} ${B-12}V${B+22}z`,rg(X+11,B+4,30,'#fff3b8','#ff9f45'));
 // the lake
 M('sea #1b78cc'); S(`M-10 ${B+16}H680V1190H-10z`,g(B+16,1167,'#7a63d8','#2f8fd6','#1fb6d2'),()=>{ for(let i=0;i<70;i++){ const y=B+24+R()*270,w=10+R()*46; x.globalAlpha=.16+.3*R(); x.fillStyle=['#ff9ad0','#ffe59a','#9ff0ff','#c9b0ff'][i&3]; x.fillRect(333+(R()-.5)*(260+y*.35),y,w,1.8); } x.globalAlpha=1; });
 M('pearl #f5e3c0'); S(`M-10 ${B+12}H680V${B+28}H-10z`,g(B+12,B+28,'#fff0cc','#d99a62'));
 // reflections as wide soft waves
 const wave=(y,h,f,a=0)=>{ let t='',b=''; for(let X=-20;X<=690;X+=10){ t+=`${X<0?'M':'L'}${X} ${(y+7*Math.sin(X*.021+a)).toFixed(1)}`; } for(let X=690;X>=-20;X-=10) b+=`L${X} ${(y+h+7*Math.sin(X*.021+a+.7)).toFixed(1)}`; S(t+b+'z',f,null,{m:a<1?'sea #19b4d0':'sea #5fe0cf'}); };
 wave(1032,44,g(1032,1080,'#58c8ea','#2f9fdc'),.4); wave(1110,90,g(1110,1190,'#3fd0d6','#1b9fc6'),1.9);
 // the fountain: bowls of water that open like a flower
 const Y=1016, jet=(a,h,w,f)=>{ M(Math.abs(a)>150?'diamonds #cfe3fa':Math.abs(a)>100?'opal #f7c9d6':'jelly #b792ff'); const s=a<0?-1:1,X=333; S(`M${X+s*6} ${Y}C${X+a*.25} ${Y-h*1.25} ${X+a*.85} ${Y-h*1.18} ${X+a} ${Y-6}C${X+a*.86-s*w*.4} ${Y-h*1.0+w} ${X+a*.36+s*w*.3} ${Y-h*.98+w} ${X+s*6} ${Y}z`,f); };
 M('sea #a9ecff'); S(`M118 ${Y+2}a215 26 0 1 0 430 0a215 26 0 1 0-430 0z`,rg(333,Y,215,'#e8fbff','#7fd6f2','#3fa4e0')); M('diamonds #dfe3f6'); S(`M196 ${Y}a137 15 0 1 0 274 0a137 15 0 1 0-274 0z`,rg(333,Y,140,'#ffffff','#a8ecff'));
 for(const s of [-1,1]){ jet(s*196,112,30,g(Y-120,Y,'#ffffff','#9be4ff')); jet(s*134,168,32,g(Y-170,Y,'#ffffff','#ffb3dc')); jet(s*70,216,30,g(Y-220,Y,'#ffffff','#c9b4ff')); }
 M('diamonds #fbe3c0'); S(`M322 ${Y}C324 ${Y-120} 318 ${Y-210} 333 ${Y-262}C348 ${Y-210} 342 ${Y-120} 344 ${Y}z`,g(Y-262,Y,'#ffffff','#ffe9a6'));
 // two palms with lights around their trunks
 const palm=(X,Y0,Y1,s,k)=>{ const top=[X+s*26,Y1]; const at=t=>[X+s*26*t*t,Y0+(Y1-Y0)*t], wd=t=>(15-6*t)*k; const L=[],Q=[]; for(let i=0;i<=16;i++){ const t=i/16,[a,b]=at(t); L.push([a-wd(t),b]); Q.push([a+wd(t),b]); } const TR=poly(...L,...Q.reverse()); M('wood #b97a42'); S(TR,gh(X-15,X+40,'#a4623c','#e0a066')); const m=9; for(let i=0;i<m;i+=1){ const t0=(i+.18)/m,t1=(i+.62)/m,[a,b]=at(t0),[c0,d]=at(t1),w0=wd(t0),w1=wd(t1); S(poly([a-w0-2,b],[a+w0+2,b-9*k],[c0+w1+2,d-9*k],[c0-w1-2,d]),'#fff0b0',null,{clip:TR,m:'sequins #ffd56a'}); }
   const [tx,ty]=top, leaf=(a,L,w,f,ma)=>{ M(ma); const c0=Math.cos(a),s0=Math.sin(a),q=(u,v)=>{ const dr=u*u/(L*2.3); return `${(tx+u*c0-v*s0).toFixed(1)} ${(ty+u*s0+v*c0+dr).toFixed(1)}`; }; S(`M${q(0,0)}C${q(L*.25,-w)} ${q(L*.7,-w)} ${q(L,0)}C${q(L*.7,w*.75)} ${q(L*.25,w*.75)} ${q(0,0)}z`,f,()=>{ x.strokeStyle='rgba(8,70,60,.45)'; x.lineWidth=1.3; for(let i=1;i<14;i++){ const u=L*i/14; for(const v of [-w,w]){ const [a1,b1]=q(u,0).split(' '),[a2,b2]=q(u+L*.09,v).split(' '); x.beginPath(); x.moveTo(a1,b1); x.lineTo(a2,b2); x.stroke(); } } }); };
   const fan=[2.75,.39,3.25,-.1,3.72,-.58,4.2,-1.06,4.71]; M('velvet #2fae86'); fan.forEach((a,i)=>leaf(a,(118-i%3*8)*k,17*k,g(ty-110*k,ty+90*k,i%2?'#8be39a':'#5fd0a0',i%2?'#1f9c78':'#128070'),i%2?'velvet #2fae86':'silk #5fca8a')); for(const [a,b] of [[-9,10],[9,11],[0,18]]) S(`M${tx+a*k-8*k} ${ty+b*k}a${8*k} ${8*k} 0 1 0 ${16*k} 0a${8*k} ${8*k} 0 1 0 ${-16*k} 0z`,rg(tx+a*k-2,ty+b*k-3,10*k,'#ffd98a','#e58a2c'),null,{m:'molten #d08a4a'}); };
 palm(52,1180,800,1,1.05); palm(615,1180,786,-1,1.05);
 return MA; };
