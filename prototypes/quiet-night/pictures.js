'use strict';
/* Colouring pages on a 667 x 1000 sheet. Every add() is one region; later ones cover earlier ones.
   deco draws thin lines without a region, water joins regions where fish may swim freely.
   Backgrounds reach far past the sheet, so a tall phone wallpaper has no empty bands. */
const PICS=(()=>{
  const W=667, f=n=>Math.round(n*10)/10, circ=(x,y,a,b=a)=>`M${f(x-a)} ${f(y)}a${f(a)} ${f(b)} 0 1 0 ${f(2*a)} 0a${f(a)} ${f(b)} 0 1 0 ${f(-2*a)} 0z`;
  const rect=(x,y,w,h)=>`M${x} ${y}h${w}v${h}h${-w}z`, rr=(x,y,w,h,r)=>`M${x+r} ${y}h${w-2*r}a${r} ${r} 0 0 1 ${r} ${r}v${h-2*r}a${r} ${r} 0 0 1 ${-r} ${r}h${2*r-w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2*r-h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const poly=p=>'M'+p.map(q=>f(q[0])+' '+f(q[1])).join('L')+'z';
  const sm=(p,closed=true)=>{ const n=p.length,g=i=>closed?p[(i+n)%n]:p[Math.max(0,Math.min(n-1,i))]; let s=`M${f(p[0][0])} ${f(p[0][1])}`; for(let i=0;i<(closed?n:n-1);i++){ const a=g(i-1),b=g(i),c=g(i+1),d=g(i+2); s+=`C${f(b[0]+(c[0]-a[0])/6)} ${f(b[1]+(c[1]-a[1])/6)} ${f(c[0]-(d[0]-b[0])/6)} ${f(c[1]-(d[1]-b[1])/6)} ${f(c[0])} ${f(c[1])}`; } return s+(closed?'z':''); };
  const rot=(x,y,a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)], put=(pts,x,y,a=0,s=1)=>pts.map(([u,v])=>{ const [i,j]=rot(u*s,v*s,a); return [x+i,y+j]; });
  const leaf=(x,y,len,wd,a)=>{ const q=put([[0,0],[len*.45,-wd],[len,0],[len*.45,wd]],x,y,a); return `M${q[0].map(f)}Q${q[1].map(f)} ${q[2].map(f)}Q${q[3].map(f)} ${q[0].map(f)}z`; };
  const star=(x,y,r,k=.5,n=5,a=-Math.PI/2)=>sm([...Array(n*2)].map((_,i)=>{ const q=i%2?r*k:r,b=a+i*Math.PI/n; return [x+Math.cos(b)*q,y+Math.sin(b)*q]; }));
  const blob=(x,y,r,s,e=.82)=>sm([...Array(18)].map((_,i)=>{ const a=i/18*6.2832,k=r*(1+.10*Math.sin(2*a+s)+.065*Math.sin(3*a+2*s)+.03*Math.sin(5*a+3*s)); return [x+Math.cos(a)*k,y+Math.sin(a)*k*e]; }));
  const land=g=>{ let s='M-300 '+f(g(-300)); for(let x=-290;x<=970;x+=10) s+=`L${x} ${f(g(x))}`; return s+'V1700H-300z'; };
  const cloud=(x,y,s)=>`M${f(x-90*s)} ${y}a${f(26*s)} ${f(26*s)} 0 0 1 ${f(8*s)} ${f(-51*s)}a${f(44*s)} ${f(44*s)} 0 0 1 ${f(72*s)} ${f(-22*s)}a${f(36*s)} ${f(36*s)} 0 0 1 ${f(66*s)} ${f(20*s)}a${f(27*s)} ${f(27*s)} 0 0 1 ${f(18*s)} ${f(53*s)}z`;
  const flower=(P,x,y,r,n,a=0)=>{ for(let i=0;i<n;i++){ const b=a+i/n*6.2832,w=r*Math.sin(Math.PI/n)*1.05; P.add(sm(put([[r*.2,0],[r*.55,-w*.85],[r*.88,-w*.6],[r,0],[r*.88,w*.6],[r*.55,w*.85]],x,y,b))); } P.add(circ(x,y,r*.27)); };
  const heart=(x,y,s)=>`M${x} ${f(y+s)}C${f(x-s*1.7)} ${f(y-s*.1)} ${f(x-s*.8)} ${f(y-s*1.3)} ${x} ${f(y-s*.4)}C${f(x+s*.8)} ${f(y-s*1.3)} ${f(x+s*1.7)} ${f(y-s*.1)} ${x} ${f(y+s)}z`;
  const tree=(P,x,y,s)=>{ P.add(rect(x-5*s,y-34*s,10*s,38*s)); P.add(circ(x,y-62*s,34*s,40*s)); };
  const BIG=rect(-300,-900,1267,2800), ss=u=>{ u=Math.max(0,Math.min(1,u)); return u*u*(3-2*u); };

  function room(P){
    P.add(BIG); // wall
    P.add('M-20 -900H687V172Q333 42 -20 172z'); P.add('M-20 -900H687V136Q333 6 -20 136z');
    const gy=x=>172+78*(1-((x-333)/330)**2); P.deco(sm([10,120,226,333,440,546,657].map(x=>[x,gy(x)]),false));
    for(let i=0;i<9;i++){ const x=57+i*69,y=gy(x)-2; P.add(i%2?heart(x,y+24,20):`M${x-23} ${f(y)}H${x+23}L${x} ${f(y+50)}z`); }
    // arched window
    P.add('M205 668V470A128 128 0 0 1 461 470V668z'); for(const m of [0,1]){ P.add('M328 364V462H229A104 104 0 0 1 328 364z',{mirror:m}); P.add(rect(229,472,99,84),{mirror:m}); P.add(rect(229,566,99,84),{mirror:m}); } P.add(rr(190,664,286,24,8));
    // curtains
    P.add(rr(112,318,443,13,6)); P.add(circ(108,324,14)); P.add(circ(559,324,14));
    for(const m of [0,1]){ P.add('M134 331H180C178 430 168 500 146 566C160 620 166 680 168 742H116C108 600 118 440 134 331z',{mirror:m}); P.add('M180 331H226C222 430 204 510 158 566C186 620 200 680 206 742H168C166 680 160 620 146 566C168 500 178 430 180 331z',{mirror:m}); P.add(rr(126,554,56,22,10),{mirror:m}); }
    // pictures
    P.add(rr(22,352,76,98,8)); P.add(rr(33,363,54,76,4)); P.add(heart(60,402,17)); P.add(circ(614,398,42)); P.add(circ(614,398,30)); P.add('M622 374a26 26 0 1 0 14 38a21 21 0 0 1 -14 -38z');
    P.add(rect(-300,742,1267,28)); P.add(rect(-300,770,1267,1200));
    P.add(circ(333,900,262,78)); P.add(circ(333,900,214,61)); P.add(circ(333,900,158,43));
    // plant
    for(const [a,l,w] of [[-2.75,92,24],[-.40,92,24],[-2.35,120,26],[-.80,118,26],[-1.95,140,26],[-1.15,138,26],[-1.57,158,27]]) P.add(leaf(62,712,l,w,a)); P.add('M22 706H102L92 806H32z'); P.add(rr(16,698,92,24,8));
    // side table
    P.add(rect(548,712,11,118)); P.add(rect(628,712,11,118)); P.add(rr(532,700,124,18,8)); P.deco('M594 640C592 610 578 596 566 584M594 640C594 606 596 590 598 562M594 640C598 612 612 602 628 590');
    P.add(leaf(594,634,44,10,-.5)); P.add(leaf(594,634,44,10,-2.6)); for(const [x,y,a] of [[562,580,-.35],[598,556,0],[632,586,.4]]) P.add(sm(put([[0,14],[-17,2],[-15,-18],[-6,-8],[0,-22],[6,-8],[15,-18],[17,2]],x,y,a)));
    P.add('M576 632H612C608 648 624 660 624 678C624 692 612 700 594 700C576 700 564 692 564 678C564 660 580 648 576 632z'); P.add('M566 668Q594 680 622 668L624 682Q594 694 564 682z');
    // sleeping cat
    P.add(sm([[418,900],[452,880],[470,846],[458,824],[444,834],[446,858],[424,874],[398,880]])); P.add(circ(350,872,86,44)); P.add('M228 842L226 804L256 822z'); P.add('M296 820L322 800L322 840z'); P.add(circ(276,852,48,40)); P.add('M268 860H284Q283 867 276 870Q269 867 268 860z'); P.deco('M246 850q8 8 16 0M290 850q8 8 16 0M276 870q-3 9 -12 6M276 870q3 9 12 6M240 866l-24 -4M240 872l-24 5M312 866l24 -4M312 872l24 5');
  }
  const coast=x=>1000*(.700-.165*ss(x/W)+.012*Math.sin(x/1000*9+1));
  function lagoon(P){
    const w={water:1}; P.add(BIG,w); P.add(blob(438,215,192,1,.86),w); P.add(blob(442,211,138,1.5,.84),w); P.add(blob(450,207,84,2.1,.8)); P.add(blob(112,420,88,4,.78),w); P.add(blob(116,418,40,4.6,.78));
    const palm=(x,y,r,n,a)=>{ for(let i=0;i<n;i++) P.add(leaf(x,y,r*(i%2?.86:1),r*.30,a+i/n*6.2832)); P.add(circ(x,y,r*.16)); }; palm(424,196,56,7,.2); palm(486,222,42,6,.5); P.add(star(114,416,24,.5));
    P.add('M146 74Q226 46 304 100Q226 154 146 126Q136 100 146 74z'); P.add('M158 84Q222 64 284 100Q222 136 158 116z'); P.add(poly([[180,79],[196,76],[196,124],[180,121]])); P.add(poly([[222,75],[236,78],[236,122],[222,125]]));
    for(const [x,y,r,s] of [[318,402,24,1],[350,420,17,3],[606,420,22,5]]) P.add(blob(x,y,r,s,.8));
    P.add(land(x=>coast(x)-112+16*Math.sin(x/90)),w); P.add(land(x=>coast(x)-52+10*Math.sin(x/77+2)),w); P.add(land(coast)); P.add(land(x=>coast(x)+34+4*Math.sin(x/66)));
    const umb=(x,y,r,n,a)=>{ for(let i=0;i<n;i++){ const p=a+i/n*6.2832,q=a+(i+1)/n*6.2832,m=(p+q)/2; P.add(`M${x} ${y}L${f(x+Math.cos(p)*r)} ${f(y+Math.sin(p)*r)}Q${f(x+Math.cos(m)*r*1.0)} ${f(y+Math.sin(m)*r*1.0)} ${f(x+Math.cos(q)*r)} ${f(y+Math.sin(q)*r)}z`); } P.add(circ(x,y,r*.14)); };
    const T=(x0,x1)=>poly(put([[x0,-46],[x1,-46],[x1,46],[x0,46]],352,840,-.32)); [[-92,-62],[-62,-20],[-20,20],[20,62],[62,92]].forEach(([a,b])=>P.add(T(a,b))); P.add(sm(put([[58,-34],[86,-32],[88,32],[58,34]],352,840,-.32)));
    umb(500,742,104,10,.1); umb(108,890,76,8,.3); P.add(star(566,900,42,.48,5,-1.2)); P.add(star(236,948,26,.5,5,-.8));
    P.add(circ(452,936,34)); P.add('M452 902Q424 936 452 970Q440 936 452 902z'); P.add('M452 902Q480 936 452 970A34 34 0 0 0 452 902z'); const sh=(x,y,r,a)=>{ for(let i=0;i<5;i++){ const p=a-1+i*.4,q=p+.4; P.add(`M${x} ${y}L${f(x+Math.cos(p)*r)} ${f(y+Math.sin(p)*r)}Q${f(x+Math.cos(p+.2)*r*1.16)} ${f(y+Math.sin(p+.2)*r*1.16)} ${f(x+Math.cos(q)*r)} ${f(y+Math.sin(q)*r)}z`); } }; sh(630,850,46,-1.9); sh(232,812,38,-1.3);
  }
  function bay(P){
    P.add(BIG); for(const [x,y,r] of [[70,120,20],[168,64,13],[250,150,15],[120,232,14],[594,74,16],[40,318,12],[640,300,13]]) P.add(star(x,y,r,.42)); P.add(circ(420,214,150)); P.add(circ(420,214,118)); P.add(circ(420,214,84)); P.add(circ(392,190,16)); P.add(circ(446,232,22)); P.add(circ(436,176,10));
    P.add(cloud(230,306,1.05)); P.add(cloud(590,268,.8)); P.add(cloud(520,336,.62));
    const pk=(x,y,w)=>{ const s=(k,l)=>`M${x-w} 540C${x-w*.55} ${f(540-(540-y)*.35)} ${x-w*.25} ${y} ${x} ${y}S${x+w*.55} ${f(540-(540-y)*.35)} ${x+w} 540z`; P.add(s()); P.add(`M${f(x-w*.30)} ${f(y+44)}C${f(x-w*.18)} ${f(y+8)} ${f(x-w*.1)} ${y} ${x} ${y}S${f(x+w*.18)} ${f(y+8)} ${f(x+w*.30)} ${f(y+44)}L${f(x+w*.16)} ${f(y+34)}L${f(x+w*.06)} ${f(y+58)}L${f(x-w*.08)} ${f(y+36)}L${f(x-w*.18)} ${f(y+60)}z`); }; pk(560,376,190); pk(330,410,170); pk(140,340,230);
    P.add(rect(-300,540,1267,1200),{water:1}); [[560,38],[582,62],[606,50],[632,84],[660,70],[690,100]].forEach(([y,w],i)=>P.add(`M${420-w} ${y}Q420 ${y-14-i} ${420+w} ${y}Q420 ${y+14+i} ${420-w} ${y}z`,{water:1}));
    P.add('M518 610H640L618 640H540z'); P.add('M574 604V480C610 520 626 560 628 604z'); P.add('M566 604V500C544 540 532 570 526 604z'); P.add('M574 480L604 470L574 462z');
    P.add('M-40 560C60 556 170 600 268 664C180 690 60 690 -40 684z'); P.add('M74 566L84 430H128L138 582z'); P.add('M78 522L81 478H131L134 522z'); P.add(rr(76,416,60,16,5)); P.add(rect(88,384,36,32)); P.add('M80 386L106 352L132 386z'); P.add(rr(99,540,16,30,7));
    P.add(land(x=>806-128*ss((x+10)/680)+10*Math.sin(x/106))); tree(P,470,726,1.05); tree(P,540,708,1.3); tree(P,632,700,1.1); P.add(rect(352,712,84,62)); P.add('M338 716L394 664L450 716z'); P.add(rr(384,736,20,38,6)); P.add(rect(360,728,16,16)); P.add(rect(412,728,16,16)); P.add(rect(414,672,13,30));
    P.add(land(x=>790+72*ss(x/667)-10*Math.sin(x/106))); for(const [x,y,l,a] of [[96,930,70,-.5],[96,930,70,-2.6],[300,960,74,-.45],[300,960,74,-2.7],[520,950,72,-.5],[520,950,72,-2.65]]) P.add(leaf(x,y,l,15,a)); flower(P,96,862,54,6,.3); flower(P,300,890,60,7,.1); flower(P,522,908,52,6,.5);
  }
  function butterfly(P){
    P.add(BIG); P.add(circ(333,430,300)); P.add(circ(333,430,262)); flower(P,72,96,54,5,-.3); flower(P,596,92,54,5,.3);
    for(const m of [0,1]){ const o={mirror:m}; P.add('M345 414C372 262 500 160 612 178C672 196 650 332 596 404C540 462 430 476 345 446z',o); P.add('M362 402C388 300 462 232 518 214C504 290 446 362 362 402z',o); P.add('M536 210C594 190 632 212 616 284C566 294 508 322 468 348C508 302 528 256 536 210z',o); P.add('M612 304C602 346 582 384 554 408C500 426 430 430 384 426C450 390 532 326 612 304z',o);
      P.add('M345 454C430 472 548 482 568 548C584 628 506 716 438 700C388 676 350 566 345 478z',o); P.add('M362 478C420 488 480 492 506 504C484 544 430 566 394 570C374 540 364 508 362 478z',o); P.add('M522 514C556 536 554 596 524 644C482 626 442 596 410 582C462 568 506 548 522 514z',o); P.add('M402 596C440 616 482 644 510 660C482 690 450 690 430 676C412 652 404 622 402 596z',o);
      for(const [x,y,r] of [[580,238,17],[560,268,9],[590,346,12],[470,268,15],[440,310,9],[528,578,16],[504,612,9],[454,656,11],[440,518,13]]) P.add(circ(x,y,r),o); P.add(circ(392,282,10),o); P.deco('M340 372C348 330 366 304 388 290',o); }
    P.add(circ(333,604,11,26)); P.add(circ(333,560,14,28)); P.add(circ(333,510,17,32)); P.add(circ(333,446,21,44)); P.add(circ(333,388,21)); P.deco('M325 386h.1M341 386h.1');
    for(const [x,y,l,a] of [[130,800,120,-2.2],[130,820,120,-.7],[333,840,130,-2.3],[333,840,130,-.85],[540,810,120,-2.4],[540,820,120,-.9],[230,940,110,-1.9],[440,940,110,-1.2]]) P.add(leaf(x,y,l,26,a)); flower(P,118,852,92,7,.1); flower(P,552,852,92,7,.35); flower(P,335,884,104,9,.2);
  }
  function shell(P){
    const w={water:1}; P.add(BIG,w); P.add(land(x=>150+18*Math.sin(x/70)),w); P.add(land(x=>300+22*Math.sin(x/84+2)),w); for(const [x,y,r] of [[90,210,30],[140,150,15],[70,130,11],[560,190,34],[612,128,18],[520,120,12],[600,260,13],[110,300,12]]) P.add(circ(x,y,r));
    for(const [x,h,b] of [[40,420,26],[92,340,-22],[150,250,18],[628,440,-26],[576,350,22],[520,240,-16]]) P.add(sm([[x-15,860],[x-15+b,860-h*.35],[x-12-b,860-h*.7],[x,860-h],[x+12-b*.6,860-h*.66],[x+16+b,860-h*.33],[x+16,860]]));
    P.add(land(x=>778-20*Math.sin(x/105)));
    const X=333,Y=742,n=9; const A=i=>-Math.PI+.30+i*(Math.PI-.60)/n, pt=(a,r)=>[X+Math.cos(a)*r,Y+Math.sin(a)*r]; P.add(sm([[232,742],[250,706],[416,706],[434,742],[420,778],[246,778]]));
    for(let i=0;i<n;i++){ const p=A(i),q=A(i+1),m=(p+q)/2,R=330-34*Math.abs(m+Math.PI/2),e=(a,r)=>pt(a,r).map(f).join(' '); P.add(`M${e(p,34)}L${e(p,R)}Q${e(m,R*1.15)} ${e(q,R)}L${e(q,34)}z`); P.add(`M${e(p,34)}L${e(p,R*.76)}Q${e(m,R*.86)} ${e(q,R*.76)}L${e(q,34)}z`); P.add(`M${e(p,34)}L${e(p,R*.46)}Q${e(m,R*.53)} ${e(q,R*.46)}L${e(q,34)}z`); }
    P.add(circ(X,762,64)); P.add(circ(310,742,18,14)); for(const [x,y,r] of [[214,832,24],[262,858,17],[178,866,14],[440,846,21],[484,868,15],[404,872,12]]) P.add(circ(x,y,r)); P.add(star(98,890,58,.46,5,-1.3)); P.add(circ(98,890,13)); P.add(star(580,900,50,.46,5,-1.8)); P.add(circ(580,900,11));
    [[330,928,52],[330,932,36],[330,936,20]].forEach(([x,y,r])=>P.add(circ(x,y,r,r*.72)));
  }
  function balloon(P){
    P.add(BIG); for(let i=0;i<10;i++) P.add(leaf(92+Math.cos(i*.628)*52,150+Math.sin(i*.628)*52,38,9,i*.628)); P.add(circ(92,150,44)); P.add(cloud(560,420,.9)); P.add(cloud(96,360,.8)); P.add(cloud(230,70,.6)); P.add(cloud(590,86,.55));
    const env=(x,y,s,k)=>{ const X=u=>f(x+u*s*k),Z=v=>f(y+v*s); return `M${x} ${Z(-225)}C${X(190)} ${Z(-225)} ${X(228)} ${Z(-60)} ${X(208)} ${Z(38)}C${X(188)} ${Z(130)} ${X(88)} ${Z(205)} ${X(52)} ${Z(268)}H${X(-52)}C${X(-88)} ${Z(205)} ${X(-188)} ${Z(130)} ${X(-208)} ${Z(38)}C${X(-228)} ${Z(-60)} ${X(-190)} ${Z(-225)} ${x} ${Z(-225)}z`; };
    const bal=(x,y,s,ks)=>{ for(const k of ks) for(const h of [0,1]) P.add(env(x,y,s,k),{clip:rect(h?x:x-900,y-900,900,1800),soft:1}); P.add(env(x,y,s,.15)); };
    bal(340,360,1,[1,.74,.44]); const clip=env(340,360,1,1); for(let i=0;i<8;i++){ const x=340+(i-3.5)*58,y=404-18*((i-3.5)/3.5)**2; P.add(poly([[x,y-34],[x+27,y],[x,y+34],[x-27,y]]),{clip}); } P.add(circ(340,232,40)); P.add(star(340,232,27,.48)); P.add('M288 628H392L380 664H300z');
    P.deco('M300 664L304 716M380 664L376 716M340 664V716'); P.add(rr(294,720,92,66,12)); P.add(rr(286,708,108,20,9)); P.add(heart(340,754,14)); bal(566,226,.34,[1,.6]); P.add('M550 318H582L578 330H554z'); P.deco('M556 330V342M576 330V342'); P.add(rr(552,342,28,20,5));
    P.add(land(x=>800+44*Math.sin(x/120+.4))); P.add(land(x=>862+34*Math.sin(x/96+2.6))); tree(P,70,880,1.0); tree(P,136,892,1.25); tree(P,592,848,1.1); P.add(rect(470,826,72,52)); P.add('M458 830L506 786L554 830z'); P.add(rr(496,848,20,30,6)); P.add(land(x=>934+22*Math.sin(x/130+1))); for(let i=0;i<6;i++) flower(P,56+i*112,952+(i%2)*14,26,5,i);
  }
  /* ---------- second set ---------- */
  const w={water:1}, cap=(x,y,l,r,a)=>{ const q=put([[0,-r],[l,-r],[l,r],[0,r]],x,y,a).map(p=>p.map(f).join(' ')); return `M${q[0]}L${q[1]}A${r} ${r} 0 0 1 ${q[2]}L${q[3]}A${r} ${r} 0 0 1 ${q[0]}z`; };
  const oval=(x,y,a,b,t=0,n=20)=>sm(put([...Array(n)].map((_,i)=>[Math.cos(i/n*6.2832)*a,Math.sin(i/n*6.2832)*b]),x,y,t));
  const coral=(P,x,y,s,k=0)=>{ for(const [dx,l,a] of [[-34,70,-2.0],[34,72,-1.15],[-16,112,-1.78],[17,104,-1.36],[0,140,-1.57]]) P.add(cap(x+dx*s*.55,y,l*s,11*s,a+.05*k)); };
  const fishy=(P,x,y,s,d=1)=>{ const q=p=>p.map(([u,v])=>[x+u*s*d,y+v*s]); P.add(sm(q([[-34,0],[-64,-26],[-56,0],[-64,26]]))); P.add(sm(q([[-6,-22],[8,-40],[20,-20]]))); P.add(sm(q([[42,0],[26,-20],[0,-25],[-28,-13],[-40,0],[-28,13],[0,25],[26,20]]))); P.add(sm(q([[8,-24],[0,-10],[0,10],[8,24],[-6,24],[-12,10],[-12,-10],[-6,-24]]))); P.add(circ(x+26*s*d,y-4*s,4.5*s)); };
  const bubbles=(P,a)=>a.forEach(([x,y,r])=>P.add(circ(x,y,r))), stars=(P,a)=>a.forEach(([x,y,r])=>P.add(star(x,y,r,.45)));

  function turtle(P){
    P.add(BIG,w); P.add(land(x=>140+16*Math.sin(x/80)),w); P.add(land(x=>330+22*Math.sin(x/95+1)),w); bubbles(P,[[90,240,24],[132,196,12],[70,186,9],[590,120,20],[556,84,11],[612,76,8],[600,640,17],[566,676,9]]); fishy(P,150,92,1); fishy(P,520,250,.8,-1); fishy(P,86,560,.75);
    P.add(land(x=>850+16*Math.sin(x/70))); coral(P,92,872,1.25); coral(P,590,880,1.45,1); coral(P,470,884,.8,-1);
    const X=338,Y=470,A=-.42,T=p=>put(p,X,Y,A), t=p=>P.add(sm(T(p)));
    for(const m of [1,-1]){ const M=p=>p.map(([u,v])=>[u,v*m]); t(M([[92,96],[138,130],[128,206],[64,276],[6,300],[26,236],[30,170],[48,116]])); t(M([[-128,86],[-150,120],[-206,152],[-236,140],[-214,104],[-172,62]]));
      for(const [u,v,r] of [[92,146,15],[96,190,14],[70,224,13],[58,176,12],[36,262,11],[-170,112,12],[-204,130,9]]) { const [a,b]=T([[u,v*m]])[0]; P.add(blob(a,b,r,u,.9)); } }
    t([[-176,0],[-222,-10],[-236,0],[-222,10]]); t([[150,-44],[206,-50],[258,-34],[276,0],[258,34],[206,50],[150,44]]); for(const [u,v,r] of [[222,0,14],[196,-24,10],[196,24,10],[240,-20,8],[240,20,8]]){ const [a,b]=T([[u,v]])[0]; P.add(circ(a,b,r)); } P.deco('M'+T([[262,-22]])[0].join(' ')+'h.1M'+T([[262,22]])[0].join(' ')+'h.1');
    const E=(k,a)=>[Math.cos(a)*186*k,Math.sin(a)*146*k]; for(let i=0;i<20;i++){ const a=i/20*6.2832,b=(i+1)/20*6.2832; P.add(poly(T([E(1,a),E(1.01,(a+b)/2),E(1,b),E(.8,b),E(.8,a)]))); }
    const clip=oval(X,Y,149,117,A); P.add(clip); for(const [u,v] of [[0,0],[-88,0],[88,0],[-44,-76],[44,-76],[-44,76],[44,76],[132,-76],[132,76],[-132,-76],[-132,76]]) P.add(poly(T([...Array(6)].map((_,i)=>[u+Math.cos(i*1.0472+.5236)*50.8,v+Math.sin(i*1.0472+.5236)*50.8]))),{clip});
    P.add(star(240,930,32,.48)); [[330,946,26],[330,950,14]].forEach(([x,y,r])=>P.add(circ(x,y,r,r*.7)));
  }
  function mermaid(P){
    P.add(BIG); P.add(circ(500,170,104)); P.add(circ(500,170,76)); P.add(circ(478,150,13)); P.add(circ(520,192,17)); stars(P,[[70,90,20],[180,50,13],[150,170,15],[300,86,14],[616,330,13],[60,300,14],[600,46,12]]); P.add(cloud(130,400,.85)); P.add(cloud(590,290,.7));
    P.add(land(x=>600+10*Math.sin(x/60)),w); P.add(land(x=>668+14*Math.sin(x/74+2)),w);
    const cx=y=>333+46*Math.sin((y-380)/150), hw=y=>34+92*ss((y-380)/420), L=[],R=[]; for(let y=380;y<=1000;y+=62){ L.push([cx(y)-hw(y),y]); R.unshift([cx(y)+hw(y),y]); }
    for(const m of [1,-1]){ const q=p=>p.map(([u,v])=>[333+u*m,v]); P.add(sm(q([[2,392],[26,330],[92,262],[186,214],[276,206],[246,262],[214,318],[150,366],[70,396]]))); P.add(sm(q([[34,352],[96,288],[180,240],[240,226],[190,268],[110,326]]))); P.add(sm(q([[52,374],[128,328],[196,282],[208,296],[150,348],[86,382]]))); P.add(leaf(333+m*20,392,96,18,m>0?-1.05:-2.09)); }
    const clip=sm([...L,...R]); P.add(clip); for(let j=0,y=430;y<900;y+=33,j++) for(let i=-3;i<=3;i++){ const x=cx(y)+(i+(j%2)*.5)*48; if(Math.abs(x-cx(y))<hw(y)+20) P.add(circ(x,y,28,32),{clip}); }
    for(let i=-2;i<=2;i++) P.add(circ(cx(400)+i*19,398+Math.abs(i)*-3,10));
    P.add(land(x=>796+22*Math.sin(x/62+.6)),w); P.add(land(x=>856+20*Math.sin(x/70+2.4)),w); P.add(land(x=>924+14*Math.sin(x/58)),w);
    for(const [x,y,r] of [[190,740,13],[164,706,9],[214,700,7],[474,744,14],[506,708,10],[456,690,7]]) P.add(`M${x} ${f(y-r*1.7)}Q${f(x+r*1.5)} ${y} ${x} ${f(y+r)}Q${f(x-r*1.5)} ${y} ${x} ${f(y-r*1.7)}z`); fishy(P,96,920,.7); fishy(P,574,954,.7,-1);
  }
  function jelly(P){
    P.add(BIG,w); P.add(land(x=>240+20*Math.sin(x/88+1)),w); P.add(land(x=>520+22*Math.sin(x/80)),w); bubbles(P,[[70,120,22],[108,82,11],[612,470,18],[580,430,9],[48,560,14],[330,60,12],[366,34,7]]);
    const J=(x,y,s,n,ph)=>{ const g=(u,v)=>[x+u*s,y+v*s]; for(let i=0;i<n;i++){ const u=(i-(n-1)/2)*(230/n),l=150+110*hsh(i+ph),A=[],B=[]; for(let k=0;k<=7;k++){ const v=20+l*k/7,o=u*(1-.25*k/7)+15*Math.sin(k*.95+i*1.7+ph); A.push(g(o-9*(1-k/10),v)); B.unshift(g(o+9*(1-k/10),v)); } P.add(sm([...A,...B])); }
      for(const u of [-34,0,34]){ const A=[],B=[]; for(let k=0;k<=8;k++){ const v=16+k*27,o=u+12*Math.sin(k*.8+u),q=(17+6*Math.cos(k*2.2))*(1-k/11); A.push(g(o-q,v)); B.unshift(g(o+q,v)); } P.add(sm([...A,...B])); }
      const at=(u,v)=>g(u,v).map(f).join(' '); let sc=''; for(let i=0;i<8;i++) sc+=`Q${at(132-33*i-16.5,62)} ${at(132-33*(i+1),26)}`; P.add(`M${at(-132,26)}C${at(-150,-172)} ${at(150,-172)} ${at(132,26)}${sc}z`); const clip=`M${at(-126,14)}C${at(-140,-162)} ${at(140,-162)} ${at(126,14)}z`;
      P.add(`M${at(-126,14)}C${at(-140,-162)} ${at(140,-162)} ${at(126,14)}Q${at(0,46)} ${at(-126,14)}z`); for(const k of [.72,.40]) P.add(`M${at(-126*k,20)}C${at(-140*k,-164)} ${at(140*k,-164)} ${at(126*k,20)}Q${at(0,46)} ${at(-126*k,20)}z`); for(const [u,v,r] of [[0,-76,13],[-62,-52,10],[62,-52,10],[-98,-16,9],[98,-16,9]]) P.add(circ(...g(u,v),r*s)); };
    J(350,300,1.22,9,1); J(120,560,.58,6,4); J(560,650,.66,6,7); P.add(land(x=>880+14*Math.sin(x/64))); coral(P,90,906,1.1); coral(P,330,912,.9,1); coral(P,590,910,1.2,-1); P.add(star(206,948,30,.5)); P.add(star(462,952,26,.5)); fishy(P,300,820,.7); fishy(P,430,780,.55,-1);
  }
  const hsh=n=>{ const s=Math.sin(n*127.1+3.7)*43758.5453; return s-Math.floor(s); };
  function koi(P){
    P.add(BIG,w); for(const [x,y,r] of [[210,300,150],[470,720,170]]) for(const k of [1,.72,.44]) P.add(circ(x,y,r*k,r*k*.94),w);
    const pad=(x,y,r,a)=>{ const n=7,s=.42; for(let i=0;i<n;i++){ const p=a+s+i*(6.2832-2*s)/n,q=a+s+(i+1)*(6.2832-2*s)/n,m=(p+q)/2; P.add(`M${x} ${y}L${f(x+Math.cos(p)*r)} ${f(y+Math.sin(p)*r)}Q${f(x+Math.cos(m)*r*1.13)} ${f(y+Math.sin(m)*r*1.13)} ${f(x+Math.cos(q)*r)} ${f(y+Math.sin(q)*r)}z`); } };
    pad(110,110,92,.6); pad(566,130,112,2.4); pad(88,860,112,-.6); pad(590,900,88,3.6); pad(604,470,64,2.8); pad(58,520,58,.2);
    const lotus=(x,y,r)=>{ for(const [n,k,a] of [[10,1,0],[8,.74,.3],[6,.48,.1]]) for(let i=0;i<n;i++) P.add(leaf(x+Math.cos(a+i/n*6.2832)*r*.10,y+Math.sin(a+i/n*6.2832)*r*.10,r*k*.92,r*k*.40,a+i/n*6.2832)); P.add(circ(x,y,r*.17)); }; lotus(566,130,74); lotus(96,866,70);
    const K=(x,y,a,s,b)=>{ const T=p=>put(p,x,y,a,s),t=(p,o)=>P.add(sm(T(p)),o),B=(u,v)=>[u,v+b*Math.cos(u/90)]; for(const m of [1,-1]){ t([B(52,m*28),B(34,m*70),B(-4,m*92),B(6,m*56),B(18,m*30)]); t([B(-50,m*20),B(-74,m*48),B(-96,m*52),B(-82,m*18)]); } t([B(-128,0),B(-178,-34),B(-230,-52),B(-204,-14),B(-206,6),B(-236,46),B(-180,30)]);
      const o=[B(128,0),B(108,-26),B(60,-38),B(0,-36),B(-70,-22),B(-134,-6),B(-134,6),B(-70,22),B(0,36),B(60,38),B(108,26)]; const clip=sm(T(o)); P.add(clip); for(const [u,v,r] of [[82,-14,30],[14,20,34],[-46,-12,26],[-98,6,16]]){ const [c,d]=T([B(u,v)])[0]; P.add(blob(c,d,r*s,u,.85),{clip}); } t([B(20,-5),B(-10,-9),B(-52,-3),B(-52,3),B(-10,9),B(20,5)]); P.deco(['M',...T([B(108,-15)])[0],'h.1M',...T([B(108,15)])[0],'h.1'].join(' ')); };
    K(300,330,.75,1.12,-22); K(370,640,-2.5,1.0,20); K(250,850,-.35,.72,-16); for(let i=0;i<9;i++) P.add(leaf([330,372,520,470,180,150,420,300,240][i],[90,150,330,392,640,690,900,560,120][i],34,9,i*1.3));
  }
  function mandala(P){
    P.add(BIG); const X=333.5,Y=500, ring=(n,r,len,wd,k=0)=>{ for(let i=0;i<n;i++){ const a=(i+k)/n*6.2832; P.add(sm(put([[0,0],[len*.42,-wd],[len*.8,-wd*.72],[len,0],[len*.8,wd*.72],[len*.42,wd]],X+Math.cos(a)*r,Y+Math.sin(a)*r,a))); } }, dots=(n,r,q,k=0)=>{ for(let i=0;i<n;i++){ const a=(i+k)/n*6.2832; P.add(circ(X+Math.cos(a)*r,Y+Math.sin(a)*r,q)); } };
    for(const [x,y,a] of [[0,0,.25],[667,0,2.9],[0,1000,-.9],[667,1000,3.7]]) for(let i=0;i<5;i++) P.add(leaf(x,y,190,34,a+(i-2)*.36+(y?0:.5))); P.add(circ(X,Y,326)); P.add(circ(X,Y,304)); ring(16,214,88,30); ring(16,220,56,16); dots(16,276,11,.5); P.add(circ(X,Y,218)); P.add(circ(X,Y,204)); ring(12,112,90,30,.5); ring(12,116,58,16,.5); dots(12,178,10); P.add(circ(X,Y,122)); ring(8,34,84,29); ring(8,38,52,14); dots(8,92,8,.5); P.add(circ(X,Y,40)); ring(6,8,30,10); P.add(circ(X,Y,11));
    for(const [x,y] of [[333.5,96],[333.5,904]]) flower(P,x,y,46,8); for(const x of [120,547]) for(const y of [168,832]) flower(P,x,y,34,6,.2);
  }
  function crystals(P){
    P.add(BIG); P.add('M-300 -900H967V210Q600 60 560 200Q520 330 430 190Q380 100 333 180Q270 300 200 170Q130 60 90 220Q50 330 -300 240z'); P.add(circ(333,430,150)); P.add(circ(333,430,112)); P.add(circ(333,430,70)); stars(P,[[333,430,42],[150,420,14],[196,330,11],[520,410,15],[476,326,11],[110,330,12],[566,320,12]]);
    const C=(x,y,l,q,a)=>{ const T=p=>poly(put(p,x,y,a)); P.add(T([[0,-q],[l*.78,-q],[l*.82,-q*.3],[0,-q*.3]])); P.add(T([[0,-q*.3],[l*.82,-q*.3],[l*.84,q*.45],[0,q*.45]])); P.add(T([[0,q*.45],[l*.84,q*.45],[l*.78,q],[0,q]])); P.add(T([[l*.78,-q],[l,0],[l*.82,-q*.3]])); P.add(T([[l*.82,-q*.3],[l,0],[l*.84,q*.45]])); P.add(T([[l*.84,q*.45],[l,0],[l*.78,q]])); };
    for(const [x,l,q,a] of [[70,120,20,1.5],[214,150,22,1.62],[333,90,16,1.55],[452,130,20,1.48],[592,140,22,1.66]]) C(x,[150,200,150,210,130][[70,214,333,452,592].indexOf(x)]-30,l,q,a);
    P.add(land(x=>760+18*Math.sin(x/70))); for(const [x,y,l,q,a] of [[196,800,250,34,-2.05],[470,800,260,36,-1.08],[250,806,330,40,-1.76],[420,806,300,38,-1.34],[334,812,380,48,-1.57],[60,810,170,28,-1.85],[110,830,210,32,-1.4],[612,812,190,30,-1.3],[560,830,220,32,-1.75]]) C(x,y,l,q,a);
    P.add(land(x=>812+16*Math.sin(x/58+1))); P.add(circ(333,910,230,62),w); P.add(circ(333,910,170,42),w); P.add(circ(333,910,96,22),w); for(const [x,y,l,q,a] of [[60,950,120,20,-1.2],[100,970,100,18,-1.9],[600,950,130,20,-1.9],[566,972,96,18,-1.2]]) C(x,y,l,q,a);
  }
  function potions(P){
    P.add(BIG); P.add('M40 -900H627V330A294 294 0 0 0 40 330z'); P.add(circ(333,120,70)); P.add('M352 58a64 64 0 1 0 38 92a52 52 0 0 1 -38 -92z'); stars(P,[[180,150,17],[486,150,17],[236,70,12],[430,64,12],[120,250,13],[546,250,13]]);
    const cork=(x,y,q)=>{ P.add(rr(x-q*.8,y-26,q*1.6,24,5)); P.add(rr(x-q*1.2,y-6,q*2.4,14,6)); }, liq=(d,x,y,h)=>{ P.add(d); P.add(`M${x-140} ${f(y)}q35 -16 70 0t70 0t70 0t70 0V${f(y+h)}H${x-140}z`,{clip:d}); };
    const round=(x,b,r,i)=>{ const d=`M${x-15} ${f(b-r*1.9-28)}V${f(b-r*1.88)}A${r} ${r} 0 1 0 ${x+15} ${f(b-r*1.88)}V${f(b-r*1.9-28)}z`; liq(d,x,b-r*1.15,r*2); cork(x,b-r*1.9-28,16); i(x,b-r*.72,r*.36); }, tall=(x,b,h,i)=>{ const d=`M${x-14} ${b-h}V${b-h+34}Q${x-38} ${b-h+52} ${x-38} ${b-h+84}V${b-10}Q${x-38} ${b} ${x-28} ${b}H${x+28}Q${x+38} ${b} ${x+38} ${b-10}V${b-h+84}Q${x+38} ${b-h+52} ${x+14} ${b-h+34}V${b-h}z`; liq(d,x,b-h*.5,h); cork(x,b-h,15); i(x,b-h*.24,17); }, cone=(x,b,q,i)=>{ const d=`M${x-14} ${b-q*2.1}V${b-q*1.5}L${x-q} ${b-12}Q${x-q-4} ${b} ${x-q+12} ${b}H${x+q-12}Q${x+q+4} ${b} ${x+q} ${b-12}L${x+14} ${b-q*1.5}V${b-q*2.1}z`; liq(d,x,b-q*.8,q*2); cork(x,b-q*2.1,15); i(x,b-q*.34,q*.26); };
    const He=(x,y,r)=>P.add(heart(x,y,r)),St=(x,y,r)=>P.add(star(x,y,r*1.15,.5)),Dr=(x,y,r)=>P.add(circ(x,y,r)),shelf=y=>{ P.add(rect(-300,y,1267,24)); P.add(rect(-300,y+24,1267,10)); };
    shelf(440); round(100,440,48,He); tall(218,440,176,St); cone(336,440,62,Dr); round(456,440,42,St); tall(572,440,150,He); shelf(680); cone(96,680,58,St); round(222,680,52,Dr); tall(338,680,184,He); round(452,680,46,He); cone(578,680,60,Dr); shelf(930); tall(90,930,190,Dr); round(214,930,56,St); cone(346,930,70,He); tall(466,930,160,St); round(580,930,54,Dr);
    for(const [x,y,r] of [[336,284,9],[350,262,6],[322,256,5],[96,536,8],[110,514,5],[346,762,9],[334,740,6]]) P.add(circ(x,y,r));
  }
  function sweets(P){
    P.add(BIG); for(let i=0;i<9;i++) P.add(`M${-40+i*83} -900H${43+i*83}V90a41.500 41.500 0 0 1 -83 0z`); P.add(circ(333,430,248)); P.add(circ(333,430,220));
    const spr=(a)=>a.forEach(([x,y,t])=>P.add(cap(x,y,16,4.5,t))); P.add('M196 520H470L432 690Q333 712 234 690z'); for(let i=0;i<7;i++){ const x=(k,b)=>f(b?234+198*k/7:196+274*k/7); if(i%2) P.add(`M${x(i)} 520H${x(i+1)}L${x(i+1,1)} 696H${x(i,1)}z`); }
    for(const [y,a,b] of [[494,170,52],[424,136,50],[356,98,46],[296,58,38]]) P.add(sm([[333-a,y],[333-a*.86,y-b*.7],[333-a*.3,y-b],[333+a*.4,y-b*.95],[333+a*.92,y-b*.6],[333+a,y+4],[333+a*.7,y+b*.62],[333,y+b*.8],[333-a*.72,y+b*.6]])); P.add('M333 206Q372 222 366 262Q340 282 306 262Q300 226 333 206z'); P.add(circ(333,232,28)); P.deco('M333 206Q340 172 372 160'); P.add(leaf(338,186,44,12,-.5)); spr([[260,480,.4],[320,496,-.5],[388,482,.9],[290,412,-.6],[366,420,.3],[330,352,.8],[416,520,-.3],[232,508,-.9]]);
    const donut=(x,y,r)=>{ P.add(circ(x,y,r)); P.add(blob(x,y,r*.84,x,1)); P.add(circ(x,y,r*.32)); for(let i=0;i<7;i++){ const a=i*.9; P.add(cap(x+Math.cos(a)*r*.56,y+Math.sin(a)*r*.56,11,3.6,a*2.3)); } }; P.add(land(()=>760)); P.add(land(x=>800+18*Math.abs(Math.sin(x/53)))); donut(110,800,88); donut(566,812,94);
    const ice=(x,y,s)=>{ P.add(`M${f(x-34*s)} ${y}L${x} ${f(y+120*s)}L${f(x+34*s)} ${y}z`); P.add(circ(x,f(y-54*s),32*s)); P.add(circ(x,f(y-18*s),42*s)); P.add(circ(x,f(y-92*s),10*s)); P.deco(`M${f(x-22*s)} ${f(y+40*s)}L${f(x+16*s)} ${f(y+64*s)}M${f(x+22*s)} ${f(y+40*s)}L${f(x-16*s)} ${f(y+64*s)}`); }; ice(58,330,.9); ice(612,330,.9);
    const candy=(x,y,a,s=1)=>{ const T=p=>poly(put(p,x,y,a,s)); P.add(T([[24,0],[58,-24],[52,0],[58,24]])); P.add(T([[-24,0],[-58,-24],[-52,0],[-58,24]])); P.add(circ(x,y,28*s)); P.add(circ(x,y,16*s)); }; candy(250,866,-.3); candy(400,900,.25); candy(300,956,.1,.8); candy(80,950,.4,.9); candy(520,962,-.3,.9); for(const [x,y] of [[70,190],[596,190],[90,560],[580,560]]) P.add(heart(x,y,20));
  }
  function castle(P){
    P.add(BIG); stars(P,[[70,70,17],[150,140,12],[590,80,17],[520,40,11],[610,200,12],[50,220,11]]); for(const r of [330,298,266,234,202]) P.add(`M${333-r} 640A${r} ${f(r*1.35)} 0 0 1 ${333+r} 640z`); P.add('M163 640A170 230 0 0 1 503 640z');
    const win=(x,y,s)=>P.add(`M${x-11*s} ${y+34*s}V${y+10*s}A${11*s} ${11*s} 0 0 1 ${x+11*s} ${y+10*s}V${y+34*s}z`), tower=(x,y,q,b,fl)=>{ P.add(rect(x-q,y,2*q,b-y)); P.add(rr(x-q-8,y-10,2*q+16,20,6)); P.deco(`M${x} ${y-q*2.7}V${y-q*2.7-40}`); P.add(`M${x} ${y-q*2.7-40}L${x+fl*36} ${y-q*2.7-28}L${x} ${y-q*2.7-15}z`); P.add(`M${x-q-10} ${y-10}Q${x-8} ${y-q*1.5} ${x} ${y-q*2.7}Q${x+8} ${y-q*1.5} ${x+q+10} ${y-10}z`); };
    tower(333,330,48,700,1); win(333,360,1.4); tower(212,430,36,720,-1); win(212,462,1.1); tower(454,430,36,720,1); win(454,462,1.1); P.add(rect(236,520,194,220)); for(let i=0;i<5;i++) P.add(rect(236+i*42,500,26,22)); tower(140,540,32,760,-1); win(140,570,1); tower(526,540,32,760,1); win(526,570,1); P.add(circ(333,560,24)); P.add(star(333,560,16,.5)); P.add('M288 740V660A45 45 0 0 1 378 660V740z'); P.add('M298 740V662A35 35 0 0 1 333 627V740z'); P.add('M333 627A35 35 0 0 1 368 662V740H333z'); for(const x of [262,404]) win(x,600,1.1);
    P.add(cloud(130,800,1.5)); P.add(cloud(540,806,1.5)); P.add(cloud(333,822,1.7)); P.add(cloud(40,880,1.4)); P.add(cloud(640,880,1.4)); P.add(cloud(240,912,1.6)); P.add(cloud(460,916,1.5)); P.add(cloud(96,300,.7)); P.add(cloud(580,330,.75)); P.add('M-300 900H967V1700H-300z'); for(let i=0;i<5;i++) P.add(heart(90+i*122,948,18));
  }
  function peacock(P){
    P.add(BIG); P.add(circ(333,470,322)); const X=333,Y=600, F=(a,r,s)=>{ const T=p=>put(p,X,Y,a); P.add(sm(T([[60,-5],[r-90*s,-34*s],[r-20*s,-46*s],[r+22*s,0],[r-20*s,46*s],[r-90*s,34*s],[60,5]]))); const [x,y]=T([[r-26*s,0]])[0]; P.add(oval(x,y,34*s,29*s,a,10)); P.add(oval(x,y,22*s,19*s,a,10)); const [h,k]=T([[r-30*s,0]])[0]; P.add(circ(h,k,9*s)); };
    for(let i=0;i<13;i++) F(-Math.PI/2+(i-6)*.262,430,1); for(let i=0;i<12;i++) F(-Math.PI/2+(i-5.5)*.262,322,.86); for(let i=0;i<9;i++) F(-Math.PI/2+(i-4)*.32,216,.70);
    P.add(land(x=>806+16*Math.sin(x/90))); P.deco('M312 760V822M354 760V822M312 822l-16 8M312 822l14 9M354 822l-14 9M354 822l16 8'); const c=sm([[333,398],[358,412],[366,444],[358,482],[376,540],[410,610],[414,690],[380,752],[333,772],[286,752],[252,690],[256,610],[290,540],[308,482],[300,444],[308,412]]); P.add(c); for(let j=0;j<6;j++) for(let i=-2;i<=2;i++){ const x=333+(i+(j%2)*.5)*44; if(Math.abs(x-333)<70+j*8) P.add(circ(x,574+j*30,25,29),{clip:sm([[333,540],[380,580],[400,650],[384,726],[333,756],[282,726],[266,650],[286,580]])}); }
    for(const m of [0,1]) P.add('M392 606Q446 640 430 742Q404 760 380 742Q402 680 392 606z',{mirror:m}); P.add('M322 446H344L333 474z'); P.add(circ(316,430,8)); P.add(circ(350,430,8)); for(let i=-2;i<=2;i++){ const a=-1.5708+i*.3; P.deco(`M333 400L${f(333+Math.cos(a)*46)} ${f(400+Math.sin(a)*46)}`); P.add(circ(333+Math.cos(a)*54,400+Math.sin(a)*54,9)); }
    flower(P,96,888,54,7,.1); flower(P,570,888,54,7,.4); flower(P,230,930,38,6,.2); flower(P,436,930,38,6); for(const [x,y,a] of [[160,960,-.7],[500,960,-2.4],[333,968,-1.9],[333,968,-1.2]]) P.add(leaf(x,y,76,17,a));
  }
  function space(P){
    P.add(BIG); stars(P,[[60,70,16],[250,60,12],[610,60,14],[330,190,11],[70,420,13],[620,420,15],[300,560,12],[600,690,12],[60,700,14],[420,90,10]]); 
    const planet=(x,y,r,b,t)=>{ const clip=circ(x,y,r); P.add(clip); b.forEach(([a,h])=>P.add(oval(x,y+a*r,r*1.25,h*r,t),{clip})); }; 
    P.add(oval(200,270,196,46,-.32,24)); P.add(oval(200,270,160,32,-.32,24)); planet(200,270,104,[[-.55,.18],[0,.2],[.55,.16]],-.32); const ring=(a,b)=>[...Array(13)].map((_,i)=>{ const t=.08+i/12*2.98; return [Math.cos(t)*a,Math.sin(t)*b]; }); P.add(sm(put([...ring(196,46),...ring(160,32).reverse()],200,270,-.32)));
    planet(556,560,84,[[-.4,.22],[.35,.26]],.3); P.add(circ(530,530,12)); planet(130,570,52,[[.1,.3]],-.2); P.add(circ(590,250,40)); P.add(circ(578,238,9)); P.add(circ(604,262,12)); P.add(circ(600,234,6));
    const T=(p)=>put(p,372,440,.42); const t=(p,o)=>P.add(sm(T(p)),o); t([[-10,110],[-30,150],[0,212],[30,150],[10,110]]); t([[-6,112],[-14,140],[0,176],[14,140],[6,112]]); t([[-38,40],[-84,96],[-80,136],[-30,104]]); t([[38,40],[84,96],[80,136],[30,104]]); const body=sm(T([[0,-150],[34,-96],[48,-20],[42,60],[28,112],[-28,112],[-42,60],[-48,-20],[-34,-96]])); P.add(body); P.add(poly(T([[-90,-170],[90,-170],[90,-84],[-90,-84]])),{clip:body}); P.add(poly(T([[-90,64],[90,64],[90,88],[-90,88]])),{clip:body}); const [a,b]=T([[0,-30]])[0]; P.add(circ(a,b,28)); P.add(circ(a,b,18)); const [c,d]=T([[0,36]])[0]; P.add(heart(c,d,12));
    P.add('M470 130L640 60L486 160z'); P.add('M480 150L660 108L492 176z'); P.add(star(468,156,34,.5)); P.add(land(x=>800+34*Math.sin(x/110+.5))); for(const [x,y,r] of [[90,880,44],[240,850,26],[420,900,50],[580,860,34],[320,950,30],[540,960,30]]){ P.add(circ(x,y,r,r*.5)); P.add(circ(x,y+r*.08,r*.66,r*.28)); }
    P.deco('M160 790V730M176 796V750'); P.add(star(160,722,18,.5)); P.add(rr(464,772,86,46,20)); P.add('M476 772A31 34 0 0 1 538 772z'); P.add(circ(484,822,13)); P.add(circ(530,822,13));
  }
  function mushroom(P){
    P.add(BIG); P.add(circ(540,140,86)); P.add(circ(540,140,62)); stars(P,[[70,80,16],[190,50,12],[330,90,13],[430,50,11],[110,190,12],[626,280,12]]); P.add(land(x=>560+20*Math.sin(x/70))); for(const [x,q] of [[40,26],[120,18],[600,28],[530,16]]) P.add(`M${x-q} 760C${x-q*.6} 600 ${x-q*.8} 400 ${x-q*.7} -900H${x+q*.7}C${x+q*.8} 400 ${x+q*.6} 600 ${x+q} 760z`);
    P.add(land(x=>742+14*Math.sin(x/80))); P.add('M236 780C262 690 262 600 246 500H420C404 600 404 690 430 780Q333 806 236 780z'); P.add('M100 520C96 330 220 236 333 232C446 236 570 330 566 520C520 560 420 566 333 566C246 566 146 560 100 520z'); const clip='M100 520C96 330 220 236 333 232C446 236 570 330 566 520C520 560 420 566 333 566C246 566 146 560 100 520z'; for(const [x,y,a,b] of [[333,330,46,40],[214,390,36,34],[452,390,36,34],[150,486,28,24],[516,486,28,24],[284,472,32,28],[388,480,30,26],[400,290,18,15],[262,290,18,15]]) P.add(circ(x,y,a,b),{clip}); P.add('M120 528Q333 600 546 528Q520 566 333 574Q146 566 120 528z');
    P.add('M296 784V690A38 38 0 0 1 372 690V786Q333 794 296 784z'); P.add('M306 780V692A28 28 0 0 1 362 692V782z'); P.add(circ(352,738,5)); for(const x of [276,392]){ P.add(circ(x,640,20)); P.add(circ(x,640,13)); } P.add(rect(420,250,30,60)); P.add(rr(412,240,46,16,5)); for(const [x,y,r] of [[446,214,12],[462,184,16],[486,150,20]]) P.add(circ(x,y,r));
    P.add('M296 790Q250 860 300 910Q340 960 250 1100H520Q470 950 420 900Q360 850 374 790z'); for(const [x,y,r] of [[330,830,20],[352,880,24],[388,936,26],[346,968,20]]) P.add(circ(x,y,r,r*.55));
    const mu=(x,y,s)=>{ P.add(`M${f(x-14*s)} ${y}C${f(x-8*s)} ${f(y-30*s)} ${f(x-10*s)} ${f(y-50*s)} ${f(x-12*s)} ${f(y-66*s)}H${f(x+12*s)}C${f(x+10*s)} ${f(y-50*s)} ${f(x+8*s)} ${f(y-30*s)} ${f(x+14*s)} ${y}z`); P.add(`M${f(x-50*s)} ${f(y-60*s)}C${f(x-46*s)} ${f(y-116*s)} ${f(x+46*s)} ${f(y-116*s)} ${f(x+50*s)} ${f(y-60*s)}Q${x} ${f(y-46*s)} ${f(x-50*s)} ${f(y-60*s)}z`); for(const [u,v,r] of [[0,-84,10],[-26,-70,7],[26,-70,7]]) P.add(circ(x+u*s,y+v*s,r*s)); }; mu(130,840,1.1); mu(66,900,.8); mu(560,850,1.2); mu(620,930,.8); mu(190,920,.7);
    for(const [x,y] of [[500,940],[240,860]]) flower(P,x,y,28,6,.2); P.add(cap(438,918,70,9,0)); for(const r of [30,20,10]) P.add(circ(470,890,r)); P.deco('M508 908l6 -16M512 910l12 -13'); for(const [x,a] of [[20,-1.2],[20,-1.9],[650,-1.2],[650,-1.9],[90,-1.5]]) P.add(leaf(x,1000,110,18,a));
  }
  const D='Dreamy places',S='Under the sea',M='Magic and patterns';
  return [['room','Dream room',D,room,0],['lagoon','Lagoon',S,lagoon,2],['shell','Seashell',S,shell,2],['butterfly','Butterfly',M,butterfly,1],['bay','Moonlit bay',D,bay,2],['balloon','Balloon',D,balloon,1],['castle','Cloud castle',D,castle,1],['mushroom','Mushroom house',D,mushroom,0],['space','Little planets',D,space,1],
    ['turtle','Sea turtle',S,turtle,2],['jelly','Jellyfish',S,jelly,2],['mermaid','Mermaid tail',S,mermaid,2],['koi','Koi pond',S,koi,2],['mandala','Mandala',M,mandala,0],['peacock','Peacock',M,peacock,1],['crystals','Crystal cave',M,crystals,0],['potions','Potion shelf',M,potions,0],['sweets','Sweet shop',M,sweets,1]].map(([id,name,set,draw,amb])=>({id,name,set,draw,amb}));
})();

/* One pass over a picture: ids stores the region number as a colour, lines stores the ink */
function drawPicture(pic,{ids,lines,water,lw=3.8}){
  let n=0; const path=(d,o)=>{ const p=new Path2D(d); if(!o||!o.mirror) return p; const q=new Path2D(); q.addPath(p,new DOMMatrix([-1,0,0,1,667,0])); return q; };
  const each=(fn,o)=>{ for(const c of [ids,lines]) if(c){ c.save(); if(o&&o.clip) c.clip(path(o.clip,o)); fn(c); c.restore(); } };
  pic.draw({ add(d,o){ n++; if(water) water[n]=o&&o.water?1:0; const p=path(d,o); each(c=>{ if(c===ids) c.fillStyle=`rgb(${n},${n*97&255},${n*53&255})`; else c.fillStyle=lines.paper||'#000'; c.fill(p); if(c===lines){ c.lineWidth=lw; c.lineJoin=c.lineCap='round'; c.strokeStyle=lines.ink||'#fff'; c.stroke(p); } },o); if(lines&&o&&o.clip&&!o.soft){ lines.lineWidth=lw; lines.lineJoin='round'; lines.strokeStyle=lines.ink||'#fff'; lines.stroke(path(o.clip,o)); } }, // the outline of a clipped shape is inked again
    deco(d,o){ if(!lines) return; const p=path(d,o); lines.lineWidth=lw*.8; lines.lineCap='round'; lines.strokeStyle=lines.ink||'#fff'; lines.stroke(p); } }); return n; }
