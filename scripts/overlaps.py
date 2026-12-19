# resolve buildings drawn on top of each other (walls flickering through one another)
import json,sys
from shapely.geometry import Polygon
from shapely.strtree import STRtree
C=json.load(open(sys.argv[1]));B=C['buildings']
P=[]
for b in B:
  p=b['p'];poly=Polygon(list(zip(p[0::2],p[1::2])))
  if not poly.is_valid:poly=poly.buffer(0)
  P.append(poly)
T=STRtree(P);done=set()
for i,b in enumerate(B):
  a=P[i].area
  if a<=0 or b.get('scan'):continue
  for j in T.query(P[i]):
    if j<=i or B[j].get('scan'):continue
    o=B[j];ao=P[j].area
    try:inter=P[i].intersection(P[j]).area
    except Exception:continue
    if inter<0.35*min(a,ao):continue
    lo,hi,li,la=(b,o,i,a) if (b['h'],a)<(o['h'],ao) else (o,b,j,ao)
    if inter>0.6*la and not lo.get('lv'):lo['hide']=1;print('hide',lo.get('n'),'in',hi.get('n'));continue
    if lo.get('lv') and len(lo['lv'])>1:lo['lv']=lo['lv'][:1];lo['lh']=lo['lv'][0][0];print('cap',lo.get('n'),'under',hi.get('n'))
    sh=P[li].buffer(-0.25,join_style=2)
    if sh.geom_type=='Polygon' and sh.area>0.5*la:
      xy=list(sh.exterior.coords)[:-1];lo['p']=[round(v,2) for q in xy for v in q];print('shrink',lo.get('n'))
print('done')
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
