"""Turns finished line drawings into art.js: python3 build-art.py folder_with_png [name ...]
A drawing is 1024 x 2048. The whole of it is the page; its middle three quarters, 667 x 1000 units, are what the gallery shows.
Ink becomes smooth paths. Everything the ink encloses becomes a region of its own: a line is always a border. Lines that
stop just short of the next one are closed first (wide gaps by hand: 'ink' in art.json), only specks join a neighbour. Kin are the larger groups that looks.js
colours together. The region map is stored deflated, row differences first, low bytes and then high bytes."""
import base64,json,pathlib,re,sys,zlib
import cv2
import numpy as np
from skimage.segmentation import watershed
from skimage.morphology import skeletonize
import potrace
here=pathlib.Path(__file__).parent; W,H=1024,2048; K=667/W; PY0,PY1=H//8,H-H//8 # K: sheet units per pixel
#        smallest region worth its own touch and how large one may grow by merging, in pixels; seeds: places that belong to open water
CFG=json.loads((here/'art.json').read_text())
def regions(g,cfg):
    ink=(g<cfg.get('t',205)).astype(np.uint8); fat=cv2.dilate(ink,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3))) # closes hairline gaps
    n,lab=cv2.connectedComponents(1-fat,connectivity=4); a=np.bincount(lab.ravel(),minlength=n); a[0]=0; lab[(a<14)[lab]]=0
    lab=watershed(255-g.astype(np.int32),lab.astype(np.int32)); u,lab=np.unique(lab,return_inverse=True); lab=lab.reshape(H,W); return lab,ink
def close(ink,g,reach=24,near=8,edge=34):
    """Closes the gaps in a line: two ends that look at each other, an end just short of the next line or of the paper's edge"""
    sk=skeletonize(ink>0).astype(np.uint8); nb=cv2.filter2D(sk,-1,np.array([[1,1,1],[1,0,1],[1,1,1]],np.uint8),borderType=cv2.BORDER_CONSTANT); out=ink.copy(); cuts=[]; ends=[]
    for y,x in zip(*np.nonzero((sk>0)&(nb==1))):
        py,px=y,x; path=[(y,x)]; seen={(y,x)}
        while len(path)<16:
            c=[(py+j,px+i) for j in (-1,0,1) for i in (-1,0,1) if (j or i) and 0<=py+j<H and 0<=px+i<W and sk[py+j,px+i] and (py+j,px+i) not in seen]
            if len(c)!=1: break
            py,px=c[0]; seen.add(c[0]); path.append(c[0])
        if len(path)<10 or min(g[p] for p in path)>110: continue # a burr on the skeleton, or a breath of shading
        ends.append((int(x),int(y),float(np.arctan2(y-path[-1][0],x-path[-1][1]))))
    turn=lambda a,b:abs((a-b+np.pi)%(2*np.pi)-np.pi); free=lambda x0,y0,x1,y1,d:sum(bool(ink[int(round(y0+(y1-y0)*k/d)),int(round(x0+(x1-x0)*k/d))]) for k in range(1,int(d)))
    for n,(x,y,a) in enumerate(ends):
        best=None
        for m,(u,v,b) in enumerate(ends):
            d=np.hypot(u-x,v-y)
            if m==n or d>reach or d<1: continue
            c=np.arctan2(v-y,u-x); t1,t2=turn(a,c),turn(b,c+np.pi)
            if max(t1,t2)<.75 and free(x,y,u,v,max(d,1))<=6 and (best is None or d<best[0]): best=(d,u,v)
        if best is None:
            for da in (0,.2,-.2,.4,-.4):
                c,s=np.cos(a+da),np.sin(a+da); left=False
                for t in range(1,edge+1):
                    X,Y=int(round(x+c*t)),int(round(y+s*t)); off=not(0<=X<W and 0<=Y<H)
                    if not off and not ink[Y,X]: left=True; continue
                    if off or (left and t<=near):
                        if best is None or t<best[0]: best=(t,X,Y)
                    if off or left: break
        if best: cv2.line(out,(x,y),(best[1],best[2]),1,2); cuts.append((x,y,best[1],best[2]))
    return out,cuts
def shapes(g,cfg):
    ink=(g<cfg.get('t',205)).astype(np.uint8); ink,cuts=close(ink,g); fat=cv2.dilate(ink,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(3,3)))
    n,lab=cv2.connectedComponents(1-fat,connectivity=4); a=np.bincount(lab.ravel(),minlength=n); a[0]=0; lab[(a<14)[lab]]=0
    cost=255-g.astype(np.int32); cost[(ink>0)&(g>=cfg.get('t',205))]=200; lab=watershed(cost,lab.astype(np.int32)); u,lab=np.unique(lab,return_inverse=True); lab=lab.reshape(H,W); lab=specks(doors(lab,g),g,cfg); g=g.copy(); num=0
    for x0,y0,x1,y1 in cuts: # a gap that really parts two shapes gets the missing bit of line
        d=max(1,np.hypot(x1-x0,y1-y0)); u,v=-(y1-y0)/d*4,(x1-x0)/d*4; mx,my=(x0+x1)/2,(y0+y1)/2; at=lambda k:lab[min(H-1,max(0,int(my+v*k))),min(W-1,max(0,int(mx+u*k)))]
        if at(1)!=at(-1): cv2.line(g,(x0,y0),(x1,y1),40,3,cv2.LINE_AA); num+=1
    return lab,num,g
def doors(lab,g,wide=.17):
    """Two shapes with hardly a line between them are one shape"""
    n=lab.max()+1; dark=cv2.erode(g,np.ones((7,7),np.uint8)); par=list(range(n)); tot={}; gap={}
    for a,b,d in ((lab[:,:-1],lab[:,1:],dark[:,:-1]),(lab[:-1],lab[1:],dark[:-1])):
        m=a!=b; lo,hi=np.minimum(a[m],b[m]).astype(np.int64),np.maximum(a[m],b[m]); u,inv=np.unique(lo*n+hi,return_inverse=True); c=np.bincount(inv); o=np.bincount(inv,weights=d[m]>190)
        for k,x,y in zip(u,c,o): k=int(k); tot[k]=tot.get(k,0)+x; gap[k]=gap.get(k,0)+y
    def root(i):
        while par[i]!=i: par[i]=par[par[i]]; i=par[i]
        return i
    for k in tot:
        if gap[k]>wide*tot[k]: par[root(k//n)]=root(k%n)
    u,l=np.unique(np.array([root(i) for i in range(n)])[lab],return_inverse=True); return l.reshape(H,W)
def specks(lab,g,cfg,least=110):
    n=lab.max()+1; area=np.bincount(lab.ravel(),minlength=n).astype(float); nb=[{} for _ in range(n)]
    dark=cv2.erode(g,np.ones((5,5),np.uint8)).astype(float)
    for a,b,d in ((lab[:,:-1],lab[:,1:],dark[:,:-1]),(lab[:-1],lab[1:],dark[:-1])):
        m=a!=b; u,inv=np.unique(a[m].astype(np.int64)*n+b[m],return_inverse=True); w=np.bincount(inv,weights=.15+d[m]/255)
        for key,v in zip(u,w): x,y=divmod(int(key),n); nb[x][y]=nb[x].get(y,0)+v; nb[y][x]=nb[y].get(x,0)+v
    to=np.arange(n)
    for a in sorted(range(n),key=lambda i:area[i]):
        if area[a]>=least or not nb[a]: continue
        c=[q for q in nb[a] if area[q]>=least] or list(nb[a]); b=max(c,key=lambda q:nb[a][q])
        for q,v in nb[a].items():
            nb[q].pop(a,None)
            if q!=b: nb[b][q]=nb[b].get(q,0)+v; nb[q][b]=nb[b][q]
        area[b]+=area[a]; to[to==a]=b; nb[a]={}
    u,l=np.unique(to[lab],return_inverse=True); return l.reshape(H,W)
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
    for x0,y0,x1,y1 in cfg.get('ink',[]): g=g.copy(); cv2.line(g,(x0,y0),(x1,y1),25,3,cv2.LINE_AA) # wide gaps, closed by hand
    def sort(lab): ar=np.bincount(lab.ravel()); order=np.argsort(-ar); r=np.empty_like(order); r[order]=np.arange(1,len(order)+1); return r[lab]
    kin=sort(merge(regions(g,cfg)[0],g,cfg)); lab,num,g=shapes(g,cfg); lab=sort(lab); n=int(lab.max()); assert n<2000 and kin.max()<=255,(name,n)
    at=lambda x,y:int(kin[min(H-1,max(0,round(y/K)+PY0)),min(W-1,max(0,round(x/K)))]); wet={at(x,y) for x,y in cfg.get('water',[])}
    u,c=np.unique(lab.ravel().astype(np.int64)*256+kin.ravel(),return_counts=True); fam=[0]*(n+1); top=[0]*(n+1)
    for k,q in zip(u,c): r,f=divmod(int(k),256); fam[r],top[r]=(f,q) if q>top[r] else (fam[r],top[r])
    water=[r for r in range(1,n+1) if fam[r] in wet]
    m=lab.astype(np.uint16); d=m.copy(); d[1:]^=m[:-1]; z=zlib.compressobj(9,zlib.DEFLATED,-15); b=z.compress((d&255).astype(np.uint8).tobytes()+(d>>8).astype(np.uint8).tobytes())+z.flush(); path=trace(g); pg=np.bincount(lab.ravel(),minlength=n+1)[1:]
    print(f'{name}: {n} regions, {kin.max()} kin, closed {num} gaps, smallest {pg.min()} px, under 400 px: {(pg<400).sum()}, map {len(b)//1024} KB, ink {len(path)//1024} KB, water {len(water)}',flush=True)
    if (src.parent/f'{name}.lab.npy').exists(): np.save(src.parent/f'{name}.new.npy',m) # to look at while working on this script
    return dict(n=n,w=water,k=fam,**{t:cfg[t] for t in 'jar' if t in cfg},m=base64.b64encode(b).decode(),d=path)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    src=pathlib.Path(sys.argv[1]); names=sys.argv[2:] or list(CFG); f=here/'art.js'; old=json.loads(f.read_text().split('ART=',1)[1].rstrip().rstrip(';')) if f.exists() else {}
    with ProcessPoolExecutor(4) as ex: old.update(zip(names,ex.map(build,names,[src/(CFG[n].get('file',n)+'.png') for n in names])))
    for k in names: # the map and the outline go to the page's own file, before its painting if there is one
        q=here/f'paint-{k}.js'; paint=[l for l in q.read_text().split('\n') if l.startswith(f'ART.{k}.p=')] if q.exists() else []
        q.write_text('\n'.join([f'Object.assign(ART.{k},'+json.dumps({t:old[k].pop(t) for t in 'md'},separators=(',',':'))+');',*paint])+'\n')
    f.write_text("'use strict';\n/* Drawn pictures, made by build-art.py. n: regions, w: regions of open water, k: the kin of every region, j and a: what is coloured together, see art.json. The rest waits in paint-<page>.js until the page is opened: m: region map (1024 x 2048, deflated row differences), d: ink in tenths of a sheet unit, p: the painting, see paint.js */\nconst ART="+json.dumps({k:old[k] for k in CFG if k in old},separators=(',',':'))+';\n'); print('art.js',f.stat().st_size//1024,'KB')
