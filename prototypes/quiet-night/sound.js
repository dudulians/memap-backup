'use strict';
/* Nature loops (see nature/CREDITS.md): loop length in seconds and loudness. Every recording is in a file of its own, nature-<name>.js, fetched when it is first wanted, or in the iPhone app's bundle */
const NATURE={rain:{n:40,v:.43},crickets:{n:30,v:.34},forest:{n:60,v:.34},storm:{n:32,v:.54},surf:{n:19,v:.62},purr:{n:14,v:1.5}};
/* Melodic voices for rubbing: every bit of the finger's way is a note of one soft scale, left is low, right is high.
   Nothing can sound wrong together. Made by code, no recordings. Chosen by ear: of all the rubbing sounds only these and the water stayed. */
const Voices=(()=>{ let ac,bus,rev; const R=Math.random,SC=[0,2,4,7,9],hz=(k,base)=>base*Math.pow(2,(12*Math.floor(k/5)+SC[((k%5)+5)%5])/12),str={};
  function init(c,out){ if(ac) return; ac=c; bus=ac.createGain(); bus.gain.value=1; bus.connect(out); const L=ac.sampleRate*3|0,b=ac.createBuffer(2,L,ac.sampleRate); for(let c=0;c<2;c++){ const q=b.getChannelData(c); let lp=0; for(let i=0;i<L;i++){ const k=i/L; lp+=((R()*2-1)-lp)*(.55-.42*k); q[i]=lp*Math.pow(1-k,2.8); } } rev=ac.createConvolver(); rev.buffer=b; const g=ac.createGain(); g.gain.value=.5; rev.connect(g); g.connect(bus); }
  function send(n,p,wet){ const e=ac.createStereoPanner(),a=ac.createGain(),r=ac.createGain(); e.pan.value=p; a.gain.value=1-wet*.5; r.gain.value=wet; n.connect(e); e.connect(a); a.connect(bus); e.connect(r); r.connect(rev); }
  function sine(f,v,a,d,p,{to=0,type='sine',wet=.6,at=0,cut=0}={}){ const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(to) o.frequency.exponentialRampToValueAtTime(f*to,t+d*.6); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+a); g.gain.setTargetAtTime(0,t+a,d/4); o.connect(g); let n=g; if(cut){ n=ac.createBiquadFilter(); n.type='lowpass'; n.frequency.value=cut; g.connect(n); } send(n,p,wet); o.start(t); o.stop(t+a+d*1.6); }
  function string(f){ const k=Math.round(f); if(str[k]) return str[k]; const S=ac.sampleRate,N=Math.round(S/f),L=S*2.4|0,b=ac.createBuffer(1,L,S),q=b.getChannelData(0); let lp=0; for(let i=0;i<N;i++){ lp+=((R()*2-1)-lp)*.35; q[i]=lp*Math.sin(Math.PI*i/N); } for(let i=N;i<L;i++) q[i]=.4985*(q[i-N]+q[i-N+1]); let m=0; for(let i=0;i<L;i++) m=Math.max(m,Math.abs(q[i])); for(let i=0;i<L;i++) q[i]*=(i<60?i/60:1)*Math.min(1,(L-i)/4000)/m; return str[k]=b; }
  const box=(k,p,v=1)=>{ const f=hz(k,523.3); sine(f,.085*v,.003,1.5,p); sine(f*3.01,.016*v,.002,.5,p); sine(f*5.4,.006*v,.002,.2,p); };
  // gap: least time between two notes, s; way: how far the finger goes for one note, in page widths; n: how many steps of the scale from left to right
  const V={
    stars:{gap:.24,way:.10,n:10,soft:'dust',play:(k,p)=>box(k,p,.8)},
    box:{gap:.15,way:.07,n:10,play:(k,p)=>box(k,p)},
    harp:{gap:.11,way:.05,n:13,play:(k,p)=>{ const s=ac.createBufferSource(),g=ac.createGain(); s.buffer=string(hz(k,196)); g.gain.value=.26; s.connect(g); send(g,p,.5); s.start(); }},
    kalimba:{gap:.15,way:.07,n:10,play:(k,p)=>{ const f=hz(k,261.6); sine(f,.17,.003,.95,p,{wet:.4}); sine(f*2.76,.022,.002,.22,p,{wet:.3}); sine(110,.05,.002,.06,p,{wet:.1}); }},
    sandy:{gap:.26,way:.12,n:10,soft:'dust',full:1,play:(k,p)=>{ const f=hz(k,261.6); sine(f,.075,.003,.9,p,{wet:.5}); }}, // the grains rustle, a note only now and then
    bloop:{gap:.20,way:.08,n:10,play:(k,p)=>{ const f=hz(k,196); sine(f,.17,.012,.42,p,{to:1.5,wet:.35}); sine(f*2,.030,.01,.22,p,{to:1.5,wet:.3}); }}, // jelly: round and wet
    glass:{gap:.36,way:.13,n:9,play:(k,p)=>{ const f=hz(k,392); sine(f,.055,.28,2.8,p,{wet:.9}); sine(f*1.004,.045,.34,2.8,-p,{wet:.9}); sine(f*2,.010,.4,1.8,p,{wet:.9}); }} };
  let cur=null,way=0,last=0,was=99,seen=0;
  return {V,init,down(id){ cur=V[id]; way=9; was=99; },
    move(x,s){ if(!cur||!ac) return; const t=ac.currentTime; way+=s*2.4*Math.min(.1,t-seen); seen=t; if(way<cur.way||t-last<cur.gap) return; last=t; way=0; let k=Math.round(Math.max(0,Math.min(1,x))*(cur.n-1)); if(k===was) k+=R()<.5&&k>0?-1:1; was=k; cur.play(k,(x-.5)*1.2); },
    up(){ cur=null; } }; })();

/* The ear side. Rubbing plays one of the voices above, or water held close to the ear: slow is quiet, fast is brighter.
   It follows the finger from left to right. Bells and chords mean something went well. */
const Sound=(()=>{
  let ac=null,out,close,rev,bg=true,fx=true,amb=[],cur=-1,back='pic',noise,nextBell=0,timer=0,rays=0,rub=null,mel=null,purr=null,vol=1,ch=0; const R=Math.random, buf={}, wait={};
  const SC=[0,2,4,7,9], note=(k,base=220)=>base*Math.pow(2,(12*Math.floor(k/5)+SC[((k%5)+5)%5])/12), pan=x=>Math.max(-1,Math.min(1,x*1.7-.85));
  //       loudness, softest and brightest cutoff, pitch when slow and fast, loudness of a grain
  const MIX={dust:[.40,1300,8000,.86,1.05,.20],sea:[.85,900,7000,.86,1.06,.55]};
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
  async function data(k){ if(typeof SAMPLES!=='undefined'&&SAMPLES[k]) return SAMPLES[k].d; if(Native.on) return Native.send('sound',{k}); const N=window.NATURE_D||(window.NATURE_D={}); if(!N[k]) await new Promise(r=>{ const e=document.createElement('script'); e.src='nature-'+k+'.js'; e.onload=e.onerror=()=>{ e.remove(); r(); }; document.head.append(e); }); return N[k]||null; }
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
    life(k,x){ if(!ac||!fx) return; const p=pan(x); if(k===8) for(let i=0;i<4;i++) bell(note(5+i*2,330),.025,2.4,p,i*.11); if(k===5||k===6||k===7||k===11){ tone(82,{v:.16,a:.25,d:2.6,to:135,wet:1,pan:p}); tone(165,{v:.05,a:.3,d:2.2,to:260,wet:1,pan:p}); } for(let i=0;i<5;i++) drop(320+420*R()+(k===4?300:0),.075,p+R()*.4-.2,i*.075); },
    down(k,x){ this.up(); if(!ac||!fx) return; const q=Voices.V[k]; if(q){ Voices.init(ac,out); Voices.down(mel=k); if(q.soft) this.near(q.soft,x); } else { this.near(k,x); this.grain(k,x,.25); } },
    near(k,x){ if(!MIX[k]) return; const m=MIX[k],f=ac.createBiquadFilter(),e=ac.createStereoPanner(); f.type='lowpass'; f.Q.value=.4; f.frequency.value=m[1]; e.pan.value=pan(x); f.connect(e); e.connect(close);
      if(buf[k]) rub={k,f,e,...loop(k,f,0,m[3])}; else { const s=ac.createBufferSource(),g=ac.createGain(); s.buffer=noise; s.loop=true; g.gain.value=0; s.connect(g); g.connect(f); s.start(0,R()*3); rub={k,f,e,s,g}; } },
    move(k,x,v){ if(!ac||!fx) return; const q=Voices.V[k]; if(q){ if(mel!==k) this.down(k,x); Voices.move(x,v); if(!q.soft) return; k=q.soft; v*=q.full?1:.45; } else if(!rub||rub.k!==k) this.down(k,x); if(!rub) return; const t=ac.currentTime,m=MIX[k],u=Math.min(1,v),g=rub.g.gain; g.cancelScheduledValues(t); g.setTargetAtTime(m[0]*(.16+.84*Math.pow(u,.75)),t,.045); g.setTargetAtTime(0,t+.10,.13); // a resting finger falls silent
      rub.f.frequency.setTargetAtTime(m[1]*Math.pow(m[2]/m[1],Math.pow(u,.8)),t,.07); if(buf[k]) rub.s.playbackRate.setTargetAtTime(m[3]+(m[4]-m[3])*u,t,.12); rub.e.pan.setTargetAtTime(pan(x),t,.04); },
    grain(k,x,v){ if(!ac||!fx||!buf[k]||!MIX[k]) return; const m=MIX[k],S=SAMPLES[k],t=ac.currentTime,s=ac.createBufferSource(),g=ac.createGain(),e=ac.createStereoPanner(),l=.07+.07*R(); s.buffer=buf[k]; s.playbackRate.value=.86+.34*R(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(m[5]*(.35+.65*Math.min(1,v))*(.6+.6*R()),t+.004); g.gain.setTargetAtTime(0,t+l*.4,l*.28); e.pan.value=Math.max(-1,Math.min(1,pan(x)+(R()-.5)*.35)); s.connect(g); g.connect(e); e.connect(close); s.start(t,.25+S.g[R()*S.g.length|0],l*2.2); },
    up(){ if(mel){ mel=null; Voices.up(); } if(rub){ const b=rub,t=ac.currentTime; rub=null; b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0,t,.09); setTimeout(()=>{ try{ b.s.stop(); b.e.disconnect(); }catch{} },700); } },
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
    get bg(){ return bg; }, get fx(){ return fx; }, get amb(){ return amb.length; }, get rubbing(){ return !!(rub||mel); }, get ctx(){ return ac; }, get out(){ return out; }, get ready(){ return Object.keys(buf); } }; })();
document.addEventListener('visibilitychange',()=>{ const a=Sound.ctx; if(a) document.hidden?a.suspend():a.resume(); });
