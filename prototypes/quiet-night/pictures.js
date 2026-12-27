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
    const bal=(x,y,s,ks)=>{ for(const k of ks) for(const h of [0,1]) P.add(env(x,y,s,k),{clip:rect(h?x:x-900,y-900,900,1800)}); P.add(env(x,y,s,.15)); };
    bal(340,360,1,[1,.74,.44]); const clip=env(340,360,1,1); for(let i=0;i<8;i++){ const x=340+(i-3.5)*58,y=404-18*((i-3.5)/3.5)**2; P.add(poly([[x,y-34],[x+27,y],[x,y+34],[x-27,y]]),{clip}); } P.add(circ(340,232,40)); P.add(star(340,232,27,.48)); P.add('M288 628H392L380 664H300z');
    P.deco('M300 664L304 716M380 664L376 716M340 664V716'); P.add(rr(294,720,92,66,12)); P.add(rr(286,708,108,20,9)); P.add(heart(340,754,14)); bal(566,226,.34,[1,.6]); P.add('M550 318H582L578 330H554z'); P.deco('M556 330V342M576 330V342'); P.add(rr(552,342,28,20,5));
    P.add(land(x=>800+44*Math.sin(x/120+.4))); P.add(land(x=>862+34*Math.sin(x/96+2.6))); tree(P,70,880,1.0); tree(P,136,892,1.25); tree(P,592,848,1.1); P.add(rect(470,826,72,52)); P.add('M458 830L506 786L554 830z'); P.add(rr(496,848,20,30,6)); P.add(land(x=>934+22*Math.sin(x/130+1))); for(let i=0;i<6;i++) flower(P,56+i*112,952+(i%2)*14,26,5,i);
  }
  return [{id:'room',name:'Dream room',draw:room,amb:0,moon:[.333,.4]},{id:'lagoon',name:'Lagoon',draw:lagoon,amb:2,moon:[.44,.2]},{id:'shell',name:'Seashell',draw:shell,amb:2,moon:[.333,.4]},{id:'butterfly',name:'Butterfly',draw:butterfly,amb:1,moon:[.333,.43]},{id:'bay',name:'Moonlit bay',draw:bay,amb:2,moon:[.42,.214]},{id:'balloon',name:'Balloon',draw:balloon,amb:1,moon:[.34,.3]}];
})();

/* One pass over a picture: ids stores the region number as a colour, lines stores the ink */
function drawPicture(pic,{ids,lines,water,lw=3.8}){
  let n=0; const path=(d,o)=>{ const p=new Path2D(d); if(!o||!o.mirror) return p; const q=new Path2D(); q.addPath(p,new DOMMatrix([-1,0,0,1,667,0])); return q; };
  const each=(fn,o)=>{ for(const c of [ids,lines]) if(c){ c.save(); if(o&&o.clip) c.clip(path(o.clip)); fn(c); c.restore(); } };
  pic.draw({ add(d,o){ n++; if(water) water[n]=o&&o.water?1:0; const p=path(d,o); each(c=>{ if(c===ids) c.fillStyle=`rgb(${n},${n*97&255},${n*53&255})`; else c.fillStyle=lines.paper||'#000'; c.fill(p); if(c===lines){ c.lineWidth=lw; c.lineJoin=c.lineCap='round'; c.strokeStyle=lines.ink||'#fff'; c.stroke(p); } },o); },
    deco(d,o){ if(!lines) return; const p=path(d,o); lines.lineWidth=lw*.8; lines.lineCap='round'; lines.strokeStyle=lines.ink||'#fff'; lines.stroke(p); } }); return n; }
