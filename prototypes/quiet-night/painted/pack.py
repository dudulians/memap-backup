"""Packs a painted page into paint.js: the painting itself (its light and shade), the middle colour of every shape, the map and the outline"""
import sys,json,base64,zlib,importlib.util,cv2,numpy as np
import os; D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'; sp=importlib.util.spec_from_file_location('ba',D+'build-art.py'); ba=importlib.util.module_from_spec(sp); sp.loader.exec_module(ba)
S=np.load('gpt/S.npy'); info=json.load(open('gpt/info.json')); n=len(info)-1; full=cv2.imread('gpt/full2.png'); a=cv2.imread('gpt/full.png'); A=cv2.cvtColor(a.astype(np.float32)/255,cv2.COLOR_BGR2LAB)
KEEP=dict(rim=.5,liprim=.5,scrim=.5,shell=.62,low=.62,lip=.62,pearl=.75,scallop=.62,bubble=.7,pebble=.6,cone=.4,snail=.45); FL=dict(top=1,surface=1,water=1); c=[]
for i in range(1,n+1):
    m=cv2.erode((S==i).astype(np.uint8),np.ones((5,5)))>0
    if m.sum()<40: m=S==i
    q=np.median(A[m],0); k=info[i]; c.append([round(float(q[0])),round(float(q[1])+128),round(float(q[2])+128),round(KEEP.get(k,.22)*100)+(100 if k in FL else 0)])
m=S.astype(np.uint16); d=m.copy(); d[1:]^=m[:-1]; z=zlib.compressobj(9,zlib.DEFLATED,-15); b=z.compress((d&255).astype(np.uint8).tobytes()+(d>>8).astype(np.uint8).tobytes())+z.flush()
from grade import grade,grade_lab; q=grade_lab(np.float32([[[v[0],v[1]-128,v[2]-128] for v in c]]))[0]; c=[[round(float(v[0])),round(float(v[1])+128),round(float(v[2])+128),o[3]] for v,o in zip(q,c)]
p=grade(cv2.resize(full,(1398,2796),interpolation=cv2.INTER_AREA)); ok,j=cv2.imencode('.jpg',p,[cv2.IMWRITE_JPEG_QUALITY,84,cv2.IMWRITE_JPEG_PROGRESSIVE,1]); G={}
for i,k in enumerate(info): 
    if k: G.setdefault(k,[]).append(i)
o=dict(n=n,w=[i for i in range(1,n+1) if info[i] in FL],k=list(range(n+1)),m=base64.b64encode(b).decode(),d=ba.trace(cv2.imread('gpt/pearl.png',0)),c=c,p='data:image/jpeg;base64,'+base64.b64encode(j.tobytes()).decode())
p=o.pop('p'); open(D+'paint-pearl.js','w').write("ART.pearl.p='"+p+"';\n"); head='Object.assign(ART,'; f=open(D+'paint.js').read().rstrip('\n').split('\n'); f=[head+json.dumps({'pearl':o},separators=(',',':'))+');' if l.startswith(head) else l for l in f]; open(D+'paint.js','w').write('\n'.join(f)+'\n')
import os; print(n,'regions, map',len(b)>>10,'KB, ink',len(o['d'])>>10,'KB, painting',len(j)>>10,'KB, file',os.path.getsize(D+'paint.js')>>10,'KB')
ys,xs=np.mgrid[0:2048,0:1024]; json.dump({k:','.join(map(str,v)) for k,v in G.items()},open('gpt/groups.json','w')); print(open('gpt/groups.json').read())
for k in ('weed',): print([(i,int(xs[S==i].mean()),int(ys[S==i].mean())) for i in G[k]])
for k in ('shell','lip','scallop','cone','snail','low'): print(k,[(i,int(xs[S==i].mean()),int(ys[S==i].mean()),int((S==i).sum())) for i in G[k]])
