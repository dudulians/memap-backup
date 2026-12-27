'use strict';
/* All sound is made in code: noise, sine waves and a synthetic echo, no files.
   Notes come from a pentatonic scale, so any finger movement stays in tune. */
const Sound=(()=>{
  let ac=null,out,rev,on=true,amb=[],cur=-1,brush=null,last=0,lx=-1,ly=-1,noise,nextBell=0,timer=0,rays=0;
  const SC=[0,2,4,7,9], note=(k,base=220)=>base*Math.pow(2,(12*Math.floor(k/5)+SC[((k%5)+5)%5])/12), R=Math.random;
  function init(){
    const C=window.AudioContext||window.webkitAudioContext; if(!C) return false; ac=new C();
    out=ac.createGain(); out.gain.value=0; const cp=ac.createDynamicsCompressor(); cp.threshold.value=-18; cp.ratio.value=5; out.connect(cp); cp.connect(ac.destination); out.gain.setTargetAtTime(.8,ac.currentTime,.4);
    noise=ac.createBuffer(1,ac.sampleRate*4,ac.sampleRate); const d=noise.getChannelData(0); let b=0; for(let i=0;i<d.length;i++){ const w=R()*2-1; b=(b+.03*w)/1.03; d[i]=w*.35+b*2.2; } for(let i=0;i<4000;i++) d[i]=d[i]*(i/4000)+d[d.length-4000+i]*(1-i/4000);
    const L=Math.floor(ac.sampleRate*3.2),ir=ac.createBuffer(2,L,ac.sampleRate); for(let c=0;c<2;c++){ const q=ir.getChannelData(c); let lp=0; for(let i=0;i<L;i++){ const k=i/L; lp+=((R()*2-1)-lp)*(.65-.5*k); q[i]=lp*Math.pow(1-k,2.6); } }
    rev=ac.createConvolver(); rev.buffer=ir; const w=ac.createGain(); w.gain.value=.55; rev.connect(w); w.connect(out); return true; }
  // one note: a gliding pitch, a soft envelope, a share of echo
  function tone(f,{v=.1,a=.005,d=1,type='sine',to=f,wet=.7,pan=0,at=0}={}){ const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(to!==f) o.frequency.exponentialRampToValueAtTime(to,t+d*.5); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+a); g.gain.exponentialRampToValueAtTime(.0001,t+a+d); o.connect(g); let e=g; if(ac.createStereoPanner){ e=ac.createStereoPanner(); e.pan.value=Math.max(-1,Math.min(1,pan)); g.connect(e); } const s=ac.createGain(),r=ac.createGain(); s.gain.value=1-wet*.6; r.gain.value=wet; e.connect(s); s.connect(out); e.connect(r); r.connect(rev); o.start(t); o.stop(t+a+d+.05); }
  const bell=(f,v,d,pan,at=0)=>{ tone(f,{v,d,pan,at}); tone(f*2.756,{v:v*.28,d:d*.45,pan,at}); tone(f*5.404,{v:v*.10,d:d*.2,pan,at}); };
  const drop=(f,v,pan,at=0)=>tone(f,{v,d:.20,to:f*1.9,a:.004,pan,wet:.6,at});
  function hiss(freq,q,v,type='bandpass'){ const s=ac.createBufferSource(); s.buffer=noise; s.loop=true; const f=ac.createBiquadFilter(); f.type=type; f.frequency.value=freq; f.Q.value=q; const g=ac.createGain(); g.gain.value=v; s.connect(f); f.connect(g); g.connect(out); s.start(0,R()*3); return {s,f,g}; }
  function sing(m,x,y,first){ const k=Math.round((1-y)*11+x*3),p=x*1.6-.8;
    switch(m){
      case 'e': break;
      case 2: tone(note(k,196),{v:.13,d:.7,type:'triangle',pan:p}); break;
      case 1: bell(note(k,392),.075,2.2,p); if(first) bell(note(k+2,392),.05,2.4,-p,.12); break;
      case 3: tone(note(k,262),{v:.12,d:.55,a:.003,type:'triangle',pan:p}); tone(note(k,524),{v:.035,d:.25,pan:p}); break;
      case 4: tone(note(k,131),{v:.12,a:.06,d:1.1,pan:p}); break;
      case 5: for(let i=0;i<4;i++) tone(note(k+i*2+(R()*3|0),880),{v:.028,d:.6+.5*R(),pan:R()*1.6-.8,at:i*.05,wet:.9}); break;
      case 6: bell(note(k,784),.045,2.8,p); break;
      case 7: tone(note(k,147),{v:.12,a:.03,d:2.8,pan:p}); tone(note(k,147)*2.01,{v:.06,a:.03,d:2.3,pan:p}); tone(note(k,147)*3.98,{v:.02,d:1.3,pan:p}); break;
      case 8: drop(note(k,392),.075,p); drop(note(k+4,392),.045,-p,.07+.08*R()); break;
      case 9: tone(note(k,196),{v:.06,a:.02,d:.8,pan:p}); break; } }
  const BR={e:[1500,.5,.12],1:[5200,1.4,.035],2:[900,.6,.05],3:[2600,.7,.09],4:[520,.6,.14],5:[7200,1.2,.06],6:[6400,1.6,.03],7:[420,1.6,.09],8:[1250,.8,.19],9:[3300,.5,.17]};
  function scene(p){ if(!ac||p===cur) return; cur=p; const t=ac.currentTime; amb.forEach(n=>{ n.g.gain.setTargetAtTime(0,t,.6); setTimeout(()=>n.s.stop(),3500); }); amb=[];
    const lfo=(par,hz,depth,ph=0)=>{ const o=ac.createOscillator(),g=ac.createGain(); o.frequency.value=hz; g.gain.value=depth; o.connect(g); g.connect(par); o.start(t+ph); amb.push({s:o,g}); };
    if(p===2){ const a=hiss(620,.4,.085,'lowpass'),b=hiss(2400,.5,.022); lfo(a.g.gain,.0987,.055); lfo(b.g.gain,.0987,.020); lfo(a.f.frequency,.0987,260); amb.push(a,b); } // the surf breathes slowly
    else { const a=hiss(p?300:420,.5,p?.030:.045,'lowpass'); lfo(a.g.gain,.07,.018); amb.push(a); for(const [f,v] of p?[[130.8,.030],[196,.022],[293.7,.014]]:[[110,.032],[164.8,.022],[246.9,.014]]){ const o=ac.createOscillator(),g=ac.createGain(); o.frequency.value=f; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+4); o.connect(g); g.connect(out); g.connect(rev); o.start(); amb.push({s:o,g}); lfo(g.gain,.05+.03*R(),v*.5); } } }
  function idle(){ if(!ac||!on||cur<0||ac.state!=='running') return; const t=ac.currentTime; if(t<nextBell) return; nextBell=t+3.5+6*R(); const k=(R()*8|0)+3,p=R()*1.6-.8; if(cur===2){ if(rays&&R()<.45) tone(98+30*R(),{v:.06,a:.7,d:3.2,to:150+40*R(),wet:1,pan:p}); else drop(note(k,440),.025,p); } else bell(note(k,523),.018,3,p); }
  return {
    start(p){ if(!on) return; if(!ac&&!init()) return; if(ac.state!=='running') ac.resume(); scene(p); if(!timer) timer=setInterval(idle,400); },
    scene(p){ if(ac&&on) scene(p); },
    touch(m,x,y){ if(!ac||!on) return; lx=x; ly=y; last=ac.currentTime; const s=String(m); if(s[0]==='f'){ const k=+s.slice(1),p=x*1.6-.8; if(k>11){ for(let i=0;i<6;i++) tone(note(9+(R()*7|0)+(k===17?5:0),330),{v:.045,a:.004,d:.35+.5*R(),pan:p+R()*.8-.4,at:i*(k===15?.045:.085),wet:.9}); if(k===15||k===16) for(let i=0;i<9;i++) tone(150+20*R(),{v:.03,a:.004,d:.05,pan:p,at:i*.035}); return; }
      if(k===9) [0,.16,.30].forEach((at,i)=>tone(900+260*i,{v:.055,a:.02,d:.26,to:1700+420*i,wet:.9,pan:p,at})); if(k===8) for(let i=0;i<4;i++) bell(note(5+i*2,330),.03,2.4,p,i*.11); if(k===5||k===6||k===7||k===11){ tone(82,{v:.16,a:.25,d:2.6,to:135,wet:1,pan:p}); tone(165,{v:.05,a:.3,d:2.2,to:260,wet:1,pan:p}); } for(let i=0;i<5;i++) drop(320+420*R()+(k===4?300:0),.085,p+R()*.4-.2,i*.075); return; }
      sing(m,x,y,true); const [f,q]=BR[m]||BR.e; if(brush) brush.s.stop(); brush=hiss(f,q,0); },
    move(m,x,y,v){ if(!ac||!on) return; const t=ac.currentTime,[f,q,g]=BR[m]||BR.e; if(brush){ brush.g.gain.setTargetAtTime(g*Math.min(1,v*1.3),t,.05); brush.g.gain.setTargetAtTime(0,t+.12,.18); brush.f.frequency.setTargetAtTime(f*(.8+.5*(1-y)),t,.08); } if(Math.hypot(x-lx,y-ly)>.055&&t-last>.10){ lx=x; ly=y; last=t; sing(m,x,y,false); } },
    up(){ if(brush){ const b=brush; brush=null; b.g.gain.setTargetAtTime(0,ac.currentTime,.12); setTimeout(()=>b.s.stop(),900); } },
    rest(){ this.up(); if(!ac) return; const t=ac.currentTime; amb.forEach(n=>{ n.g.gain.setTargetAtTime(0,t,.4); setTimeout(()=>n.s.stop(),2500); }); amb=[]; cur=-1; },
    rays(n){ rays=n; },
    toggle(p){ on=!on; if(on) this.start(p); if(ac) out.gain.setTargetAtTime(on?.8:0,ac.currentTime,.15); return on; },
    get ctx(){ return ac; }, get out(){ return out; } }; })();
document.addEventListener('visibilitychange',()=>{ const a=Sound.ctx; if(a) document.hidden?a.suspend():a.resume(); });
