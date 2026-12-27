"""Lays a finished painting over a page that is already in art.js (same outline, 1:2): python3 lay.py <page> <painting.png>
Adds to paint.js the painting and the middle colour of every shape; the map and the outline stay as they are."""
import sys,json,base64,zlib,os,cv2,numpy as np
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..',''); k,src=sys.argv[1:3]
s=open(D+'art.js').read(); A=json.loads(s[s.index('const ART=')+10:s.rindex('}')+1])[k]; n=A['n']
b=np.frombuffer(zlib.decompress(base64.b64decode(A['m']),-15),np.uint8).astype(np.uint16); h=len(b)//2; S=(b[:h]|(b[h:]<<8)).reshape(-1,1024).copy()
for y in range(1,len(S)): S[y]^=S[y-1]
# shapes that shimmer like mother-of-pearl: their own hues stay and slowly turn
NACRE=dict(turtle=dict.fromkeys((95,96,99,113,116,125,128,129,134,154,157),.75),sweets={}).get(k,{}); full=cv2.imread(src); L=cv2.cvtColor(cv2.resize(full,(1024,2048),interpolation=cv2.INTER_AREA).astype(np.float32)/255,cv2.COLOR_BGR2LAB); c=[]; W=set(A['w'])
for i in range(1,n+1):
    ys,xs=np.nonzero(S==i)
    if not len(ys): c.append([50,128,128,25]); continue
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; m=(S[y0:y1,x0:x1]==i).astype(np.uint8); e=cv2.erode(cv2.copyMakeBorder(m,2,2,2,2,cv2.BORDER_CONSTANT),np.ones((5,5)))[2:-2,2:-2]>0
    if e.sum()<40: e=m>0
    v=L[y0:y1,x0:x1][e]; q=np.median(v,0); sp=np.percentile(np.hypot(v[:,1]-q[1],v[:,2]-q[2]),75); round_=len(ys)/((y1-y0)*(x1-x0)); bubble=k=='turtle' and i in W and len(ys)<2600 and abs((y1-y0)-(x1-x0))<5 and round_>.7
    keep=.7 if bubble else NACRE.get(i,min(.5,.2+sp/90)); c.append([round(float(q[0])),round(float(q[1])+128),round(float(q[2])+128),round(keep*100)+(100 if i in W and not bubble else 0)])
p=cv2.resize(full,(1398,2796),interpolation=cv2.INTER_AREA); ok,j=cv2.imencode('.jpg',p,[cv2.IMWRITE_JPEG_QUALITY,84,cv2.IMWRITE_JPEG_PROGRESSIVE,1])
head=f'Object.assign(ART.{k},'; f=open(D+'paint.js').read().rstrip('\n').split('\n'); f=[l for l in f if not l.startswith(head)]+[head+json.dumps(dict(c=c,p='data:image/jpeg;base64,'+base64.b64encode(j.tobytes()).decode()),separators=(',',':'))+');']; open(D+'paint.js','w').write('\n'.join(f)+'\n')
print(k,n,'regions,',sum(x[3]%100>50 for x in c),'nacre, painting',len(j)>>10,'KB, paint.js',os.path.getsize(D+'paint.js')>>10,'KB')
