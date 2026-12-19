# commercial strip: storefront buildings, awnings, pole signs, traffic signals
import json,math,sys,collections
from shapely.geometry import Polygon,Point,LineString
from shapely.strtree import STRtree
C=json.load(open(sys.argv[1]));S=json.load(open('/home/claude/data/osm2/shops.geojson'))
RN=C['rn'];MAJOR={'primary','secondary','tertiary','trunk'};DRV=MAJOR|{'residential','unclassified','primary_link','secondary_link','tertiary_link'}
rw=C['rw']
roads=[r for r in C['roads'] if RN[r[0]] in DRV and not r[2]]
lines=[LineString(list(zip(r[1][0::2],r[1][1::2]))) for r in roads];T=STRtree(lines)
def nearest(x,y,major=False):
  best=(1e9,None,None)
  for i in T.query(Point(x,y).buffer(60)):
    r=roads[i]
    if major and RN[r[0]] not in MAJOR:continue
    d=lines[i].distance(Point(x,y))
    if d<best[0]:best=(d,i,r)
  return best
LAT0,LON0=35.9535,-83.92955;KX=math.cos(math.radians(LAT0))*111320;KY=110574
shopnames=set();shoppts=[]
for f in S['features']:
  p=f['properties'];
  if p.get('name'):shopnames.add(p['name']);lo,la=f['geometry']['coordinates'];shoppts.append(((lo-LON0)*KX,(la-LAT0)*KY,p.get('shop') or p.get('amenity'),p['name']))
B=C['buildings'];polys=[Polygon(list(zip(b['p'][0::2],b['p'][1::2]))).buffer(0) for b in B];BT=STRtree(polys)
com=set()
for i,b in enumerate(B):
  if b.get('base') or b.get('uc') or b.get('scan'):continue
  if b.get('n') in shopnames:com.add(i)
for x,y,k,n in shoppts:
  for i in BT.query(Point(x,y).buffer(3)):
    if polys[i].distance(Point(x,y))<3 and not B[i].get('base') and (B[i]['h']<=16 or B[i].get('n')==n):com.add(i)
# unnamed small buildings right on major roads also read as storefronts
for i,b in enumerate(B):
  if b.get('n') or b.get('t') not in (0,None) or i in com or b['h']>12:continue
  c=polys[i].centroid;d,_,r=nearest(c.x,c.y,True)
  if r is None or RN[r[0]] not in ('primary','secondary'):continue
  if polys[i].distance(lines[roads.index(r)])<12 and any(math.hypot(c.x-x,c.y-y)<70 for x,y,_,_ in shoppts):com.add(i)
PAL=['#e8dcc4','#d9c9a8','#f0ece4','#b9b2a6','#c7a47c','#9c5a43','#e4d2b0','#cfc6bc']
AW=['#b8302a','#1f5a3a','#1d3557','#d9822b','#222222','#7a2a3a','#2f6f8f']
for i in sorted(com):
  if polys[i].area>1500 and 'Commons' not in (B[i].get('n') or ''):continue
  b=B[i];r=(hash(b.get('n') or str(b['p'][:2]))&0xffff)
  b['st']='shop';b['wc']=PAL[r%len(PAL)];b['awc']=AW[(r//7)%len(AW)]
  p=b['p'];n=len(p)//2;aw=[]
  for k in range(n):
    ax,ay,bx,by=p[2*k],p[2*k+1],p[(2*k+2)%len(p)],p[(2*k+3)%len(p)];L=math.hypot(bx-ax,by-ay)
    if L<5:continue
    d,_,_=nearest((ax+bx)/2,(ay+by)/2)
    if d<22:aw.append(k)
  if aw:b['aw']=aw
print('storefronts',len(com))
# pole signs for drive-in kinds, on the curb of the nearest main road
pyl=[]
for s in C['props']['shops']:
  x,y,a,h,w,name,kind=s
  if kind not in ('fast_food','fuel','bank','pharmacy','convenience','supermarket','chemist'):continue
  d,i,r=nearest(x,y)
  if r is None or d>45:continue
  q=lines[i].interpolate(lines[i].project(Point(x,y)));vx,vy=x-q.x,y-q.y;l=math.hypot(vx,vy) or 1
  off=rw[r[0]]/2+2.2;px,py=q.x+vx/l*off,q.y+vy/l*off
  ang=math.atan2(vx,vy)+math.pi/2  # sign faces along the road
  pyl.append([round(px,2),round(py,2),round(ang,3),name,kind])
C['props']['pylons']=pyl;print('pylons',len(pyl))
# traffic signals where two named main roads cross
cnt=collections.defaultdict(set)
for r in C['roads']:
  if RN[r[0]] in MAJOR and not r[2] and len(r)>3 and r[3]:
    f=r[1]
    for k in range(0,len(f),2):cnt[(round(f[k],1),round(f[k+1],1))].add((r[3],r[0]))
sig=[];seen=[]
for (x,y),ns in cnt.items():
  names={n for n,_ in ns}
  if len(names)<2:continue
  if any(math.hypot(x-a,y-b)<30 for a,b in seen):continue
  seen.append((x,y))
  for nm in list(names)[:2]:
    rr=[r for r in C['roads'] if len(r)>3 and r[3]==nm and not r[2]]
    best=None
    for r in rr:
      f=r[1]
      for k in range(0,len(f)-2,2):
        for j in (k,k+2):
          if abs(f[j]-x)<0.2 and abs(f[j+1]-y)<0.2:
            o=k+2 if j==k else k;best=(f[o]-x,f[o+1]-y,r[0])
    if not best:continue
    dx,dy,c=best;l=math.hypot(dx,dy) or 1;ux,uy=dx/l,dy/l;w=rw[c]
    # pole on the right-hand corner of the approach, arm reaching across the lanes toward the junction
    for sgn in (1,-1):
      px=x+ux*sgn*(w/2+6)-uy*sgn*(w/2+1.5);py=y+uy*sgn*(w/2+6)+ux*sgn*(w/2+1.5)
      sig.append([round(px,2),round(py,2),round(uy*sgn,3),round(-ux*sgn,3),round(ux*sgn,3),round(uy*sgn,3),round(w*0.7+1.5,1),len(sig)//2%2])
C['props']['signals']=sig;print('signal masts',len(sig))
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
