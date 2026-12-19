# tag storefront buildings that belong to a chain so they get its colours
import json,sys,math
from shapely.geometry import Polygon,Point
C=json.load(open(sys.argv[1]));S=json.load(open('/home/claude/data/osm2/shops.geojson'))
CH=["McDonald's","Chick-fil-A","Taco Bell","Chipotle","Starbucks","Subway","Zaxby's","Cook Out","Raising Cane's","Panda Express","Whataburger","Domino's","Papa John's","Little Caesars","Jimmy John's","Jersey Mike's Subs","Walgreens","Publix","Regions Bank","First Horizon Bank","Tropical Smoothie Cafe","Casey's General Store","Moe's Southwest Grill","Jason's Deli","CAVA","Playa Bowls"]
LAT0,LON0=35.9535,-83.92955;KX=math.cos(math.radians(LAT0))*111320;KY=110574
pts=[]
for f in S['features']:
  n=f['properties'].get('name')
  if n in CH:lo,la=f['geometry']['coordinates'];pts.append(((lo-LON0)*KX,(la-LAT0)*KY,n))
k=0
for b in C['buildings']:
  b.pop('chain',None)
  if b.get('base') or b.get('scan'):continue
  P=Polygon(list(zip(b['p'][0::2],b['p'][1::2]))).buffer(0)
  if P.area>2500:continue
  hit=[(P.distance(Point(x,y)),n) for x,y,n in pts if P.distance(Point(x,y))<4]
  if b.get('n') in CH:hit.append((0,b['n']))
  if hit:hit.sort();b['chain']=hit[0][1];b.setdefault('st','shop');k+=1
print('chain buildings',k,sorted(set(b['chain'] for b in C['buildings'] if b.get('chain'))))
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
