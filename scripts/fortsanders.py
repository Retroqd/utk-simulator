# Fort Sanders: small old houses get painted wood siding and a front porch on the street side
import json,sys,math
from shapely.geometry import Polygon,Point,LineString
from shapely.strtree import STRtree
C=json.load(open(sys.argv[1]));RN=C['rn']
roads=[r for r in C['roads'] if RN[r[0]] in('residential','tertiary','secondary','unclassified','living_street') and not r[2]]
L=[LineString(list(zip(r[1][0::2],r[1][1::2]))) for r in roads];T=STRtree(L)
PAL=['#e9e4d8','#c9cfc6','#8fa3a8','#d8c9a3','#b7c4b1','#a9b8c6','#e3d6c4','#9aa58c','#f0ede6','#c4a98a']
n=0
for b in C['buildings']:
  for k in ('porch',):b.pop(k,None)
  if b.get('n') or b.get('base') or b.get('scan') or b.get('st') in('shop',) or b.get('chain'):continue
  P=Polygon(list(zip(b['p'][0::2],b['p'][1::2]))).buffer(0);c=P.centroid
  if not(-1000<c.x<-250 and 250<c.y<1000):continue
  if P.area>320 or P.area<45 or b['h']>13:continue
  p=b['p'];m=len(p)//2;best=None
  for i in range(m):
    ax,ay,bx,by=p[2*i],p[2*i+1],p[(2*i+2)%len(p)],p[(2*i+3)%len(p)];l=math.hypot(bx-ax,by-ay)
    if l<5:continue
    mx,my=(ax+bx)/2,(ay+by)/2;d=min((L[j].distance(Point(mx,my)) for j in T.query(Point(mx,my).buffer(40))),default=99)
    if best is None or d<best[0]:best=(d,i)
  if not best or best[0]>25:continue
  h=hash((round(c.x),round(c.y)))
  R=P.minimum_rotated_rectangle;rc=list(R.exterior.coords)[:4];e1=math.dist(rc[0],rc[1]);e2=math.dist(rc[1],rc[2])
  if e1>=e2:Lr,Wr,ang=e1,e2,math.atan2(rc[1][1]-rc[0][1],rc[1][0]-rc[0][0])
  else:Lr,Wr,ang=e2,e1,math.atan2(rc[2][1]-rc[1][1],rc[2][0]-rc[1][0])
  b['roof']=[round(R.centroid.x,2),round(R.centroid.y,2),round(ang,3),round(Lr,2),round(Wr,2)];b['gr']=1;b['rh']=round(Wr*0.42,2);b['rc']=['#5b5f63','#4f4a45','#6a4a3a','#3f4a52'][h%4]
  b['st']='house';b['wc']=PAL[h%len(PAL)];b['porch']=best[1];b['h']=min(max(b['h'],6.5),10);n+=1
print('fort sanders houses',n)
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
