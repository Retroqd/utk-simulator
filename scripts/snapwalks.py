# snap sidewalks that run alongside a road to sit right at the road's edge
import json,sys,math
from shapely.geometry import LineString,Point
from shapely.strtree import STRtree
C=json.load(open(sys.argv[1]));RN=C['rn'];RW=C['rw']
DRV=[i for i,n in enumerate(RN) if n in('motorway','trunk','primary','secondary','tertiary','residential','unclassified','living_street','motorway_link','trunk_link','primary_link','secondary_link','tertiary_link')]
roads=[r for r in C['roads'] if r[0] in DRV and not r[2]]
L=[LineString(list(zip(r[1][0::2],r[1][1::2]))) for r in roads];T=STRtree(L)
WALK=[RN.index('footway'),RN.index('path'),RN.index('cycleway')]
moved=0;tot=0
for r in C['roads']:
  if r[0] not in WALK or r[2]:continue
  f=r[1];n=len(f)//2;fw=RW[r[0]];new=list(f)
  for i in range(n):
    x,y=f[2*i],f[2*i+1];tot+=1
    # local direction of the walk
    a=max(0,i-1);b=min(n-1,i+1);dx,dy=f[2*b]-f[2*a],f[2*b+1]-f[2*a+1];dl=math.hypot(dx,dy)
    if dl<0.5:continue
    best=None
    for j in T.query(Point(x,y).buffer(14)):
      ln=L[j];w=RW[roads[j][0]];p=Point(x,y);s=ln.project(p);q=ln.interpolate(s);d=q.distance(p)
      if d<w/2-1.2 or d>w/2+7:continue
      q2=ln.interpolate(min(ln.length,s+1));q1=ln.interpolate(max(0,s-1));tx,ty=q2.x-q1.x,q2.y-q1.y;tl=math.hypot(tx,ty)
      if tl<0.1:continue
      if abs((tx*dx+ty*dy)/(tl*dl))<0.93:continue
      if best is None or d<best[0]:best=(d,q,tx/tl,ty/tl,w)
    if not best:continue
    d,q,tx,ty,w=best;nx,ny=-ty,tx
    side=1 if (x-q.x)*nx+(y-q.y)*ny>0 else -1;off=w/2+fw/2+0.15
    new[2*i]=round(q.x+nx*side*off,2);new[2*i+1]=round(q.y+ny*side*off,2);moved+=1
  r[1]=new
print('moved',moved,'of',tot)
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
