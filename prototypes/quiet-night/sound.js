'use strict';
/* Nature loops (see nature/CREDITS.md): loop length in seconds and loudness. The recordings are in nature.js, or in the iPhone app's bundle */
const NATURE={rain:{n:40,v:.43},crickets:{n:30,v:.34},forest:{n:60,v:.34},storm:{n:32,v:.54},surf:{n:19,v:.62},fire:{n:15,v:.55},purr:{n:14,v:1.5}};
/* The ear side. Rubbing plays a recorded texture held close to the ear: slow is quiet and velvety, fast is brighter.
   It follows the finger from left to right. Notes are rare and always mean something went well. */
const Sound=(()=>{
  let ac=null,out,close,rev,bg=true,fx=true,amb=[],cur=-1,back='pic',noise,nextBell=0,timer=0,rays=0,rub=null,purr=null,vol=1,ch=0; const R=Math.random, buf={}, wait={};
  const SC=[0,2,4,7,9], note=(k,base=220)=>base*Math.pow(2,(12*Math.floor(k/5)+SC[((k%5)+5)%5])/12), pan=x=>Math.max(-1,Math.min(1,x*1.7-.85));
  //       loudness, softest and brightest cutoff, pitch when slow and fast, loudness of a grain
  const MIX={opal:[.55,1500,9000,.90,1.06,.50],glitter:[.50,2600,14000,.92,1.10,.34],dust:[.40,1300,8000,.86,1.05,.20],gold:[.95,520,2600,.72,.98,.42],sea:[.85,900,7000,.86,1.06,.55],sand:[.62,1500,11000,.84,1.10,.26],snow:[.70,1100,8000,.84,1.08,.40],wood:[.66,900,6000,.86,1.06,.42],fur:[.62,700,3600,.80,1.0,.10],meadow:[.52,1500,9000,.88,1.08,.26],paint:[.62,700,3800,.84,1.04,.12],paper:[.42,1200,7000,.90,1.10,.12]};
  try{ if(navigator.audioSession) navigator.audioSession.type='playback'; }catch{} // heard even with the silent switch on
  function init(){ const C=window.AudioContext||window.webkitAudioContext; if(!C) return false; ac=new C({latencyHint:'interactive'});
    out=ac.createGain(); out.gain.value=0; const cp=ac.createDynamicsCompressor(); cp.threshold.value=-16; cp.ratio.value=4; cp.attack.value=.004; cp.release.value=.18; out.connect(cp); cp.connect(ac.destination); out.gain.setTargetAtTime(.85*vol,ac.currentTime,.4);
    noise=ac.createBuffer(1,ac.sampleRate*4,ac.sampleRate); const d=noise.getChannelData(0); let b=0; for(let i=0;i<d.length;i++){ const w=R()*2-1; b=(b+.03*w)/1.03; d[i]=w*.35+b*2.2; } for(let i=0;i<4000;i++) d[i]=d[i]*(i/4000)+d[d.length-4000+i]*(1-i/4000);
    const L=Math.floor(ac.sampleRate*3.2),ir=ac.createBuffer(2,L,ac.sampleRate); for(let c=0;c<2;c++){ const q=ir.getChannelData(c); let lp=0; for(let i=0;i<L;i++){ const k=i/L; lp+=((R()*2-1)-lp)*(.65-.5*k); q[i]=lp*Math.pow(1-k,2.6); } }
    rev=ac.createConvolver(); rev.buffer=ir; const w=ac.createGain(); w.gain.value=.55; rev.connect(w); w.connect(out);
    close=ac.createGain(); close.connect(out); const s=ac.createGain(); s.gain.value=.035; close.connect(s); s.connect(rev); // the rustle stays almost dry, so it feels near
    if(typeof SAMPLES!=='undefined') for(const k in MIX) load(k); return true; }
  function load(k){ if(buf[k]) return Promise.resolve(buf[k]); if(wait[k]) return wait[k]; if(!ac) return Promise.resolve(null);
    return wait[k]=data(k).then(d=>{ if(!d) throw 0; const s=atob(d),a=new Uint8Array(s.length); for(let i=0;i<s.length;i++) a[i]=s.charCodeAt(i); return new Promise((r,x)=>{ ac.decodeAudioData(a.buffer,b=>r(buf[k]=b),x); }); }).catch(()=>{ wait[k]=null; return null; }); }
  async function data(k){ if(typeof SAMPLES!=='undefined'&&SAMPLES[k]) return SAMPLES[k].d; if(Native.on) return Native.send('sound',{k}); for(let i=0;i<60&&typeof NATURE_D==='undefined';i++) await new Promise(r=>setTimeout(r,500)); return typeof NATURE_D==='undefined'?null:NATURE_D[k]; } // nature.js may still be on its way
  const long={}; const free=k=>{ clearTimeout(long[k]); long[k]=setTimeout(()=>{ if(!amb.some(n=>n.k===k)){ delete buf[k]; wait[k]=null; } },8000); }; // a minute of stereo is 20 MB: only the loop that plays stays decoded
  const PAD=.12; // every file holds a little more than its loop on either side
  function loop(k,to,g=0,rate=1){ const S=NATURE[k]||SAMPLES[k],s=ac.createBufferSource(); s.buffer=buf[k]; s.loop=true; s.loopStart=PAD; s.loopEnd=PAD+S.n; s.playbackRate.value=rate; const v=ac.createGain(); v.gain.value=g; s.connect(v); v.connect(to); s.start(0,PAD+R()*S.n*.98); return {s,g:v}; }
  function tone(f,{v=.1,a=.005,d=1,type='sine',to=f,wet=.7,pan:q=0,at=0}={}){ const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(to!==f) o.frequency.exponentialRampToValueAtTime(to,t+d*.5); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+a); g.gain.exponentialRampToValueAtTime(.0001,t+a+d); o.connect(g); const e=ac.createStereoPanner(); e.pan.value=Math.max(-1,Math.min(1,q)); g.connect(e); const s=ac.createGain(),r=ac.createGain(); s.gain.value=1-wet*.6; r.gain.value=wet; e.connect(s); s.connect(out); e.connect(r); r.connect(rev); o.start(t); o.stop(t+a+d+.05); }
  const bell=(f,v,d,p,at=0)=>{ tone(f,{v,d,pan:p,at}); tone(f*2.756,{v:v*.22,d:d*.45,pan:p,at}); tone(f*5.404,{v:v*.06,d:d*.2,pan:p,at}); };
  const drop=(f,v,p,at=0)=>tone(f,{v,d:.20,to:f*1.9,a:.004,pan:p,wet:.6,at});
  const warm=(f,v,d,p,at)=>{ tone(f,{v,a:.05,d,type:'triangle',pan:p,at,wet:.75}); tone(f*2.003,{v:v*.35,a:.07,d:d*.8,pan:-p,at,wet:.9}); };
  function hiss(freq,q,v,type='bandpass'){ const s=ac.createBufferSource(); s.buffer=noise; s.loop=true; const f=ac.createBiquadFilter(); f.type=type; f.frequency.value=freq; f.Q.value=q; const g=ac.createGain(); g.gain.value=v; s.connect(f); f.connect(g); g.connect(out); s.start(0,R()*3); return {s,f,g}; }
  const quiet=()=>{ const t=ac.currentTime; amb.forEach(n=>{ if(n.k) free(n.k); n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0,t,.6); setTimeout(()=>{ try{ n.s.stop(); }catch{} },3500); }); amb=[]; };
  function field(k,v=NATURE[k].v){ const id=cur; clearTimeout(long[k]); load(k).then(b=>{ if(!b||id!==cur||!bg) return; const n=loop(k,out); n.k=k; n.g.gain.setTargetAtTime(v,ac.currentTime,1.2); amb.push(n); }); }
  function scene(p){ const id=back==='pic'?'p'+p:back; if(!ac||!bg||id===cur) return; cur=id; quiet(); const t=ac.currentTime;
    if(back==='quiet') return; if(NATURE[back]) return field(back); if(p===2) return field('surf',.40);
    const lfo=(par,hz,depth)=>{ const o=ac.createOscillator(),g=ac.createGain(); o.frequency.value=hz; g.gain.value=depth; o.connect(g); g.connect(par); o.start(t); amb.push({s:o,g}); };
    const a=hiss(p?300:420,.5,p?.024:.034,'lowpass'); lfo(a.g.gain,.07,.014); amb.push(a); for(const [f,v] of p?[[130.8,.026],[196,.019],[293.7,.011]]:[[110,.028],[164.8,.019],[246.9,.011]]){ const o=ac.createOscillator(),g=ac.createGain(); o.frequency.value=f; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+4); o.connect(g); g.connect(out); g.connect(rev); o.start(); amb.push({s:o,g}); lfo(g.gain,.05+.03*R(),v*.5); } }
  function idle(){ if(!ac||!bg||cur===-1||back!=='pic'||ac.state!=='running') return; const t=ac.currentTime; if(t<nextBell) return; nextBell=t+9+13*R(); const p=R()*1.6-.8; if(cur==='p2'&&rays&&R()<.5) tone(98+30*R(),{v:.045,a:.7,d:3.2,to:150+40*R(),wet:1,pan:p}); else if(cur!=='p2') bell(note((R()*8|0)+3,523),.012,3,p); }
  // I, vi, IV, V: every finished shape is the next step of the same slow song
  const CH=[[130.8,196,261.6,329.6,392],[110,164.8,220,329.6,523.3],[87.3,174.6,261.6,349.2,440],[98,196,293.7,392,493.9]];
  return {
    start(p){ if(!bg&&!fx) return; if(!ac&&!init()) return; if(ac.state!=='running') ac.resume(); scene(p); if(!timer) timer=setInterval(idle,400); },
    scene(p){ if(ac) scene(p); },
    get back(){ return back; }, setBack(b,p){ back=b; if(ac&&p!==null) scene(p); },
    // a creature comes to life: these keep their little voices
    life(k,x){ if(!ac||!fx) return; const p=pan(x); if(k===9) [0,.16,.30].forEach((at,i)=>tone(900+260*i,{v:.045,a:.02,d:.26,to:1700+420*i,wet:.9,pan:p,at})); if(k===8) for(let i=0;i<4;i++) bell(note(5+i*2,330),.025,2.4,p,i*.11); if(k===5||k===6||k===7||k===11){ tone(82,{v:.16,a:.25,d:2.6,to:135,wet:1,pan:p}); tone(165,{v:.05,a:.3,d:2.2,to:260,wet:1,pan:p}); } for(let i=0;i<5;i++) drop(320+420*R()+(k===4?300:0),.075,p+R()*.4-.2,i*.075); },
    down(k,x){ this.up(); if(!ac||!fx||!MIX[k]) return; const m=MIX[k],f=ac.createBiquadFilter(),e=ac.createStereoPanner(); f.type='lowpass'; f.Q.value=.4; f.frequency.value=m[1]; e.pan.value=pan(x); f.connect(e); e.connect(close);
      if(buf[k]) rub={k,f,e,...loop(k,f,0,m[3])}; else { const s=ac.createBufferSource(),g=ac.createGain(); s.buffer=noise; s.loop=true; g.gain.value=0; s.connect(g); g.connect(f); s.start(0,R()*3); rub={k,f,e,s,g}; } this.grain(k,x,.25); },
    move(k,x,v){ if(!ac||!fx) return; if(!rub||rub.k!==k) this.down(k,x); if(!rub) return; const t=ac.currentTime,m=MIX[k],u=Math.min(1,v),g=rub.g.gain; g.cancelScheduledValues(t); g.setTargetAtTime(m[0]*(.16+.84*Math.pow(u,.75)),t,.045); g.setTargetAtTime(0,t+.10,.13); // a resting finger falls silent
      rub.f.frequency.setTargetAtTime(m[1]*Math.pow(m[2]/m[1],Math.pow(u,.8)),t,.07); if(buf[k]) rub.s.playbackRate.setTargetAtTime(m[3]+(m[4]-m[3])*u,t,.12); rub.e.pan.setTargetAtTime(pan(x),t,.04); },
    grain(k,x,v){ if(!ac||!fx||!buf[k]||!MIX[k]) return; const m=MIX[k],S=SAMPLES[k],t=ac.currentTime,s=ac.createBufferSource(),g=ac.createGain(),e=ac.createStereoPanner(),l=.07+.07*R(); s.buffer=buf[k]; s.playbackRate.value=.86+.34*R(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(m[5]*(.35+.65*Math.min(1,v))*(.6+.6*R()),t+.004); g.gain.setTargetAtTime(0,t+l*.4,l*.28); e.pan.value=Math.max(-1,Math.min(1,pan(x)+(R()-.5)*.35)); s.connect(g); g.connect(e); e.connect(close); s.start(t,.25+S.g[R()*S.g.length|0],l*2.2); },
    up(){ if(rub){ const b=rub,t=ac.currentTime; rub=null; b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0,t,.09); setTimeout(()=>{ try{ b.s.stop(); b.e.disconnect(); }catch{} },700); } },
    purr(v){ if(!ac||!fx) return; if(!purr){ if(!v) return; purr={}; load('purr').then(b=>{ if(b) purr=loop('purr',out); else purr=null; }); } if(purr&&purr.g) purr.g.gain.setTargetAtTime(v*1.8,ac.currentTime,v?.35:.8); },
    step(i,x){ if(!ac||!fx) return; bell(note(5+i*2,392),.030,2.2,pan(x)); },
    chord(x){ if(!ac||!fx) return; const c=CH[ch++%4],p=pan(x)*.5; c.forEach((f,i)=>warm(f,.075-.009*i,2.8,p+(i-2)*.12,i*.055)); bell(c[4]*2,.026,2.6,-p,.30); },
    finale(){ if(!ac||!fx) return; const s=[0,1,2,3,0]; s.forEach((c,j)=>CH[c].forEach((f,i)=>warm(f*(j===4&&i===4?2:1),.062-.007*i,j===4?5.5:2.6,(i-2)*.2,j*1.15+i*.13))); for(let i=0;i<14;i++) bell(note(5+i,523),.018,3,Math.sin(i),4.9+i*.13); ch=0; },
    rest(){ this.up(); this.purr(0); if(!ac) return; quiet(); cur=-1; },
    get now(){ return bg&&typeof cur==='string'?(NATURE[back]?back:cur==='p2'&&back==='pic'?'surf':null):null; }, // the nature loop that plays, if any
    rays(n){ rays=n; },
    volume(v){ vol=v; if(ac) out.gain.setTargetAtTime(bg||fx?.85*vol:0,ac.currentTime,.25); },
// the background (music, nature) and the sounds of touch are switched apart; p: the scene of the open picture, null for none
    set(s,p){ const was=bg; bg=s.bg; fx=s.fx; if(!fx){ this.up(); this.purr0(); } if(!bg){ if(ac) quiet(); cur=-1; } if(ac) out.gain.setTargetAtTime(bg||fx?.85*vol:0,ac.currentTime,.15); if(p!==null&&(bg||fx)&&(bg!==was||!ac)) this.start(p); },
    purr0(){ if(purr&&purr.g) purr.g.gain.setTargetAtTime(0,ac.currentTime,.3); },
    get bg(){ return bg; }, get fx(){ return fx; }, get amb(){ return amb.length; }, get rubbing(){ return !!rub; }, get ctx(){ return ac; }, get out(){ return out; }, get ready(){ return Object.keys(buf); } }; })();
document.addEventListener('visibilitychange',()=>{ const a=Sound.ctx; if(a) document.hidden?a.suspend():a.resume(); });
