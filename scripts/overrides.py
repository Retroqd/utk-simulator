# hand-tuned looks for specific buildings, from photos
import json,sys,math
from shapely.geometry import Point
from shapely.geometry import Polygon
C=json.load(open(sys.argv[1]));B=C['buildings'];RN2=dict(enumerate(C['rn']))
def get(n):return next(b for b in B if b.get('n')==n)
def ccw(p):
  a=sum(p[2*i]*p[(2*i+3)%len(p)]-p[(2*i+2)%len(p)]*p[2*i+1] for i in range(len(p)//2));return a>0
# Volunteer Hall: brick base, beige tower
v=get('Volunteer Hall Apartments');g=get('Vol Hall Parking Garage')
v['st']='stucco';v['wc']='#d6c9b1';v['zb']=47.9
g['st']='brick';g['wc']='#7b4b37'
B[:]=[b for b in B if not b.get('base') and b.get('n')!='Volunteer Hall base']
P=Polygon(list(zip(v['p'][0::2],v['p'][1::2]))).buffer(0).buffer(0.15,join_style=2)
xy=list(P.exterior.coords)[:-1]
B.append({'base':1,'p':[round(c,2) for q in xy for c in q],'h':6,'c':0,'t':0,'n':'Volunteer Hall Apartments','st':'brick','wc':'#7b4b37','lv':[[48.1,None]],'lh':48.1})
# Magnolia and Dogwood halls: brick ground floor, white upper floors, steep dark-red roof with dormers
for nm in ('Magnolia Hall','Dogwood Hall'):
  m=get(nm);m['st']='stucco';m['wc']='#ebe8e1';m['zbr']=4.0;m['h']=14.5;m['rr']=1;m['rc']='#7c3327';m['rs']=1.9;m['dm']=1
  P=Polygon(list(zip(m['p'][0::2],m['p'][1::2]))).buffer(0).buffer(0.12,join_style=2);xy=list(P.exterior.coords)[:-1]
  B.append({'base':1,'p':[round(c,2) for q in xy for c in q],'h':4.0,'c':0,'t':0,'n':nm,'st':'brick','wc':'#9a5236'})
get('Future Haslam College of Business Building II')['uc']=1
a=get('Ayres Hall');a['wc']='#7a3f2e';a['st']='brick'
# Scottish Rite Temple: pale stucco, lettering over a columned entrance
s=get('Scottish Rite Temple');s['st']='plain';s['wc']='#d8d1c3'
# street-facing facade: longest edge whose outside point is nearest a drivable road
roads=[r for r in C['roads'] if C['rn'][r[0]] not in ('pedestrian','footway','cycleway','path','steps','service') and not r[2]]
def rd(x,y):
  b=1e9
  for r in roads:
    f=r[1]
    for i in range(0,len(f)-2,2):
      ax,ay,bx,by=f[i:i+4];dx,dy=bx-ax,by-ay;l=dx*dx+dy*dy or 1;t=max(0,min(1,((x-ax)*dx+(y-ay)*dy)/l));b=min(b,math.hypot(ax+dx*t-x,ay+dy*t-y))
  return b
p=s['p'];n=len(p)//2;cc=ccw(p);best=None
for i in range(n):
  ax,ay,bx,by=p[2*i],p[2*i+1],p[(2*i+2)%len(p)],p[(2*i+3)%len(p)];L=math.hypot(bx-ax,by-ay)
  if L<10:continue
  nx,ny=((by-ay)/L,-(bx-ax)/L) if cc else (-(by-ay)/L,(bx-ax)/L)
  mx,my=(ax+bx)/2,(ay+by)/2;sc=rd(mx+nx*4,my+ny*4)-L*0.15
  if best is None or sc<best[0]:best=(sc,mx+nx*.1,my+ny*.1,math.atan2(nx,ny),L)
_,x,y,a,L=best
C['props']['letters']=[[round(x,2),round(y,2),round(a,3),6.4,round(min(L*0.6,16),1),'SCOTTISH RITE TEMPLE','#6b665d',1]]
print('letters',C['props']['letters'])
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
