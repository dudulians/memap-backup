"""Moves the lines of a real page onto the painting: python3 snap.py <page> <painting 2048x4096> <outline to start from>
The painting is never touched. Where two things of different colour meet, the true border is looked for across the line and the line is bent there, softly.
Region numbers go by size, so real.py is rewritten with the new ones (run it again only together with the first outline and its numbers)."""
import sys,os,re,json,zlib,base64,subprocess,numpy as np,cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from real import groups,ids,REAL
def field(full,G,jar,turns=2,R=34):
    H,W=G.shape; T=np.arange(-R,R+1); F=cv2.GaussianBlur(cv2.cvtColor(full.astype(np.float32)/255,cv2.COLOR_BGR2LAB),(0,0),1.6)*np.float32([.7,1,1]); Y,X=np.mgrid[0:H,0:W].astype(np.float32); D=np.zeros((H,W,2),np.float32); G0=G; other=[np.array([b is not None and a!=b for b in jar]) for a in jar]  # two folds of one cloth do not pull at each other
    for turn in range(turns):
        P=[]
        for q in range(1,int(G.max())+1):
            ys,xs=np.nonzero(G==q)
            if not len(ys): continue
            y0,y1,x0,x1=max(0,ys.min()-90),min(H,ys.max()+91),max(0,xs.min()-90),min(W,xs.max()+91); z=np.s_[y0:y1,x0:x1]; m=(G[z]==q).astype(np.uint8); f=F[z]
            din=cv2.distanceTransform(m,cv2.DIST_L2,5); dout=cv2.distanceTransform(1-m,cv2.DIST_L2,5); top=max(3.,min(16.,.5*float(din.max()))); sd=cv2.GaussianBlur(dout-din,(0,0),5); gx=cv2.Sobel(sd,cv2.CV_32F,1,0,ksize=3); gy=cv2.Sobel(sd,cv2.CV_32F,0,1,ksize=3)
            bl=lambda w:(cv2.GaussianBlur(f*w[...,None],(0,0),13),cv2.GaussianBlur(w,(0,0),13)); a,wa=bl((din>top).astype(np.float32)); b,wb=bl(((dout>14)&other[q][G[z]]).astype(np.float32)); a/=np.maximum(wa,1e-4)[...,None]; b/=np.maximum(wb,1e-4)[...,None]
            ey,ex=np.nonzero((m>0)&(cv2.erode(m,np.ones((3,3),np.uint8),borderValue=1)==0)); keep=(wa[ey,ex]>2e-3)&(wb[ey,ex]>2e-3)&(np.linalg.norm(a[ey,ex]-b[ey,ex],axis=1)>12); ey,ex=ey[keep],ex[keep]
            if not len(ey): continue
            nx,ny=gx[ey,ex],gy[ey,ex]; g=np.maximum(np.hypot(nx,ny),1e-4); nx,ny=nx/g,ny/g
            v=np.dstack([cv2.remap(f[...,c],(ex[:,None]+nx[:,None]*T).astype(np.float32),(ey[:,None]+ny[:,None]*T).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE) for c in range(3)])
            da=np.linalg.norm(v-a[ey,ex][:,None],axis=2); db=np.linalg.norm(v-b[ey,ex][:,None],axis=2); s=(db-da)/(da+db+1e-3); cs=np.cumsum(s,1); sc=2*cs-cs[:,-1:]-.12*np.abs(T); at=sc.argmax(1); t=T[at]+.5; w=sc[np.arange(len(at)),at]/len(T); ok=(w>.28)&(np.abs(t)<R-2); w=w*np.minimum(1,np.linalg.norm(a[ey,ex]-b[ey,ex],axis=1)/40)
            P.append(np.stack([ey[ok]+y0,ex[ok]+x0,nx[ok]*t[ok],ny[ok]*t[ok],w[ok]],1))
        P=np.concatenate(P); iy,ix=P[:,0].astype(int),P[:,1].astype(int); use=np.ones(len(P),bool)
        for sg in (26,21,17):  # what the neighbours along the line do not agree with is dropped
            num=np.zeros((H,W,2),np.float32); den=np.zeros((H,W),np.float32); np.add.at(num,(iy[use],ix[use]),(P[use,2:4]*P[use,4:5]).astype(np.float32)); np.add.at(den,(iy[use],ix[use]),P[use,4].astype(np.float32))
            n1,d1=cv2.GaussianBlur(num,(0,0),sg),cv2.GaussianBlur(den,(0,0),sg); n2,d2=cv2.GaussianBlur(num,(0,0),36),cv2.GaussianBlur(den,(0,0),36); d=(n1+.05*n2)/(d1+.05*d2+.0007)[...,None]; use=np.linalg.norm(d[iy,ix]-P[:,2:4],axis=1)<7
        d=cv2.GaussianBlur(d,(0,0),7); r=np.hypot(d[iy,ix,0],d[iy,ix,1]); print('turn',turn+1,'moved by',round(float(r.mean()),1),'at most',round(float(r.max()),1),'of 2048; agree',round(float(use.mean()),2))
        back=d.copy()  # where the point that comes to (x,y) was before
        for _ in range(6): back=np.dstack([cv2.remap(d[...,c],X-back[...,0],Y-back[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE) for c in (0,1)])
        D=np.dstack([cv2.remap(D[...,c],X-back[...,0],Y-back[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE) for c in (0,1)])+back
        G=cv2.remap(G0,X-D[...,0],Y-D[...,1],cv2.INTER_NEAREST,borderMode=cv2.BORDER_REPLICATE)
    return D
def regions(k):
    p=os.path.dirname(os.path.abspath(__file__))+f'/../paint-{k}.js'; l=[l for l in open(p) if l.startswith(f'Object.assign(ART.{k},')][0]; b=np.frombuffer(zlib.decompress(base64.b64decode(json.loads(l[l.index('{'):l.rindex('}')+1])['m']),-15),np.uint8).astype(np.uint16); h=len(b)//2; S=(b[:h]|(b[h:]<<8)).reshape(-1,1024).copy()
    for y in range(1,len(S)): S[y]^=S[y-1]
    return S
def say(l):
    o=[]
    for x in sorted(l):
        if o and x==o[-1][1]+1: o[-1][1]=x
        else: o.append([x,x])
    return ','.join(str(a) if a==b else f'{a}-{b}' for a,b in o)
if __name__=='__main__':
    k,pic,start=sys.argv[1:4]; here=os.path.dirname(os.path.abspath(__file__))+'/'; full=cv2.imread(pic); H,W=full.shape[:2]; build=lambda:subprocess.run(['flock',here+'../.build.lock','python3','build-art.py','painted/lines',k],cwd=here+'..',check=True,stdout=subprocess.DEVNULL)
    line=cv2.imread(start,0); cv2.imwrite(here+f'lines/{k}.png',line); build(); S=regions(k); kind=np.zeros(int(S.max())+1,np.uint8)
    for q,t in enumerate(groups(k)): kind[t]=q+1
    G=cv2.resize(kind[S],(W,H),interpolation=cv2.INTER_NEAREST); D=field(full,G,[None]+[j for j,_ in REAL[k]]); Y,X=np.mgrid[0:H,0:W].astype(np.float32)
    big=cv2.resize(line,(W,H),interpolation=cv2.INTER_CUBIC); out=cv2.resize(cv2.remap(big,X-D[...,0],Y-D[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE),(line.shape[1],line.shape[0]),interpolation=cv2.INTER_AREA); cv2.imwrite(here+f'lines/{k}.png',out); build()
    was=cv2.remap(cv2.resize(S.astype(np.int16),(W,H),interpolation=cv2.INTER_NEAREST),X-D[...,0],Y-D[...,1],cv2.INTER_NEAREST,borderMode=cv2.BORDER_REPLICATE); now=regions(k); was=was[::2,::2][:now.shape[0],:now.shape[1]]; inv={}
    for i in range(1,int(now.max())+1): inv.setdefault(int(np.bincount(was[now==i]).argmax()),[]).append(i)
    print(k,int(S.max()),'->',int(now.max()),'lost',[o for o in range(1,int(S.max())+1) if o not in inv],'split',{o:v for o,v in inv.items() if len(v)>1})
    import fcntl; lock=open(here+'../.build.lock','w'); fcntl.flock(lock,fcntl.LOCK_EX); f=here+'real.py'; s=open(f).read(); row=f'{k}=['+','.join(f"('{j}','{say([i for o in ids(t) for i in inv.get(o,[])])}')" for j,t in REAL[k])+']'; s=re.sub(rf'^{k}=\[.*\](?=[,)])',lambda _:row,s,flags=re.M); open(f,'w').write(s); lock.close()
