"""What every shape of a real page is made of (r in art.json): page -> [jar, regions by number]. One group is one thing: it has one middle colour,
so the shade between its petals stays as it is painted. lay.py takes the groups, and python3 real.py <page ...> writes the finished examples into looks.js"""
import re,sys,json,os
REAL=dict(
peonycake=[('paint','1,60,76'),('petal','14-15,17,19,24,27,29,32,35,38-39,44,46,48,50,54-55,59,61,63,65,67,69,77,81,83'),('gold','21'),('molten','52'),('molten','8'),('opal','16,26,40,57'),('molten','78,82'),('petal','9-10,68,70'),('mesh','18,20,28,31,36'),('glass','22-23'),('cream','13,25,30,34,41-43,45,47,49,53,58,62,64,71-72,75,80,84'),('glaze','3,37,79'),('sponge','5-6,73'),('jelly','4'),('molten','7'),('silk','2,11-12'),('silk','33,56'),('gem','51'),('paint','66,74')],
moonmirror=[('paint','3-4,32,62,75,89'),('galaxy','1'),('cloud','7-8,19'),('cloud','15'),('cloud','9-11'),('sea','5,18'),('sea','6'),('glow','69'),('petal','12-13,21,46,48'),('petal','38,51,71-72'),('petal','56,68,77,84'),('petal','59,61,82'),('molten','17,24,70,87-88'),('mesh','35,37,45,50'),('molten','74'),('petal','16,23,27-29,31,33-34,39-44,53-54,58,60,65,67'),('petal','36,63,80'),('gold','49'),('petal','20,25,52,64,73,76,78-79,81,83,85-86'),('silk','2,14,22,30,47,55'),('silk','26,57'),('gem','66'),('molten','90')],
lady=[('paint','1,3,17,50'),('paint','2,22,43,46,56'),('silk','9,16,26,48-49'),('glaze','53,55'),('mesh','6-8,14-15,18-20,23,25,34,37-38,40,44,64-65'),('mesh','12,28-29'),('gold','52'),('mesh','11,13'),('beads','58,62'),('pearl','36'),('pearl','59'),('gold','63'),('gem','57'),('silk','4-5,10,21,24,30,39,41-42,45,47,54,60-61'),('petal','27,31-33,35'),('gold','51')],
berrycake=[('paint','1,77'),('bling','7-9,14-15'),('mesh','4,6,13,16'),('beads','34,37,44,47,49-51,53,55,57-58,60-61,74-76,78'),('cream','10-12,18-19,24,27,30,32-33,39-41,45-46,56,67'),('sponge','2,17,21,25,28,48'),('jelly','26,29,42-43'),('molten','20,36,38'),('molten','22,31,35,52,54'),('marble','3,5,72-73'),('glass','23'),('pearl','59,62-66,68-71')],
fruitbowl=[('paint','1,34,38,41,50,63-64'),('sugar','2-3,7-8'),('mesh','10-11,16,35,43,56,72-73'),('glass','14-15,17-18,21-25,28-29,32-33,45'),('beads','5-6,12'),('beads','30,40,60,78-79,88,95,104'),('gem','39,42,44,46,49,51-55,57-58,61-62,65'),('gem','19-20,26-27'),('gold','48,59,69-71,74,81-84,89-90,92-94,96-97,99-100,102'),('mesh','67,86-87,91'),('paint','75'),('beads','98,101,103'),('molten','4,9,13,36-37,47,66,68,76-77,80,85'),('gold','31')],
teacup=[('paint','1,16,70,73,77'),('mesh','9,13,18-19,22'),('mesh','17,21,23-24'),('mesh','11,29'),('gold','80-83,85-87,95'),('gold','78,84,88-94,96'),('mesh','25-27,30,33,35,37,39,42-43,52,74,79'),('mesh','28,56'),('mesh','32,38,40-41'),('mesh','34,44-45,47'),('gold','71'),('gold','76'),('sugar','5,15'),('sugar','7,14'),('sugar','8,31'),('pearl','46,48,50-51,53-55,57,59-66,69,72'),('beads','2-3'),('glaze','6'),('molten','20'),('sea','4'),('molten','10'),('molten','12'),('molten','68'),('pearl','36'),('paint','67'),('paint','75'),('gold','49'),('gold','58')])
def ids(t): return [j for q in t.split(',') for j in range(int(q.split('-')[0]),int(q.split('-')[-1])+1)]
def groups(k): return [ids(t) for _,t in REAL.get(k,[])]
def colours(k):  # the middle colour of every group, as lay.py has just written it to paint.js
    l=[l for l in open(D+'paint.js') if l.startswith(f'Object.assign(ART.{k},')][0]; c=json.loads(l[l.index('{'):l.rindex('}')+1])['c']; import cv2,numpy as np
    out=[]
    for j,t in REAL[k]: v=c[ids(t)[0]-1]; b=cv2.cvtColor(np.float32([[[v[0],v[1]-128,v[2]-128]]]),cv2.COLOR_LAB2RGB)[0,0]; out.append(f'{t}:{j} #'+''.join('%02x'%round(float(max(0,min(1,q)))*255) for q in b))
    return '|'.join(out)
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','')
if __name__=='__main__':
    s=open(D+'looks.js').read()
    for k in sys.argv[1:]:
        s=re.sub(rf'^  {k}:.*\n','',s,flags=re.M); at=s.index('  mandala:[['); s=s[:at]+f"  {k}:[[6,0,'fine'],`{colours(k)}`],\n"+s[at:]; print(k,len(REAL[k]),'groups')
    open(D+'looks.js','w').write(s)
