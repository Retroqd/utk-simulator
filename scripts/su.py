# undo storefront look on big campus buildings; Student Union: brick, tall glass bays, entrance tower
import json,sys,math
from shapely.geometry import Polygon,Point,LineString
C=json.load(open(sys.argv[1]));B=C['buildings']
for b in B:
  if b.get('st')!='shop':continue
  A=Polygon(list(zip(b['p'][0::2],b['p'][1::2]))).buffer(0).area
  if A>1500 and 'Commons' not in (b.get('n') or ''):
    for k in ('st','wc','awc','aw'):b.pop(k,None)
    if b.get('n')=='Vol Hall Parking Garage':b['st']='brick';b['wc']='#7b4b37'
B[:]=[b for b in B if not b.get('sutower')]
su=next(b for b in B if b.get('n')=='Student Union' and not b.get('base'))
su.update({'st':'brick','wc':'#b5643f','h':17,'gb':1})
P=Polygon(list(zip(su['p'][0::2],su['p'][1::2]))).buffer(0)
RN=C['rn'];roads=[LineString(list(zip(r[1][0::2],r[1][1::2]))) for r in C['roads'] if RN[r[0]] in ('primary','secondary','tertiary','residential','unclassified') and not r[2]]
p=list(P.exterior.coords);best=None
for i in range(len(p)-1):
  (ax,ay),(bx,by)=p[i],p[i+1];L=math.hypot(bx-ax,by-ay)
  if L<20:continue
  mx,my=(ax+bx)/2,(ay+by)/2;d=min(r.distance(Point(mx,my)) for r in roads)
  if best is None or d-L*0.2<best[0]:best=(d-L*0.2,ax,ay,bx,by,L)
_,ax,ay,bx,by,L=best;tx,ty=(bx-ax)/L,(by-ay)/L
# tower at 30% along the street side, straddling the wall
cx,cy=ax+tx*L*0.3,ay+ty*L*0.3;nx,ny=ty,-tx
if P.contains(Point(cx+nx*3,cy+ny*3)):nx,ny=-nx,-ny
cx,cy=cx+nx*1.5,cy+ny*1.5;s=5.5
pts=[(cx+tx*s*a+nx*s*c,cy+ty*s*a+ny*s*c) for a,c in ((-1,-1),(1,-1),(1,1),(-1,1))]
B.append({'sutower':1,'p':[round(v,2) for q in pts for v in q],'h':31,'c':0,'t':0,'n':'Student Union','st':'brick','wc':'#b5643f','gb':1,'roof':[round(cx,2),round(cy,2),round(math.atan2(ty,tx),3),11.6,11.6],'sl':1,'rh':4.5})
print('tower at',round(cx),round(cy))
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
