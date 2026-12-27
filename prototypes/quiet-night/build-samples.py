"""Turns raw recordings into samples.js and two of the nature/ loops: python3 build-samples.py raw_folder
Strokes: pauses are cut out, loudness is evened, the end is folded into the start so the loop has no seam,
and the clearest moments are listed as grains. Backgrounds keep their own rise and fall."""
import base64,json,pathlib,subprocess,sys
import numpy as np
from scipy import signal
SR=44100; raw=pathlib.Path(sys.argv[1]); here=pathlib.Path(__file__).parent; PAD=int(.25*SR)
#        file     highpass lowpass seconds evenness
STROKE={'opal':('opalb1',180,9000,6,.35),'glitter':('glitter2',500,15000,6,.45),'dust':('dust1',300,12000,5,.6),'gold':('goldb1',70,3600,6,.6),'sea':('sea1',160,9000,6,.4),'sand':('sand1',160,13000,6,.6),
 'fur':('fur1',110,5200,5,.7),'meadow':('meadow1',250,11000,5,.6),'paint':('paint1',150,4800,5,.7),'paper':('paper1',250,9000,5,.7),'snow':('snow2',140,11000,6,.45),'wood':('paper2',90,7000,6,.5)}
BODY={'wood':[(196,9,1.),(412,11,.75),(860,12,.45),(1540,10,.22)]} # a dry rub over a resonant board: pitch, narrowness, share
BACK={'fire':('fire1',45,12000,15),'surf':('surf2',45,12000,19)}
def load(f):
    r=subprocess.run(['ffmpeg','-v','error','-i',str(raw/(f+'.mp3')),'-ar',str(SR),'-ac','2','-f','f32le','-'],capture_output=True,check=True).stdout
    return np.frombuffer(r,np.float32).reshape(-1,2).astype(float)
def band(x,lo,hi):
    return signal.sosfilt(signal.butter(2,hi,'low',fs=SR,output='sos'),signal.sosfilt(signal.butter(4,lo,'high',fs=SR,output='sos'),x,axis=0),axis=0)
def env(x,ms): # smooth loudness
    e=signal.sosfiltfilt(signal.butter(2,1000/ms/2,'low',fs=SR,output='sos'),(x if x.ndim==1 else x.mean(1))**2); return np.sqrt(np.maximum(e,1e-12))
def fold(x,n,fade): # equal-power crossfade of what follows the loop into its beginning
    k=np.linspace(0,1,fade)[:,None] if x.ndim==2 else np.linspace(0,1,fade); y=x[:n].copy(); y[:fade]=x[:fade]*np.sqrt(k)+x[n:n+fade]*np.sqrt(1-k); return y
def pack(y,kbps): # the loop is written with a little of itself on both sides: encoder padding then does no harm
    w=np.concatenate([y[-PAD:],y,y[:PAD]]); p=np.clip(w,-1,1).astype('<f4').tobytes()
    return subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac',str(1 if y.ndim==1 else 2),'-i','-','-c:a','libmp3lame','-b:a',f'{kbps}k','-write_xing','0','-f','mp3','-'],input=p,capture_output=True,check=True).stdout
out={}
for k,(f,lo,hi,sec,ev) in STROKE.items():
    a=load(f); c=np.corrcoef(a[:,0],a[:,1])[0,1]; x=band(a.mean(1) if c>.6 else a[:,0],lo,hi); x=x[int(.05*SR):]
    if k in BODY: x=.42*x+sum(g*signal.lfilter(*signal.iirpeak(p,q,fs=SR),x)*2.2 for p,q,g in BODY[k])
    e=env(x,90); keep=e>np.percentile(e,60)*.42 # drop the pauses between strokes
    d=np.diff(np.concatenate([[0],keep.astype(int),[0]])); runs=[(s,t) for s,t in zip(np.where(d==1)[0],np.where(d==-1)[0]) if t-s>.16*SR]; F=int(.05*SR); y=np.zeros(0)
    for s,t in runs:
        g=x[s:t]
        if len(y)>F and len(g)>F: r=np.linspace(0,1,F); y=np.concatenate([y[:-F],y[-F:]*np.sqrt(1-r)+g[:F]*np.sqrt(r),g[F:]])
        else: y=np.concatenate([y,g])
    e=env(y,160); y=y*(np.median(e)/np.maximum(e,np.median(e)*.2))**ev; n=min(int(sec*SR),len(y)-int(.45*SR)); y=fold(y,n,int(.4*SR))
    y/=np.sqrt((y**2).mean()); y=np.tanh(y*.115/.75)*.75 # same loudness for all, peaks rounded off
    q=signal.sosfiltfilt(signal.butter(2,60,'low',fs=SR,output='sos'),abs(y)); sl=signal.sosfiltfilt(signal.butter(2,4,'low',fs=SR,output='sos'),abs(y))+1e-9
    pk,_=signal.find_peaks(q/sl,distance=int(.09*SR)); pk=sorted(sorted(pk,key=lambda i:-(q/sl)[i])[:14]); gr=[round(float(max(0,i-.010*SR)/SR),3) for i in pk if i<n-.2*SR]
    out[k]=dict(n=round(n/SR,4),g=gr,d=base64.b64encode(pack(y,56)).decode()); print(k,f,'%.1fs'%(n/SR),'kept %.0f%%'%(100*keep.mean()),'peak %.2f'%abs(y).max(),len(gr),'grains',len(out[k]['d'])//1024,'KB')
for k,(f,lo,hi,sec) in BACK.items():
    y=band(load(f),lo,hi)[int(.05*SR):]; n=min(int(sec*SR),len(y)-int(2.2*SR)); y=fold(y,n,int(2*SR)); y/=np.sqrt((y**2).mean()); y=np.tanh(y*.10/.8)*.8
    (here/'nature'/(k+'.mp3')).write_bytes(pack(y,128)); print(k,f,'%.4fs'%(n/SR),'peak %.2f'%abs(y).max())
(here/'samples.js').write_text("'use strict';\n/* Recorded textures, made by build-samples.py. n: loop length in seconds, g: moments used as single grains, d: mp3 */\nconst SAMPLES="+json.dumps(out,separators=(',',':'))+';\n'); print('samples.js',(here/'samples.js').stat().st_size//1024,'KB')
