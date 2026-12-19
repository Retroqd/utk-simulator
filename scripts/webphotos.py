# building looks matched to web photos
import json,sys,math
from shapely.geometry import Point
C=json.load(open(sys.argv[1]));B=C['buildings'];RN2=dict(enumerate(C['rn']))
def get(n):return next(b for b in B if b.get('n')==n and not b.get('base'))

# from web photos: Strong Hall (red tile hip roof), McClung Tower (tan brutalist tower), Min Kao (silver rotunda, grey metal roofs)
from shapely.geometry import Polygon as _P
def mrect(b):
  P=_P(list(zip(b['p'][0::2],b['p'][1::2]))).buffer(0);R=P.minimum_rotated_rectangle;rc=list(R.exterior.coords)[:4]
  e1=math.dist(rc[0],rc[1]);e2=math.dist(rc[1],rc[2])
  if e1>=e2:return [round(R.centroid.x,2),round(R.centroid.y,2),round(math.atan2(rc[1][1]-rc[0][1],rc[1][0]-rc[0][0]),3),round(e1,2),round(e2,2)]
  return [round(R.centroid.x,2),round(R.centroid.y,2),round(math.atan2(rc[2][1]-rc[1][1],rc[2][0]-rc[1][0]),3),round(e2,2),round(e1,2)]
sh=get('Sophronia Strong Hall');sh.pop('lv',None);sh.pop('lh',None);sh.pop('lt',None);sh['h']=27;sh['roof']=mrect(sh);sh['rh']=14;sh['rc']='#c4623d';sh['rr']=1;sh['st']='brick';sh['wc']='#b5563a'
mc=get('McClung Tower');mc['st']='modern';mc['wc']='#a97f57';mc['flat']=1;mc.pop('rr',None)
mk=get('Min H. Kao Electrical Engineering and Computer Science Building');mk['st']='brick';mk['wc']='#a9533a';mk['sl']=1;mk['rc']='#8c9196'
P=_P(list(zip(mk['p'][0::2],mk['p'][1::2]))).buffer(0)
best=None
for r in C['roads']:
  if RN2.get(r[0]) not in ('primary','secondary','tertiary'):continue
  f=r[1]
  for i in range(0,len(f),2):
    q=Point(f[i],f[i+1]);d=P.distance(q)
    if best is None or d<best[0]:best=(d,q)
corner=min(list(P.exterior.coords)[:-1],key=lambda c:math.dist(c,(best[1].x,best[1].y)))
mk['rot']=[round(corner[0],2),round(corner[1],2),7.5]

hb=get('James A. Haslam II Business Building');hb.pop('rr',None);hb['sl']=1
tk=get('J.D. Tickle Engineering Building');tk['flat']=1;tk['st']='brick';tk['wc']='#a14a32';tk['gb']=1

for n,st,wc in [('Humanities and Social Sciences','modern','#cdc3b0'),('Andy Holt Tower','modern','#cfc5b2'),('Hess Hall','punched','#6a3a2c'),('Natalie L. Haslam Music Center','glass','#2f6b5a')]:
    b=get(n);b['st']=st;b['wc']=wc;b['flat']=1;b.pop('rr',None);b.pop('sl',None)

for n,st,wc in [('Clement Hall','punched','#a65a45'),('Massey Hall','brick','#9c4b36'),('Reese Hall','modern','#c9c4ba'),('Stokely Hall','brick','#a6503a')]:
    b=get(n);b['st']=st;b['wc']=wc;b['flat']=1;b.pop('rr',None);b.pop('sl',None)

for n,st,wc,cr in [('Perkins Hall','brick','#9a4a35',1),('Ferris Hall','brick','#984836',1),('Dougherty Enginnering Building','plain','#a3523b',0)]:
    b=get(n);b['st']=st;b['wc']=wc;b['flat']=1;b.pop('rr',None);b.pop('sl',None)
    if cr:b['cren']=1

# batch: (name, style, wall colour, flat, crenellated parapet)
for n,st,wc,fl,cr in [
 ('Fred D. Brown Hall','brick','#a2523c',0,0),
 ('Dabney-Buehler Hall','brick','#9a4a36',1,1),
 ('Art and Architecture','modern','#d8d5ce',1,0),
 ('Zeanah Engineering Complex','brick','#9e4a35',1,0),
 ('Taylor Law Center','brick','#a0503a',0,0),
 ('Torchbearer Residence Hall','brick','#a4503a',1,0),
 ('Beacon Hall West','brick','#b0583e',1,0),
 ('Beacon Hall East','brick','#b0583e',1,0),
 ('Poplar Hall','brick','#b0583e',1,0),
 ('Ken and Blaire Mossman Building','brick','#a2503a',0,0),
 ('Communication and Information Building','modern','#cbbfa6',1,0),
 ('Rocky Top Dining Hall','brick','#a4503a',0,0),
 ('Clarence Brown Theatre','plain','#8a5a45',1,0),
 ('Jessie Harris Building','brick','#7d3c2c',1,1),
 ('Austin Peay Hall','brick','#984836',1,1),
 ('RecSports (TRECS)','brick','#a85a40',1,0),
 ('Claxton Hall','brick','#a2523c',0,0)]:
    try:b=get(n)
    except Exception:print('missing',n);continue
    if b is None:print('missing',n);continue
    b['st']=st;b['wc']=wc;b.pop('rr',None)
    if fl:b['flat']=1;b.pop('sl',None)
    if cr:b['cren']=1

json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
