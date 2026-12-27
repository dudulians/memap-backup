"""Turns finished line drawings into art.js: python3 build-art.py folder_with_png [name ...]
A drawing is 1024 x 2048. Its middle three quarters are the 667 x 1000 page, the rest is only seen on tall wallpapers.
Ink becomes smooth paths. Everything the ink encloses becomes a region; crumbs join a neighbour of their own kind,
so there is little to fill and nothing too small to hit. The region map is stored deflated, row differences first."""
import base64,json,pathlib,re,sys,zlib
import cv2
import numpy as np
from skimage.segmentation import watershed
import potrace
here=pathlib.Path(__file__).parent; W,H=1024,2048; K=667/W; PY0,PY1=H//8,H-H//8 # K: sheet units per pixel
#        smallest region worth its own touch and how large one may grow by merging, in pixels; seeds: places that belong to open water
CFG=json.loads((here/'art.json').read_text())
def regions(g,cfg):
    ink=(g<cfg.get('t',205)).astype(np.uint8); fat=cv2.dilate(ink,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3))) # closes hairline gaps
    n,lab=cv2.connectedComponents(1-fat,connectivity=4); a=np.bincount(lab.ravel(),minlength=n); a[0]=0; lab[(a<14)[lab]]=0
    lab=watershed(255-g.astype(np.int32),lab.astype(np.int32)); u,lab=np.unique(lab,return_inverse=True); lab=lab.reshape(H,W); return lab,ink
def merge(lab,g,cfg):
    n=lab.max()+1; area=np.bincount(lab.ravel(),minlength=n).astype(float); page=np.bincount(lab[PY0:PY1].ravel(),minlength=n).astype(float); nb=[{} for _ in range(n)]
    dark=cv2.erode(g,np.ones((5,5),np.uint8)).astype(float) # how strong the line between two regions is
    for a,b,d in ((lab[:,:-1],lab[:,1:],dark[:,:-1]),(lab[:-1],lab[1:],dark[:-1])):
        m=a!=b; k=a[m].astype(np.int64)*n+b[m]; u,inv=np.unique(k,return_inverse=True); c=np.bincount(inv); s=np.bincount(inv,weights=255-d[m])
        for key,cc,ss in zip(u,c,s):
            x,y=divmod(int(key),n)
            for p,q in ((x,y),(y,x)): e=nb[p].setdefault(q,[0,0]); e[0]+=int(cc); e[1]+=float(ss)
    to=np.arange(n); lo,cap,tiny=cfg.get('min',5000),cfg.get('cap',26000),cfg.get('tiny',1600); live=set(range(n)); stuck=set()
    def join(a,b): # a goes into b
        for q,e in nb[a].items():
            if q!=b: f=nb[b].setdefault(q,[0,0]); f[0]+=e[0]; f[1]+=e[1]; nb[q][b]=f; nb[q].pop(a,None)
        nb[b].pop(a,None); area[b]+=area[a]; page[b]+=page[a]; to[to==a]=b; live.discard(a); stuck.discard(b)
    for a in sorted(live,key=lambda i:area[i]): # what the page never shows must belong to something it does show
        if page[a]<min(900,area[a]*.02+30) and nb[a]:
            c=[q for q in nb[a] if page[q]>=900] or list(nb[a]); join(a,max(c,key=lambda q:nb[a][q][0]))
    while True:
        s=[a for a in live if page[a]<lo and a not in stuck and nb[a]]
        if not s: break
        a=min(s,key=lambda i:page[i]); best=None; tot=sum(e[0] for e in nb[a].values())
        for q,e in nb[a].items():
            if area[q]+area[a]>cap: continue
            v=e[0]/tot*(1.4-e[1]/e[0]/255)/(1+(area[q]/lo)**.5*.35)
            if best is None or v>best[0]: best=(v,q)
        if best and best[0]>cfg.get('ease',.10): join(a,best[1])
        elif page[a]<tiny: join(a,max(nb[a],key=lambda q:nb[a][q][0])) # an islet too small to hit
        else: stuck.add(a)
    u,l=np.unique(to[lab],return_inverse=True); return l.reshape(H,W)
def trace(g):
    b=cv2.resize(g,(W*2,H*2),interpolation=cv2.INTER_CUBIC); b=cv2.GaussianBlur(b,(0,0),.8)<168; num,l,st,_=cv2.connectedComponentsWithStats(b.astype(np.uint8),connectivity=8); b&=(st[:,4]>=26)[l]; b[l==0]=False
    pl=potrace.Bitmap(~b).trace(turdsize=12,alphamax=1.15,opticurve=True,opttolerance=.35); out=[]; f=lambda p:(round(p.x*K*5),round((p.y/2-PY0)*K*10)) # tenths of a unit
    for c in pl:
        x,y=f(c.start_point); out.append(f'M{x} {y}'); cur=[]
        def rel(*pts): return ' '.join(f'{f(p)[0]-x} {f(p)[1]-y}' for p in pts)
        last=''
        for s in c.segments:
            if s.is_corner: a=f(s.c); b2=f(s.end_point); t=f'{a[0]-x} {a[1]-y} {b2[0]-a[0]} {b2[1]-a[1]}'; out.append(('l' if last!='l' else ' ')+t); last='l'; x,y=b2
            else: out.append(('c' if last!='c' else ' ')+rel(s.c1,s.c2,s.end_point)); last='c'; x,y=f(s.end_point)
        out.append('z')
    return re.sub(r' (?=-)','',''.join(out))
def build(name,src):
    cfg=CFG[name]; g=cv2.imread(str(src),0); g=cv2.resize(g,(W,H),interpolation=cv2.INTER_AREA) if g.shape!=(H,W) else g
    lab,ink=regions(g,cfg); raw=lab.max()+1; lab=merge(lab,g,cfg); ar=np.bincount(lab.ravel()); order=np.argsort(-ar); r=np.empty_like(order); r[order]=np.arange(1,len(order)+1); lab=r[lab]; n=int(lab.max()); assert n<=250,(name,n)
    at=lambda x,y:int(lab[min(H-1,max(0,round(y/K)+PY0)),min(W-1,max(0,round(x/K)))]); water=sorted({at(x,y) for x,y in cfg.get('water',[])})
    m=lab.astype(np.uint8); d=m.copy(); d[1:]^=m[:-1]; z=zlib.compressobj(9,zlib.DEFLATED,-15); b=z.compress(d.tobytes())+z.flush(); path=trace(g); pg=np.bincount(lab[PY0:PY1].ravel(),minlength=n+1)[1:]
    print(f'{name}: {raw} -> {n} regions, smallest on the page {pg.min()} px, under 1500 px: {(pg<1500).sum()}, map {len(b)//1024} KB, ink {len(path)//1024} KB, water {water}',flush=True); np.save(f'/tmp/claude-0/s/382247214106/scratchpad/art/{name}.lab.npy' if pathlib.Path('/tmp/claude-0/s/382247214106/scratchpad/art').exists() else '/dev/null',m)
    return dict(n=n,w=water,m=base64.b64encode(b).decode(),d=path)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    src=pathlib.Path(sys.argv[1]); names=sys.argv[2:] or list(CFG); f=here/'art.js'; old=json.loads(f.read_text().split('ART=',1)[1].rstrip().rstrip(';')) if f.exists() else {}
    with ProcessPoolExecutor(4) as ex: old.update(zip(names,ex.map(build,names,[src/(CFG[n].get('file',n)+'.png') for n in names])))
    f.write_text("'use strict';\n/* Drawn pictures, made by build-art.py. n: regions, w: regions of open water, m: region map (1024 x 2048, deflated row differences), d: ink in tenths of a sheet unit */\nconst ART="+json.dumps({k:old[k] for k in CFG if k in old},separators=(',',':'))+';\n'); print('art.js',f.stat().st_size//1024,'KB')
