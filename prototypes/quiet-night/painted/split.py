import cv2,numpy as np,json
from scipy import ndimage as nd
from skimage.segmentation import watershed
import seg; O,names,bh,cost,el=seg.O.copy(),seg.names,seg.bh,seg.cost,seg.el; H,W=O.shape; yy,xx=seg.yy,seg.xx
R=np.zeros((H,W),np.int32); info=[None]; n=0; ink=cv2.GaussianBlur(bh,(0,0),.7)
force=np.zeros((H,W),np.uint8)
def cut(*p):
    P=np.array(p,np.float32); cv2.polylines(force,[np.round(P).astype(np.int32)],False,1,2)
cut((236,855),(330,905),(455,1003)); cut((872,860),(760,915),(640,1000))
cut((252,775),(262,790),(248,806),(243,830),(246,857),(240,880),(250,905),(300,935),(395,992),(455,1024)); cut((832,776),(850,797),(861,828),(855,858),(858,880),(850,905),(800,935),(738,962),(682,1004),(645,1026))
for x,y in ((300,1322),(337,1292),(368,1276),(400,1266),(422,1272),(452,1276),(475,1292),(503,1312)): cut((x,y),(418+(x-418)*.12,1432))
cut((290,1382),(288,1350),(292,1330),(305,1312),(330,1295),(360,1280),(390,1270),(420,1277),(455,1280),(475,1297),(505,1312),(512,1335),(525,1352),(515,1370),(470,1402),(430,1433),(405,1430),(350,1405),(300,1392),(290,1382))
cut((530,630),(536,770),(543,905)); cut((418,668),(428,650),(443,633),(476,618),(512,630),(530,648),(549,631),(590,622),(630,635),(644,655),(655,670))
def take(m,name,thr=None,least=300,op=3,thick=0):
    global n
    if thr is None: n+=1; R[m]=n; info.append(name); return
    q=cv2.erode((m&(ink<thr)&(force==0)).astype(np.uint8),el(op)); l,c=nd.label(q); s=nd.sum(q,l,range(c+1)); dt=cv2.distanceTransform(q,cv2.DIST_L2,3); t=nd.maximum(dt,l,range(c+1)); keep=[i for i in range(1,c+1) if s[i]>=least and t[i]>=thick]
    if len(keep)<2: return take(m,name)
    k=np.zeros((H,W),np.int32)
    for j,i in enumerate(keep): k[l==i]=j+1
    w=watershed(np.maximum(cost,force*200),k,mask=m)
    for j in range(len(keep)): n+=1; R[w==j+1]=n; info.append(name)
T=dict(shell=(9,300,3,3),low=(10,500,3),lip=(11,900,3),scallop=(200,60,1),cone=(11,260,3),snail=(11,150,3),weed=(13,900,3,6.5))
for i,nm in names.items():
    m=O==i
    if m.sum()<40: continue
    if nm=='weed':
        l,c=nd.label(m)
        for j in range(1,c+1):
            if (l==j).sum()>=1500: take(l==j,nm,*T[nm])
    else: take(m,nm,*T.get(nm,()))
def join(a,b): R[R==R[b[1],b[0]]]=R[a[1],a[0]]
join((300,1035),(760,1050)); join((300,1035),(545,1100))
at=lambda x,y:R[y,x]
rim=[at(590,606),at(480,606),at(868,830),at(230,830),at(690,636),at(290,708)]; print('rim',rim,'ribs',[at(*p) for p in ((480,760),(590,760),(700,760),(385,760),(320,830),(300,900),(760,830),(800,900),(300,870))])
join((890,1470),(912,1470)); join((985,1440),(968,1452))
for q in rim:
    if q: R[R==q]=rim[0]
info[rim[0]]='rim'; info[at(545,1124)]='liprim'; info[at(284,1385)]='scrim'; print(info[at(545,1124)],at(545,1124),at(300,1035))
# the whole page: 512 rows of water above
F=np.zeros((2048,W),np.int32); F[512:]=R; Y,X=np.mgrid[0:2048,0:W]; wave=lambda p:np.interp(np.arange(W),*zip(*p))+7*np.sin(np.arange(W)/47.)+4*np.sin(np.arange(W)/21.+1)
far=wave([(0,262),(300,300),(620,262),(1023,300)]); surf=512+wave([(0,232),(200,212),(400,205),(560,222),(720,212),(1023,190)]); floor=512+wave([(0,1128),(250,1140),(330,1158),(800,1158),(1023,1132)])
for nm,c in (('surface',Y<surf),('water',(Y>=surf)&(Y<floor)),('sand',Y>=floor)): n+=1; info.append(nm); F[(F==0)&c]=n
def poly(to,pts,only=None):
    m=np.zeros(F.shape,np.uint8); cv2.fillPoly(m,[np.array(pts,np.int32)],1); m=m>0
    if only: m&=np.isin(F,[i for i in range(1,n+1) if info[i] in only])
    F[m]=F[to[1],to[0]]
poly((330,1222),((322,1216),(310,1219),(290,1224),(272,1236),(262,1250),(257,1265),(256,1280),(258,1292),(265,1295),(272,1300),(276,1285),(276,1265),(286,1248),(302,1234),(328,1231)),('water','sand'))
poly((170,1920),((0,1850),(55,1850),(58,1873),(40,1874),(20,1876),(0,1881))); poly((40,2030),((88,2048),(88,2026),(95,2024),(104,2034),(113,2048)))
poly((960,1180),((912,1240),(915,1215),(930,1200),(955,1190),(965,1200),(945,1255),(938,1268),(926,1296),(918,1275)),('water','weed')); poly((310,600),((279,625),(296,624),(297,636),(293,648),(288,657),(283,655)),('weed',)); poly((886,1455),((890,1438),(903,1438),(898,1462),(890,1464)),('coral',))
for _ in range(2): # scraps and pinholes go to the neighbour with the longest common border
    for i in range(1,n+1):
        if info[i] in ('bubble','pebble','cone','snail','scallop','pearl'): continue
        l,c=nd.label(F==i); s=nd.sum(F==i,l,range(c+1)); ob=nd.find_objects(l)
        for j in range(1,c+1):
            if s[j]>=330: continue
            y,x=ob[j-1]; w=(slice(max(0,y.start-2),y.stop+2),slice(max(0,x.start-2),x.stop+2)); m=l[w]==j; r=F[w][(cv2.dilate(m.astype(np.uint8),np.ones((3,3)))>0)&~m]; r=r[r!=i]
            if len(r): F[w][m]=np.bincount(r).argmax()
# smooth borders, scraps go to the neighbour
G=np.full(F.shape,-1.,np.float32); S=np.zeros_like(F); circ=[]
for i in range(1,n+1):
    m=F==i
    if not m.any(): continue
    l,c=nd.label(m); s=nd.sum(m,l,range(c+1)); m=(s[l]>=60)&(l>0); ys,xs=np.nonzero(m); y0,y1,x0,x1=max(0,ys.min()-9),ys.max()+10,max(0,xs.min()-9),xs.max()+10; 
    if info[i]=='bubble': cy,cx,r=ys.mean(),xs.mean(),np.sqrt(m.sum()/np.pi); circ.append((cx,cy,r)); g=np.clip(r+.5-np.hypot(np.arange(x0,x1)[None]-cx,np.arange(y0,y1)[:,None]-cy),0,1)
    else: g=cv2.GaussianBlur(m[y0:y1,x0:x1].astype(np.float32),(0,0),2.2)
    g=g.astype(np.float32); q=G[y0:y1,x0:x1]; b=g>q; q[b]=g[b]; S[y0:y1,x0:x1][b]=i
# numbers in order of size
ar=np.bincount(S.ravel(),minlength=n+1); od=[i for i in np.argsort(-ar) if ar[i]>0 and i>0]; mp=np.zeros(n+1,int)
for k,i in enumerate(od): mp[i]=k+1
S=mp[S]; inf=[None]+[info[i] for i in od]; np.save('gpt/S.npy',S); json.dump(inf,open('gpt/info.json','w')); print(len(inf)-1,{k:inf.count(k) for k in set(inf) if k})
# the line drawing: borders, and the folds and dots inside
Z=cv2.resize(S.astype(np.uint16),(W*2,4096),interpolation=cv2.INTER_NEAREST); Z=cv2.medianBlur(Z,5); e=((Z!=np.roll(Z,1,0))|(Z!=np.roll(Z,1,1))); e[0]=0; e[:,0]=0; e=cv2.dilate(e.astype(np.uint8),el(5)); ln=(e*255).astype(np.uint8); bb=np.zeros(Z.shape,np.uint8)
for x,y,r in circ: cv2.circle(bb,(round((x+.5)*32),round((y+.5)*32)),round((r+4)*32),255,-1,cv2.LINE_AA,4)
bm=np.isin(np.array([x or '' for x in inf])[Z],['weed','water','surface','sand','coral','fan']); ln2=np.zeros_like(ln)
for x,y,r in circ: cv2.circle(ln2,(round((x+.5)*32),round((y+.5)*32)),round((r+.5)*32),255,5,cv2.LINE_AA,4)
Z2=Z.copy(); Z2[np.isin(np.array([x or '' for x in inf])[Z],['bubble'])]=0; e=((Z!=np.roll(Z,1,0))|(Z!=np.roll(Z,1,1))); e[0]=0; e[:,0]=0; isb=cv2.dilate((Z2==0).astype(np.uint8),el(5))>0; e&=~isb; ln=np.maximum(cv2.dilate(e.astype(np.uint8),el(5))*255,ln2).astype(np.float32)
d=np.zeros((2048,W),np.float32); d[512:]=ink; det=np.isin(np.array([x or '' for x in inf])[S],['fan','lip']); d=np.clip((d-15)/5,0,1)*det; b=(d>.5); l,c=nd.label(b,np.ones((3,3))); s=nd.sum(b,l,range(c+1)); from skimage.morphology import skeletonize,remove_small_objects
b2=cv2.resize((d*(s[l]>=30)).astype(np.float32),(W*2,4096),interpolation=cv2.INTER_CUBIC)>.5; k=skeletonize(b2); l,c=nd.label(k,np.ones((3,3))); s=nd.sum(k,l,range(c+1)); k&=s[l]>=55; dd=cv2.GaussianBlur(cv2.dilate(k.astype(np.uint8),el(3))*255.,(0,0),.8)
line=255-np.clip(np.maximum(cv2.GaussianBlur(ln,(0,0),1.),dd),0,255); line=cv2.resize(line.astype(np.uint8),(W,2048),interpolation=cv2.INTER_AREA); cv2.imwrite('gpt/pearl.png',line)
c=np.random.RandomState(8).randint(30,255,(len(inf),3)); q=(c[S]*.55+cv2.imread('gpt/full.png')*.45); cv2.imwrite('v/z2.png',line[500:]); cv2.imwrite('v/z.png',np.hstack([q.astype(np.uint8),cv2.cvtColor(line,cv2.COLOR_GRAY2BGR)]))
