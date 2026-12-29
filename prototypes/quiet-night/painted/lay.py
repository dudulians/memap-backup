"""Lays a finished painting over a page that is already in art.js (same outline, 1:2): python3 lay.py <page> <painting.png>
Writes the painting to paint-<page>.js and the middle colour of every shape to paint.js; the map and the outline stay as they are."""
import sys,json,base64,zlib,os,cv2,numpy as np
from grade import grade,grade_lab
from real import REAL,groups,ids
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..',''); k,src=sys.argv[1:3]
s=open(D+'art.js').read(); A=json.loads(s[s.index('const ART=')+10:s.rindex('}')+1])[k]; n=A['n']; F=D+f'paint-{k}.js'; MAP=[l for l in open(F).read().split('\n') if l.startswith(f'Object.assign(ART.{k},')][0]; A.update(json.loads(MAP[MAP.index('{'):MAP.rindex('}')+1]))
b=np.frombuffer(zlib.decompress(base64.b64decode(A['m']),-15),np.uint8).astype(np.uint16); h=len(b)//2; S=(b[:h]|(b[h:]<<8)).reshape(-1,1024).copy()
for y in range(1,len(S)): S[y]^=S[y-1]
# shapes that shimmer: mother-of-pearl (their own hues slowly turn), and silk (a hint of the same). Regions by number, or all with their middle inside a polygon (x,y on the 1024x2048 map)
NACRE=dict(turtle={.75:[95,96,99,113,116,125,128,129,134,154,157]},shell={.75:[13],.6:[15,57,58,59,61,76,98,142,146,68,71,75,82,110,180,202,204,217,231,247,250]},
  mermaid={.52:[[(290,190),(400,200),(600,560),(980,390),(990,560),(860,800),(600,760),(640,880),(745,1100),(735,1260),(690,1450),(640,1490),(500,1580),(330,1490),(380,1290),(480,1120),(550,990),(500,780),(290,500)]]},
  jelly={.52:[[(280,300),(610,190),(890,420),(880,630),(690,630),(560,430),(280,560)],[(60,400),(230,400),(230,540),(60,500)],[(850,910),(990,910),(990,1010),(850,1010)]]},
  mandala={.3:[1,2],.75:[10,11,12,18,19,25,26,38,152,155,156,157,163,165,181,182,184,185,187,188,192,193,195,199,201,204,212,217],.52:[[(0,430),(1024,430),(1024,1660),(0,1660)],[(200,180),(820,180),(820,440),(200,440)],[(200,1640),(820,1640),(820,1870),(200,1870)]]},
  crystals={.52:[[(420,420),(560,420),(700,600),(900,740),(900,880),(760,1200),(480,1270),(250,1190),(250,900),(300,700)],[(200,600),(290,600),(290,800),(200,800)]]},
  butterfly={.52:[[(20,290),(510,600),(1000,290),(960,750),(860,1060),(700,1090),(512,960),(330,1090),(160,1060),(60,750)]]},
  space={.52:[3,4,8,17,22,24,27,29,32,34,39,41,44,45,48,49,51,56,57,60,64,72,82,86,87,91,92,93,95,99,100,102,106,111,114,115,116,122,123,130,135,139,140,143,144,152,158,162,164,43,65,75,78,108,124,126,127,195]},
  desert={.52:[2,9,24,33]},ringed={.52:[7,8,9,14,15,18,19,22,28,31]},whale={.52:[22,23,25,26,27,28,29,30,31,32,33]},cabin={.52:[4,6,10,13,14,20,21,32,34]},dolphins={.7:[61,63,64,67,70]},
  seahorse={.7:[24,58,60,91,109,115],.52:[12,17,36,40,42,46,49,51,57,66]},manta={.7:[59,68,72],.52:[3,34]},hummer={.6:[121,128,133,134,138,139,140,141,144,147,150,151,152,153,154,155],.52:[18,23,27,36,45,49,50,60,69,86,91]},
  peafowl={.52:[4,5,6,7,10,11,12,13,14,15,16,34,84],.6:[74,77,78,79,80,82,83,86,88,91,93]},cafe={.52:[9,12,15,20,37,41,57,72,73,77,82,99]}).get(k,{})
MOREWATER=dict(shell=[2,3,4],balloon=[14,90,177,208,299,338],bay=[72,71,59,48,44,166,138,218,176,102,313,244,173,225,187,227,25,235,82,52,327,130,3,18,17,38,19,122,40,20,145,162,201,170,11,298],
  cabin=[1,2,3,9,17,23],dolphins=[2,8,9,14,15,16,17,18,19,22,23,25,26,27,31,32,33,38,41,44,46,50,54,60,62,68],seahorse=[1,2,7,19,25,29,38,41,50,54,63],manta=[1,57],
  bungalow=[8,9,19,20,23,24,27,29,30,32,34,38,43,52,57,59,62,71,103,127,131,140,161,163,176]).get(k,[])  # painted as water though the outline page has it as something else
RAYS=[4,7,20,24,25,27,31,32,54,58,62]  # the manta's bright surface: light, not gloss
SOFT=('desert','ringed','whale','cabin','dolphins','seahorse','manta','peafowl','hummer','icecream','bungalow','cafe')
if k in REAL: MOREWATER=[i for j,t in REAL[k] if j=='sea' for i in ids(t)]
ONLY=k in ('bay','balloon') or k in REAL  # the water is the list above and nothing else
full=cv2.imread(src)
if k in SOFT:  # no plastic highlights: small white glares sink into the shape they lie on
    f=cv2.cvtColor(full.astype(np.float32)/255,cv2.COLOR_BGR2LAB); H2=cv2.resize(S.astype(np.uint16),(full.shape[1],full.shape[0]),interpolation=cv2.INTER_NEAREST); r=full.shape[0]/1774; md=np.array([np.median(f[...,0][H2==i][::7]) if (H2==i).any() else 100 for i in range(n+1)])
    size=np.bincount(H2.ravel(),minlength=n+1); white=((f[...,0]>md[H2]+9)&(f[...,0]>86)&(np.hypot(f[...,1],f[...,2])<34)&(md[H2]<86)&(size[H2]>2600*r*r)&~np.isin(H2,[1]+MOREWATER+(RAYS if k=='manta' else []))).astype(np.uint8); m,q,st,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(white,cv2.MORPH_OPEN,np.ones((5,5))),connectivity=8)
    good=(st[:,4]<9000*r*r)&(st[:,4]>40*r*r); good[0]=False; e=cv2.erode((cv2.dilate((255-cv2.resize(cv2.imread(D+f'painted/lines/{k}.png',0),(full.shape[1],full.shape[0]))),np.ones((9,9)))<60).astype(np.uint8),np.ones((3,3))); spot=cv2.dilate(good[q].astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(9*r)|1,)*2))&e
    if spot.any(): t=cv2.inpaint(full,spot,5,cv2.INPAINT_TELEA); w=cv2.GaussianBlur(spot.astype(np.float32),(0,0),2*r)[...,None]*.72; full=(full*(1-w)+t*w+.5).astype(np.uint8)
L=cv2.cvtColor(cv2.resize(full,(1024,2048),interpolation=cv2.INTER_AREA).astype(np.float32)/255,cv2.COLOR_BGR2LAB); c=[]
def wet(i):  # really water in the painting: the old list also has scraps of weed, coral and petals
    v=np.median(L[S==i],0) if (S==i).any() else (0,99,99); return v[2]<10 and (v[1]<0 or v[2]<-30)
W={i for i in A['w'] if not ONLY and wet(i)}|set(MOREWATER)
def shine(i,x,y):
    for v,l in NACRE.items():
        for q in l:
            if q==i or isinstance(q,list) and cv2.pointPolygonTest(np.array(q,np.float32),(float(x),float(y)),False)>0: return v
for i in range(1,n+1):
    ys,xs=np.nonzero(S==i)
    if not len(ys): c.append([50,128,128,25]); continue
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; m=(S[y0:y1,x0:x1]==i).astype(np.uint8); e=cv2.erode(cv2.copyMakeBorder(m,2,2,2,2,cv2.BORDER_CONSTANT),np.ones((5,5)))[2:-2,2:-2]>0
    if e.sum()<40: e=m>0
    v=L[y0:y1,x0:x1][e]; q=np.median(v,0); sp=np.percentile(np.hypot(v[:,1]-q[1],v[:,2]-q[2]),75); round_=len(ys)/((y1-y0)*(x1-x0)); bubble=i in W and len(ys)<5000 and abs((y1-y0)-(x1-x0))<6 and .68<round_<.86
    keep=.7 if bubble else shine(i,xs.mean(),ys.mean()) or min(.5,.2+sp/90); c.append([round(float(q[0])),round(float(q[1])+128),round(float(q[2])+128),round(keep*100)+(100 if i in W and not bubble else 0)])
if k=='bouquet':  # along the edge of a flower no sky is left, and on the sky no flower: each side is painted on from its own inside
    big=lambda m:cv2.resize(m.astype(np.uint8),(full.shape[1],full.shape[0]),interpolation=cv2.INTER_NEAREST); SKY=[1,5,18,19,72,87,96,97,102,114,120,127,130,139,191,199]; sky=big(np.isin(S,SKY)); el=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
    F2=cv2.cvtColor(full.astype(np.float32)/255,cv2.COLOR_BGR2LAB); deep=cv2.erode(sky,el(14)); w=cv2.GaussianBlur(deep.astype(np.float32),(0,0),40); air=cv2.GaussianBlur(F2*deep[...,None],(0,0),40)/np.maximum(w,1e-4)[...,None]; near=np.hypot(F2[...,1]-air[...,1],F2[...,2]-air[...,2])
    blue=big(np.isin(S,[13,14,46,27,31,76,80,16,17,25,35,36,204,37,48,54,99,100])); edge=cv2.dilate(sky,el(9))&(1-sky); out=((near<17)&(edge>0)&(blue==0)).astype(np.uint8); out=cv2.dilate(out,el(2))&edge&(1-blue)
    rim=cv2.dilate(1-sky,el(8))&sky; over=cv2.dilate(((near>7)&(rim>0)).astype(np.uint8),el(2))&rim
    def spread(img,good,todo):  # what is spoiled mirrors the picture on the good side of the edge, so stones and grain go on to the very border
        _,lb=cv2.distanceTransformWithLabels((1-good).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); ys,xs=np.nonzero(good); t=np.zeros((lb.max()+1,2),np.float32); t[lb[ys,xs]]=np.stack([xs,ys],1); h,w=good.shape; Y,X=np.mgrid[0:h,0:w].astype(np.float32); b=t[lb]
        v=cv2.GaussianBlur(np.dstack([b[...,0]-X,b[...,1]-Y]),(0,0),2.5); mx,my=X+2.3*v[...,0],Y+2.3*v[...,1]; r=cv2.remap(img,mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); ok=cv2.remap(good.astype(np.uint8),mx,my,cv2.INTER_NEAREST)>0; near1=img[np.clip(b[...,1],0,h-1).astype(int),np.clip(b[...,0],0,w-1).astype(int)]
        r=np.where(ok[...,None],r,cv2.GaussianBlur(near1,(0,0),1.5)); a=cv2.GaussianBlur(todo.astype(np.float32),(0,0),.8)[...,None]; a=np.maximum(a*(good==0)[...,None],todo[...,None]); return (img*(1-a)+r*a).astype(np.uint8)
    full=spread(full,((sky==0)&(out==0)).astype(np.uint8),out); full=spread(full,((sky>0)&(over==0)).astype(np.uint8),over)
FLOWERS=dict(bouquet=['9,12,20', '3,26,28,30,41,50,52,56-57,60,62-64,68,73-74,82', '10,24,34,40,67,195,202,212', '13-14,27,31,46,76,80', '21,29,38,45,173,190', '8,11,33,39,43-44,47,49,53,61,65,71,91,163,166,196', '16-17,25,35-37,48,54,204', '4,6-7,58,70,113,172', '81,85-86,203,206,224', '15,22-23,51,55,69,83,89,92-94,101,104-106,108-109,111,116,122,185,188,192-194,197,200-201,205,208-209,237', '66,77-78,90,112', '59,75,84,198', '95,98,103,110,115,134', '210-211,213-223,225-236,238-240', '79', '88', '99', '100', '2,32,42', '1,5,18-19,72,87,96-97,102,114,120,127,130,139,191,199', '107,117-119,121,123-126,128-129,131-133,135-138,140-162,164-165,167-171,174-184,186-187,189,207']).get(k,[])  # one light for a whole flower: the shade between its petals stays as it is painted
for t in [ids(g) for g in FLOWERS]+groups(k):
    q=np.median(L[cv2.erode(np.isin(S,t).astype(np.uint8),np.ones((3,3)))>0],0)
    for j in t: c[j-1][:3]=[round(float(q[0])),round(float(q[1])+128),round(float(q[2])+128)]
p=cv2.resize(full,(1398,2796),interpolation=cv2.INTER_AREA)
if k in ('jelly','koi','shell'):  # inside open water the dark threads of the outline go: water flows into water
    lum=cv2.cvtColor(p.astype(np.float32)/255,cv2.COLOR_BGR2LAB)[...,0]; el=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); ink=cv2.resize(255-cv2.imread(D+f'painted/lines/{k}.png',0),(1398,2796))>90
    big=[i for i in W if c[i-1][3]!=70 and (S==i).sum()>500]; sea=cv2.erode(cv2.resize(np.isin(S,big+[0]).astype(np.uint8),(1398,2796),interpolation=cv2.INTER_NEAREST),el(4)); dark=cv2.morphologyEx(lum,cv2.MORPH_CLOSE,el(9))-lum>5
    m=(cv2.dilate(ink.astype(np.uint8),el(5))>0)&dark; m=cv2.dilate(m.astype(np.uint8),el(3))&sea
    if k=='jelly': pink=cv2.cvtColor(p.astype(np.float32)/255,cv2.COLOR_BGR2LAB)[...,2]>-24; pink[:700]=0; m&=1-cv2.dilate(pink.astype(np.uint8),el(11))  # the thin ends of the tentacles are lines too: they stay
    soft=cv2.inpaint(p,m,7,cv2.INPAINT_TELEA); w=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.2)[...,None]; w=np.maximum(w,m[...,None]); p=(p*(1-w)+soft*w).astype(np.uint8)
if k=='space':  # brown specks left on the comet, the small planet and the ribbons: (middle, half axes, angle, lines to join again under it)
    for x,y,a,b,t,lines in ((984,366,12,7,-22,()),(887,512.3,7.5,4.6,-15,()),(946,506.6,10,4.5,5,[((934,508),(946,508.5),(958,509.5))]),(1052,567,8,4.5,50,()),(1213.7,792.6,9,6.5,-5,[((1205,797),(1211,791),(1218,785.5)),((1208,795),(1216,795),(1225,792))]),
      (1164,829,11.5,6.5,-32,[((1152,833.5),(1164,829),(1176,820))]),(1188,870,15,6,-25,()),(1211.6,856.4,7.2,5.6,-40,()),(1266,915.8,10,7,5,[((1254,918),(1262,912.5),(1273,908.5)),((1262,914),(1269,915.5),(1276,917))]),(145.3,1550.7,9,5,35,[((137,1547),(145,1552),(154,1557))]),
      (338.7,1768,10,6,52,[((331,1759),(337,1767),(346,1776))]),(583.4,754,6.5,4,0,[((581,755.5),(584,753.5),(589,752))]),(186.3,1258.8,8,6,30,[((178,1255),(187,1259),(197,1263))])):
        m=np.zeros(p.shape[:2],np.uint8); cv2.ellipse(m,((x,y),(2*a+3,2*b+3),t),1,-1); q=cv2.inpaint(p,m,2,cv2.INPAINT_TELEA); w=cv2.GaussianBlur(m.astype(np.float32),(0,0),1)[...,None]; w=np.maximum(w,m[...,None]); p=(p*(1-w)+q*w).astype(np.uint8)
        for (x0,y0),(x1,y1),(x2,y2) in lines:
            u=np.linspace(0,1,25)[:,None]; mid=2*np.array([x1,y1])-(np.array([x0,y0])+np.array([x2,y2]))/2; c2=(1-u)**2*np.array([x0,y0])+2*u*(1-u)*mid+u*u*np.array([x2,y2]); z=np.zeros((400,400),np.uint8); ox,oy=int(x)-50,int(y)-50
            cv2.polylines(z,[np.round((c2-[ox,oy]+.5)*4*16-8).astype(np.int32)],False,225,10,cv2.LINE_AA,4); z=cv2.resize(z,(100,100),interpolation=cv2.INTER_AREA)[...,None]/255.; e=p[oy:oy+100,ox:ox+100]; e[:]=e*(1-z)+np.array([34,26,48])*z
    lum=cv2.cvtColor(p.astype(np.float32)/255,cv2.COLOR_BGR2LAB)[...,0]
    for x,y,a,b,t,fill in ((1235,370,11,8,-55,(196,148,74)),(1267,338,16,8,-58,(196,148,74))):  # two pieces of the ribbon that were painted brown: blue like the rest of it
        m=np.zeros(p.shape[:2],np.uint8); cv2.ellipse(m,((x,y),(2*a+2,2*b+2),t),1,-1); hsv=p.astype(np.float32); m=m*(hsv[...,2]>hsv[...,0]+25)*(hsv[...,0]<70); m=cv2.GaussianBlur(cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3))).astype(np.float32),(0,0),.8)[...,None]; v=np.clip((lum-12)/16,0,1)[...,None]
        p=(p*(1-m)+(np.array([34,26,48])*(1-v)+np.array(fill)*v)*m).astype(np.uint8)
if k!='bouquet' and k not in REAL:  # that one is a photograph of jewels, its light stays as it is
    p=grade(p); q=grade_lab(np.float32([[[v[0],v[1]-128,v[2]-128] for v in c]]))[0]; c=[[round(float(v[0])),round(float(v[1])+128),round(float(v[2])+128),o[3]] for v,o in zip(q,c)]  # one soft range for all the pages
ok,j=cv2.imencode('.jpg',p,[cv2.IMWRITE_JPEG_QUALITY,84,cv2.IMWRITE_JPEG_PROGRESSIVE,1])
b64=base64.b64encode(j.tobytes()).decode(); open(F,'w').write(MAP+f"\nART.{k}.p='data:image/jpeg;base64,{b64}';\n"); o=dict(c=c,w=sorted(W))
head=f'Object.assign(ART.{k},'; f=open(D+'paint.js').read().rstrip('\n').split('\n'); f=[l for l in f if not l.startswith(head)]+[head+json.dumps(o,separators=(',',':'))+');']; open(D+'paint.js','w').write('\n'.join(f)+'\n')
print(k,n,'regions,',sum(x[3]%100>50 for x in c),'shimmer, painting',len(j)>>10,'KB, paint.js',os.path.getsize(D+'paint.js')>>10,'KB')
