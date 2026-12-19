# tag buildings whose roof in the aerial photo is red tile (rr) or dark slate (sl)
import json,math,sys,numpy as np
from PIL import Image,ImageDraw
LAT0,LON0=35.9535,-83.92955;KX=math.cos(math.radians(LAT0))*111320;KY=110574
lon0,lon1,lat0,lat1,pad,w,h=-83.942,-83.917,35.94184433,35.96515567,80,2576,2402
X0,X1=(lon0-LON0)*KX,(lon1-LON0)*KX;Y0,Y1=(lat0-LAT0)*KY,(lat1-LAT0)*KY
C=json.load(open(sys.argv[1]));im=np.asarray(Image.open(sys.argv[3]).convert('RGB')).astype(float)
px=lambda x,y:(pad+(x-X0)/(X1-X0)*w,(h+2*pad)-(pad+(y-Y0)/(Y1-Y0)*h))
nr=ns=0
for b in C['buildings']:
  b.pop('rr',None);b.pop('sl',None)
  if not b.get('n') or b.get('t') in (1,4,5) or b['h']>36 or b.get('scan'):continue
  p=b['p'];q=[px(p[i],p[i+1]) for i in range(0,len(p),2)]
  xs=[a for a,_ in q];ys=[c for _,c in q];x0,x1,y0,y1=int(min(xs)),int(max(xs))+1,int(min(ys)),int(max(ys))+1
  if x1-x0<3 or y1-y0<3 or x0<0 or y0<0 or x1>=im.shape[1] or y1>=im.shape[0]:continue
  m=Image.new('L',(x1-x0,y1-y0),0);ImageDraw.Draw(m).polygon([(a-x0,c-y0) for a,c in q],fill=1);m=np.asarray(m).astype(bool)
  if m.sum()<20:continue
  pix=im[y0:y1,x0:x1][m];r,g,bb=pix[:,0],pix[:,1],pix[:,2]
  red=((r>g*1.15)&(r>bb*1.25)&(r>90)).mean();dark=((pix.max(1)<95)&(pix.max(1)-pix.min(1)<22)).mean()
  if red>0.42:b['rr']=1;nr+=1
  elif dark>0.55:b['sl']=1;ns+=1
print('red',nr,'slate',ns)
json.dump(C,open(sys.argv[2],'w'),separators=(',',':'))
