'use strict';
/* The iPhone shell, when there is one. The same page runs in a browser, where saves go to
   localStorage and vibration to navigator.vibrate (Android only: Safari has no such thing). */
const Native=(()=>{ const h=window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.shimmer;
  return {on:!!h,send(op,d){ if(!h) return Promise.resolve(null); try{ return Promise.resolve(h.postMessage(Object.assign({op},d))).catch(()=>null); }catch{ return Promise.resolve(null); } }}; })();

const Store=(()=>{ let mem=null; return {
  crashed:false, // the shell reloaded the page after iOS threw it out of memory
  async load(){ if(!Native.on) return; const r=await Native.send('load'); mem=r&&r.saves||{}; this.crashed=!!(r&&r.crashed); },
  get(k){ if(Native.on) return mem&&k in mem?mem[k]:null; try{ return localStorage.getItem(k); }catch{ return null; } },
  set(k,v){ v=String(v); if(Native.on){ if(mem) mem[k]=v; Native.send('save',{k,v}); } else try{ localStorage.setItem(k,v); }catch{} },
  del(k){ if(Native.on){ if(mem) delete mem[k]; Native.send('save',{k}); } else try{ localStorage.removeItem(k); }catch{} } }; })();

/* How every material feels, for the finger and for the ear.
   n: its voice in sound.js;
   c: steady hum [strength, sharpness]; d: distance between two grains, in sheet heights; g: one grain [strength, sharpness] */
const FEEL={
  1:{n:'glass',   c:[.10,.15],d:.013,g:[.42,.85]},  // pearls: round separate clicks
  5:{n:'box',c:[.10,.60],d:.007,g:[.30,1.0]},  // glitter: fine crackle
  6:{n:'stars',   c:[.08,.30],d:.020,g:[.24,.90]},  // stardust: almost nothing, a prick now and then
  7:{n:'harp',   c:[.42,.02],d:.055,g:[.25,.10]},  // gold: thick, deep pull
  8:{n:'sea',    c:[.20,.05],d:.030,g:[.34,.25]},  // sea: soft bubbles
  9:{n:'sandy',   c:[.16,.45],d:.006,g:[.30,.65]},  // sand: dense crunch
  s:{n:'box',   c:[.14,.12],d:.022,g:[.34,.42]},  // snow: gives way in soft crunches
  4:{n:'kalimba',    c:[.26,.00],d:.040,g:[.10,.10]},  // fur: warm and even
  3:{n:'harp', c:[.12,.25],d:.014,g:[.20,.50]},  // grass: thin blades
  10:{n:'kalimba',  c:[.22,.22],d:.016,g:[.36,.40]},  // wood: a plane over boards, dry and warm
  11:{n:'kalimba',  c:[.18,.30],d:.026,g:[.44,.50]},  // parquet: the seams go by under the finger
  12:{n:'stars',  c:[.10,.05],d:.024,g:[.26,.80]},  // galaxy: a low hum, a star now and then
  13:{n:'glass',  c:[.18,.00],d:.045,g:[.14,.30]},  // northern lights: slow swells
  14:{n:'glass', c:[.08,.02],d:.050,g:[.10,.12]},  // sky: hardly there, soft puffs
  j:{n:'bloop',  c:[.34,.00],d:.060,g:[.30,.05]},  // jelly: thick and springy
  c:{n:'box',    c:[.16,.60],d:.008,g:[.34,.95]},  // sugar: a crisp crust
  2:{n:'harp',  c:[.28,.10],d:.050,g:[.08,.20]},  // paint: silk
  e:{n:'none',  c:[.16,.35],d:.012,g:[.14,.50]},
  17:{n:'stars',  c:[.14,.20],d:.018,g:[.30,.80]},  // light show: lamps going on one by one
  purr:{n:'purr',c:[.30,.00],d:9,   g:[.40,.05]} };

const Feel=(()=>{ const LV=[0,.5,.78,1], now=()=>performance.now(), can=Native.on||(typeof navigator.vibrate==='function'&&matchMedia('(pointer:coarse)').matches); let lv=2,on=false,tm=0,tt=0,purr=0;
  const cl=v=>Math.round(Math.max(0,Math.min(1,v))*1000)/1000, buzz=p=>{ try{ navigator.vibrate(p); }catch{} };
  /* longer figures: [time, strength, sharpness, length]; no length means a single tap */
  const FIG={jelly:[[0,.60,.05,.10],[.13,.42,.05,.09],[.26,.28,.05,.08],[.39,.16,.05,.08]],shape:[[0,.35,.3],[.09,.45,.4],[.18,.6,.5],[.20,.35,.05,.45]],step:[[0,.32,.6]],pick:[[0,.45,.75]],tap:[[0,.32,.6]],snow:[[0,.22,.2],[.04,.34,.45],[.08,.26,.35],[.12,.14,.2]],drop:[[0,.55,.35],[.10,.30,.2]],zoom:[[0,.5,.2],[.05,.25,.0,.22]],
    done:[[0,.3,.3],[.12,.4,.4],[.24,.5,.5],[.36,.6,.6],[.5,.8,.5],[.52,.55,.05,1.1],[1.75,.3,.7],[1.9,.24,.8],[2.05,.18,.9]]};
  /* what each jar answers with to a touch, so that one wants to touch it again; several jars may share a figure */
  const TOUCH={wave:[[0,.42,.0,.14],[.11,.26,.3],[.18,.16,.35]],drips:[[0,.45,.7],[.07,.22,.85],[.13,.32,.75],[.23,.16,.85]],pop:[[0,.18,.0,.07],[.08,.7,1]],puff:[[0,.30,.0,.18]],dusk:[[0,.22,.0,.12],[.13,.36,.0,.20]],
    stars:[[0,.34,.0,.30],[.10,.26,.95],[.19,.18,1],[.31,.32,.9]],ribbon:[[0,.22,.0,.16],[.16,.40,.08,.18],[.34,.20,.0,.14]],ingot:[[0,.80,.15],[.02,.34,.0,.22]],pour:[[0,.55,.0,.22],[.22,.28,.0,.16]],
    crackle:[[0,.48,1],[.025,.24,.9],[.05,.38,1],[.085,.20,.9],[.12,.28,1],[.17,.12,1]],show:[[0,.36,.6],[.07,.46,.6],[.14,.56,.6],[.21,.70,.5]],heart:[[0,.34,.0,.09],[.15,.52,.05,.14]],
    clink:[[0,.62,1],[.055,.28,1],[.12,.12,1]],roll:[[0,.52,.6],[.09,.32,.6],[.155,.20,.6],[.20,.12,.6]],shimmer:[[0,.26,.5],[.045,.34,.6],[.09,.44,.7],[.14,.24,.8]],thud:[[0,.90,.35],[.03,.28,.1,.06]],
    soft:[[0,.34,.0,.13]],loops:[[0,.36,.2],[.09,.36,.2],[.18,.36,.2]],plume:[[0,.14,.4],[.03,.18,.4],[.06,.22,.4],[.09,.18,.4],[.12,.12,.4]],knock:[[0,.72,.5],[.11,.52,.45]],crunch:[[0,.26,.5],[.03,.40,.6],[.055,.24,.5],[.085,.34,.6],[.12,.18,.5]],
    blades:[[0,.22,.6],[.04,.28,.65],[.08,.20,.6]],brush:[[0,.40,.2],[.02,.22,.0,.09]],wipe:[[0,.20,.3],[.04,.14,.3],[.08,.10,.3]]};
  Object.assign(FIG,TOUCH,{airy:[[0,.24,.05,.07],[.075,.16,.55],[.11,.22,.5],[.15,.12,.55]],swirl:[[0,.16,.0,.14],[.13,.30,.0,.16],[.29,.46,.0,.12],[.42,.16,.3]],dew:[[0,.30,.05,.14],[.20,.22,.75],[.31,.34,.6]],cork:[[0,.16,.1,.05],[.055,.72,.55],[.10,.20,.8]],tick:[[0,.20,.85]],wiggle:[[0,.40,.25],[.06,.22,.2],[.12,.34,.25],[.18,.16,.2]],giggle:[[0,.24,.15],[.07,.32,.2],[.14,.24,.15],[.21,.34,.2],[.28,.16,.15]],
    awake:[[0,.30,.0,.10],[.16,.46,.0,.13],[.52,.38,.0,.10],[.68,.62,.0,.16],[.88,.24,.0,.5],[1.0,.18,.9],[1.12,.24,.95],[1.28,.14,1]]});
  const OF={dew:'Petal',airy:'Sponge',swirl:'Whipped_cream',wave:'Sea',drips:'Rain',pop:'Bubble',puff:'Sky Cloud',dusk:'Sunset',stars:'Galaxy Stardust',ribbon:'Aurora',ingot:'Gold',pour:'Liquid_gold',crackle:'Glitter Sequins Diamonds Bling Crystal_mesh',show:'Light_show',heart:'Glow',clink:'Gem Glass Crystal',roll:'Pearl Beads',shimmer:'Opal',
    thud:'Marble Agate Malachite Brick Stone',soft:'Wool Fur Felt Velvet Silk',loops:'Knit Linen',plume:'Feather',jelly:'Jelly',crunch:'Sugar Sand Snow',knock:'Wood Parquet',blades:'Meadow',brush:'Paint Ombre Glaze',wiggle:'Fish'}, NAME={}; for(const k in OF) OF[k].split(' ').forEach(n=>NAME[n.replace('_',' ')]=k);
  return {can,figs:FIG,touchOf:n=>NAME[n],touch(n){ this.play(NAME[n]||'tap'); },get level(){ return lv; },set level(v){ lv=v; if(!v) this.up(); },
    down(k){ if(!lv||!can) return; on=true; const f=FEEL[k]; if(Native.on&&f) Native.send('feel',{i:0,s:f.c[1]}); this.tap(.35,.4); },
    move(k,v){ if(!on||!lv||!Native.on) return; const t=now(); if(t-tm<33) return; tm=t; const f=FEEL[k]; if(f) Native.send('feel',{i:cl(f.c[0]*LV[lv]*Math.pow(Math.min(1,v*1.4),.7)),s:cl(f.c[1]+.12*v)}); },
    grain(k,v){ const f=FEEL[k]; if(f) this.tap(f.g[0]*(.55+.6*v)*(.75+.5*Math.random()),f.g[1]*(.85+.3*Math.random())); },
    tap(i,s){ if(!lv||!can) return; const t=now(); if(t-tt<18) return; tt=t; if(Native.on) Native.send('tap',{i:cl(i*LV[lv]),s:cl(s)}); else if(t-tm>45){ tm=t; buzz(Math.max(3,Math.round(12*i*LV[lv]))); } },
    purr(dt){ if(!lv||!can) return; purr+=dt; const br=.55+.45*Math.sin(purr*1.9); if(now()-tt>(br>.5?42:52)) this.tap(.22+.34*br,.05); }, // about 24 beats a second, louder and softer with the breath
    up(){ if(!on) return; on=false; if(Native.on) Native.send('feel',{i:0,s:0,end:1}); },
    play(n){ const f=FIG[n]; if(!lv||!can||!f) return; if(Native.on) Native.send('figure',{e:f.map(([t,i,s,d=0])=>({t,i:cl(i*LV[lv]),s:cl(s),d}))}); else { const p=[]; let e=0; for(const [t,i,,d=0] of f){ const w=Math.max(4,Math.round((d||.014)*1000*i)),g=Math.round(t*1000)-e; if(g>0||!p.length){ if(p.length) p.push(g); p.push(w); e=Math.round(t*1000)+w; } } buzz(p); } } }; })();
