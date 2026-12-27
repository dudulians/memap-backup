'use strict';
/* Melodic voices for rubbing: every bit of the finger's way is a note of one soft scale, left is low, right is high.
   Nothing can sound wrong together. Made by code, no recordings. Tried out on the sounds page first. */
const Voices=(()=>{ let ac,bus,rev; const R=Math.random,SC=[0,2,4,7,9],hz=(k,base)=>base*Math.pow(2,(12*Math.floor(k/5)+SC[((k%5)+5)%5])/12),str={};
  function init(c,out){ if(ac) return; ac=c; bus=ac.createGain(); bus.gain.value=1; bus.connect(out); const L=ac.sampleRate*3|0,b=ac.createBuffer(2,L,ac.sampleRate); for(let c=0;c<2;c++){ const q=b.getChannelData(c); let lp=0; for(let i=0;i<L;i++){ const k=i/L; lp+=((R()*2-1)-lp)*(.55-.42*k); q[i]=lp*Math.pow(1-k,2.8); } } rev=ac.createConvolver(); rev.buffer=b; const g=ac.createGain(); g.gain.value=.5; rev.connect(g); g.connect(bus); }
  function send(n,p,wet){ const e=ac.createStereoPanner(),a=ac.createGain(),r=ac.createGain(); e.pan.value=p; a.gain.value=1-wet*.5; r.gain.value=wet; n.connect(e); e.connect(a); a.connect(bus); e.connect(r); r.connect(rev); }
  function sine(f,v,a,d,p,{to=0,type='sine',wet=.6,at=0,cut=0}={}){ const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(to) o.frequency.exponentialRampToValueAtTime(f*to,t+d*.6); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(v,t+a); g.gain.setTargetAtTime(0,t+a,d/4); o.connect(g); let n=g; if(cut){ n=ac.createBiquadFilter(); n.type='lowpass'; n.frequency.value=cut; g.connect(n); } send(n,p,wet); o.start(t); o.stop(t+a+d*1.6); }
  function string(f){ const k=Math.round(f); if(str[k]) return str[k]; const S=ac.sampleRate,N=Math.round(S/f),L=S*2.4|0,b=ac.createBuffer(1,L,S),q=b.getChannelData(0); let lp=0; for(let i=0;i<N;i++){ lp+=((R()*2-1)-lp)*.35; q[i]=lp*Math.sin(Math.PI*i/N); } for(let i=N;i<L;i++) q[i]=.4985*(q[i-N]+q[i-N+1]); let m=0; for(let i=0;i<L;i++) m=Math.max(m,Math.abs(q[i])); for(let i=0;i<L;i++) q[i]*=(i<60?i/60:1)*Math.min(1,(L-i)/4000)/m; return str[k]=b; }
  const TUNE=[4,5,7,9,7,5,4,2, 3,5,7,8,7,5,3,2, 0,3,5,7,5,3,2,0, 1,4,6,8,6,4,3,1], ROOT=[-5,-7,-10,-8]; let step=0,song=0;
  const box=(k,p,v=1)=>{ const f=hz(k,523.3); sine(f,.085*v,.003,1.5,p); sine(f*3.01,.016*v,.002,.5,p); sine(f*5.4,.006*v,.002,.2,p); };
  const keys=(k,p,v=1,at=0)=>{ const f=hz(k,220); sine(f,.13*v,.012,2.4,p,{at,type:'triangle',cut:1400}); sine(f*2,.03*v,.01,1.4,p,{at}); sine(f*3,.010*v,.008,.7,p,{at}); };
  // gap: least time between two notes, s; way: how far the finger goes for one note, in page widths; n: how many steps of the scale from left to right
  const V={
    stars:{gap:.24,way:.10,n:10,soft:'dust',play:(k,p)=>box(k,p,.8)},
    box:{gap:.15,way:.07,n:10,play:(k,p)=>box(k,p)},
    harp:{gap:.11,way:.05,n:13,play:(k,p)=>{ const s=ac.createBufferSource(),g=ac.createGain(); s.buffer=string(hz(k,196)); g.gain.value=.26; s.connect(g); send(g,p,.5); s.start(); }},
    kalimba:{gap:.15,way:.07,n:10,play:(k,p)=>{ const f=hz(k,261.6); sine(f,.17,.003,.95,p,{wet:.4}); sine(f*2.76,.022,.002,.22,p,{wet:.3}); sine(110,.05,.002,.06,p,{wet:.1}); }},
    glass:{gap:.36,way:.13,n:9,play:(k,p)=>{ const f=hz(k,392); sine(f,.055,.28,2.8,p,{wet:.9}); sine(f*1.004,.045,.34,2.8,-p,{wet:.9}); sine(f*2,.010,.4,1.8,p,{wet:.9}); }},
    keys:{gap:.20,way:.09,n:11,play:(k,p)=>keys(k,p)},
    drops:{gap:.13,way:.06,n:10,play:(k,p)=>{ const f=hz(k,440)*(1+R()*.01); sine(f,.13,.004,.24,p,{to:1.45,wet:.75}); }},
    space:{gap:.55,way:.18,n:8,play:(k,p)=>{ const f=hz(k,196); sine(f,.13,.4,3.4,p,{wet:.9}); sine(f*1.5,.065,.5,3.2,-p,{wet:1}); sine(f*1.003,.085,.5,3.4,-p,{wet:.9}); if(R()<.45) sine(hz(k+10,196)*2,.026,.01,2.4,p,{wet:1,at:.2}); }},
    chimes:{gap:.17,way:.07,n:9,play:(k,p)=>{ const f=hz(k+(R()*3|0),1046.5); sine(f,.030,.003,2.6,p,{wet:.9}); sine(f*2.74,.006,.002,.8,p,{wet:.9}); }},
    song:{gap:.30,way:.11,n:8,play:(k,p)=>{ const i=song++%TUNE.length; keys(TUNE[i]+5,p); if(i%8===0) keys(ROOT[i/8|0]+5,-p*.5,.75); if(i%4===2) box(TUNE[i]+5,-p,.35); }} };
  let cur=null,way=0,last=0,px=0,was=99;
  return {V,init,down(id,x){ cur=V[id]; way=9; px=x; was=99; },
    move(x,dx){ if(!cur||!ac) return; way+=Math.abs(dx); const t=ac.currentTime; if(way<cur.way||t-last<cur.gap) return; last=t; way=0; let k=Math.round(Math.max(0,Math.min(1,x))*(cur.n-1)); if(k===was) k+=R()<.5&&k>0?-1:1; was=k; cur.play(k,(x-.5)*1.2); },
    up(){ cur=null; } }; })();
