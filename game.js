/* UT Knoxville Simulator — campus from OpenStreetMap, terrain from USGS 3DEP (via OpenTopoData). */
{
const $=id=>document.getElementById(id);
const store={get(k,d){try{const v=localStorage.getItem('utk-'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('utk-'+k,JSON.stringify(v))}catch(e){}}};
const OPT={
  top:['T-shirt','Hoodie','Jersey'],
  shirt:['#FF8200','#F4F4F4','#58595B','#222326','#517C96','#7a2e2e'],
  bottom:['Pants','Shorts'],
  pants:['#c8b58e','#3d5a80','#2a2a2a','#7a7f85','#eeeeee'],
  skin:['#f3d5bd','#e0b48f','#c68e62','#8d5a3b','#5c3a24'],
  hair:['#1d1a18','#5a3a22','#d8b46a','#a8482a','#bbbbbb'],
  hat:['None','Orange cap','White cap','Beanie'],
  pack:['On','Off'],
  bike:['#FF8200','#e9e9e9','#2b2b2b','#3a7d44']
};
const look=Object.assign({top:0,shirt:0,bottom:0,pants:0,skin:1,hair:1,hat:1,pack:0,bike:0},store.get('look',{}));
const S=Object.assign({live:true,hour:15,gameday:false,life:true,sound:true,view:'third',quality:'high',ground:'detail'},store.get('settings',{}));
S.live=false;S.hour=14;S.gameday=false; // always start in the afternoon for now
if(store.get('groundv',0)<1){S.ground='detail';store.set('groundv',1);store.set('settings',S)} // one-time switch to the new detailed ground
const visited=new Set(store.get('visited',[]));
const isTouch=matchMedia('(pointer:coarse)').matches;
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const col=h=>new THREE.Color(h).convertSRGBToLinear();
const LIN=c=>c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4);

/* ---------- renderer & scene ---------- */
const canvas=$('gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xcfe0ec,450,2700);
const camera=new THREE.PerspectiveCamera(60,1,0.25,9000);
const hemi=new THREE.HemisphereLight(0xdcecff,0x7d7a5c,0.8);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff1dc,2.2);sun.castShadow=true;sun.shadow.bias=-0.0005;sun.shadow.normalBias=0.03;
scene.add(sun,sun.target);
const fill=new THREE.PointLight(0xc8d6ff,0,18,1.2);scene.add(fill);
function applyQuality(){const hi=S.quality==='high';renderer.setPixelRatio(Math.min(devicePixelRatio,hi?(isTouch?1.5:1.75):1));sun.castShadow=true;const m=hi?(isTouch?1024:2048):1024;if(sun.shadow.mapSize.x!==m){sun.shadow.mapSize.set(m,m);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}}resize()}
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
addEventListener('resize',resize);
Object.assign(sun.shadow.camera,{left:-90,right:90,top:90,bottom:-90,near:10,far:500});
applyQuality();

/* ---------- small helpers ---------- */
const v2=(a)=>{const o=[];for(let i=0;i<a.length;i+=2)o.push(new THREE.Vector2(a[i],a[i+1]));return o};
function area2(r){let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++)s+=(r[j].x-r[i].x)*(r[j].y+r[i].y);return s/2}
function rand(s){return function(){s=(s*16807)%2147483647;return (s-1)/2147483646}}
const hash=(x,y)=>{const v=Math.sin(x*12.9898+y*78.233)*43758.5453;return v-Math.floor(v)};
function tex(w,h,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;if(rep!==false){t.wrapS=t.wrapT=THREE.RepeatWrapping}t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t}
function noise(g,w,h,n,a,b,s0,s1,seed){const r=rand(seed||9);for(let i=0;i<n;i++){g.fillStyle=r()<.5?a:b;const s=s0+r()*(s1-s0);g.fillRect(r()*w,r()*h,s,s)}}
let CUMB=null;function cumbDist(x,y){if(!CUMB){CUMB=[];for(const r of D.roads)if(r[3]==='Cumberland Avenue'&&!r[2]){const f=r[1];for(let i=2;i<f.length;i+=2)CUMB.push([f[i-2],f[i-1],f[i],f[i+1],D.rw[r[0]]])}}
  let b=1e9,w=10;for(const [ax,ay,bx,by,rw] of CUMB){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy||1,t=clamp(((x-ax)*dx+(y-ay)*dy)/l,0,1),d=Math.hypot(ax+dx*t-x,ay+dy*t-y);if(d<b){b=d;w=rw}}return [b,w]}
function flatMat(color,order,map){return new THREE.MeshLambertMaterial({color:map?0xffffff:col(color),map:map||null,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4-order*0.5})}
function addFlat(pos,mat,order,uv){if(!pos.length)return;
  for(let i=0,k=0;i<pos.length;i+=9,k+=6){const ax=pos[i],az=pos[i+2],bx=pos[i+3],bz=pos[i+5],cx=pos[i+6],cz=pos[i+8];
    if((bz-az)*(cx-ax)-(bx-ax)*(cz-az)<0){for(let q=0;q<3;q++){const t=pos[i+3+q];pos[i+3+q]=pos[i+6+q];pos[i+6+q]=t}if(uv)for(let q=0;q<2;q++){const t=uv[k+2+q];uv[k+2+q]=uv[k+4+q];uv[k+4+q]=t}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const n=new Float32Array(pos.length);for(let i=1;i<n.length;i+=3)n[i]=1;g.setAttribute('normal',new THREE.BufferAttribute(n,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const m=new THREE.Mesh(g,mat);m.renderOrder=order;m.receiveShadow=true;m.frustumCulled=false;scene.add(m);return m}
function triPoly(outer,holes,y,pos){const o=outer.slice(),hs=(holes||[]).map(h=>h.slice());let tris;try{tris=THREE.ShapeUtils.triangulateShape(o,hs)}catch(e){return}const all=o.concat(...hs);for(const t of tris)for(const k of t){const p=all[k];pos.push(p.x,y,-p.y)}}
function densify(f,maxL){const o=[f[0],f[1]];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],bx=f[i],by=f[i+1];const n=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/maxL));for(let k=1;k<=n;k++)o.push(ax+(bx-ax)*k/n,ay+(by-ay)*k/n)}return o}
function ribbon(f,w,yf,pos,caps,uv,rep){ // f = [x,north,...]; yf(i,x,north) -> height
  const n=f.length/2;if(n<2)return;const h=w/2;const L=[],R=[],U=[0];
  for(let i=1;i<n;i++)U.push(U[i-1]+Math.hypot(f[2*i]-f[2*i-2],f[2*i+1]-f[2*i-1]));
  for(let i=0;i<n;i++){
    const x=f[2*i],z=-f[2*i+1];let ax=0,az=0,cnt=0,nx0=0,nz0=0;
    if(i>0){let dx=x-f[2*i-2],dz=z+f[2*i-1];const l=Math.hypot(dx,dz)||1;nx0=-dz/l;nz0=dx/l;ax+=nx0;az+=nz0;cnt++}
    if(i<n-1){let dx=f[2*i+2]-x,dz=-f[2*i+3]-z;const l=Math.hypot(dx,dz)||1;const nx=-dz/l,nz=dx/l;if(!cnt){nx0=nx;nz0=nz}ax+=nx;az+=nz}
    let l=Math.hypot(ax,az);if(l<1e-6){ax=nx0;az=nz0;l=1}ax/=l;az/=l;let s=1/Math.max(.4,ax*nx0+az*nz0);s=Math.min(s,2.5);
    const lx=x+ax*h*s,lz=z+az*h*s,rx=x-ax*h*s,rz=z-az*h*s;L.push([lx,yf(i,lx,-lz),lz]);R.push([rx,yf(i,rx,-rz),rz]);
  }
  for(let i=0;i<n-1;i++){const a=L[i],b=R[i],c=L[i+1],d=R[i+1];pos.push(...a,...b,...c,...b,...d,...c);
    if(uv){const u0=U[i]/rep,u1=U[i+1]/rep;uv.push(u0,0,u0,1,u1,0,u0,1,u1,1,u1,0)}}
  if(caps)for(const i of [0,n-1]){const x=f[2*i],z=-f[2*i+1],y=yf(i,x,-z);for(let k=0;k<8;k++){const a1=k/8*Math.PI*2,a2=(k+1)/8*Math.PI*2;const px=x+Math.cos(a1)*h,pz=z+Math.sin(a1)*h,qx=x+Math.cos(a2)*h,qz=z+Math.sin(a2)*h;pos.push(x,y,z,px,yf(i,px,-pz),pz,qx,yf(i,qx,-qz),qz);if(uv){const cu=(X,Z)=>[(X+Z*.37)/rep,.33+.08*(((Z-X*.37)/rep%1)+1)%1];uv.push(...cu(x,z),...cu(px,pz),...cu(qx,qz))}}}
  return {L,R};
}
function pip(x,y,f){let c=false;for(let i=0,j=f.length-2;i<f.length;j=i,i+=2){const xi=f[i],yi=f[i+1],xj=f[j],yj=f[j+1];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))c=!c}return c}
function segD(px,py,f){let m=1e9;for(let i=0,j=f.length-2;i<f.length;j=i,i+=2){const ax=f[j],ay=f[j+1],bx=f[i],by=f[i+1];const dx=bx-ax,dy=by-ay;const l=dx*dx+dy*dy||1;let t=((px-ax)*dx+(py-ay)*dy)/l;t=t<0?0:t>1?1:t;const qx=ax+t*dx-px,qy=ay+t*dy-py;const d=qx*qx+qy*qy;if(d<m)m=d}return Math.sqrt(m)}
function lineD(px,py,f){let m=1e9;for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay;const l=dx*dx+dy*dy||1;let t=((px-ax)*dx+(py-ay)*dy)/l;t=t<0?0:t>1?1:t;const d=Math.hypot(ax+t*dx-px,ay+t*dy-py);if(d<m)m=d}return m}
function mergeGeos(list){let n=0;const gs=list.map(g=>{const x=g.index?g.toNonIndexed():g;n+=x.attributes.position.count;return x});const P=new Float32Array(n*3),N=new Float32Array(n*3);let o=0;for(const g of gs){P.set(g.attributes.position.array,o*3);N.set(g.attributes.normal.array,o*3);o+=g.attributes.position.count}const r=new THREE.BufferGeometry();r.setAttribute('position',new THREE.BufferAttribute(P,3));r.setAttribute('normal',new THREE.BufferAttribute(N,3));return r}
function inst(geo,mat,n,shadow){const m=new THREE.InstancedMesh(geo,mat,n);m.castShadow=shadow!==false;m.receiveShadow=true;m.frustumCulled=false;scene.add(m);return m}
const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_s=new THREE.Vector3(),_p=new THREE.Vector3(),_e=new THREE.Euler(),ZERO=new THREE.Matrix4().makeScale(0,0,0);
function setM(m,i,x,y,z,ry,sx,sy,sz){_p.set(x,y,z);_q.setFromEuler(_e.set(0,ry||0,0));_s.set(sx||1,sy||sx||1,sz||sx||1);_m.compose(_p,_q,_s);m.setMatrixAt(i,_m)}

/* ---------- sky, sun and time ---------- */
const skyU={zen:{value:new THREE.Color()},hor:{value:new THREE.Color()},sunC:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,1,0)},glow:{value:1}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(6000,32,16),new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,fog:false,
  vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader:'uniform vec3 zen,hor,sunC,sunDir;uniform float glow;varying vec3 vD;void main(){vec3 d=normalize(vD);float h=max(d.y,0.);vec3 c=mix(hor,zen,pow(h,.42));float s=max(dot(d,sunDir),0.);c+=sunC*(pow(s,900.)*30.+pow(s,10.)*.45*glow+pow(s,2.)*.08*glow);if(d.y<0.)c=hor;gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'}));
sky.renderOrder=-10;sky.frustumCulled=false;scene.add(sky);
let stars,clouds=[],mountains=[];
{const n=1600,p=new Float32Array(n*3),r=rand(3);for(let i=0;i<n;i++){const a=r()*Math.PI*2,e=Math.asin(0.08+r()*0.92);p[3*i]=Math.cos(a)*Math.cos(e)*5000;p[3*i+1]=Math.sin(e)*5000;p[3*i+2]=Math.sin(a)*Math.cos(e)*5000}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));stars=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false}));stars.frustumCulled=false;scene.add(stars)}
{const ct=tex(256,128,(g,w,h)=>{const r=rand(21);for(let i=0;i<22;i++){const x=40+r()*176,y=50+r()*40,rad=18+r()*30;const gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,w,h)}},false);
  const r=rand(8);for(let i=0;i<34;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:ct,transparent:true,depthWrite:false,fog:false,opacity:.9}));const a=r()*Math.PI*2,d=500+r()*2600;m.position.set(Math.cos(a)*d,380+r()*420,Math.sin(a)*d);const s=380+r()*520;m.scale.set(s,s*.42,1);m.userData.v=2+r()*3;scene.add(m);clouds.push(m)}}
function nyParts(d){try{const f=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hour12:false});const p={};for(const x of f.formatToParts(d))p[x.type]=+x.value;if(p.hour===24)p.hour=0;return p}catch(e){const u=new Date(d.getTime()-5*3600000);return {year:u.getUTCFullYear(),month:u.getUTCMonth()+1,day:u.getUTCDate(),hour:u.getUTCHours(),minute:u.getUTCMinutes()}}}
function simDate(){const now=new Date();if(S.live)return now;const p=nyParts(now);const off=Math.round((Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-now.getTime())/900000)/4;return new Date(Date.UTC(p.year,p.month-1,p.day)+(S.hour-off)*3600000)}
function solar(date){const rad=Math.PI/180,lat=35.954,lon=-83.929;const d=date.getTime()/86400000-10957.5;const g=(357.529+0.98560028*d)*rad,q=280.459+0.98564736*d;const L=(q+1.915*Math.sin(g)+0.02*Math.sin(2*g))*rad,e=(23.439-3.6e-7*d)*rad;
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L));const gmst=((18.697374558+24.06570982441908*d)%24+24)%24;const ha=(gmst*15+lon)*rad-ra,la=lat*rad;
  const alt=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha));const az=Math.atan2(-Math.sin(ha),Math.tan(dec)*Math.cos(la)-Math.sin(la)*Math.cos(ha));return {alt,az}}
const SUNDIR=new THREE.Vector3(),ENV={day:1,night:0,dusk:0};
const C_=(a,b,t)=>new THREE.Color(a).lerp(new THREE.Color(b),t);
function updateSky(){
  const {alt,az}=solar(simDate());const sa=Math.sin(alt);
  SUNDIR.set(Math.sin(az)*Math.cos(alt),sa,-Math.cos(az)*Math.cos(alt)).normalize();
  const day=smooth(-0.12,0.22,sa),dusk=Math.max(0,1-Math.abs(sa-0.02)/0.2)*smooth(-0.2,-0.02,sa),night=1-smooth(-0.2,0.02,sa);ENV.day=day;ENV.night=night;ENV.dusk=dusk;
  const zen=C_(C_('#0b1222','#2f6fb3',day),'#4a5d8f',dusk*0.5),hor=C_(C_('#1a2236','#cdd8df',day),'#f0a86c',dusk*0.85),sunC=C_('#ffd2a0','#fff3dc',smooth(0,.4,sa));
  skyU.zen.value.copy(zen).convertSRGBToLinear();skyU.hor.value.copy(hor).convertSRGBToLinear();skyU.sunC.value.copy(sunC).convertSRGBToLinear().multiplyScalar(sa>-0.05?1:0);skyU.sunDir.value.copy(SUNDIR);skyU.glow.value=0.4+dusk*1.6;
  scene.fog.color.copy(hor).convertSRGBToLinear();
  const above=sa>-0.03;
  if(above){sun.color.copy(C_('#ffb070','#fff4e4',smooth(0.02,0.45,sa))).convertSRGBToLinear();sun.intensity=(1.75-0.35*smooth(0.4,0.75,sa))*smooth(-0.03,0.18,sa)+0.05}
  else{sun.color.copy(col('#9fb4ff'));sun.intensity=0.22}
  sun.userData.dir=above?SUNDIR.clone():new THREE.Vector3(0.35,0.75,-0.55).normalize();
  hemi.color.copy(C_(C_('#2a3552','#cfe1ff',day),'#ffc9a0',dusk*.5)).convertSRGBToLinear();hemi.groundColor.copy(C_('#1b1d22','#7d7a5c',day)).convertSRGBToLinear();hemi.intensity=0.42+0.2*day;
  renderer.toneMappingExposure=0.82+0.35*night;
  stars.material.opacity=night*0.9;
  const cc=C_(C_('#2a3040','#ffffff',day),'#ffb894',dusk*.8);for(const c of clouds){c.material.color.copy(cc).convertSRGBToLinear();c.material.opacity=0.35+0.55*day}
  const mc=C_(C_('#141a26','#a9b8c4',day),'#a08a8f',dusk*.6);mountains.forEach((m,i)=>{m.material.color.copy(mc).offsetHSL(0,0,i?-0.04:0).convertSRGBToLinear()});
  NIGHTMATS.forEach(([m,c,k])=>{m.emissive.copy(c).multiplyScalar(night*k)});
  if(glowPts)glowPts.material.opacity=night;
  for(const l of lampLights)l.intensity=night*1.4;fill.intensity=night*0.9;
  if(neyLight)neyLight.intensity=night*(S.gameday?2.2:1.2);
  if(waterMat)waterMat.color.copy(C_(C_('#0d1726','#2c6a93',day),'#6a5a7a',dusk*.4)).convertSRGBToLinear();
  const p=nyParts(simDate());const hh=p.hour%12||12;$('clock').textContent=`${hh}:${String(p.minute).padStart(2,'0')} ${p.hour<12?'AM':'PM'}`;
  return p;
}
const NIGHTMATS=[];let glowPts=null,lampLights=[],neyLight=null,waterMat=null;

/* ---------- aerial photo (USDA NAIP, public domain) ---------- */
const GEO={LAT0:35.9535,LON0:-83.92955,KX:Math.cos(35.9535*Math.PI/180)*111320,KY:110574};
const PH={lon0:-83.942,lon1:-83.917,lat0:35.94184433,lat1:35.96515567,pad:80,w:2576,h:2402};
const PX0=(PH.lon0-GEO.LON0)*GEO.KX,PX1=(PH.lon1-GEO.LON0)*GEO.KX,PY0=(PH.lat0-GEO.LAT0)*GEO.KY,PY1=(PH.lat1-GEO.LAT0)*GEO.KY;
const photoU=x=>(PH.pad+(x-PX0)/(PX1-PX0)*PH.w)/(PH.w+2*PH.pad),photoV=y=>(PH.pad+(y-PY0)/(PY1-PY0)*PH.h)/(PH.h+2*PH.pad);
const photoTex=new THREE.TextureLoader().load('ground.jpg'),roofTex=new THREE.TextureLoader().load('roofs.jpg');for(const t of [photoTex,roofTex]){t.encoding=THREE.sRGBEncoding;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())}

/* ---------- terrain ---------- */
const GROUND={};let D,B,T=null,NEY=null,grid={},CELL=40,solids=[],roadIdx={},bgrid={},walls=[],wgrid={};
function gridAdd(i,f){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let k=0;k<f.length;k+=2){x0=Math.min(x0,f[k]);x1=Math.max(x1,f[k]);y0=Math.min(y0,f[k+1]);y1=Math.max(y1,f[k+1])}
  for(let gx=Math.floor(x0/CELL);gx<=Math.floor(x1/CELL);gx++)for(let gy=Math.floor(y0/CELL);gy<=Math.floor(y1/CELL);gy++){(grid[gx+','+gy]=grid[gx+','+gy]||[]).push(i)}}
function near(x,y){return grid[Math.floor(x/CELL)+','+Math.floor(y/CELL)]||[]}
function Hraw(x,y){if(!T)return 0;let gx=(x-T.x0)/T.step,gy=(y-T.y0)/T.step;gx=clamp(gx,0,T.nx-1.001);gy=clamp(gy,0,T.ny-1.001);const i=Math.floor(gx),j=Math.floor(gy),fx=gx-i,fy=gy-j,h=T.h,n=T.nx;
  const a=h[j*n+i],b=h[j*n+i+1],c=h[(j+1)*n+i],d=h[(j+1)*n+i+1];return (fx+fy<=1?a+(b-a)*fx+(c-a)*fy:d+(c-d)*(1-fx)+(b-d)*(1-fy))/10}
function H(x,y){if(NEY&&x>NEY.bb[0]&&x<NEY.bb[2]&&y>NEY.bb[1]&&y<NEY.bb[3]&&pip(x,y,NEY.f))return NEY.base;return Hraw(x,y)}
function Hfar(x,y){const [x0,y0,x1,y1]=B;const dx=Math.max(x0-x,0,x-x1),dy=Math.max(y0-y,0,y-y1);const d=Math.hypot(dx,dy);const h=H(x,y);if(!d)return h;const t=Math.min(1,d/400);return h*(1-t)+14*t}
function bridgeH(x,y,cur){let best=null,bd=1e9;for(const s of bgrid[Math.floor(x/CELL)+','+Math.floor(y/CELL)]||[]){const dx=s[2]-s[0],dy=s[3]-s[1];const l=dx*dx+dy*dy||1;let t=((x-s[0])*dx+(y-s[1])*dy)/l;const ex=s[6]/2/Math.sqrt(l);if(t<-ex||t>1+ex)continue;t=clamp(t,0,1);const d=Math.hypot(s[0]+t*dx-x,s[1]+t*dy-y);if(d>s[6]/2+.4)continue;const h=s[4]+(s[5]-s[4])*t;const e=Math.abs(h-cur);if(e<3&&e<bd){bd=e;best=h}}return best}
function groundAt(x,y,cur){const h=H(x,y);const b=bridgeH(x,y,cur);return b!==null&&b>h-0.5?b:h}
const AREA_C={1:'#86ae5a',2:'#79a64f',3:'#678f3e',4:'#4a7536',5:'#3f7aa8',6:'#7c7f84',7:'#cfc5b0',8:'#b49d77',9:'#c9a46e',10:'#55a043',11:'#4a4e54',12:'#4fb6dc',13:'#4e7a5c'};
function seamless(w,h,draw){return tex(w,h,(g)=>{for(const ox of [-w,0,w])for(const oy of [-h,0,h]){g.save();g.translate(ox,oy);draw(g,w,h);g.restore()}})}
function groundTextures(){const R=s=>rand(s);
  const grass=seamless(512,512,(g,w,h)=>{if(g.__d)return;g.fillStyle='#5f8a3c';g.fillRect(0,0,w,h);const r=R(5);for(let i=0;i<14000;i++){const x=r()*w,y=r()*h,l=3+r()*7,a=-1.9+r()*.8,v=r();g.strokeStyle=v<.33?'rgba(40,70,25,.55)':v<.66?'rgba(120,160,70,.5)':'rgba(160,170,90,.35)';g.lineWidth=1+r();g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}
    for(let i=0;i<40;i++){const x=r()*w,y=r()*h,rad=30+r()*60;const gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,r()<.5?'rgba(150,160,70,.18)':'rgba(30,60,20,.18)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,2*rad,2*rad)}});
  const dirt=seamless(512,512,(g,w,h)=>{g.fillStyle='#6e5238';g.fillRect(0,0,w,h);const r=R(6);for(let i=0;i<9000;i++){const x=r()*w,y=r()*h,s=1+r()*4,v=r();g.fillStyle=v<.4?'rgba(40,28,18,.6)':v<.8?'rgba(150,110,70,.5)':'rgba(90,110,50,.4)';g.save();g.translate(x,y);g.rotate(r()*3);g.fillRect(-s,-s*.4,s*2,s*.8);g.restore()}});
  const pave=seamless(512,512,(g,w,h)=>{g.fillStyle='#a39d8f';g.fillRect(0,0,w,h);const r=R(7);for(let i=0;i<7000;i++){g.fillStyle=r()<.5?'rgba(0,0,0,.06)':'rgba(255,255,255,.08)';const s=1+r()*2.5;g.fillRect(r()*w,r()*h,s,s)}
    for(let i=0;i<14;i++){const x=r()*w,y=r()*h,rad=20+r()*60;const gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,'rgba(60,55,45,.10)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,2*rad,2*rad)}
    g.fillStyle='rgba(70,65,55,.45)';for(let k=0;k<w;k+=128){g.fillRect(k,0,2,h);g.fillRect(0,k,w,2)}});
  const asph=seamless(512,512,(g,w,h)=>{g.fillStyle='#55585c';g.fillRect(0,0,w,h);const r=R(8);for(let i=0;i<12000;i++){g.fillStyle=r()<.5?'rgba(0,0,0,.14)':'rgba(255,255,255,.09)';const s=1+r()*2;g.fillRect(r()*w,r()*h,s,s)}
    for(let i=0;i<10;i++){g.strokeStyle='rgba(25,25,25,.35)';g.lineWidth=1.5;g.beginPath();let x=r()*w,y=r()*h;g.moveTo(x,y);for(let k=0;k<6;k++){x+=(r()-.5)*60;y+=(r()-.5)*60;g.lineTo(x,y)}g.stroke()}});
  const noiseT=seamless(256,256,(g,w,h)=>{g.fillStyle='#808080';g.fillRect(0,0,w,h);const r=R(9);for(let i=0;i<180;i++){const x=r()*w,y=r()*h,rad=10+r()*40;const gr=g.createRadialGradient(x,y,0,x,y,rad);const v=r()<.5?0:255;gr.addColorStop(0,`rgba(${v},${v},${v},.25)`);gr.addColorStop(1,'rgba(128,128,128,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,2*rad,2*rad)}});
  return {grass,dirt,pave,asph,noiseT}}
function detailMat(){
  const splat=new THREE.TextureLoader().load('splat.jpg');const T2=groundTextures();
  const m=new THREE.MeshLambertMaterial({map:splat});
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,{tG:{value:T2.grass},tD:{value:T2.dirt},tP:{value:T2.pave},tA:{value:T2.asph},tN:{value:T2.noiseT},tPh:{value:photoTex}});
    sh.vertexShader='varying vec2 vWP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xz;');
    sh.fragmentShader='uniform sampler2D tG,tD,tP,tA,tN,tPh;varying vec2 vWP;\nvec3 lin3(vec3 c){return pow(c,vec3(2.2));}\n'+((isTouch||S.quality==='low')?'vec3 tri(sampler2D t,vec2 p){return lin3(texture2D(t,p).rgb);}\n':'vec3 tri(sampler2D t,vec2 p){return lin3(mix(texture2D(t,p).rgb,texture2D(t,p*0.21+vec2(.37,.11)).rgb,.35));}\n')+
      sh.fragmentShader.replace('#include <map_fragment>',`vec3 sp0=texture2D(map,vUv).rgb;float wa0=max(0.0,1.0-sp0.r-sp0.g-sp0.b);float nz=texture2D(tN,vWP/7.0).r-0.5;vec4 W4=pow(max(vec4(sp0,wa0)+nz*0.25,0.0),vec4(4.0));W4/=max(W4.x+W4.y+W4.z+W4.w,1e-4);vec3 sp=W4.xyz;float wa=W4.w;
      vec2 p=vWP/4.0;vec3 c=tri(tG,p)*sp.r+tri(tD,p*1.3)*sp.g+tri(tP,vWP/6.0)*sp.b*0.85+tri(tA,p)*wa;c/=max(sp.r+sp.g+sp.b+wa,.001);
      float n=texture2D(tN,vWP/45.0).r*2.0-1.0;c*=1.0+n*0.22;
      vec3 ph=lin3(texture2D(tPh,vUv).rgb);float pl=dot(ph,vec3(.33));c*=mix(1.0,clamp(pl/0.18,0.75,1.25),0.18);
      diffuseColor.rgb*=c;`)};
  return m}
function applyGround(){const p=S.ground==='photo'||S.ground==='detail';if(GROUND.mesh)GROUND.mesh.material=S.ground==='detail'?(GROUND.det=GROUND.det||detailMat()):S.ground==='photo'?GROUND.photo:GROUND.mk();if(GROUND.roofP)GROUND.roofP.visible=S.ground==='photo';if(GROUND.roofA)GROUND.roofA.visible=S.ground!=='photo'}
function buildTerrain(){
  T=D.terrain;const [x0,y0,x1,y1]=B;
  if(D.special.neyland){const f=D.special.neyland.outer;let bb=[1e9,1e9,-1e9,-1e9];for(let i=0;i<f.length;i+=2){bb[0]=Math.min(bb[0],f[i]);bb[2]=Math.max(bb[2],f[i]);bb[1]=Math.min(bb[1],f[i+1]);bb[3]=Math.max(bb[3],f[i+1])}const fc=D.special.neyland.field;const sc=(D.scan||[]).find(g=>g.n==='Neyland Stadium');NEY={f,bb,base:sc?sc.field:Hraw(fc[0],fc[1])}}
  const TS=isTouch?2048:4096;const sx=TS/(x1-x0),sy=TS/(y1-y0);
  const mkGtex=()=>tex(TS,TS,(g)=>{
    g.fillStyle='#93a872';g.fillRect(0,0,TS,TS);
    const r=rand(31);for(let i=0;i<900;i++){const x=r()*TS,y=r()*TS,rad=20+r()*120;const gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,r()<.5?'rgba(70,95,40,.12)':'rgba(190,200,120,.10)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,rad*2,rad*2)}
    noise(g,TS,TS,90000,'rgba(50,70,30,.08)','rgba(255,255,210,.07)',1.5,5,77);
    const ring=f=>{for(let i=0;i<f.length;i+=2){const X=(f[i]-x0)*sx,Y=(y1-f[i+1])*sy;i?g.lineTo(X,Y):g.moveTo(X,Y)}g.closePath()};
    for(const a of D.areas){g.beginPath();ring(a[1]);for(const h of a[2]||[])ring(h);g.fillStyle=AREA_C[a[0]];g.fill('evenodd');
      if(a[0]===2||a[0]===1){g.save();g.clip('evenodd');noise(g,TS,TS,0,'','',0,0,1);g.restore()}
      if(a[0]===10){g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=Math.max(1,0.15*sx);g.stroke()}
      if(a[0]===6){ // parking stall lines along the lot's longest edge
        const f=a[1];let best=0,ang=0;for(let i=2;i<f.length;i+=2){const l=Math.hypot(f[i]-f[i-2],f[i+1]-f[i-1]);if(l>best){best=l;ang=Math.atan2(f[i+1]-f[i-1],f[i]-f[i-2])}}
        g.save();g.clip('evenodd');let bx0=1e9,by0=1e9,bx1=-1e9,by1=-1e9;for(let i=0;i<f.length;i+=2){bx0=Math.min(bx0,f[i]);bx1=Math.max(bx1,f[i]);by0=Math.min(by0,f[i+1]);by1=Math.max(by1,f[i+1])}
        const cx=(bx0+bx1)/2,cy=(by0+by1)/2,R=Math.hypot(bx1-bx0,by1-by0)/2+3;g.translate((cx-x0)*sx,(y1-cy)*sy);g.rotate(-ang);g.strokeStyle='rgba(240,240,235,.75)';g.lineWidth=Math.max(1,0.12*sx);
        for(let row=-R;row<R;row+=16){for(let k=-R;k<R;k+=2.7){g.beginPath();g.moveTo(k*sx,row*sy);g.lineTo(k*sx,(row+5)*sy);g.stroke();g.beginPath();g.moveTo(k*sx,(row+11)*sy);g.lineTo(k*sx,(row+16)*sy);g.stroke()}}
        g.restore()}
    }
    g.strokeStyle='#93a872';g.lineWidth=8;g.strokeRect(0,0,TS,TS);
  },false);
  const SK=(isTouch||S.quality==='low')?2:1,ST=T.step*SK,MC=Math.ceil(450/ST),X0=T.x0-MC*ST,Y0=T.y0-MC*ST,nx=Math.ceil((T.nx-1)/SK)+1+2*MC,ny=Math.ceil((T.ny-1)/SK)+1+2*MC;
  const P=new Float32Array(nx*ny*3),U=new Float32Array(nx*ny*2),idx=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=X0+i*ST,y=Y0+j*ST,k=j*nx+i;P[3*k]=x;P[3*k+1]=Hfar(x,y);P[3*k+2]=-y;U[2*k]=photoU(x);U[2*k+1]=photoV(y)}
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i,b=a+1,c2=a+nx,d=c2+1;idx.push(a,b,c2,b,d,c2)}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(P,3));geo.setAttribute('uv',new THREE.BufferAttribute(U,2));geo.setIndex(idx);geo.computeVertexNormals();
  GROUND.photo=new THREE.MeshLambertMaterial({map:photoTex,color:new THREE.Color(0.6,0.6,0.6)});GROUND.mk=()=>GROUND.paint||(GROUND.paint=new THREE.MeshLambertMaterial({map:mkGtex()}));const tm=new THREE.Mesh(geo,GROUND.photo);GROUND.mesh=tm;tm.receiveShadow=true;tm.frustumCulled=false;scene.add(tm);
  // river surface with moving ripples
  const nt=(()=>{const N=256,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d');const hgt=new Float32Array(N*N);const r=rand(5);const waves=[];for(let k=0;k<14;k++)waves.push([1+Math.floor(r()*6),Math.floor(r()*6)-3,r()*6.28,0.3+r()]);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){let v=0;for(const [a,b,p,amp] of waves)v+=Math.sin((a*x+b*y)/N*6.283+p)*amp;hgt[y*N+x]=v}
    const im=g.createImageData(N,N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const dx=hgt[y*N+(x+1)%N]-hgt[y*N+(x+N-1)%N],dy=hgt[((y+1)%N)*N+x]-hgt[((y+N-1)%N)*N+x];const l=Math.hypot(dx,dy,4);const k=4*(y*N+x);im.data[k]=128+127*(-dx/l);im.data[k+1]=128+127*(-dy/l);im.data[k+2]=128+127*(4/l);im.data[k+3]=255}
    g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(90,90);return t})();
  const W=(nx-1)*ST,Hh=(ny-1)*ST;waterMat=new THREE.MeshPhongMaterial({color:col('#2c6a93'),specular:col('#c7dcef'),shininess:120,normalMap:nt,normalScale:new THREE.Vector2(.35,.35)});
  const wp=new THREE.Mesh(new THREE.PlaneGeometry(W,Hh),waterMat);wp.rotation.x=-Math.PI/2;wp.position.set(X0+W/2,0.35,-(Y0+Hh/2));wp.receiveShadow=true;scene.add(wp);
  const BIG=7000,bp=[],E=[X0,Y0,X0+W,Y0+Hh],yl=14;const quad=(ax,ay,bx,by)=>bp.push(ax,yl,-ay,bx,yl,-ay,bx,yl,-by,ax,yl,-ay,bx,yl,-by,ax,yl,-by);
  quad(-BIG,-BIG,BIG,E[1]);quad(-BIG,E[3],BIG,BIG);quad(-BIG,E[1],E[0],E[3]);quad(E[2],E[1],BIG,E[3]);
  const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.Float32BufferAttribute(bp,3));bg.computeVertexNormals();scene.add(new THREE.Mesh(bg,new THREE.MeshLambertMaterial({color:col('#93a872'),side:THREE.DoubleSide})));
  // Smokies on the horizon
  for(const [rad,hmax,seed] of [[3300,280,3],[2900,210,9]]){const r=rand(seed),pos=[],N=200,hs=[];for(let i=0;i<=N;i++)hs.push(i===N?hs[0]:40+hmax*(0.35+0.65*Math.abs(Math.sin(i*0.19+seed))*r()));
    for(let i=0;i<N;i++){const a1=i/N*Math.PI*2,a2=(i+1)/N*Math.PI*2;const xa=Math.cos(a1)*rad,za=Math.sin(a1)*rad,xb=Math.cos(a2)*rad,zb=Math.sin(a2)*rad;pos.push(xa,0,za,xb,0,zb,xb,hs[i+1],zb,xa,0,za,xb,hs[i+1],zb,xa,hs[i],za)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x9fb3c6,fog:false,side:THREE.DoubleSide}));scene.add(m);mountains.push(m)}
}

/* ---------- roads ---------- */
const ROAD_TEX={};
function roadTextures(){
  const asph=(g,w,h,lines)=>{g.fillStyle='#56595d';g.fillRect(0,0,w,h);noise(g,w,h,5000,'rgba(0,0,0,.12)','rgba(255,255,255,.07)',1,3,4);
    g.fillStyle='rgba(30,30,30,.15)';for(let i=0;i<3;i++)g.fillRect(0,h*(.25+i*.25)-6,w,12);
    if(lines){g.fillStyle='#e9e6dc';g.fillRect(0,8,w,5);g.fillRect(0,h-13,w,5);g.fillStyle='#e6bf3c';g.fillRect(0,h/2-8,w,5);g.fillRect(0,h/2+3,w,5)}};
  ROAD_TEX.major=tex(256,256,(g,w,h)=>asph(g,w,h,true));
  ROAD_TEX.minor=tex(256,256,(g,w,h)=>{asph(g,w,h,false);g.fillStyle='#e9e6dc';for(let x=0;x<w;x+=128)g.fillRect(x,h/2-2,64,4)});
  ROAD_TEX.service=tex(256,256,(g,w,h)=>{g.fillStyle='#6c6e71';g.fillRect(0,0,w,h);noise(g,w,h,4000,'rgba(0,0,0,.1)','rgba(255,255,255,.08)',1,3,6)});
  ROAD_TEX.concrete=tex(256,128,(g,w,h)=>{g.fillStyle='#d4cdbd';g.fillRect(0,0,w,h);noise(g,w,h,3000,'rgba(0,0,0,.06)','rgba(255,255,255,.08)',1,2,7);g.fillStyle='rgba(90,80,60,.35)';for(let x=0;x<w;x+=64)g.fillRect(x,0,2,h)});
  ROAD_TEX.brick=tex(256,128,(g,w,h)=>{g.fillStyle='#8a4b38';g.fillRect(0,0,w,h);const r=rand(12);for(let y=0;y<h;y+=10)for(let x=((y/10)%2)*10-10;x<w;x+=20){const t=r();g.fillStyle=`rgb(${150+t*40|0},${78+t*22|0},${58+t*14|0})`;g.fillRect(x+1,y+1,18,8)}g.fillStyle='#cdbfae';g.fillRect(0,0,w,4);g.fillRect(0,h-4,w,4)});
  ROAD_TEX.gravel=tex(256,128,(g,w,h)=>{g.fillStyle='#b39c78';g.fillRect(0,0,w,h);noise(g,w,h,6000,'rgba(80,60,40,.25)','rgba(255,250,230,.25)',1,3,8)});
  ROAD_TEX.cycle=tex(256,128,(g,w,h)=>{g.fillStyle='#9a6e57';g.fillRect(0,0,w,h);noise(g,w,h,3000,'rgba(0,0,0,.1)','rgba(255,255,255,.06)',1,2,9)});
  ROAD_TEX.steps=tex(256,128,(g,w,h)=>{g.fillStyle='#cfc8b9';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=12){g.fillStyle='rgba(60,55,45,.45)';g.fillRect(x,0,3,h)}});
}
let PIERS=[];function dirAt(x,y){let best=0,bd=1e9;for(const r of D.roads){if(!r[2])continue;const f=r[1];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=dx*dx+dy*dy||1;const t=clamp(((x-ax)*dx+(y-ay)*dy)/l,0,1);const d=Math.hypot(ax+t*dx-x,ay+t*dy-y);if(d<bd){bd=d;best=Math.atan2(dx,-dy)}}}return best}
const ROAD_KIND={motorway:['major',12],trunk:['major',12],primary:['major',10],secondary:['major',10],tertiary:['major',10],motorway_link:['minor',10],trunk_link:['minor',10],primary_link:['minor',10],secondary_link:['minor',10],tertiary_link:['minor',10],residential:['minor',10],unclassified:['minor',10],living_street:['minor',10],service:['service',8],pedestrian:['brick',4],footway:['concrete',5],cycleway:['cycle',6],path:['gravel',5],steps:['steps',5]};
function buildRoads(){
  roadTextures();PIERS=[];
  const groups={},deck=[];const foot=['pedestrian','footway','cycleway','path','steps'];
  D.roads.forEach((r,ri)=>{const cls=D.rn[r[0]],w=r[5]||D.rw[r[0]];const f=densify(r[1],5);const n=f.length/2;let yf;const [kind,rep]=ROAD_KIND[cls];const G=groups[cls]=groups[cls]||{pos:[],uv:[],kind};
    if(r[2]){const ha=H(f[0],f[1]),hb=H(f[2*n-2],f[2*n-1]);const cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(f[2*i]-f[2*i-2],f[2*i+1]-f[2*i-1]));const tot=cum[n-1]||1;
      let hs;if(r[4]){const o=r[1],oc=[0];for(let i=2;i<o.length;i+=2)oc.push(oc[oc.length-1]+Math.hypot(o[i]-o[i-2],o[i+1]-o[i-1]));hs=cum.map(c=>{let k=0;while(k<oc.length-2&&oc[k+1]<c)k++;const t=(c-oc[k])/((oc[k+1]-oc[k])||1);return r[4][k]+(r[4][Math.min(k+1,r[4].length-1)]-r[4][k])*clamp(t,0,1)})}
      else hs=cum.map((c,i)=>Math.max(ha+(hb-ha)*c/tot,H(f[2*i],f[2*i+1])+0.3));yf=i=>hs[i]+0.05;
      {const off=foot.includes(cls)?0.22:0.18,Lb=Math.min(35,tot*0.4);for(const e of [0,n-1]){const g=H(f[2*e],f[2*e+1])+off-0.05,d=g-hs[e];if(Math.abs(d)<0.08||Math.abs(d)>9)continue;
        for(let i=0;i<n;i++){const dd=e===0?cum[i]:tot-cum[i];if(dd>=Lb)continue;const t=dd/Lb,w2=1-t*t*(3-2*t);hs[i]+=d*w2}}}
      if(w>=4){let last=-1e9;for(let i=0;i<n;i++){const x=f[2*i],y=f[2*i+1],gh=H(x,y),gap=hs[i]-gh;if(cum[i]-last>32&&gap>5&&cum[i]>8&&cum[n-1]-cum[i]>8){last=cum[i];PIERS.push([x,y,gh<0.6?-2:gh-.5,hs[i]-1.4,w])}}}
      for(let i=1;i<n;i++){const s2=[f[2*i-2],f[2*i-1],f[2*i],f[2*i+1],hs[i-1],hs[i],w];{const m=w/2+1.5;for(let gx=Math.floor((Math.min(s2[0],s2[2])-m)/CELL);gx<=Math.floor((Math.max(s2[0],s2[2])+m)/CELL);gx++)for(let gy=Math.floor((Math.min(s2[1],s2[3])-m)/CELL);gy<=Math.floor((Math.max(s2[1],s2[3])+m)/CELL);gy++){const kk=gx+','+gy;(bgrid[kk]=bgrid[kk]||[]).push(s2)}}}
      const rb=ribbon(f,w,yf,G.pos,false,G.uv,rep);
      if(rb&&w>=2){const arch=foot.includes(cls)&&tot>25&&tot<120&&!!r[4],dp=i=>{const k=Math.min(i,n-1),clr=Math.max(0.25,hs[k]-H(f[2*k],f[2*k+1])-0.15);let v=1.3;if(arch){const t=clamp(cum[k]/tot,0,1);v=0.75+2.6*Math.pow(1-Math.sin(Math.PI*t),2.2)}return Math.min(v,clr)};const dk=(a,b,c,d)=>deck.push(...a,...b,...c,...a,...c,...d);for(const side of [rb.L,rb.R])for(let i=0;i<side.length-1;i++){const a=side[i],b=side[i+1];dk(a,b,[b[0],b[1]-dp(i+1),b[2]],[a[0],a[1]-dp(i),a[2]]);if(w>=5)dk(a,b,[b[0],b[1]+1,b[2]],[a[0],a[1]+1,a[2]])}
        for(let i=0;i<rb.L.length-1;i++){const a=rb.L[i],b=rb.R[i],c=rb.L[i+1],d=rb.R[i+1];dk([a[0],a[1]-dp(i),a[2]],[c[0],c[1]-dp(i+1),c[2]],[d[0],d[1]-dp(i+1),d[2]],[b[0],b[1]-dp(i),b[2]])}}
    }else{const off=foot.includes(cls)?0.22:0.18;yf=(i,x,y)=>H(x,y)+off;ribbon(f,w,yf,G.pos,true,G.uv,rep)}
    if(r[3]){for(let k=0;k<r[1].length;k+=2){const key=Math.floor(r[1][k]/CELL)+','+Math.floor(r[1][k+1]/CELL);(roadIdx[key]=roadIdx[key]||[]).push(ri)}}});
  D.rn.forEach((cls,i)=>{const G=groups[cls];if(G){const o=foot.includes(cls)?30+foot.indexOf(cls):20+i;addFlat(G.pos,flatMat(0xffffff,o,ROAD_TEX[G.kind]),o,G.uv)}});
  PIERS=PIERS.filter(([x,y])=>{for(const r of D.roads){if(r[2]||foot.includes(D.rn[r[0]]))continue;const f=r[1],lim=D.rw[r[0]]/2+1.5;for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=dx*dx+dy*dy||1;const t=clamp(((x-ax)*dx+(y-ay)*dy)/l,0,1);if(Math.hypot(ax+dx*t-x,ay+dy*t-y)<lim)return false}}return true});
  if(PIERS.length){const pm=inst(new THREE.BoxGeometry(1,1,1).translate(0,.5,0),new THREE.MeshLambertMaterial({color:col('#b3aea3')}),PIERS.length);PIERS.forEach(([x,y,b,t,w],i)=>{const hd=dirAt(x,y);setM(pm,i,x,b,-y,hd,w*.8,t-b,1.8)})}
  if(deck.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(deck,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:col('#cfcac0'),side:THREE.DoubleSide}));m.castShadow=m.receiveShadow=true;scene.add(m)}
}

/* ---------- buildings ---------- */
const WALL={0:'#9d4f3b',4:'#b26f55',1:'#c7b28c',2:'#a3a8ad',3:'#e2ddd2'};
const GLASSY=new Set(['Min H. Kao Electrical Engineering and Computer Science Building','Zeanah Engineering Complex','Ken and Blaire Mossman Building','Hub Knoxville','Hilton Knoxville','City County Building','Knoxville Convention Center','Stokely Management Center']);
const GREYC=new Set(['Andy Holt Tower','Art and Architecture','University Commons','HPER (Physical Education)','Humanities and Social Sciences','Student Aquatic Center','Allan Jones Intercollegiate Aquatics Center','Neyland-Thompson Sports Center','Communication and Information Building']);
const REDROOF=new Set(['Ayres Hall','Austin Peay Hall','Stokely Hall','Torchbearer Residence Hall','Beacon Hall West','Beacon Hall East','Geier Hall','Robinson Hall','Poplar Hall','Dogwood Hall','Magnolia Hall']);
const SLATE=new Set(['South College','Perkins Hall','Ferris Hall','Hoskins Library','Dabney-Buehler Hall']);
const BRICKW=['#9d4f3b','#a5533d','#b26f55'];
const isCampusBrick=b=>b.n&&b.t!==4&&!(b.p[0]>420&&b.p[1]>650);
const isTB=b=>b.n&&b.n.startsWith('Thompson-Boling');
function gmaxOf(b){let m=-1e9;for(let i=0;i<b.p.length;i+=2)m=Math.max(m,H(b.p[i],b.p[i+1]));return m}
function styleOf(b){if(b.st)return b.st;if(b.n==='John C. Hodges Library')return 'punched';if(isTB(b))return 'plain';if(b.n&&GLASSY.has(b.n))return 'glass';if(b.n&&GREYC.has(b.n))return 'modern';if(b.t===1)return 'house';if(b.t===5)return 'garage';if(isCampusBrick(b))return 'brick';if(b.c===2)return b.h>=28?'glass':'modern';if(b.c===3)return b.t===3&&b.h<14?'house':'modern';return 'brick'}
function wallOf(b,st){if(b.wc)return b.wc;if(b.n==='John C. Hodges Library')return '#a8785a';if(isTB(b))return '#c9b79a';if(b.n==='Stokely Management Center')return '#c3d3e4';if(st==='glass')return '#c9d0d6';if(b.n&&GREYC.has(b.n))return '#b9bcbf';if(st==='brick'&&isCampusBrick(b))return BRICKW[(hash(b.p[0],b.p[1])*3)|0];return WALL[b.c]}
function hull(pts){const p=pts.slice().sort((a,b)=>a.x-b.x||a.y-b.y);const cr=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);const lo=[],up=[];for(const q of p){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],q)<=0)lo.pop();lo.push(q)}for(let i=p.length-1;i>=0;i--){const q=p[i];while(up.length>1&&cr(up[up.length-2],up[up.length-1],q)<=0)up.pop();up.push(q)}up.pop();lo.pop();return lo.concat(up)}
function insetRing(ring,d){const n=ring.length,out=[];for(let i=0;i<n;i++){const p=ring[(i-1+n)%n],c=ring[i],q=ring[(i+1)%n];let ax=c.x-p.x,ay=c.y-p.y,bx=q.x-c.x,by=q.y-c.y;const la=Math.hypot(ax,ay)||1,lb=Math.hypot(bx,by)||1;ax/=la;ay/=la;bx/=lb;by/=lb;
  let nx=-ay-by,ny=ax+bx;const l=Math.hypot(nx,ny);if(l<1e-6){nx=-ay;ny=ax}else{nx/=l;ny/=l}const k=Math.min(3,1/Math.max(0.33,nx*-ay+ny*ax));out.push(new THREE.Vector2(c.x+nx*d*k,c.y+ny*d*k))}
  const A0=area2(ring),A1=area2(out);if(A1<=0.12*A0)return null;for(let i=0;i<n;i++){const j=(i+1)%n;if((ring[j].x-ring[i].x)*(out[j].x-out[i].x)+(ring[j].y-ring[i].y)*(out[j].y-out[i].y)<=0)return null}return out}
function facadeTex(style,wall,lit,fv){ // 4 bays x 4 floors; fv: 'wb' white stone bands on brick, 'stone' ashlar with arched windows
  fv=fv||'';const R=(style==='brick'||style==='stucco')?512:256;return tex(R,R,(g,w,h)=>{const r=rand(style.length*97+wall.charCodeAt(2)+(lit?7:0)+fv.length*13);const sc=w/256;
    if(lit){g.fillStyle='#000';g.fillRect(0,0,w,h)}else{g.fillStyle=wall;g.fillRect(0,0,w,h);noise(g,w,h,1600,'rgba(0,0,0,.07)','rgba(255,255,255,.06)',1,2,3);
      if(style==='brick'){const bh=4,bw=11,rb=rand(5);for(let y=0,row=0;y<h;y+=bh,row++){const o=(row%2)*bw/2;for(let x=-o;x<w;x+=bw){const v=rb();g.fillStyle=v<.33?'rgba(0,0,0,.10)':v<.66?'rgba(255,235,220,.06)':'rgba(60,20,10,.08)';g.fillRect(x,y,bw-1,bh-1)}g.fillStyle='rgba(225,215,200,.30)';g.fillRect(0,y+bh-1,w,1);for(let x=-o;x<w;x+=bw)g.fillRect(x+bw-1,y,1,bh-1)}}if(style==='house'){g.fillStyle='rgba(0,0,0,.09)';for(let y=0;y<h;y+=6)g.fillRect(0,y,w,1)}
      if(fv==='stone'){const ch=h/16;for(let y=0,row=0;y<h;y+=ch,row++){g.fillStyle='rgba(90,80,60,.18)';g.fillRect(0,y,w,1.5*sc);const o=(row%2)*w/12;g.fillStyle='rgba(90,80,60,.14)';for(let x=o;x<w;x+=w/6)g.fillRect(x,y,1.5*sc,ch)}}}
    const LIT=['#ffd59a','#ffe2b8','#fff0d0','#cfe0ff','#ffc98a'];g.save();g.scale(sc,sc);
    for(let by=0;by<4;by++)for(let bx=0;bx<4;bx++){const X=bx*64,Y=by*64,on=r()<0.42,lc=LIT[(r()*LIT.length)|0];
      if(fv==='stone'){const ax=X+20,aw=24,ay=Y+22,ah=30;const path=()=>{g.beginPath();g.moveTo(ax,ay+ah);g.lineTo(ax,ay);g.arc(ax+aw/2,ay,aw/2,Math.PI,0);g.lineTo(ax+aw,ay+ah);g.closePath()};
        if(lit){if(on){g.fillStyle=lc;path();g.fill()}continue}
        g.fillStyle='#d2c7b2';g.beginPath();g.moveTo(ax-3,ay+ah+2);g.lineTo(ax-3,ay);g.arc(ax+aw/2,ay,aw/2+3,Math.PI,0);g.lineTo(ax+aw+3,ay+ah+2);g.closePath();g.fill();
        const gr=g.createLinearGradient(0,ay-12,0,ay+ah);gr.addColorStop(0,'#5d7386');gr.addColorStop(1,'#27313b');g.fillStyle=gr;path();g.fill();
        g.fillStyle='#efe9dd';g.fillRect(ax+aw/2-1,ay-11,2,ah+11);g.fillRect(ax,ay+ah*0.45,aw,1.6);g.fillStyle='#cbbfa8';g.fillRect(ax-5,ay+ah+2,aw+10,3);continue}
      if(style==='brick'||style==='stucco'){if(lit){if(on){g.fillStyle=lc;g.fillRect(X+21,Y+12,22,36)}continue}
        if(fv==='wb'){g.fillStyle='#ebe4d6';g.fillRect(X+12,Y,40,64);g.fillStyle='rgba(0,0,0,.12)';g.fillRect(X+12,Y,1.5,64);g.fillRect(X+50.5,Y,1.5,64);g.fillStyle='rgba(120,100,80,.18)';g.fillRect(X+12,Y+58,40,1.2)}g.fillStyle='rgba(0,0,0,.18)';g.fillRect(X+18,Y+9,30,45);g.fillStyle='#e6dccb';g.fillRect(X+17,Y+8,30,44);g.fillStyle='#d7ccb8';g.fillRect(X+14,Y+4,36,5);g.fillStyle='#e9e0cf';g.fillRect(X+29.5,Y+3,5,7);
        const gr=g.createLinearGradient(0,Y+12,0,Y+48);gr.addColorStop(0,'#5d7386');gr.addColorStop(.35,'#33414e');gr.addColorStop(1,'#26303a');g.fillStyle=gr;g.fillRect(X+21,Y+12,22,36);
        g.fillStyle='rgba(0,0,0,.35)';g.fillRect(X+21,Y+12,22,2.5);g.fillRect(X+21,Y+12,2,36);g.fillStyle='rgba(255,255,255,.08)';g.fillRect(X+33,Y+14,9,8);
        g.fillStyle='#f2ede3';g.fillRect(X+31,Y+12,2,36);g.fillRect(X+21,Y+29,22,2);g.globalAlpha=.75;g.fillRect(X+26,Y+12,.9,36);g.fillRect(X+37,Y+12,.9,36);g.fillRect(X+21,Y+20.5,22,.9);g.fillRect(X+21,Y+39,22,.9);g.globalAlpha=1;
        g.fillStyle='#d9cfbc';g.fillRect(X+15,Y+51,34,4);g.fillStyle='rgba(0,0,0,.2)';g.fillRect(X+15,Y+55,34,1.5)}
      else if(style==='glass'){if(lit){if(on){g.fillStyle=lc;g.fillRect(X,Y+6,64,34)}continue}g.fillStyle=wall==='#c9d0d6'?'#d3cfc6':wall;g.fillRect(X,Y,64,64);g.fillStyle='rgba(0,0,0,.06)';g.fillRect(X,Y+40,64,2);g.fillRect(X,Y+52,64,1);
        const gr=g.createLinearGradient(0,Y+6,0,Y+40);gr.addColorStop(0,'#7f9cb2');gr.addColorStop(1,'#3b4f62');g.fillStyle=gr;g.fillRect(X,Y+6,64,34);g.fillStyle='rgba(255,255,255,.10)';g.fillRect(X,Y+6,64,6);
        g.fillStyle='#b9bdc0';for(let k=0;k<64;k+=16)g.fillRect(X+k,Y+6,2,34);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(X,Y+6,64,1.5);if(bx===0){g.fillStyle='#c4c0b7';g.fillRect(X,Y,7,64)}}
      else if(style==='modern'||style==='garage'){if(lit){if(on&&style==='modern'){g.fillStyle=lc;g.fillRect(X,Y+22,64,22)}continue}g.fillStyle=style==='garage'?'#1f2326':'#2f3b47';g.fillRect(X,Y+22,64,22);g.fillStyle='rgba(160,190,210,.3)';if(style==='modern')g.fillRect(X,Y+22,64,7);g.fillStyle=wall;g.fillRect(X+31,Y+22,2,22)}
      else if(style==='punched'||style==='shop'){if(lit){if(on){g.fillStyle=lc;g.fillRect(X+18,Y+18,28,24)}continue}g.fillStyle='#2b343d';g.fillRect(X+18,Y+18,28,24);g.fillStyle='rgba(160,185,205,.25)';g.fillRect(X+18,Y+18,28,6);g.fillStyle='rgba(0,0,0,.18)';g.fillRect(X+16,Y+42,32,3)}
      else if(style==='plain'){if(lit){if(on&&by===3){g.fillStyle=lc;g.fillRect(X+4,Y+40,56,8)}continue}g.fillStyle='rgba(0,0,0,.12)';g.fillRect(X,Y+30,64,2);if(by===3){g.fillStyle='#38424b';g.fillRect(X+4,Y+40,56,8)}}
      else{if(lit){if(on){g.fillStyle=lc;g.fillRect(X+22,Y+18,20,24)}continue}g.fillStyle='#f3f0ea';g.fillRect(X+19,Y+15,26,30);g.fillStyle='#37424c';g.fillRect(X+22,Y+18,20,24);g.fillStyle='#f3f0ea';g.fillRect(X+31,Y+18,2,24)}}if(fv==='wb'&&!lit){g.fillStyle='#ebe4d6';g.fillRect(0,0,256,4)}g.restore();
  });
}
/* ---------- construction site (buildings still being built) ---------- */
const CRANES=[];
function buildConstruction(b,only){let ring=v2(b.p);if(area2(ring)<0)ring.reverse();const gs=ring.map(p=>H(p.x,p.y)),g0=Math.max(...gs),gl=Math.min(...gs);
  const ctr=ring.reduce((a,p)=>a.add(p),new THREE.Vector2()).multiplyScalar(1/ring.length);const FH=3.9,done=3;
  const conc=new THREE.MeshLambertMaterial({color:col('#bdb8ae')}),P=[];const r=rand(b.p.length);if(!only){const quad=(a,c,d,e)=>P.push(...a,...c,...d,...a,...d,...e);
  for(let k=0;k<=done;k++){const y=g0+0.15+k*FH;const tp=[];triPoly(ring,[],y,tp);P.push(...tp);const tb=[];triPoly(ring,[],y-0.35,tb);P.push(...tb);
    for(let i=0;i<ring.length;i++){const a=ring[i],c=ring[(i+1)%ring.length];quad([a.x,y-0.35,-a.y],[c.x,y-0.35,-c.y],[c.x,y,-c.y],[a.x,y,-a.y])}}
  {const tf=[];triPoly(ring,[],gl-0.5,tf);P.push(...tf);for(let i=0;i<ring.length;i++){const a=ring[i],c=ring[(i+1)%ring.length];quad([a.x,gl-1,-a.y],[c.x,gl-1,-c.y],[c.x,g0+0.15,-c.y],[a.x,g0+0.15,-a.y])}}
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(P,3));sg.computeVertexNormals();const sm=new THREE.Mesh(sg,new THREE.MeshLambertMaterial({color:col('#bdb8ae'),side:THREE.DoubleSide}));sm.castShadow=sm.receiveShadow=true;scene.add(sm);
  // columns: perimeter every 6 m and an interior grid every 8 m
  const cols=[];const inside=(x,y)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],e=ring[j];if((a.y>y)!==(e.y>y)&&x<(e.x-a.x)*(y-a.y)/(e.y-a.y)+a.x)c=!c}return c};

  for(let i=0;i<ring.length;i++){const a=ring[i],c=ring[(i+1)%ring.length],L=a.distanceTo(c),n=Math.max(1,Math.round(L/6));for(let k=0;k<n;k++){const t=k/n,x=a.x+(c.x-a.x)*t,y=a.y+(c.y-a.y)*t;const ix=x+(ctr.x-x)*0.02,iy=y+(ctr.y-y)*0.02;cols.push([ix,iy,r()<0.45?done+1:done])}}
  let mnx=1e9,mny=1e9,mxx=-1e9,mxy=-1e9;ring.forEach(p=>{mnx=Math.min(mnx,p.x);mny=Math.min(mny,p.y);mxx=Math.max(mxx,p.x);mxy=Math.max(mxy,p.y)});
  for(let x=mnx+5;x<mxx-3;x+=8)for(let y=mny+5;y<mxy-3;y+=8)if(inside(x,y))cols.push([x,y,r()<0.3?done+1:done]);
  const cm=inst(new THREE.BoxGeometry(.6,1,.6).translate(0,.5,0),conc,cols.length);cols.forEach(([x,y,f],i)=>{_p.set(x,g0+0.15,-y);_q.identity();_s.set(1,f*FH,1);_m.compose(_p,_q,_s);cm.setMatrixAt(i,_m)});cm.instanceMatrix.needsUpdate=true;
  // orange safety rails on slab edges
  const R=[];for(let k=1;k<=done;k++){const y=g0+0.15+k*FH;for(let i=0;i<ring.length;i++){const a=ring[i],c=ring[(i+1)%ring.length];R.push(a.x,y+1.0,-a.y,c.x,y+1.0,-c.y,a.x,y+0.5,-a.y,c.x,y+0.5,-c.y)}}
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(R,3));scene.add(new THREE.LineSegments(rg,new THREE.LineBasicMaterial({color:col('#ff7a1a')})));
  }
  // site fence 4 m outside the footprint
  const fr=insetRing(ring,-4)||hull(ring).map(p=>new THREE.Vector2(ctr.x+(p.x-ctr.x)*1.15,ctr.y+(p.y-ctr.y)*1.15));const FP=[],FU=[],posts=[];let acc=0;
  for(let i=0;i<fr.length;i++){const a=fr[i],c=fr[(i+1)%fr.length],L=a.distanceTo(c);if(L<.1)continue;const ha=H(a.x,a.y),hc=H(c.x,c.y);
    FP.push(a.x,ha,-a.y,c.x,hc,-c.y,c.x,hc+2.2,-c.y,a.x,ha,-a.y,c.x,hc+2.2,-c.y,a.x,ha+2.2,-a.y);FU.push(acc/3,0,(acc+L)/3,0,(acc+L)/3,1,acc/3,0,(acc+L)/3,1,acc/3,1);acc+=L;
    for(let t=0;t<L;t+=3)posts.push([a.x+(c.x-a.x)*t/L,a.y+(c.y-a.y)*t/L])}
  const ft=tex(64,64,(g,w,h)=>{g.fillStyle='rgba(30,60,45,.82)';g.fillRect(0,0,w,h);g.fillStyle='rgba(255,255,255,.10)';for(let i=0;i<w;i+=4){g.fillRect(i,0,1,h);g.fillRect(0,i,w,1)}g.fillStyle='#d9d9d9';g.fillRect(0,0,w,3)});
  const fg=new THREE.BufferGeometry();fg.setAttribute('position',new THREE.Float32BufferAttribute(FP,3));fg.setAttribute('uv',new THREE.Float32BufferAttribute(FU,2));fg.computeVertexNormals();
  scene.add(new THREE.Mesh(fg,new THREE.MeshLambertMaterial({map:ft,transparent:true,side:THREE.DoubleSide,depthWrite:false})));
  const pm=inst(new THREE.CylinderGeometry(.05,.05,2.3,5).translate(0,1.15,0),new THREE.MeshLambertMaterial({color:col('#8d9196')}),posts.length);posts.forEach(([x,y],i)=>{_p.set(x,H(x,y),-y);_q.identity();_s.set(1,1,1);_m.compose(_p,_q,_s);pm.setMatrixAt(i,_m)});pm.instanceMatrix.needsUpdate=true;
  for(const [fx,fy,ln,cl] of [[0,0,6,'#f0f0ec'],[1,0,12,'#3a6ea5']]){const a=fr[fx],c=fr[1%fr.length];const dx=c.x-a.x,dy=c.y-a.y,L=Math.hypot(dx,dy)||1;const px=a.x+dx/L*(4+fx*9)+(ctr.x-a.x)*0.08,py=a.y+dy/L*(4+fx*9)+(ctr.y-a.y)*0.08;
    const bx=new THREE.Mesh(new THREE.BoxGeometry(2.5,2.6,ln),new THREE.MeshLambertMaterial({color:col(cl)}));bx.position.set(px,H(px,py)+1.3,-py);bx.rotation.y=Math.atan2(dx,-dy);bx.castShadow=true;scene.add(bx)}
  // tower crane
  const lat=tex(64,64,(g,w,h)=>{g.clearRect(0,0,w,h);g.strokeStyle='#f2b705';g.lineWidth=6;g.strokeRect(3,3,w-6,h-6);g.lineWidth=4;g.beginPath();g.moveTo(0,0);g.lineTo(w,h);g.moveTo(w,0);g.lineTo(0,h);g.stroke()});
  const lm=new THREE.MeshLambertMaterial({map:lat,transparent:true,alphaTest:.5,side:THREE.DoubleSide});const MH=g0+FH*(done+1)+22;
  const cx=ctr.x,cy=ctr.y,base=H(cx,cy);const mastH=MH-base;const mg=new THREE.BoxGeometry(1.8,mastH,1.8);const uv=mg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,uv.getY(i)*mastH/1.8);
  const mast=new THREE.Mesh(mg,lm);mast.position.set(cx,base+mastH/2,-cy);mast.castShadow=true;scene.add(mast);
  const top=new THREE.Group();top.position.set(cx,MH,-cy);scene.add(top);
  const jl=42,cjl=14;const jg=new THREE.BoxGeometry(1.4,1.4,jl+cjl);const ju=jg.attributes.uv;for(let i=0;i<ju.count;i++)ju.setX(i,ju.getX(i)*(jl+cjl)/1.4);
  const jib=new THREE.Mesh(jg,lm);jib.position.set(0,0.7,-(jl-cjl)/2);jib.castShadow=true;top.add(jib);
  const yel=new THREE.MeshLambertMaterial({color:col('#f2b705')});
  const cab=new THREE.Mesh(new THREE.BoxGeometry(2.2,2,2.2),yel);cab.position.set(1.6,-0.6,0);top.add(cab);
  const cw=new THREE.Mesh(new THREE.BoxGeometry(2.4,2.2,3.5),conc);cw.position.set(0,-0.6,cjl-2);cw.castShadow=true;top.add(cw);
  const peak=new THREE.Mesh(new THREE.ConeGeometry(1.2,6,4),lm);peak.position.set(0,4.4,0);top.add(peak);
  const hk=jl*0.6,hookY=-(MH-(g0+FH*done+6));const cable=new THREE.Mesh(new THREE.BoxGeometry(.06,-hookY,.06),new THREE.MeshLambertMaterial({color:0x222222}));cable.position.set(0,hookY/2,-hk);top.add(cable);
  const hook=new THREE.Mesh(new THREE.BoxGeometry(.7,.9,.7),yel);hook.position.set(0,hookY,-hk);top.add(hook);
  CRANES.push({g:top,a:r()*6.28,v:0.05+r()*0.04})}
function updateCranes(dt,t){for(const c of CRANES){c.g.rotation.y=c.a+Math.sin(t*c.v)*1.4}}
function buildBuildings(){
  const groups={};const roof={P:[],C:[]},trim={P:[],C:[]},roofAlt={P:[],C:[]},roofP={P:[],C:[],U:[]};const pushP=(v,l)=>{roofP.P.push(...v);roofP.C.push(l,l,l);roofP.U.push(photoU(v[0]),photoV(-v[2]))};const cc=new THREE.Color(),tmp=new THREE.Color();
  const push=(G,a,c,cl)=>{G.P.push(...a);G.C.push(cl.r,cl.g,cl.b)};
  const ROOFC=['#5e6268','#676a6e','#585c63','#6b6a66'],ROOFL=['#8f8d89','#9a9792','#878b8f','#a19d96'],SHINGLE=['#4a4038','#3f4247','#5b3c31','#52504b'];
  D.buildings.forEach((b,bi)=>{
    if(b.scan){let mx=0;const sg=D.scan.find(g=>g.n===b.n);if(sg)for(const v of sg.z)mx=Math.max(mx,v);gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top:(sg?sg.base+mx/10:gmaxOf(b)+b.h)});return}
    if(b.ucf)buildConstruction(b,true);
    if(b.rot){const [rx,ry,rr]=b.rot,g0=H(rx,ry)-0.5,top=(b.lv&&b.lv.length?Math.max(...b.lv.map(l=>l[0])):gmaxOf(b)+b.h)+1.2;const mt=tex(64,256,(c,w,h)=>{c.fillStyle='#b9c0c6';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=24){c.fillStyle='#6e8597';c.fillRect(0,y+6,w,12);c.fillStyle='rgba(255,255,255,.25)';c.fillRect(0,y+6,w,2);c.fillStyle='#9aa3aa';c.fillRect(0,y+20,w,3)}});
      const cg=new THREE.CylinderGeometry(rr,rr,top-g0,28,1,false);const uv=cg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*8,uv.getY(i)*(top-g0)/14);const cm=new THREE.Mesh(cg,new THREE.MeshPhongMaterial({map:mt,specular:col('#cfd8e0'),shininess:60}));cm.position.set(rx,(g0+top)/2,-ry);cm.castShadow=true;scene.add(cm);
      const cap=new THREE.Mesh(new THREE.CylinderGeometry(rr+0.4,rr+0.4,0.8,28),new THREE.MeshLambertMaterial({color:col('#8c9196')}));cap.position.set(rx,top+0.4,-ry);scene.add(cap)}
    if(b.uc){buildConstruction(b);gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top:gmaxOf(b)+15});return}
    if(b.hide){gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top:gmaxOf(b)+b.h});return}
    const r=rand(bi+11),j=0.9+r()*0.18,st=styleOf(b),wall=wallOf(b,st);const fv=b.fv||'',key=st+'|'+wall+'|'+fv;
    if(b.n==='Thompson-Boling Assembly Center and Arena')b.h=Math.min(b.h,9);
    if(b.n==='Ayres Hall'&&!b.lh)b.h=15;
    if(b.n==='Ayres Hall'&&b.lv)b.lv=b.lv.slice(0,1);
    if(b.lh&&b.lh>gmaxOf(b)+2.5){if(b.lv&&b.lv.length)b.h=b.lv[0][0]-gmaxOf(b);else b.h=b.lh-gmaxOf(b)}else if(b.lv&&b.lv.length&&b.lv[0][0]<=gmaxOf(b)+2.5)b.lv=null;
    const roofKind=(b.n&&REDROOF.has(b.n))||b.rr?'red':(b.n&&SLATE.has(b.n))||b.sl?'slate':b.n==='Thompson-Boling Arena'?'pyr':null;const photoRoof=!roofKind&&(b.lv||(!b.tier&&b.h<=34));
    const G=groups[key]=groups[key]||{st,wall,fv,P:[],N:[],C:[],U:[]};
    let outer=v2(b.p);if(area2(outer)<0)outer.reverse();
    const holes=(b.holes||[]).map(v2).map(hh=>{if(area2(hh)>0)hh.reverse();return hh});
    const gs=outer.map(p=>H(p.x,p.y));const gmin=Math.min(...gs)-1.2,gmax=Math.max(...gs);
    const LID=!!b.lr,LV=b.lv&&b.lv.length?b.lv:null;const tiers=LV?LV.map(p=>[1,1,p]):(b.tier&&!LID)?[[1,.2],[.93,.33],[.86,.46],[.79,.59],[.72,.72],[.64,.85],[.5,1]]:[[1,1]];const ctr=outer.reduce((a,p)=>a.add(p),new THREE.Vector2()).multiplyScalar(1/outer.length);
    const mansard=(ring0,yt,hs,ytop)=>{if(b.cren){const sc2=new THREE.Color('#d8cdb8').convertSRGBToLinear().multiplyScalar(lin),bc2=new THREE.Color(wall).convertSRGBToLinear().multiplyScalar(lin*0.9);for(let i=0;i<ring0.length;i++){const a=ring0[i],e=ring0[(i+1)%ring0.length],dx=e.x-a.x,dy=e.y-a.y,len=Math.hypot(dx,dy);if(len<1)continue;const tx=dx/len,ty=dy/len,nx=ty,ny=-tx;
      const Q=(u0,u1,y0,y1,c)=>{for(const o of [0.05,-0.5]){const A=[a.x+tx*u0+nx*o,a.y+ty*u0+ny*o],B=[a.x+tx*u1+nx*o,a.y+ty*u1+ny*o];for(const v of [[A[0],y0,-A[1]],[B[0],y0,-B[1]],[B[0],y1,-B[1]],[A[0],y0,-A[1]],[B[0],y1,-B[1]],[A[0],y1,-A[1]]])push(trim,v,0,c)}};
      Q(0,len,yt,yt+0.9,bc2);Q(0,len,yt+0.9,yt+1.05,sc2);for(let u=0.3;u<len-0.9;u+=1.8)Q(u,u+0.9,yt+1.05,yt+1.7,bc2)}return}if(!b.flat&&!b.chain&&!b.tier&&!/Library/.test(b.n||'')&&!b.roof&&!roofKind&&!b.base&&!b.uc&&b.t!==5&&st!=='garage'&&(yt-gmin)>5&&ring0.length>=3&&ring0.length<400&&!(hs&&hs.length)){
        const A0=Math.abs(area2(ring0)),rk=rand(bi*13+5)();const big=A0>6000;
        const kind=(st==='glass'||st==='modern')?'pent':(st==='brick'||st==='house')?(rk<0.55?'slate':'copper'):(rk<0.5?'slate':'pent');
        if(kind==='pent'){ // mechanical penthouse set back from the edge, wall-coloured, with a darker cap
          const ins2=insetRing(ring0,Math.min(6,0.18*Math.sqrt(A0)));if(ins2&&Math.abs(area2(ins2))>40){const wc3=new THREE.Color(wall).convertSRGBToLinear().multiplyScalar(lin*0.92),cap=new THREE.Color('#6d7176').convertSRGBToLinear().multiplyScalar(lin);const ph=3.2,y0=yt,y1=yt+ph;
            for(let i=0;i<ins2.length;i++){const a=ins2[i],e=ins2[(i+1)%ins2.length];for(const v of [[a.x,y0,-a.y],[e.x,y0,-e.y],[e.x,y1,-e.y],[a.x,y0,-a.y],[e.x,y1,-e.y],[a.x,y1,-a.y]])push(trim,v,0,wc3)}
            const tp=[];triPoly(ins2,[],y1,tp);for(let i=0;i<tp.length;i+=3)push(trim,[tp[i],tp[i+1],tp[i+2]],0,cap)}}
        else{ // mansard: sloped roof band all round the edge, flat cap on top
          let d=big?3.2:Math.min(3.0,0.16*Math.sqrt(A0)),ins2=null;for(const dd of [d,d*0.7,d*0.5,1.0,0.7]){const t=insetRing(ring0,dd);if(t&&Math.abs(area2(t))>20){ins2=t;d=dd;break}}const rh=Math.max(big?2.6:Math.max(1.4,d*0.9),(ytop||yt)-yt+0.4);
          if(!ins2){const rc=new THREE.Color(kind==='slate'?'#4e565f':'#5f7f73').convertSRGBToLinear().multiplyScalar(lin),y0=yt+0.05,y1=Math.max(yt+2.2,(ytop||yt)+0.4),dd=3.2;
            for(let i=0;i<ring0.length;i++){const a=ring0[i],e=ring0[(i+1)%ring0.length],dx=e.x-a.x,dy=e.y-a.y,len=Math.hypot(dx,dy);if(len<1)continue;const nx=dy/len,ny=-dx/len;
              for(const v of [[a.x+nx*.25,y0,-(a.y+ny*.25)],[e.x+nx*.25,y0,-(e.y+ny*.25)],[e.x-nx*dd,y1,-(e.y-ny*dd)],[a.x+nx*.25,y0,-(a.y+ny*.25)],[e.x-nx*dd,y1,-(e.y-ny*dd)],[a.x-nx*dd,y1,-(a.y-ny*dd)]])push(trim,v,0,rc)}}
          if(ins2&&Math.abs(area2(ins2))>20){const rc=new THREE.Color(kind==='slate'?'#4e565f':'#5f7f73').convertSRGBToLinear().multiplyScalar(lin),capc=new THREE.Color('#8e9094').convertSRGBToLinear().multiplyScalar(lin),y0=yt+0.05,y1=yt+rh;
            const o2=insetRing(ring0,-0.25)||ring0;
            for(let i=0;i<ring0.length;i++){const k=(i+1)%ring0.length,a=o2[i],e=o2[k],A=ins2[i],E=ins2[k];for(const v of [[a.x,y0,-a.y],[e.x,y0,-e.y],[E.x,y1,-E.y],[a.x,y0,-a.y],[E.x,y1,-E.y],[A.x,y1,-A.y]])push(trim,v,0,rc)}
            const tp=[];triPoly(ins2,[],y1,tp);for(let i=0;i<tp.length;i+=3)push(trim,[tp[i],tp[i+1],tp[i+2]],0,capc);
            // small dormers in the slope on longer sides
            if(!big)for(let i=0;i<ring0.length;i++){const a=ring0[i],e=ring0[(i+1)%ring0.length],dx=e.x-a.x,dy=e.y-a.y,len=Math.hypot(dx,dy);if(len<10)continue;const tx=dx/len,ty=dy/len,nx=ty,ny=-tx,cnt=Math.floor(len/6.5);
              for(let q=0;q<cnt;q++){const u=(len-(cnt-1)*6.5)/2+q*6.5;const P=(s,h,o)=>[a.x+tx*(u+s)-nx*o,y0+h,-(a.y+ty*(u+s)-ny*o)],wcl=new THREE.Color('#ece7dc').convertSRGBToLinear().multiplyScalar(lin),gl=new THREE.Color('#33404c').convertSRGBToLinear().multiplyScalar(lin);
                const f=d*0.35;for(const v of [P(-.7,0,f),P(.7,0,f),P(.7,1.4,f),P(-.7,0,f),P(.7,1.4,f),P(-.7,1.4,f)])push(trim,v,0,wcl);for(const v of [P(-.45,.2,f-.02),P(.45,.2,f-.02),P(.45,1.15,f-.02),P(-.45,.2,f-.02),P(.45,1.15,f-.02),P(-.45,1.15,f-.02)])push(trim,v,0,gl);
                for(const v of [P(-.85,1.4,f-.1),P(.85,1.4,f-.1),P(.85,1.4,f+1.3),P(-.85,1.4,f-.1),P(.85,1.4,f+1.3),P(-.85,1.4,f+1.3)])push(trim,v,0,rc)}}}}}};
    let yb=b.zb||(b.zbr?gmax+b.zbr:gmin),top=gmax+b.h,HULL=null;const lin=LIN(j);
    if(LID){const L=b.lr,n=b.ln,cc2=new THREE.Color(),rc=roofKind==='red'?'#a1452c':roofKind==='slate'?'#565b62':((b.tier||/Library/.test(b.n||''))?ROOFL:ROOFC)[bi%4];cc2.set(rc).convertSRGBToLinear().multiplyScalar(lin);
      let ccw=0;for(let i=0;i<n;i++){const k=(i+1)%n;ccw+=(L[3*k]-L[3*i])*(L[3*k+1]+L[3*i+1])}const flip=ccw>0;let acc=0;
      for(let i=0;i<n;i++){const k=(i+1)%n;const a=flip?k:i,c=flip?i:k;const ax=L[3*a],ay=L[3*a+1],ah=Math.max(L[3*a+2],gmax+2),cx2=L[3*c],cy2=L[3*c+1],ch=Math.max(L[3*c+2],gmax+2);
        const dx=cx2-ax,dy=cy2-ay,len=Math.hypot(dx,dy);if(len<.01)continue;const nx=dy/len,nz=dx/len;const u0=acc/16.8,u1=(acc+len)/16.8;acc+=len;
        for(const v of [[ax,yb,-ay,u0,0],[cx2,yb,-cy2,u1,0],[cx2,ch,-cy2,u1,(ch-gmin)/14.8],[ax,yb,-ay,u0,0],[cx2,ch,-cy2,u1,(ch-gmin)/14.8],[ax,ah,-ay,u0,(ah-gmin)/14.8]]){G.P.push(v[0],v[1],v[2]);G.N.push(nx,0,nz);G.C.push(lin,lin,lin);G.U.push(v[3],v[4])}}
      const T3=b.lt;let mh=0;for(let i=0;i<T3.length;i++){const q=T3[i];const v=[L[3*q],Math.max(L[3*q+2],gmax+2),-L[3*q+1]];mh=Math.max(mh,v[1]);pushP(v,lin*0.62);push(roofAlt,v,0,cc2)}
      if(roofKind!=='red'&&b.h>9){const rr=rand(bi*7+3);tmp.set('#c4c6c8').convertSRGBToLinear();let put=0;const hv=q=>Math.max(L[3*q+2],gmax+2);
        for(let i=0;i<T3.length&&put<6;i+=3){const a1=T3[i],a2=T3[i+1],a3=T3[i+2];const lo=Math.min(hv(a1),hv(a2),hv(a3)),hi=Math.max(hv(a1),hv(a2),hv(a3));if(hi-lo>0.6)continue;
          const ar=Math.abs((L[3*a2]-L[3*a1])*(L[3*a3+1]-L[3*a1+1])-(L[3*a3]-L[3*a1])*(L[3*a2+1]-L[3*a1+1]))/2;if(ar<40||rr()>0.5)continue;put++;
          const ux=(L[3*a1]+L[3*a2]+L[3*a3])/3,uy=(L[3*a1+1]+L[3*a2+1]+L[3*a3+1])/3;const w2=.8+rr()*1.4,d2=.8+rr()*1.2,h2=.9+rr()*1.2;
          const X0=ux-w2,X1=ux+w2,Y0=uy-d2,Y1=uy+d2,Z0=hi,Z1=hi+h2;const q=(a,b2,c,d)=>{for(const v of [a,b2,c,a,c,d])push(roof,v,0,tmp)};
          q([X0,Z1,-Y0],[X1,Z1,-Y0],[X1,Z1,-Y1],[X0,Z1,-Y1]);q([X0,Z0,-Y0],[X1,Z0,-Y0],[X1,Z1,-Y0],[X0,Z1,-Y0]);q([X1,Z0,-Y1],[X0,Z0,-Y1],[X0,Z1,-Y1],[X1,Z1,-Y1]);q([X1,Z0,-Y0],[X1,Z0,-Y1],[X1,Z1,-Y1],[X1,Z1,-Y0]);q([X0,Z0,-Y1],[X0,Z0,-Y0],[X0,Z1,-Y0],[X0,Z1,-Y1])}}
      {const hv=[];for(let i=0;i<T3.length;i++){const q=T3[i];hv.push(Math.max(L[3*q+2],gmax+2))}hv.sort((x,y)=>x-y);const md=hv[hv.length>>1]||mh;if(mh-md<3){let rg=outer.slice();if(area2(rg)<0)rg.reverse();mansard(rg,md,holes,mh)}}
      top=mh+0.5}
    else tiers.forEach(([sc,fr,lvp],ti)=>{
      let ring0,yt;if(lvp){if(ti===0){ring0=outer;yt=gmax+b.h}else{ring0=v2(lvp[1]);if(area2(ring0)<0)ring0.reverse();yt=Math.max(lvp[0],gmax+2.5);yb=Math.max(gmin,Math.min(yt-1,ti===0?gmin:Math.max(lvp[2],gmax+b.h)))}}
      else{const base0=(b.tier&&ti>0)?(HULL=HULL||hull(outer)):outer;ring0=base0.map(p=>new THREE.Vector2(ctr.x+(p.x-ctr.x)*sc,ctr.y+(p.y-ctr.y)*sc));yt=gmax+b.h*fr}const hs=ti?[]:holes;
      for(const ring of [ring0,...hs]){let acc=0;
        for(let i=0;i<ring.length;i++){const a=ring[i],c=ring[(i+1)%ring.length];const dx=c.x-a.x,dy=c.y-a.y,len=Math.hypot(dx,dy);if(len<.01)continue;const nx=dy/len,nz=dx/len;
          const u0=acc/16.8,u1=(acc+len)/16.8,v0=(yb-gmin)/14.8,v1=(yt-gmin)/14.8;acc+=len;
          for(const v of [[a.x,yb,-a.y,u0,v0],[c.x,yb,-c.y,u1,v0],[c.x,yt,-c.y,u1,v1],[a.x,yb,-a.y,u0,v0],[c.x,yt,-c.y,u1,v1],[a.x,yt,-a.y,u0,v1]]){G.P.push(v[0],v[1],v[2]);G.N.push(nx,0,nz);G.C.push(lin,lin,lin);G.U.push(v[3],v[4])}
          if(!b.roof&&!roofKind&&b.h>6&&st!=='house'){ // parapet / cornice band
            cc.set(st==='brick'?'#e9e2d2':st==='glass'?'#8d969e':wall).convertSRGBToLinear().multiplyScalar(lin);const pt=yt+0.9;
            for(const v of [[a.x,yt,-a.y],[c.x,yt,-c.y],[c.x,pt,-c.y],[a.x,yt,-a.y],[c.x,pt,-c.y],[a.x,pt,-a.y]])push(trim,v,0,cc)}
        }}
      if((st==='brick'||st==='stucco')&&b.h>3.5&&ring0.length>=3&&ring0.length<400){ // architectural relief: plinth, belt course, cornice, piers, gables
        const stone=tmp.set(st==='stucco'?'#f1ece2':'#ddd3c1').convertSRGBToLinear().multiplyScalar(lin).clone(),brk=new THREE.Color(wall).convertSRGBToLinear().multiplyScalar(lin*0.86);
        const band=(off,Y0,Y1,c)=>{const o=insetRing(ring0,-off);const n=ring0.length;for(let i=0;i<n;i++){const k=(i+1)%n,a=ring0[i],e=ring0[k];const y0=typeof Y0==='function'?Y0(a,e):Y0,y1=typeof Y1==='function'?Y1(a,e):Y1;if(y1<=y0+.01)continue;let A,E;if(o){A=o[i];E=o[k]}else{const dx=e.x-a.x,dy=e.y-a.y,l=Math.hypot(dx,dy);if(l<.05)continue;const nx=dy/l*off,ny=-dx/l*off;A={x:a.x+nx-dx/l*off,y:a.y+ny-dy/l*off};E={x:e.x+nx+dx/l*off,y:e.y+ny+dy/l*off}}
          for(const v of [[A.x,y0,-A.y],[E.x,y0,-E.y],[E.x,y1,-E.y],[A.x,y0,-A.y],[E.x,y1,-E.y],[A.x,y1,-A.y], [a.x,y1,-a.y],[e.x,y1,-e.y],[E.x,y1,-E.y],[a.x,y1,-a.y],[E.x,y1,-E.y],[A.x,y1,-A.y], [a.x,y0,-a.y],[A.x,y0,-A.y],[E.x,y0,-E.y],[a.x,y0,-a.y],[E.x,y0,-E.y],[e.x,y0,-e.y]])push(trim,v,0,c)}};
        const box=(px,py,tx,ty,nx,ny,hw,dp,y0,y1,c)=>{const L=[px-tx*hw,py-ty*hw],R=[px+tx*hw,py+ty*hw],LO=[L[0]+nx*dp,L[1]+ny*dp],RO=[R[0]+nx*dp,R[1]+ny*dp];
          const q=(p1,p2,p3,p4)=>{for(const v of [p1,p2,p3,p1,p3,p4])push(trim,v,0,c)};
          q([LO[0],y0,-LO[1]],[RO[0],y0,-RO[1]],[RO[0],y1,-RO[1]],[LO[0],y1,-LO[1]]);q([L[0],y0,-L[1]],[LO[0],y0,-LO[1]],[LO[0],y1,-LO[1]],[L[0],y1,-L[1]]);q([RO[0],y0,-RO[1]],[R[0],y0,-R[1]],[R[0],y1,-R[1]],[RO[0],y1,-RO[1]]);q([LO[0],y1,-LO[1]],[RO[0],y1,-RO[1]],[R[0],y1,-R[1]],[L[0],y1,-L[1]])};
        const flat=!b.roof&&!roofKind,tall=yt-yb;
        if(ti===0&&!b.zb&&!b.zbr&&!b.base){const lg=(a,e)=>Math.min(H(a.x,a.y),H(e.x,e.y),H((a.x+e.x)/2,(a.y+e.y)/2));band(0.12,yb,(a,e)=>gmin+3.7*Math.floor((lg(a,e)+1.0-gmin)/3.7)+0.42,stone);const bl=(a,e)=>gmin+3.7*Math.ceil((lg(a,e)+2.6-gmin)/3.7);band(0.14,(a,e)=>{const v=bl(a,e);return yt-v>3?v-.15:0},(a,e)=>{const v=bl(a,e);return yt-v>3?v+.15:0},stone)}
        if(flat){band(0.32,yt-0.5,yt-0.12,stone);band(0.1,yt+0.86,yt+1.02,stone)}
        const n=ring0.length;let acc=0;const gab=false&&st==='brick'&&!b.base&&flat&&ti===tiers.length-1&&b.h>=8&&!hs.length&&Math.abs(area2(ring0))<9000;
        for(let i=0;i<n;i++){const a=ring0[i],e=ring0[(i+1)%n],dx=e.x-a.x,dy=e.y-a.y,len=Math.hypot(dx,dy);if(len<.01)continue;const tx=dx/len,ty=dy/len,nx=ty,ny=-tx;
          if(len>=6){box(a.x+tx*.4,a.y+ty*.4,tx,ty,nx,ny,.4,.22,yb,yt-(flat?.5:0),brk)}
          if(len>=12){let u=Math.ceil((acc+0.01)/8.4)*8.4-acc;for(;u<len-3;u+=8.4)if(u>3)box(a.x+tx*u,a.y+ty*u,tx,ty,nx,ny,.28,.16,yb,yt-(flat?.5:0),brk)}
          if(gab&&len>=13&&len<=90){const cnt=len<34?1:len<60?2:3,gw=Math.min(9.5,len/(cnt+1.3)),gh=gw*0.55,y0=yt+0.95;
            for(let k=0;k<cnt;k++){const u=len*(k+1)/(cnt+1);const cx=a.x+tx*u,cy=a.y+ty*u;const P=(s,h,inn)=>[cx+tx*s-nx*inn,y0+h,-(cy+ty*s-ny*inn)];
              for(const v of [P(-gw/2,0,0),P(gw/2,0,0),P(0,gh,0), P(gw/2,0,.5),P(-gw/2,0,.5),P(0,gh,.5)])push(trim,v,0,brk);
              const cp=(s0,h0,s1,h1)=>{for(const v of [P(s0,h0,-.08),P(s1,h1,-.08),P(s1,h1+.28,-.08),P(s0,h0,-.08),P(s1,h1+.28,-.08),P(s0,h0+.28,-.08), P(s0,h0+.28,-.08),P(s1,h1+.28,-.08),P(s1,h1+.28,.55),P(s0,h0+.28,-.08),P(s1,h1+.28,.55),P(s0,h0+.28,.55)])push(trim,v,0,stone)};
              cp(-gw/2-.15,0,0,gh);cp(0,gh,gw/2+.15,0);
              const wr=Math.min(.9,gw*.09);for(const v of [P(-wr,gh*.38,-.03),P(wr,gh*.38,-.03),P(wr,gh*.38+wr*2.2,-.03),P(-wr,gh*.38,-.03),P(wr,gh*.38+wr*2.2,-.03),P(-wr,gh*.38+wr*2.2,-.03)])push(trim,v,0,tmp.set('#2e3a46').convertSRGBToLinear().multiplyScalar(lin))}}
          if(b.gb&&len>=(b.sutower?8:22)){const gc=new THREE.Color('#6a8aa3').convertSRGBToLinear().multiplyScalar(lin),fc=new THREE.Color('#e4dfd4').convertSRGBToLinear().multiplyScalar(lin);
            const cnt=b.sutower?1:Math.max(1,Math.floor(len/30)),bw=b.sutower?4.2:Math.min(9,len/(cnt*2.2));const g0=Math.min(H(a.x,a.y),H(e.x,e.y)),y0=Math.max(yb,g0+0.6),y1=yt-(b.sutower?3:1.6);
            for(let k=0;k<cnt;k++){const u=len*(k+0.5)/cnt;const Q=(u0,u1,z0,z1,o,c)=>{const A=[a.x+tx*u0+nx*o,a.y+ty*u0+ny*o],Bq=[a.x+tx*u1+nx*o,a.y+ty*u1+ny*o];for(const v of [[A[0],z0,-A[1]],[Bq[0],z0,-Bq[1]],[Bq[0],z1,-Bq[1]],[A[0],z0,-A[1]],[Bq[0],z1,-Bq[1]],[A[0],z1,-A[1]]])push(trim,v,0,c)};
              Q(u-bw/2-0.5,u+bw/2+0.5,y0-0.3,y1+0.5,0.28,fc);Q(u-bw/2,u+bw/2,y0,y1,0.34,gc);
              const nm=Math.max(2,Math.round(bw/1.6));for(let m=1;m<nm;m++){const uu=u-bw/2+bw*m/nm;Q(uu-0.05,uu+0.05,y0,y1,0.37,fc)}
              for(let z=y0+3.7;z<y1-0.5;z+=3.7)Q(u-bw/2,u+bw/2,z-0.12,z+0.12,0.37,fc)}}
          acc+=len}}
      if(st==='shop'&&ti===0&&((b.aw&&b.aw.length)||b.chain)){const raw=b.p,ms=[];const nn=raw.length/2;const AWL=(b.aw&&b.aw.length)?b.aw:[...Array(nn).keys()];const CC=b.chain&&CHAIN[b.chain];for(const k of AWL){const k2=(k+1)%nn;ms.push([(raw[2*k]+raw[2*k2])/2,(raw[2*k+1]+raw[2*k2+1])/2])}
        const glass=new THREE.Color('#25313c').convertSRGBToLinear().multiplyScalar(lin),frame=new THREE.Color('#2b2b2b').convertSRGBToLinear().multiplyScalar(lin),awc=new THREE.Color(CC?CC[0]:(b.awc||'#b8302a')).convertSRGBToLinear().multiplyScalar(lin),kick=new THREE.Color('#8a8580').convertSRGBToLinear().multiplyScalar(lin);
        const n4=ring0.length;
        for(let i=0;i<n4;i++){const a=ring0[i],e=ring0[(i+1)%n4],dx=e.x-a.x,dy=e.y-a.y,len=Math.hypot(dx,dy);if(len<4)continue;const mx=(a.x+e.x)/2,my=(a.y+e.y)/2;if(!ms.some(m=>Math.hypot(m[0]-mx,m[1]-my)<1.5))continue;
          const tx=dx/len,ty=dy/len,nx=ty,ny=-tx,g0=Math.min(H(a.x,a.y),H(e.x,e.y),H(mx,my));const s0=0.6,s1=len-0.6;
          const Q=(u0,u1,y0,y1,o,c)=>{const A=[a.x+tx*u0+nx*o,a.y+ty*u0+ny*o],B=[a.x+tx*u1+nx*o,a.y+ty*u1+ny*o];for(const v of [[A[0],y0,-A[1]],[B[0],y0,-B[1]],[B[0],y1,-B[1]],[A[0],y0,-A[1]],[B[0],y1,-B[1]],[A[0],y1,-A[1]]])push(trim,v,0,c)};
          if(CC){const bc=new THREE.Color(CC[0]).convertSRGBToLinear().multiplyScalar(lin),ac=new THREE.Color(CC[1]).convertSRGBToLinear().multiplyScalar(lin);Q(-0.2,len+0.2,yt-1.3,yt+0.9,0.12,bc);Q(-0.2,len+0.2,yt-1.45,yt-1.3,0.13,ac)}
          Q(s0,s1,g0-0.3,g0+0.45,0.06,kick);Q(s0,s1,g0+0.45,g0+2.75,0.06,glass);Q(s0,s1,g0+2.75,g0+2.95,0.07,frame);
          const nm=Math.max(1,Math.round((s1-s0)/2.4));for(let k=0;k<=nm;k++){const u=s0+(s1-s0)*k/nm;Q(u-0.07,u+0.07,g0+0.45,g0+2.75,0.09,frame)}
          // door
          const du=s0+(s1-s0)*(0.3+0.4*((i*7)%5)/5);Q(du-0.55,du+0.55,g0,g0+2.4,0.1,frame);
          // fabric awning sloping out over the sidewalk
          const aw0=s0+0.2,aw1=s1-0.2,hi=g0+3.05,lo=g0+2.55,dep=1.5;const P=(u,o,y)=>[a.x+tx*u+nx*o,y,-(a.y+ty*u+ny*o)];
          for(const v of [P(aw0,0.08,hi),P(aw1,0.08,hi),P(aw1,dep,lo),P(aw0,0.08,hi),P(aw1,dep,lo),P(aw0,dep,lo), P(aw0,dep,lo),P(aw1,dep,lo),P(aw1,dep,lo-0.35),P(aw0,dep,lo),P(aw1,dep,lo-0.35),P(aw0,dep,lo-0.35)])push(trim,v,0,awc);
          for(const u of [aw0,aw1])for(const v of [P(u,0.08,hi),P(u,dep,lo),P(u,dep,lo-0.35)])push(trim,v,0,awc)}}
      if(ti===tiers.length-1||LV)mansard(ring0,yt,hs);
      if(b.porch!=null&&ti===0){const raw=b.p,nn=raw.length/2,k=b.porch,k2=(k+1)%nn;const ax=raw[2*k],ay=raw[2*k+1],ex=raw[2*k2],ey=raw[2*k2+1];let mx=0,my=0;for(let i=0;i<nn;i++){mx+=raw[2*i]/nn;my+=raw[2*i+1]/nn}
        const dx=ex-ax,dy=ey-ay,len=Math.hypot(dx,dy),tx=dx/len,ty=dy/len;let nx=ty,ny=-tx;if(((ax+ex)/2-mx)*nx+((ay+ey)/2-my)*ny<0){nx=-nx;ny=-ny}
        const g0=Math.min(H(ax,ay),H(ex,ey)),pw=Math.min(len-1,Math.max(3,len*0.75)),u0=(len-pw)/2,u1=u0+pw,dep=2.4,fl=g0+0.6,rf=g0+3.1;
        const wh=new THREE.Color('#f2efe8').convertSRGBToLinear().multiplyScalar(lin),fc=new THREE.Color('#8a7f72').convertSRGBToLinear().multiplyScalar(lin),rc2=new THREE.Color('#5b5f63').convertSRGBToLinear().multiplyScalar(lin);
        const P=(u,o,y)=>[ax+tx*u+nx*o,y,-(ay+ty*u+ny*o)];const q=(a,b2,c,d,col2)=>{for(const v of [a,b2,c,a,c,d])push(trim,v,0,col2)};
        q(P(u0,0,fl),P(u1,0,fl),P(u1,dep,fl),P(u0,dep,fl),fc);q(P(u0,dep,g0-0.2),P(u1,dep,g0-0.2),P(u1,dep,fl),P(u0,dep,fl),wh);
        q(P(u0-0.2,0.05,rf),P(u1+0.2,0.05,rf),P(u1+0.2,dep+0.3,rf-0.5),P(u0-0.2,dep+0.3,rf-0.5),rc2);q(P(u0-0.2,dep+0.3,rf-0.5),P(u1+0.2,dep+0.3,rf-0.5),P(u1+0.2,dep+0.3,rf-0.8),P(u0-0.2,dep+0.3,rf-0.8),wh);
        const nc=Math.max(2,Math.round(pw/2.2));for(let i=0;i<=nc;i++){const u=u0+0.15+(pw-0.3)*i/nc;for(const [o1,o2] of [[dep-0.25,dep-0.05]]){q(P(u-0.1,o1,fl),P(u+0.1,o1,fl),P(u+0.1,o1,rf-0.8),P(u-0.1,o1,rf-0.8),wh);q(P(u-0.1,o2,fl),P(u+0.1,o2,fl),P(u+0.1,o2,rf-0.8),P(u-0.1,o2,rf-0.8),wh)}}
        q(P(u0,dep-0.1,fl+0.85),P(u1,dep-0.1,fl+0.85),P(u1,dep-0.1,fl+0.95),P(u0,dep-0.1,fl+0.95),wh);
        const sm=(u0+u1)/2;for(let s=0;s<3;s++)q(P(sm-0.7,dep+0.3*s,fl-0.2*s),P(sm+0.7,dep+0.3*s,fl-0.2*s),P(sm+0.7,dep+0.3*(s+1),fl-0.2*s),P(sm-0.7,dep+0.3*(s+1),fl-0.2*s),wh)}
      let ins=null,rise=0;if((roofKind==='red'||roofKind==='slate')&&!b.roof&&!hs.length){const A=Math.abs(area2(ring0));for(const dd of [Math.min(4.5,0.11*Math.sqrt(A)),2.5,1.5]){ins=insetRing(ring0,dd);if(ins){rise=dd*0.95*(b.rs||1);break}}}
      if(ins){cc.set(b.rc||(roofKind==='red'?'#a1452c':'#565b62')).convertSRGBToLinear().multiplyScalar(lin);const n2=ring0.length;
        for(let i=0;i<n2;i++){const k2=(i+1)%n2,a=ring0[i],c2=ring0[k2],ia=ins[i],ic=ins[k2];const A_=[a.x,yt,-a.y],C2=[c2.x,yt,-c2.y],IC=[ic.x,yt+rise,-ic.y],IA=[ia.x,yt+rise,-ia.y];for(const v of [A_,C2,IC,A_,IC,IA])push(roof,v,0,cc)}
        const rp=[];triPoly(ins,[],yt+rise,rp);for(let i=0;i<rp.length;i+=3)push(roof,[rp[i],rp[i+1],rp[i+2]],0,cc);
        tmp.set('#e9e2d2').convertSRGBToLinear().multiplyScalar(lin);for(let i=0;i<n2;i++){const a=ring0[i],c2=ring0[(i+1)%n2];for(const v of [[a.x,yt-0.6,-a.y],[c2.x,yt-0.6,-c2.y],[c2.x,yt,-c2.y],[a.x,yt-0.6,-a.y],[c2.x,yt,-c2.y],[a.x,yt,-a.y]])push(trim,v,0,tmp)}
        if(b.dm){const wc=new THREE.Color('#eeeae2').convertSRGBToLinear().multiplyScalar(lin),gc=new THREE.Color('#2e3a46').convertSRGBToLinear().multiplyScalar(lin);const n3=ring0.length;
          for(let i=0;i<n3;i++){const a=ring0[i],e=ring0[(i+1)%n3],dx=e.x-a.x,dy=e.y-a.y,len=Math.hypot(dx,dy);if(len<9)continue;const tx=dx/len,ty=dy/len,nx=ty,ny=-tx;const cnt=Math.floor((len-4)/7.5);
            for(let k=0;k<cnt;k++){const u=(len-(cnt-1)*7.5)/2+k*7.5,dw=1.4,fh=2.3,gh=1.2,inn=0.7,dep=3.2;const P=(s,h,d)=>[a.x+tx*(u+s)-nx*(inn+d),yt+h,-(a.y+ty*(u+s)-ny*(inn+d))];
              const q=(p1,p2,p3,p4,c)=>{for(const v of [p1,p2,p3,p1,p3,p4])push(trim,v,0,c)};
              q(P(-dw,0,0),P(dw,0,0),P(dw,fh,0),P(-dw,fh,0),wc);for(const v of [P(-dw,fh,0),P(dw,fh,0),P(0,fh+gh,0)])push(trim,v,0,wc);
              q(P(-dw,0,0),P(-dw,0,dep),P(-dw,fh,dep),P(-dw,fh,0),wc);q(P(dw,0,dep),P(dw,0,0),P(dw,fh,0),P(dw,fh,dep),wc);
              q(P(-.75,.45,-.02),P(.75,.45,-.02),P(.75,1.85,-.02),P(-.75,1.85,-.02),gc);
              q(P(-dw-.15,fh-.05,-.15),P(0,fh+gh+.05,-.15),P(0,fh+gh+.05,dep),P(-dw-.15,fh-.05,dep),cc);q(P(0,fh+gh+.05,-.15),P(dw+.15,fh-.05,-.15),P(dw+.15,fh-.05,dep),P(0,fh+gh+.05,dep),cc)}}}
      }
      else if(roofKind==='pyr'&&ti===0){cc.set('#7d8288').convertSRGBToLinear().multiplyScalar(lin);const n2=ring0.length,ap=[ctr.x,yt+10,-ctr.y];for(let i=0;i<n2;i++){const a=ring0[i],c2=ring0[(i+1)%n2];for(const v of [[a.x,yt,-a.y],[c2.x,yt,-c2.y],ap])push(roof,v,0,cc)}rise=10;
        tmp.set('#d8cdb8').convertSRGBToLinear().multiplyScalar(lin);for(let i=0;i<n2;i++){const a=ring0[i],c2=ring0[(i+1)%n2];for(const v of [[a.x,yt-1.2,-a.y],[c2.x,yt-1.2,-c2.y],[c2.x,yt+.3,-c2.y],[a.x,yt-1.2,-a.y],[c2.x,yt+.3,-c2.y],[a.x,yt+.3,-a.y]])push(trim,v,0,tmp)}}
      else if(b.roof){const [cx,cy,ang,L,W]=b.roof;const a2=L/2+(b.gr?0:.45),c2=W/2+.45,rh=b.rh||Math.min(W*.42,6)*(b.t===6?1.6:1),ri=b.gr?a2:Math.max(0,a2-c2);const ca=Math.cos(ang),sa=Math.sin(ang);
        const P2=(u,v,y)=>[cx+u*ca-v*sa,yt+y,-(cy+u*sa+v*ca)];cc.set(b.rc||(roofKind==='red'?'#a1452c':roofKind==='slate'?'#565b62':SHINGLE[bi%4])).convertSRGBToLinear().multiplyScalar(lin);
        const A=P2(-a2,-c2,0),Bq=P2(a2,-c2,0),Cq=P2(a2,c2,0),Dq=P2(-a2,c2,0),R1=P2(-ri,0,rh),R2=P2(ri,0,rh);
        if(b.gr){const wc2=new THREE.Color(wall).convertSRGBToLinear().multiplyScalar(lin),stn=new THREE.Color(b.st==='house'?'#f2efe8':'#e3dbcb').convertSRGBToLinear().multiplyScalar(lin);for(const sg of [1,-1]){const u=sg*L/2;for(const v of [P2(u,-W/2,0),P2(u,W/2,0),P2(u,0,rh)])push(trim,v,0,wc2);
          const cp=(v0,y0,v1,y1)=>{for(const v of [P2(u+sg*.12,v0,y0),P2(u+sg*.12,v1,y1),P2(u+sg*.12,v1,y1+.45),P2(u+sg*.12,v0,y0),P2(u+sg*.12,v1,y1+.45),P2(u+sg*.12,v0,y0+.45)])push(trim,v,0,stn)};cp(-W/2-.2,-.1,0,rh);cp(0,rh,W/2+.2,-.1);
          for(const v of [P2(u+sg*.14,-.55,rh*.45),P2(u+sg*.14,.55,rh*.45),P2(u+sg*.14,.55,rh*.45+2.6),P2(u+sg*.14,-.55,rh*.45),P2(u+sg*.14,.55,rh*.45+2.6),P2(u+sg*.14,-.55,rh*.45+2.6)])push(trim,v,0,stn)}}
        for(const t of (b.gr?[[A,Bq,R2],[A,R2,R1],[Cq,Dq,R1],[Cq,R1,R2]]:[[A,Bq,R2],[A,R2,R1],[Cq,Dq,R1],[Cq,R1,R2],[Bq,Cq,R2],[Dq,A,R1]]))for(const v of t){if(photoRoof)pushP(v,lin*0.62);push(photoRoof?roofAlt:roof,v,0,cc)}
        tmp.set(wall).convertSRGBToLinear().multiplyScalar(lin*.8);for(const t of [[A,Bq,Cq],[A,Cq,Dq]])for(const v of t)push(roof,v,0,tmp)}
      else{const rp=[];triPoly(ring0,hs,yt,rp);cc.set(((b.tier||/Library/.test(b.n||''))?ROOFL:ROOFC)[bi%4]).convertSRGBToLinear().multiplyScalar(lin);for(let i=0;i<rp.length;i+=3){if(photoRoof)pushP([rp[i],rp[i+1],rp[i+2]],lin*0.62);push(photoRoof?roofAlt:roof,[rp[i],rp[i+1],rp[i+2]],0,cc)}
        if(ti===tiers.length-1&&b.h>9&&b.t!==5){const area=Math.abs(area2(ring0));const n=area>400?Math.min(6,1+(area/700|0)):0;const rr=rand(bi*7+1);tmp.set('#c4c6c8').convertSRGBToLinear();const ctr={x:0,y:0};ring0.forEach(p=>{ctr.x+=p.x/ring0.length;ctr.y+=p.y/ring0.length});
          for(let k=0;k<n;k++){const p=ring0[(rr()*ring0.length)|0];const ux=ctr.x+(p.x-ctr.x)*(0.25+rr()*0.4),uy=ctr.y+(p.y-ctr.y)*(0.25+rr()*0.4);const w2=1+rr()*1.6,d2=1+rr()*1.4,h2=1+rr()*1.3;
            const X0=ux-w2,X1=ux+w2,Y0=uy-d2,Y1=uy+d2,Z0=yt,Z1=yt+h2;const q=(a,b2,c,d)=>{for(const v of [a,b2,c,a,c,d])push(roof,v,0,tmp)};
            q([X0,Z1,-Y0],[X1,Z1,-Y0],[X1,Z1,-Y1],[X0,Z1,-Y1]);q([X0,Z0,-Y0],[X1,Z0,-Y0],[X1,Z1,-Y0],[X0,Z1,-Y0]);q([X1,Z0,-Y1],[X0,Z0,-Y1],[X0,Z1,-Y1],[X1,Z1,-Y1]);q([X1,Z0,-Y0],[X1,Z0,-Y1],[X1,Z1,-Y1],[X1,Z1,-Y0]);q([X0,Z0,-Y1],[X0,Z0,-Y0],[X0,Z1,-Y0],[X0,Z1,-Y1])}}}
      if(!lvp)yb=yt;top=Math.max(top,yt+(b.roof?Math.min(b.roof[4]*.42,6):Math.max(rise,0.9)));
    });
    gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top});
  });
  for(const k in groups){const G=groups[k];const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(G.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(G.N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(G.C,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(G.U,2));
    const mat=new THREE.MeshLambertMaterial({vertexColors:true,map:facadeTex(G.st,G.wall,false,G.fv),emissiveMap:facadeTex(G.st,G.wall,true,G.fv),emissive:0x000000,side:THREE.DoubleSide});NIGHTMATS.push([mat,col('#ffc27a'),1.15]);
    const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m)}
  {const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(roofP.P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(roofP.C,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(roofP.U,2));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,map:roofTex,side:THREE.DoubleSide}));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m);GROUND.roofP=m}
  {const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(roofAlt.P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(roofAlt.C,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m);GROUND.roofA=m}
  applyGround();
  for(const G of [roof,trim]){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(G.P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(G.C,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m)}
}
let standsMat=null,crowdTex=null,plainTex=null;
function buildNeyland(){
  const n=D.special.neyland;if(!n||!n.ro)return;const SCN=(D.scan||[]).some(g=>g.n==='Neyland Stadium');
  const ro=n.ro,ri=n.ri,Hn=n.h,K=ro.length/2,P=[],C=[],U=[],NB=NEY.base;const OR=col('#e2772c'),BR=col('#9a6a48'),GY=col('#d9d7d3'),GY2=col('#c9c7c3'),CON=col('#b8b2a6'),GR=col('#3f6e3a'),RIM=col('#53585e');const [fx0,fy0,fang]=n.field;const fux=Math.cos(fang),fuy=Math.sin(fang);
  const LV=5;const pt=(i,t)=>{i%=K;return [ri[2*i]+(ro[2*i]-ri[2*i])*t,NB+2.5+(Hn-2.5)*t,-(ri[2*i+1]+(ro[2*i+1]-ri[2*i+1])*t)]};let wb=NB;for(let i=0;i<K;i++)wb=Math.min(wb,Hraw(ro[2*i],ro[2*i+1]));wb-=1;
  const push=(a,c,u,v)=>{P.push(...a);C.push(c.r,c.g,c.b);U.push(u,v)};
  for(let i=0;i<K;i++)for(let l=0;l<LV;l++){const t0=l/LV,t1=(l+1)/LV;const dx=ri[2*i]-fx0,dy=ri[2*i+1]-fy0,dl=Math.hypot(dx,dy)||1;const endz=Math.abs((dx*fux+dy*fuy)/dl)>0.8;const c=l<2?(endz?BR:OR):(l===2?GY2:GY);const u0=i/K*30,u1=(i+1)/K*30;const a=pt(i,t0),b=pt(i+1,t0),cc=pt(i+1,t1),d=pt(i,t1);push(a,c,u0,t0*6);push(b,c,u1,t0*6);push(cc,c,u1,t1*6);push(a,c,u0,t0*6);push(cc,c,u1,t1*6);push(d,c,u0,t1*6)}
  for(let i=0;i<K;i++){const j=(i+1)%K;const a=[ro[2*i],wb,-ro[2*i+1]],b=[ro[2*j],wb,-ro[2*j+1]],c=[ro[2*j],NB+Hn,-ro[2*j+1]],d=[ro[2*i],NB+Hn,-ro[2*i+1]];[a,b,c,a,c,d].forEach(v=>push(v,CON,.01,.01));const k1=6/Math.hypot(ro[2*i]-ri[2*i],ro[2*i+1]-ri[2*i+1]),k2=6/Math.hypot(ro[2*j]-ri[2*j],ro[2*j+1]-ri[2*j+1]);const ia=[ro[2*i]+(ri[2*i]-ro[2*i])*k1,NB+Hn+2.6,-(ro[2*i+1]+(ri[2*i+1]-ro[2*i+1])*k1)],ib=[ro[2*j]+(ri[2*j]-ro[2*j])*k2,NB+Hn+2.6,-(ro[2*j+1]+(ri[2*j+1]-ro[2*j+1])*k2)],oa=[ro[2*i],NB+Hn+0.6,-ro[2*i+1]],ob=[ro[2*j],NB+Hn+0.6,-ro[2*j+1]];[oa,ob,ib,oa,ib,ia].forEach(v=>push(v,RIM,.01,.01));
    const e=[ri[2*i],NB,-ri[2*i+1]],f=[ri[2*j],NB,-ri[2*j+1]],g2=[ri[2*j],NB+2.5,-ri[2*j+1]],h=[ri[2*i],NB+2.5,-ri[2*i+1]];[e,f,g2,e,g2,h].forEach(v=>push(v,GR,.01,.01))}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.computeVertexNormals();
  plainTex=tex(32,64,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='rgba(0,0,0,.16)';for(let y=0;y<h;y+=8)c.fillRect(0,y,w,2);c.fillStyle='rgba(0,0,0,.08)';c.fillRect(0,0,2,h)});
  crowdTex=tex(128,64,(c,w,h)=>{c.fillStyle='#d9d4cc';c.fillRect(0,0,w,h);const r=rand(99);for(let i=0;i<2600;i++){const t=r();c.fillStyle=t<.62?'#ffffff':t<.8?'#f6c896':t<.92?'#5a4636':'#2b2b2b';c.fillRect(r()*w|0,r()*h|0,2,2)}});
  standsMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:plainTex});if(!SCN){const m=new THREE.Mesh(g,standsMat);m.castShadow=m.receiveShadow=true;scene.add(m)}
  const [fx,fy,ang,L,W]=n.field;
  const ft=tex(1024,480,(x)=>{for(let i=0;i<20;i++){x.fillStyle=i%2?'#4e9a3d':'#57a645';x.fillRect(i*1024/20,0,1024/20+1,480)}
    const ez=1024/12;for(let s=0;s<2;s++){const x0=s?1024-ez:0;for(let r2=0;r2<8;r2++)for(let q=0;q<3;q++){x.fillStyle=(r2+q)%2?'#ff8200':'#ffffff';x.fillRect(x0+q*ez/3,r2*60,ez/3+1,61)}}
    x.strokeStyle='#fff';x.lineWidth=4;for(let k=0;k<=10;k++){const xx=ez+k*(1024-2*ez)/10;x.beginPath();x.moveTo(xx,0);x.lineTo(xx,480);x.stroke()}x.strokeRect(2,2,1020,476);
    x.save();x.translate(512,240);x.fillStyle='#ff8200';x.beginPath();x.arc(0,0,46,0,7);x.fill();x.fillStyle='#fff';x.font='800 40px "Barlow Condensed",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText('UT',0,2);x.restore()},false);
  const fm=new THREE.Mesh(new THREE.PlaneGeometry(L,W),new THREE.MeshLambertMaterial({map:ft,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-30}));fm.rotation.x=-Math.PI/2;fm.rotation.z=ang;fm.position.set(fx,NB+(SCN?0.25:0.2),-fy);fm.renderOrder=40;fm.receiveShadow=true;scene.add(fm);
  // press box on the west sideline, light towers on the rim
  const ux=Math.cos(ang),uy=Math.sin(ang);let nx=-uy,ny=ux;if(nx>0){nx=-nx;ny=-ny}let dmax=0;for(let i=0;i<K;i++)dmax=Math.max(dmax,(ro[2*i]-fx)*nx+(ro[2*i+1]-fy)*ny);
  if(!SCN)for(const side of [1,-1]){const sx2=nx*side,sy2=ny*side;let dm=0;for(let i=0;i<K;i++)dm=Math.max(dm,(ro[2*i]-fx)*sx2+(ro[2*i+1]-fy)*sy2);const tall=side>0?16:12;
  const pb=new THREE.Group();pb.position.set(fx+sx2*(dm-7),NB+Hn,-(fy+sy2*(dm-7)));pb.rotation.y=Math.atan2(uy,ux);
  const pbm=new THREE.Mesh(new THREE.BoxGeometry(L*.75,tall,13),new THREE.MeshLambertMaterial({color:col('#d9d3c7')}));pbm.position.y=tall/2;pb.add(pbm);
  const gl=new THREE.MeshLambertMaterial({color:col('#2f3d4a'),emissive:0});NIGHTMATS.push([gl,col('#ffe0a8'),1]);
  for(const y of (tall>12?[4,10]:[4,8.5])){const w=new THREE.Mesh(new THREE.BoxGeometry(L*.76,2.6,13.2),gl);w.position.y=y;pb.add(w)}
  const band=new THREE.Mesh(new THREE.BoxGeometry(L*.76,1.4,13.3),new THREE.MeshLambertMaterial({color:col('#ff8200')}));band.position.y=tall-.6;pb.add(band);pb.traverse(o=>o.castShadow=true);scene.add(pb)}
  const lpanel=new THREE.MeshLambertMaterial({color:col('#e8e8e0'),emissive:0});NIGHTMATS.push([lpanel,col('#fff6e0'),2.5]);
  if(!SCN)for(const s of [-1,1])for(const e of [-1,1]){const px=fx+ux*s*L*.42+nx*e*(dmax+2),py=fy+uy*s*L*.42+ny*e*(dmax+2);const t=new THREE.Group();t.position.set(px,NB+Hn,-py);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.6,.8,22,8),new THREE.MeshLambertMaterial({color:col('#8a8f94')}));pole.position.y=11;t.add(pole);const pan=new THREE.Mesh(new THREE.BoxGeometry(12,5,1),lpanel);pan.position.y=23;pan.lookAt(new THREE.Vector3(fx-px,-20,-(fy-py)));t.add(pan);scene.add(t)}
  neyLight=new THREE.PointLight(0xfff4e0,0,420,1.2);neyLight.position.set(fx,NB+60,-fy);scene.add(neyLight);
  gridAdd(solids.length,n.outer);solids.push({f:n.outer,n:'Neyland Stadium',top:NB+Hn+16});
}
/* ---------- Neyland Stadium: clean seating bowl rebuilt from the LiDAR scan ---------- */
function buildNeylandBowl(g){const fd=D.special.neyland.field,cx=fd[0],cy=fd[1],ca=Math.cos(fd[2]),sa=Math.sin(fd[2]),hL=fd[3]/2,hW=fd[4]/2;
  const raw=(x,y)=>{const i=Math.round((x-g.x0)/g.res),j=Math.round((y-g.y0)/g.res);if(i<0||j<0||i>=g.w||j>=g.h)return -1;const z=g.z[j*g.w+i];return z<0?-1:g.base+z/10};
  const samp=(x,y)=>{const v=[];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const q=raw(x+a*g.res,y+b*g.res);if(q>0)v.push(q)}if(v.length<4)return -1;v.sort((p,q)=>p-q);return v[v.length>>1]};
  const NA=288,DR=1.0,NR=150,FH=g.field;
  // inner edge: rounded rectangle around the field
  const r0=a=>{const c=Math.cos(a),s=Math.sin(a),A=hL+11,B=hW+9,rc=16;let lo=0,hi=300;for(let k=0;k<30;k++){const m=(lo+hi)/2,u=Math.abs(c*m),v=Math.abs(s*m);const dx=Math.max(0,u-(A-rc)),dy=Math.max(0,v-(B-rc));const inside=u<=A&&v<=B&&Math.hypot(dx,dy)<=rc;if(inside)lo=m;else hi=m}return lo};
  const W2=(a,r)=>{const c=Math.cos(a)*r,s=Math.sin(a)*r;return [cx+c*ca-s*sa,cy+c*sa+s*ca]};
  const prof=[],ends=[],R0=[];
  for(let ai=0;ai<NA;ai++){const a=ai/NA*Math.PI*2,rs=r0(a);R0.push(rs);const hs=[];let last=-1,miss=0;
    for(let k=0;k<NR;k++){const [x,y]=W2(a,rs+k*DR);const h=samp(x,y);if(h<0){miss++;hs.push(-1);if(miss>4&&last>=0)break}else{miss=0;hs.push(h);last=k}}
    prof.push(hs);ends.push(Math.max(4,last))}
  // smooth the outer edge, then heights across angles and along each ray
  const E0=ends.map((_,i)=>{const w=[];for(let q=-8;q<=8;q++)w.push(ends[(i+q+NA)%NA]);w.sort((a,b)=>a-b);return w[8]});const E=E0.map((_,i)=>{let t=0;for(let q=-6;q<=6;q++)t+=E0[(i+q+NA)%NA];return Math.round(t/13)});
  const HT=[];for(let ai=0;ai<NA;ai++){const row=[];for(let k=0;k<=E[ai];k++){const w=[];for(let q=-2;q<=2;q++){const p=prof[(ai+q+NA)%NA];for(let d=-1;d<=1;d++){const v=p[k+d];if(v!==undefined&&v>0)w.push(v)}}w.sort((a,b)=>a-b);row.push(w.length?w[w.length>>1]:FH)}
    let m=FH;for(let k=0;k<row.length;k++){m=Math.max(m,row[k]);row[k]=m}HT.push(row)}
  const TOP0=HT.map(r=>r[r.length-1]),TOP1=TOP0.map((_,i)=>{let m=0;for(let q=-6;q<=6;q++)m=Math.max(m,TOP0[(i+q+NA)%NA]);return m}),TOP=TOP1.map((_,i)=>{let t=0;for(let q=-10;q<=10;q++)t+=TOP1[(i+q+NA)%NA];return t/21});
  
  const rowsTex=tex(64,256,(c,w,h)=>{for(let y=0;y<h;y+=8){c.fillStyle='#ffffff';c.fillRect(0,y,w,6);c.fillStyle='#9a9a9a';c.fillRect(0,y+6,w,2)}for(let x=0;x<w;x+=4){c.fillStyle='rgba(0,0,0,.06)';c.fillRect(x,0,1,h)}});
  const P=[],C=[],U=[],I=[];const K=[],base=[];const ORG=col('#e8782c'),ORG2=col('#ee9650'),FAS=col('#3d4146'),PBX=col('#cfc5b2'),ROOF=col('#c8c5bf'),CON=col('#b9b4aa'),UPO=col('#ec8f4c'),UPW=col('#efb27e');const rnd=rand(91);
  const NS=44;
  for(let ai=0;ai<=NA;ai++){const a0=ai%NA,a=ai/NA*Math.PI*2,row=HT[a0],e=E[a0];base.push(P.length/3);const sec=Math.floor(ai/NA*NS)%2;
    for(let k=0;k<=NR;k++){const kk=Math.min(k,e);const [x,y]=W2(a,R0[a0]+kk*DR);const h=row[Math.min(kk,row.length-1)];P.push(x,h,-y);U.push(ai/NA*80,kk*DR/2.4);
      const s=(row[Math.min(kk+1,row.length-1)]-row[Math.max(kk-1,0)])/(2*DR);let c;
      if(s>1.4)c=h>FH+28?PBX:FAS;else if(s<0.12&&kk>e-14&&h>FH+8)c=ROOF;else if(s<0.12)c=CON;else if(h<FH+13)c=sec?ORG:ORG2;else c=sec?UPO:UPW;const n=0.93+0.14*rnd();C.push(c.r*n,c.g*n,c.b*n)}}
  for(let ai=0;ai<NA;ai++)for(let k=0;k<NR;k++){const a=base[ai]+k,b=base[ai+1]+k;I.push(a,b,a+1,b,b+1,a+1)}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));geo.setIndex(I);geo.computeVertexNormals();
  standsMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:rowsTex});plainTex=rowsTex;const m=new THREE.Mesh(geo,standsMat);m.castShadow=m.receiveShadow=true;scene.add(m);
  // outer shell like the real stadium: brick arcade at the bottom, open white steel frame above, grey fascia ring on top
  const brickT=tex(256,256,(c,w,h)=>{c.fillStyle='#9b5038';c.fillRect(0,0,w,h);c.fillStyle='rgba(0,0,0,.10)';for(let y=0;y<h;y+=6)c.fillRect(0,y,w,1);
      for(let x=0;x<w;x+=128){c.fillStyle='#8a4632';for(let dy=40;dy<150;dy+=14)for(let dx=0;dx<70;dx+=14)if(((dx+dy)/14)%2<1)c.fillRect(x+30+dx,dy,7,7);
        c.fillStyle='#d6ccb8';c.fillRect(x+24,150,80,106);c.beginPath();c.arc(x+64,150,40,Math.PI,0);c.fill();c.fillStyle='#2f2a27';c.fillRect(x+34,158,60,98);c.beginPath();c.arc(x+64,158,30,Math.PI,0);c.fill();
        c.fillStyle='#d9cfbb';c.fillRect(x,0,12,h);c.fillRect(x+116,0,12,h)}
      c.fillStyle='#d3c9b4';c.fillRect(0,206,w,50);c.fillStyle='#2f2a27';for(let x=0;x<w;x+=128)c.fillRect(x+34,206,60,50);c.fillStyle='#e3d9c6';c.fillRect(0,0,w,10)});
  const trussT=tex(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='#b4b8bb';c.lineWidth=7;c.strokeRect(3,3,w-6,h-6);c.lineWidth=4;c.beginPath();c.moveTo(0,0);c.lineTo(w,h);c.moveTo(w,0);c.lineTo(0,h);c.stroke();c.fillStyle='#d8752a';c.fillRect(0,h-26,w,4);c.fillRect(0,h-14,w,4);for(let x=0;x<w;x+=16)c.fillRect(x,h-26,3,16)});
  const S={b:[],bu:[],t:[],tu:[],d:[],f:[],r:[]};let acc=0,prev=null;
  for(let ai=0;ai<=NA;ai++){const a0=ai%NA,a=ai/NA*Math.PI*2,e=E[a0];const ro=R0[a0]+e*DR+0.3;const [x,y]=W2(a,ro),[xi,yi]=W2(a,ro-2.8),[xo,yo]=W2(a,ro+0.6),[xr,yr]=W2(a,ro-7);const T=TOP[a0],gr=H(x,y)-1,bt=Math.min(T-4,gr+12);
    const cur={x,y,xi,yi,xo,yo,xr,yr,T,gr,bt};
    if(prev){const p=prev,c=cur,L=Math.hypot(c.x-p.x,c.y-p.y),u0=acc,u1=acc+L;acc+=L;
      const q=(arr,uv,A,B,C2,D2,uu)=>{arr.push(...A,...B,...C2,...A,...C2,...D2);if(uv)uv.push(...uu)};
      q(S.b,S.bu,[p.x,p.gr,-p.y],[c.x,c.gr,-c.y],[c.x,c.bt,-c.y],[p.x,p.bt,-p.y],[u0/16,0,u1/16,0,u1/16,1,u0/16,0,u1/16,1,u0/16,1]);
      q(S.t,S.tu,[p.x,p.bt,-p.y],[c.x,c.bt,-c.y],[c.x,c.T-3,-c.y],[p.x,p.T-3,-p.y],[u0/6,0,u1/6,0,u1/6,(c.T-3-c.bt)/6,u0/6,0,u1/6,(c.T-3-c.bt)/6,u0/6,(p.T-3-p.bt)/6]);
      q(S.d,null,[p.xi,p.gr,-p.yi],[c.xi,c.gr,-c.yi],[c.xi,c.T+0.3,-c.yi],[p.xi,p.T+0.3,-p.yi]);
      q(S.f,null,[p.xo,p.T-3.2,-p.yo],[c.xo,c.T-3.2,-c.yo],[c.xo,c.T+0.4,-c.yo],[p.xo,p.T+0.4,-p.yo]);
      q(S.f,null,[p.xo,p.T-3.2,-p.yo],[c.xo,c.T-3.2,-c.yo],[c.x,c.T-3.2,-c.y],[p.x,p.T-3.2,-p.y]);
      q(S.r,null,[p.xo,p.T+0.4,-p.yo],[c.xo,c.T+0.4,-c.yo],[c.xr,c.T+0.4,-c.yr],[p.xr,p.T+0.4,-p.yr])}
    prev=cur}
  const addM=(pos,uv,mat)=>{const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(uv)g2.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g2.computeVertexNormals();const m2=new THREE.Mesh(g2,mat);m2.castShadow=m2.receiveShadow=true;scene.add(m2)};
  addM(S.b,S.bu,new THREE.MeshLambertMaterial({map:brickT,side:THREE.DoubleSide}));
  addM(S.t,S.tu,new THREE.MeshLambertMaterial({map:trussT,transparent:true,alphaTest:.5,side:THREE.DoubleSide}));
  addM(S.d,null,new THREE.MeshLambertMaterial({color:col('#5b5f64'),side:THREE.DoubleSide}));
  addM(S.f,null,new THREE.MeshLambertMaterial({color:col('#a7abaf'),side:THREE.DoubleSide}));
  addM(S.r,null,new THREE.MeshLambertMaterial({color:col('#bfc2c4'),side:THREE.DoubleSide}));
  {// west-side tower (club seats, press box): tan block with glass bands, rising above the rim
    const cand=[0,Math.PI/2,Math.PI,-Math.PI/2].map(a=>[a,W2(a,10)[0]]).sort((p,q)=>p[1]-q[1]);const aw=cand[0][0];const rx=Math.cos(aw)*ca-Math.sin(aw)*sa,ry=Math.cos(aw)*sa+Math.sin(aw)*ca,tgx=-ry,tgy=rx;const ai=Math.round(((aw%(2*Math.PI))+2*Math.PI)%(2*Math.PI)/(2*Math.PI)*NA)%NA;
    const ro=R0[ai]+E[ai]*DR;const T=TOP[ai];const [tx,ty]=W2(aw,ro+5),[ix,iy]=W2(aw,ro-6);const gr=Math.min(H(tx,ty),H(ix,iy))-1,top=T-2,ht=top-gr;
    const tt=tex(256,256,(c,w,h)=>{c.fillStyle='#d9c9ab';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=32){c.fillStyle='#4a6273';c.fillRect(0,y+10,w,8);c.fillStyle='rgba(255,255,255,.15)';c.fillRect(0,y+8,w,3);c.fillStyle='#b8ab93';for(let x=0;x<w;x+=64)c.fillRect(x,y,6,32)}});
    const L=Math.min(120,(Math.abs(Math.cos(aw))>0.5?hW:hL)*2+10),geo=new THREE.BoxGeometry(L,ht,15);const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*L/28,uv.getY(i)*ht/28);tt.wrapS=tt.wrapT=THREE.RepeatWrapping;
    const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:tt}));const [mx,my]=W2(aw,ro+1);m.position.set(mx,gr+ht/2,-my);m.rotation.y=Math.atan2(tgy,tgx);m.castShadow=m.receiveShadow=true;scene.add(m);
    const cap=new THREE.Mesh(new THREE.BoxGeometry(L+2,0.8,17),new THREE.MeshLambertMaterial({color:col('#8f9396')}));cap.position.set(mx,top+0.4,-my);cap.rotation.y=m.rotation.y;scene.add(cap);
    {// Gate 21-style 'NEYLAND STADIUM' lettering on a stone band across the outer face
      const sw=Math.min(L*0.8,80),sh=sw*128/1024;const st=tex(1024,128,(c,w,h)=>{c.fillStyle='#e6dcc8';c.fillRect(0,0,w,h);c.fillStyle='#3a3f44';c.fillRect(0,8,w,h-16);c.fillStyle='#f2efe8';c.font='700 78px Georgia,"Times New Roman",serif';c.textAlign='center';c.textBaseline='middle';if('letterSpacing' in c)c.letterSpacing='14px';c.fillText('NEYLAND STADIUM',w/2,h/2+4,w-60)},false);
      const sg=new THREE.Mesh(new THREE.PlaneGeometry(sw,sh),new THREE.MeshBasicMaterial({map:st}));const [sx,sy]=W2(aw,ro+8.65);sg.position.set(sx,gr+ht*0.6,-sy);sg.rotation.y=Math.atan2(rx,-ry);scene.add(sg);
      // brick plinth with arches along the bottom of the tower
      const bt=tex(512,128,(c,w,h)=>{c.fillStyle='#9a4a36';c.fillRect(0,0,w,h);c.fillStyle='rgba(0,0,0,.12)';for(let y=0;y<h;y+=8)c.fillRect(0,y,w,1);c.fillStyle='#d8cdb8';c.fillRect(0,0,w,10);for(let x=32;x<w;x+=128){c.fillStyle='#2a2522';c.beginPath();c.moveTo(x,h);c.lineTo(x,50);c.arc(x+32,50,32,Math.PI,0);c.lineTo(x+64,h);c.fill();c.strokeStyle='#d8cdb8';c.lineWidth=5;c.beginPath();c.arc(x+32,50,34,Math.PI,0);c.stroke()}});bt.wrapS=THREE.RepeatWrapping;
      const pl2=new THREE.Mesh(new THREE.PlaneGeometry(L,9),new THREE.MeshLambertMaterial({map:bt}));bt.repeat.set(Math.max(1,Math.round(L/24)),1);const [px2,py2]=W2(aw,ro+8.6);pl2.position.set(px2,gr+4.5,-py2);pl2.rotation.y=sg.rotation.y;scene.add(pl2)}
    {// Gate 21: red brick corner tower with a big stone-trimmed arch, at the south end of the west stands
      const sd=tgy>0?-1:1,ex=mx+tgx*sd*(L/2+17),ey=my+tgy*sd*(L/2+17),th=Math.min(ht*0.72,36),g0=Math.min(H(ex,ey),gr)-1;
      const gt=tex(256,512,(c,w,h)=>{c.fillStyle='#9a4a36';c.fillRect(0,0,w,h);c.fillStyle='rgba(0,0,0,.13)';for(let y=0;y<h;y+=6)c.fillRect(0,y,w,1);
        c.fillStyle='#ddd2bd';c.fillRect(0,0,w,18);c.fillRect(0,150,w,10);c.fillRect(0,300,w,8);
        for(const x of [36,100,164]){c.fillStyle='#2b3540';c.fillRect(x+6,36,44,100);c.fillStyle='#ddd2bd';c.fillRect(x+4,32,48,6);c.fillRect(x+4,172,48,6);c.fillStyle='#2b3540';c.fillRect(x+6,184,44,100)}
        c.fillStyle='#ddd2bd';c.beginPath();c.moveTo(48,h);c.lineTo(48,400);c.arc(128,400,80,Math.PI,0);c.lineTo(208,h);c.fill();
        c.fillStyle='#1f2226';c.beginPath();c.moveTo(62,h);c.lineTo(62,400);c.arc(128,400,66,Math.PI,0);c.lineTo(194,h);c.fill();
        c.fillStyle='#ff8200';c.fillRect(110,316,36,28);c.fillStyle='#fff';c.font='bold 22px sans-serif';c.textAlign='center';c.fillText('21',128,338)});
      const gm=new THREE.Mesh(new THREE.BoxGeometry(20,th,20),new THREE.MeshLambertMaterial({map:gt}));gm.position.set(ex,g0+th/2,-ey);gm.rotation.y=m.rotation.y;gm.castShadow=gm.receiveShadow=true;scene.add(gm);
      const gc=new THREE.Mesh(new THREE.BoxGeometry(21.5,1.4,21.5),new THREE.MeshLambertMaterial({color:col('#ddd2bd')}));gc.position.set(ex,g0+th+0.7,-ey);gc.rotation.y=m.rotation.y;scene.add(gc)}
    // rounded glass ends like the real tower
    for(const sd of [1,-1]){const ex=mx+tgx*sd*L/2,ey=my+tgy*sd*L/2;const cy2=new THREE.Mesh(new THREE.CylinderGeometry(7.5,7.5,ht,20,1,false,0,Math.PI),new THREE.MeshLambertMaterial({map:tt}));cy2.position.set(ex,gr+ht/2,-ey);cy2.rotation.y=m.rotation.y+(sd>0?Math.PI/2:-Math.PI/2);scene.add(cy2)}}
  // field-level wall and dark fascia ring around the field
  const fp=[];for(let ai=0;ai<=NA;ai++){const a0=ai%NA,a=ai/NA*Math.PI*2;const [x,y]=W2(a,R0[a0]-0.05);fp.push([x,y])}
  const rw=[];for(let i=1;i<fp.length;i++){const p=fp[i-1],q=fp[i];rw.push(p[0],FH-0.5,-p[1],q[0],FH-0.5,-q[1],q[0],HT[i%NA][0],-q[1],p[0],FH-0.5,-p[1],q[0],HT[i%NA][0],-q[1],p[0],HT[(i-1)%NA][0],-p[1])}
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(rw,3));rg.computeVertexNormals();scene.add(new THREE.Mesh(rg,new THREE.MeshLambertMaterial({color:col('#2f3338'),side:THREE.DoubleSide})))}
function buildScans(){
  for(const g of D.scan||[]){const W=g.w,Hh=g.h,Z=g.z,P=[],U=[],C=[],I=[],vid=new Int32Array(W*Hh).fill(-1);const isN=g.n==='Neyland Stadium';if(isN){buildNeylandBowl(g);continue}
    for(let j=0;j<Hh;j++)for(let i=0;i<W;i++){const z=Z[j*W+i];if(z<0)continue;const x=g.x0+i*g.res,y=g.y0+j*g.res;vid[j*W+i]=P.length/3;P.push(x,g.base+z/10,-y);U.push(photoU(x),photoV(y));const k=isN?.7:.62;C.push(k,k,k)}
    const fd=D.special.neyland.field,FX=fd[0],FY=fd[1],FUx=Math.cos(fd[2]),FUy=Math.sin(fd[2]),FL=fd[3]/2+10,FW=fd[4]/2+10,FZ=isN?(g.field-g.base)*10:0;
    const onField=(i,j)=>{if(!isN)return false;const x=g.x0+i*g.res-FX,y=g.y0+j*g.res-FY;return Math.abs(x*FUx+y*FUy)<FL&&Math.abs(-x*FUy+y*FUx)<FW&&Z[j*W+i]<FZ+15};
    const flat=[],steep=[];const tri=(a,b,c)=>{const ay=P[3*a+1],by=P[3*b+1],cy=P[3*c+1];const ux=P[3*b]-P[3*a],uy=by-ay,uz=P[3*b+2]-P[3*a+2],vx=P[3*c]-P[3*a],vy=cy-ay,vz=P[3*c+2]-P[3*a+2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;(Math.abs(ny/l)<0.55?steep:flat).push(a,b,c)};
    for(let j=0;j<Hh-1;j++)for(let i=0;i<W-1;i++){const a=vid[j*W+i],b=vid[j*W+i+1],c=vid[(j+1)*W+i],d=vid[(j+1)*W+i+1];if(a<0||b<0||c<0||d<0)continue;if(onField(i,j)&&onField(i+1,j+1))continue;tri(a,c,b);tri(b,c,d)}
    if(isN){for(let k=0;k<P.length/3;k++){U[2*k]=(P[3*k]-P[3*k+2])/5;U[2*k+1]=P[3*k+1]/1.6}}
    if(isN){for(let k=0;k<P.length/3;k++){const z=(P[3*k+1]-g.field);const c2=col(z<9?'#c97a3e':z<20?'#cfcbc4':'#bdb9b2');C[3*k]=c2.r;C[3*k+1]=c2.g;C[3*k+2]=c2.b}}
    const mk=(idx,mat)=>{if(!idx.length)return;const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));geo.setIndex(idx);geo.computeVertexNormals();const m=new THREE.Mesh(geo,mat);m.castShadow=m.receiveShadow=true;scene.add(m);return m};
    if(isN){standsMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:plainTex||null});mk(flat,standsMat)}else mk(flat,new THREE.MeshLambertMaterial({map:roofTex,vertexColors:true,side:THREE.DoubleSide}));
    mk(steep,new THREE.MeshLambertMaterial({color:col(isN?'#b5afa4':'#c4b393'),side:THREE.DoubleSide}));
    // outer walls along the mapped outline, up to the scanned height just inside
    const f=g.outline,wp=[],wn=[],wu=[];let cx=0,cy=0;for(let i=0;i<f.length;i+=2){cx+=f[i];cy+=f[i+1]}cx/=f.length/2;cy/=f.length/2;
    const top=(x,y)=>{const dx=cx-x,dy=cy-y,l=Math.hypot(dx,dy)||1;for(let d=1.5;d<8;d+=1){const qx=x+dx/l*d,qy=y+dy/l*d,i=Math.round((qx-g.x0)/g.res),j=Math.round((qy-g.y0)/g.res);if(i>=0&&j>=0&&i<W&&j<Hh&&Z[j*W+i]>=0)return g.base+Z[j*W+i]/10}return g.base+3};
    const ff=densify(f.concat([f[0],f[1]]),3);let acc=0;const raw=[];for(let i=0;i<ff.length;i+=2)raw.push(top(ff[i],ff[i+1]));const TT=raw.map((_,k)=>{const w2=[];for(let q=-3;q<=3;q++)w2.push(raw[(k+q+raw.length)%raw.length]);w2.sort((a,b)=>a-b);return w2[3]});
    for(let i=2;i<ff.length;i+=2){const ax=ff[i-2],ay=ff[i-1],bx=ff[i],by=ff[i+1],len=Math.hypot(bx-ax,by-ay);if(len<.01)continue;const ta=TT[i/2-1],tb=TT[i/2],ga=H(ax,ay)-1,gb=H(bx,by)-1;const nx=(by-ay)/len,nz=(bx-ax)/len;
      const u0=acc/16.8,u1=(acc+len)/16.8;acc+=len;for(const v of [[ax,ga,ay,u0,0],[bx,gb,by,u1,0],[bx,tb,by,u1,(tb-ga)/14.8],[ax,ga,ay,u0,0],[bx,tb,by,u1,(tb-ga)/14.8],[ax,ta,ay,u0,(ta-ga)/14.8]]){wp.push(v[0],v[1],-v[2]);wn.push(nx,0,nz);wu.push(v[3],v[4])}}
    const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));wg.setAttribute('normal',new THREE.Float32BufferAttribute(wn,3));wg.setAttribute('uv',new THREE.Float32BufferAttribute(wu,2));
    const isTBA=/Thompson-Boling/.test(g.n||'');if(isTBA)for(let k=1;k<wu.length;k+=2)if(wu[k]>0)wu[k]=1;wg.setAttribute('uv',new THREE.Float32BufferAttribute(wu,2));const wall=isN?'#c4bdb0':'#c9b79a';const corr=tex(256,512,(c,w,h)=>{c.fillStyle='#cfc4ae';c.fillRect(0,0,w,h);for(let x=0;x<w;x+=6){c.fillStyle='rgba(0,0,0,.10)';c.fillRect(x,0,2,h*0.88);c.fillStyle='rgba(255,255,255,.08)';c.fillRect(x+3,0,1,h*0.88)}
      c.fillStyle='#2e3236';for(let x=12;x<w;x+=64)c.fillRect(x,10,40,12);c.fillStyle='#c8c4bc';c.fillRect(0,h*0.88,w,h*0.12);c.fillStyle='rgba(0,0,0,.08)';for(let x=0;x<w;x+=64)c.fillRect(x,h*0.88,2,h*0.12);c.fillRect(0,h*0.88,w,3);
      c.fillStyle='#dcd6ca';for(let x=56;x<w;x+=128){c.fillRect(x,0,14,h*0.88);c.fillStyle='rgba(0,0,0,.12)';c.fillRect(x+10,0,4,h*0.88);c.fillStyle='#dcd6ca'}});
    const wm=isTBA?new THREE.MeshLambertMaterial({map:corr,side:THREE.DoubleSide}):new THREE.MeshLambertMaterial({color:col(wall),map:facadeTex('plain',wall,false),emissiveMap:facadeTex('plain',wall,true),emissive:0,side:THREE.DoubleSide});if(!isTBA){wm.color.set(0xffffff);NIGHTMATS.push([wm,col('#ffc27a'),1.15])}
    const w=new THREE.Mesh(wg,wm);w.castShadow=w.receiveShadow=true;scene.add(w)}
}
function buildSpecials(){
  const s=D.special;
  if(s.sunsphere){const [x,y]=s.sunsphere;const g=new THREE.Group();g.position.set(x,H(x,y),-y);
    const green=new THREE.MeshLambertMaterial({color:col('#3d7466')}),core=new THREE.MeshLambertMaterial({color:col('#7d8a86')});
    const lat=tex(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='#3d7466';c.lineWidth=9;c.strokeRect(4,4,w-8,h-8);c.lineWidth=6;c.beginPath();c.moveTo(0,0);c.lineTo(w,h);c.moveTo(w,0);c.lineTo(0,h);c.stroke();c.lineWidth=4;c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke()});
    const TH=60,R0=6.2,R1=5.0;const tw=new THREE.CylinderGeometry(R1,R0,TH,6,1,true);const tu=tw.attributes.uv;for(let i=0;i<tu.count;i++){tu.setX(i,tu.getX(i)*6);tu.setY(i,tu.getY(i)*TH/5.5)}
    const tower=new THREE.Mesh(tw,new THREE.MeshLambertMaterial({map:lat,transparent:true,alphaTest:.5,side:THREE.DoubleSide}));tower.position.y=TH/2;g.add(tower);
    for(let k=0;k<6;k++){const a=k/6*Math.PI*2+Math.PI/6*0;const sg=new THREE.Group();sg.rotation.y=-a;const leg=new THREE.Mesh(new THREE.BoxGeometry(.8,TH,.8),green);leg.position.set((R0+R1)/2,TH/2,0);leg.rotation.z=Math.atan((R0-R1)/TH);sg.add(leg);g.add(sg)}
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(2.2,2.2,TH+4,12),core);shaft.position.y=(TH+4)/2;g.add(shaft);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(8.5,9.5,3,6),new THREE.MeshLambertMaterial({color:col('#d6d1c6')}));base.position.y=1.2;g.add(base);
    const deck=new THREE.Mesh(new THREE.CylinderGeometry(7,5.2,1.6,6),green);deck.position.y=TH+0.6;g.add(deck);
    const gold=tex(1024,512,(c,w,h)=>{const r=rand(77);for(let j=0;j<16;j++)for(let i=0;i<48;i++){const v=r();const l=52+v*22;c.fillStyle=`hsl(${38+v*8},${70+v*15}%,${l}%)`;c.fillRect(i*w/48,j*h/16,w/48,h/16);const gr=c.createLinearGradient(i*w/48,j*h/16,(i+1)*w/48,(j+1)*h/16);gr.addColorStop(0,'rgba(255,250,210,.35)');gr.addColorStop(1,'rgba(90,50,0,.25)');c.fillStyle=gr;c.fillRect(i*w/48,j*h/16,w/48,h/16)}
      c.fillStyle='#4a3a1c';for(let i=0;i<=48;i++)c.fillRect(i*w/48-1.5,0,3,h);for(let j=0;j<=16;j++)c.fillRect(0,j*h/16-1.5,w,3)},true);
    const sph=new THREE.Mesh(new THREE.SphereGeometry(11.5,48,16),new THREE.MeshPhongMaterial({map:gold,color:0xffffff,specular:col('#fff0b0'),shininess:90,flatShading:true,emissive:0}));sph.position.y=TH+12.5;g.add(sph);NIGHTMATS.push([sph.material,col('#7a4e10'),0.6]);
    g.traverse(o=>{o.castShadow=true});scene.add(g);const f=[];for(let k=0;k<12;k++){const a=k/12*Math.PI*2;f.push(x+Math.cos(a)*8,y+Math.sin(a)*8)}gridAdd(solids.length,f);solids.push({f,n:'Sunsphere',top:H(x,y)+85})}
  if(s.ayres){const [x,y]=s.ayres;const g=new THREE.Group();g.position.set(x,H(x,y)-1,-y);const brick=new THREE.MeshLambertMaterial({color:col('#7a3f2e')}),stone=new THREE.MeshLambertMaterial({color:col('#ddd3c0')}),dark=new THREE.MeshLambertMaterial({color:col('#2e3740')});
    const t2=new THREE.Mesh(new THREE.BoxGeometry(11,40,11),brick);t2.position.y=20;g.add(t2);
    for(const yy of [24,31.5,39.4]){const band=new THREE.Mesh(new THREE.BoxGeometry(11.4,.6,11.4),stone);band.position.y=yy;g.add(band)}
    for(const [dx,dz] of [[-5.3,-5.3],[5.3,-5.3],[-5.3,5.3],[5.3,5.3]]){const tu=new THREE.Mesh(new THREE.BoxGeometry(1.9,44,1.9),brick);tu.position.set(dx,22,dz);g.add(tu);for(let qy=1;qy<43;qy+=1.25){const q=new THREE.Mesh(new THREE.BoxGeometry(qy%2.5<1.25?2.0:1.6,.55,qy%2.5<1.25?1.6:2.0),stone);q.position.set(dx,qy,dz);g.add(q)}const cap=new THREE.Mesh(new THREE.BoxGeometry(2.3,.7,2.3),stone);cap.position.set(dx,44.2,dz);g.add(cap);
      for(let k=0;k<4;k++){const cr=new THREE.Mesh(new THREE.BoxGeometry(.6,.9,.6),stone);const a2=k*Math.PI/2;cr.position.set(dx+Math.cos(a2)*1.05,45,dz+Math.sin(a2)*1.05);g.add(cr)}}
    for(let k=-2;k<=2;k++)for(const sd of [-1,1]){const c1=new THREE.Mesh(new THREE.BoxGeometry(1.1,1.4,.7),stone);c1.position.set(k*1.9,40.6,sd*5.3);g.add(c1);const c2=c1.clone();c2.rotation.y=Math.PI/2;c2.position.set(sd*5.3,40.6,k*1.9);g.add(c2)}
    const cm=new THREE.MeshLambertMaterial({color:col('#f5f1e6'),emissive:0});NIGHTMATS.push([cm,col('#fff1c8'),0.9]);
    for(const [ry,px,pz] of [[0,0,5.55],[Math.PI,0,-5.55],[Math.PI/2,5.55,0],[-Math.PI/2,-5.55,0]]){const face=new THREE.Group();face.position.set(px,0,pz);face.rotation.y=ry;g.add(face);
      const c=new THREE.Mesh(new THREE.CircleGeometry(1.7,24),cm);c.position.set(0,35.7,0.02);face.add(c);const ring=new THREE.Mesh(new THREE.RingGeometry(1.7,2.05,24),stone);ring.position.set(0,35.7,0.03);face.add(ring);
      for(const ox of [-1.6,1.6]){const sl=new THREE.Mesh(new THREE.BoxGeometry(1.1,6.2,.2),dark);sl.position.set(ox,27.6,0.02);face.add(sl);const ar=new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,.2,12,1,false,0,Math.PI),dark);ar.rotation.x=Math.PI/2;ar.rotation.z=Math.PI/2;ar.position.set(ox,30.7,0.02);face.add(ar)}
      const tr=new THREE.Mesh(new THREE.BoxGeometry(4.6,7.4,.15),stone);tr.position.set(0,27.8,-0.02);face.add(tr);
      for(let cx=0;cx<6;cx++)for(let cy=0;cy<3;cy++)if((cx+cy)%2===0){const ck=new THREE.Mesh(new THREE.BoxGeometry(1.4,.9,.12),stone);ck.position.set(-3.5+cx*1.4,32.6+cy*0.9,0.06);face.add(ck)}
      for(const oy of [12,17,22]){const w=new THREE.Mesh(new THREE.BoxGeometry(5.2,3.2,.1),dark);w.position.set(0,oy,0.05);face.add(w);const fr=new THREE.Mesh(new THREE.BoxGeometry(6.2,4.0,.08),stone);fr.position.set(0,oy,0.0);face.add(fr);for(const mx of [-1.3,0,1.3]){const m=new THREE.Mesh(new THREE.BoxGeometry(.18,3.2,.14),stone);m.position.set(mx,oy,0.07);face.add(m)}}}
    const arch=new THREE.Mesh(new THREE.BoxGeometry(6.4,9,1.4),stone);arch.position.set(0,5.5,5.7);g.add(arch);const door=new THREE.Mesh(new THREE.BoxGeometry(3.2,5.2,.3),dark);door.position.set(0,3.6,6.45);g.add(door);
    const pa=new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.6,.3,16,1,false,0,Math.PI),dark);pa.rotation.x=Math.PI/2;pa.rotation.z=Math.PI/2;pa.position.set(0,6.2,6.45);g.add(pa);
    g.traverse(o=>{o.castShadow=true});scene.add(g)}
  if(s.rock){const [x,y]=s.rock;const geo=new THREE.IcosahedronGeometry(3,1);const p=geo.attributes.position;const cols=[];const pal=['#ff8200','#ffffff','#ff8200','#5b2a86','#2d6bd1','#ff8200','#f2d02c'];const fr=v=>v-Math.floor(v);
    for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i);const k=0.85+0.3*fr(Math.sin(X*12.9898+Y*78.233+Z*37.719)*43758.5);p.setXYZ(i,X*k*1.5,Math.max(-.6,Y*k*.95),Z*k*1.1);const c=col(pal[Math.floor(fr(Math.sin(X*3.1+Y*5.7+Z*1.3)*999)*pal.length)]);cols.push(c.r,c.g,c.b)}
    geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));geo.computeVertexNormals();const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true}));m.position.set(x,H(x,y)+2.2,-y);m.castShadow=true;scene.add(m);
    const f=[];for(let k=0;k<10;k++){const a=k/10*Math.PI*2;f.push(x+Math.cos(a)*4.3,y+Math.sin(a)*3.2)}gridAdd(solids.length,f);solids.push({f,n:'The Rock',top:H(x,y)+4.5})}
}

/* ---------- props: crosswalks, lamps, benches, bins, racks, shelters, walls, statues ---------- */
function buildProps(){
  const Pp=D.props;if(!Pp)return;
  const zp=[],zb=[],zl=[];for(let i=0;i<Pp.cross.length;i+=4){const x=Pp.cross[i],y=Pp.cross[i+1],a=Pp.cross[i+2],w=Pp.cross[i+3];const ux=Math.cos(a),uy=Math.sin(a),vx=-uy,vy=ux;
    const [cd,cw]=cumbDist(x,y);if(cd<cw/2+3){const Q=(arr,p0,p1,q0,q1)=>{const c=[[p0,q0],[p0,q1],[p1,q1],[p1,q0]].map(([p,q])=>{const X=x+ux*p+vx*q,Y=y+uy*p+vy*q;return [X,H(X,Y)+0.3,-Y]});arr.push(...c[0],...c[1],...c[2],...c[0],...c[2],...c[3])};
      Q(zb,-1.6,1.6,-w/2,w/2);Q(zl,1.6,1.85,-w/2,w/2);Q(zl,-1.85,-1.6,-w/2,w/2);continue}
    for(let s2=-w/2+0.5;s2<=w/2-0.4;s2+=1.1){const cx=x+vx*s2,cy=y+vy*s2;const c=[[1.5,-.27],[1.5,.27],[-1.5,.27],[-1.5,-.27]].map(([p,q])=>{const X=cx+ux*p+vx*q,Y=cy+uy*p+vy*q;return [X,H(X,Y)+0.3,-Y]});zp.push(...c[0],...c[1],...c[2],...c[0],...c[2],...c[3])}}
  addFlat(zp,flatMat('#f1f0ea',45),45);
  {const bt=tex(128,128,(g,W,Hh)=>{g.fillStyle='#8f4632';g.fillRect(0,0,W,Hh);for(let y=0,r=0;y<Hh;y+=16,r++)for(let x=-(r%2)*16;x<W;x+=32){g.fillStyle=`hsl(${10+((x*7+y*3)%9)},${42+((x+y)%7)}%,${33+((x*3+y)%8)}%)`;g.fillRect(x+1,y+1,30,14)}});
   const uvOf=arr=>{const u=[];for(let i=0;i<arr.length;i+=3)u.push(arr[i]/2.2,arr[i+2]/2.2);return u};
   addFlat(zb,flatMat('#ffffff',46,bt),46,uvOf(zb));addFlat(zl,flatMat('#f1f0ea',47),47);
   // brick paver band along both curbs of Cumberland
   const CR=D.roads.filter(r=>r[3]==='Cumberland Avenue'&&!r[2]);const nearOther=(x,y,me)=>{for(const r of CR){if(r===me)continue;const f=r[1],w=D.rw[r[0]];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=dx*dx+dy*dy||1,t=clamp(((x-ax)*dx+(y-ay)*dy)/l,0,1);if(Math.hypot(ax+dx*t-x,ay+dy*t-y)<w/2+6)return true}}return false};
   const band=[];for(const r of CR){const f=r[1],w=D.rw[r[0]];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],bx=f[i],by=f[i+1],dx=bx-ax,dy=by-ay,l=Math.hypot(dx,dy);if(l<0.5)continue;const nx=-dy/l,ny=dx/l;
     for(const sd of [1,-1]){if(nearOther((ax+bx)/2+nx*sd*(w/2+1),(ay+by)/2+ny*sd*(w/2+1),r))continue;const o0=w/2+0.25,o1=w/2+1.6;const P=(px,py,o)=>{const X=px+nx*sd*o,Y=py+ny*sd*o;return [X,H(X,Y)+0.29,-Y]};const A=P(ax,ay,o0),B=P(bx,by,o0),C=P(bx,by,o1),E=P(ax,ay,o1);band.push(...A,...B,...C,...A,...C,...E)}}}
   addFlat(band,flatMat('#ffffff',44,bt),44,uvOf(band))}
  const steel=new THREE.MeshLambertMaterial({color:col('#2d3236')});
  // lamps: real + placed along walks and streets
  // poles measured in the 2016 LiDAR (+ OSM-mapped lamps not already covered); fallback to placed lamps
  const LP=[];const lp=Pp.lpoles||[];for(let i=0;i<lp.length;i+=3)LP.push([lp[i],lp[i+1],clamp(lp[i+2],3.8,14)]);
  const src=lp.length?[]:(Pp.lamps2||[]);for(let i=0;i<Pp.lamps.length;i+=2){const x=Pp.lamps[i],y=Pp.lamps[i+1];if(!LP.some(q=>(q[0]-x)**2+(q[1]-y)**2<25))LP.push([x,y,4.6])}
  for(let i=0;i<src.length;i+=2)LP.push([src[i],src[i+1],4.6]);
  const nL=LP.length;const ped=LP.filter(q=>q[2]<7),str=LP.filter(q=>q[2]>=7);
  const headM=new THREE.MeshLambertMaterial({color:col('#e9e4d4'),emissive:0});NIGHTMATS.push([headM,col('#ffd9a0'),3]);
  const pole=new THREE.CylinderGeometry(.06,.1,1,6).translate(0,.5,0),spole=new THREE.CylinderGeometry(.09,.15,1,6).translate(0,.5,0);
  const pp=inst(pole,steel,Math.max(ped.length,1)),pg=inst(new THREE.SphereGeometry(.28,10,8),headM,Math.max(ped.length,1),false);
  const sp=inst(spole,new THREE.MeshLambertMaterial({color:col('#ffffff')}),Math.max(str.length,1)),arm=inst(new THREE.BoxGeometry(.08,.08,1).translate(0,0,.5),new THREE.MeshLambertMaterial({color:col('#ffffff')}),Math.max(str.length,1));const GRY=col('#7d8389'),BLK=col('#232629');str.forEach((q,i)=>{const c=cumbDist(q[0],q[1])[0]<22?BLK:GRY;sp.setColorAt(i,c);arm.setColorAt(i,c)}),sh=inst(new THREE.BoxGeometry(.32,.14,.75),headM,Math.max(str.length,1),false);
  const gp=new Float32Array(nL*3);LAMPS=[];let k=0;
  // street poles lean their arm toward the nearest road
  const AR={};D.roads.forEach((r,ri)=>{if(r[0]>=14)return;for(let i=0;i<r[1].length;i+=2){const kk=Math.floor(r[1][i]/CELL)+','+Math.floor(r[1][i+1]/CELL);(AR[kk]=AR[kk]||new Set()).add(ri)}});
  const roadDir=(x,y)=>{let best=null,bd=40;const cs=[];for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const ri of AR[(Math.floor(x/CELL)+dx)+','+(Math.floor(y/CELL)+dy)]||[])cs.push(ri);for(const ri of new Set(cs)){const f=D.roads[ri][1];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=dx*dx+dy*dy||1;let t=((x-ax)*dx+(y-ay)*dy)/l;t=clamp(t,0,1);const qx=ax+t*dx,qy=ay+t*dy,d=Math.hypot(qx-x,qy-y);if(d<bd){bd=d;best=[qx-x,qy-y]}}}return best?Math.atan2(best[0],-best[1]):hash(x,y)*6.28};
  ped.forEach((q,i)=>{const [x,y,h]=q,g=H(x,y);setM(pp,i,x,g,-y,0,1,h-.2,1);setM(pg,i,x,g+h,-y);gp.set([x,g+h,-y],3*k++);LAMPS.push([x,y,g+h-.1])});
  const bnT=tex(64,256,(c,w,h)=>{c.fillStyle='#ff8200';c.fillRect(0,0,w,h);c.fillStyle='#ffffff';c.fillRect(0,0,w,10);c.fillRect(0,h-10,w,10);c.font='800 44px "Barlow Condensed",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('T',w/2,h*0.3);c.save();c.translate(w/2,h*0.66);c.rotate(Math.PI/2);c.font='800 26px "Barlow Condensed",sans-serif';c.fillText('VOLS',0,0);c.restore()},false);
  const bns=str.filter(q=>q[2]>=7&&cumbDist(q[0],q[1])[0]>25&&Math.hypot(q[0]-(D.special.neyland.field[0]),q[1]-(D.special.neyland.field[1]))<900);const bn=inst(new THREE.BoxGeometry(.04,1.7,.62),new THREE.MeshLambertMaterial({map:bnT}),Math.max(1,bns.length*2),false);
  bns.forEach((q,i)=>{const [x,y,h]=q,g=H(x,y),a=roadDir(x,y);for(const sd of [0,1]){const aa=a+Math.PI/2+sd*Math.PI;setM(bn,i*2+sd,x+Math.sin(aa)*.38,g+h*0.62,-y+Math.cos(aa)*.38,aa+Math.PI/2)}});
  str.forEach((q,i)=>{const [x,y,h]=q,g=H(x,y),a=roadDir(x,y),L2=Math.min(3.2,h*.3);setM(sp,i,x,g,-y,0,1,h,1);setM(arm,i,x,g+h-.15,-y,a,1,1,L2);const hx=x+Math.sin(a)*L2,hz=-y+Math.cos(a)*L2;setM(sh,i,hx,g+h-.3,hz,a);gp.set([hx,g+h-.45,hz],3*k++);LAMPS.push([hx,-hz,g+h-.5])});
  // tall field-light masts
  const mp=Pp.lmasts||[];if(mp.length){const mm=new THREE.MeshLambertMaterial({color:col('#8a8f94')}),pn=new THREE.MeshLambertMaterial({color:col('#e8e8e0'),emissive:0});NIGHTMATS.push([pn,col('#fff6e0'),2.5]);
    for(let i=0;i<mp.length;i+=3){const x=mp[i],y=mp[i+1],h=mp[i+2],g=H(x,y);const m=new THREE.Mesh(new THREE.CylinderGeometry(.35,.55,h,8),mm);m.position.set(x,g+h/2,-y);m.castShadow=true;scene.add(m);const p=new THREE.Mesh(new THREE.BoxGeometry(4,2.4,.5),pn);p.position.set(x,g+h,-y);p.rotation.y=hash(x,y)*6.28;scene.add(p)}}
  const glowTex=tex(64,64,(g,w,h)=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,230,180,1)');gr.addColorStop(.25,'rgba(255,200,130,.45)');gr.addColorStop(1,'rgba(255,190,120,0)');g.fillStyle=gr;g.fillRect(0,0,w,h)},false);
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.BufferAttribute(gp,3));glowPts=new THREE.Points(gg,new THREE.PointsMaterial({map:glowTex,size:5,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:0,color:0xffffff}));glowPts.frustumCulled=false;scene.add(glowPts);
  for(let k=0;k<4;k++){const l=new THREE.PointLight(0xffd29a,0,28,1.6);scene.add(l);lampLights.push(l)}
  // benches
  const wood=new THREE.MeshLambertMaterial({color:col('#8a6a48')});const seat=new THREE.BoxGeometry(1.7,.08,.5),back=new THREE.BoxGeometry(1.7,.45,.06),leg=new THREE.BoxGeometry(.08,.45,.5);
  for(let i=0;i<Pp.benches.length;i+=2){const x=Pp.benches[i],y=Pp.benches[i+1],g=new THREE.Group();g.position.set(x,H(x,y),-y);g.rotation.y=(hash(x,y)*4|0)*Math.PI/2;
    const a=new THREE.Mesh(seat,wood);a.position.y=.45;const b=new THREE.Mesh(back,wood);b.position.set(0,.75,-.24);const l1=new THREE.Mesh(leg,steel);l1.position.set(-.75,.22,0);const l2=l1.clone();l2.position.x=.75;g.add(a,b,l1,l2);g.traverse(o=>o.castShadow=true);scene.add(g)}
  // bins
  const nb=(Pp.bins||[]).length/2;if(nb){const bins=inst(new THREE.CylinderGeometry(.3,.27,.95,10),new THREE.MeshLambertMaterial({color:col('#2f4a35')}),nb);for(let i=0;i<nb;i++){const x=Pp.bins[2*i],y=Pp.bins[2*i+1];setM(bins,i,x,H(x,y)+.47,-y)}}
  // bike racks: three hoops each
  const nr=(Pp.racks||[]).length/3;if(nr){const hoop=new THREE.TorusGeometry(.42,.035,5,12,Math.PI);const racks=inst(hoop,new THREE.MeshLambertMaterial({color:col('#8b9196')}),nr*4);
    for(let i=0;i<nr;i++){const x=Pp.racks[3*i],y=Pp.racks[3*i+1],a=Pp.racks[3*i+2];for(let k=0;k<4;k++){const o=(k-1.5)*0.9;const px=x+Math.cos(a)*o,py=y+Math.sin(a)*o;setM(racks,i*4+k,px,H(px,py),-py,a+Math.PI/2)}}}
  // bus shelters
  const glass=new THREE.MeshLambertMaterial({color:col('#9ec3d6'),transparent:true,opacity:.35,side:THREE.DoubleSide}),shm=new THREE.MeshLambertMaterial({color:col('#3c4044')}),sign=new THREE.MeshLambertMaterial({color:col('#ff8200')});
  for(let i=0;i<(Pp.shelters||[]).length;i+=3){const x=Pp.shelters[i],y=Pp.shelters[i+1],a=Pp.shelters[i+2];const g=new THREE.Group();g.position.set(x,H(x,y),-y);g.rotation.y=a;
    const rf=new THREE.Mesh(new THREE.BoxGeometry(4,.12,1.8),shm);rf.position.y=2.5;const bk=new THREE.Mesh(new THREE.BoxGeometry(4,2.2,.05),glass);bk.position.set(0,1.3,-.85);const s1=new THREE.Mesh(new THREE.BoxGeometry(.05,2.2,1.6),glass);s1.position.set(-2,1.3,0);const s2=s1.clone();s2.position.x=2;
    const bn=new THREE.Mesh(new THREE.BoxGeometry(3,.08,.4),wood);bn.position.set(0,.5,-.6);const p1=new THREE.Mesh(new THREE.BoxGeometry(.1,2.5,.1),shm);p1.position.set(-2,1.25,.85);const p2=p1.clone();p2.position.x=2;const sg=new THREE.Mesh(new THREE.BoxGeometry(.5,.5,.06),sign);sg.position.set(2.3,2.6,.9);
    g.add(rf,bk,s1,s2,bn,p1,p2,sg);rf.castShadow=true;scene.add(g)}
  // walls, fences, hedges
  const WH=[1.4,1.2,1.6,1.3],WC=['#3b3f43','#b3a48c','#9e9686','#3f6e33'];const wp=[[],[],[],[]];
  for(const [k,f0] of Pp.walls){const f=densify(f0,4);const h=WH[k];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],bx=f[i],by=f[i+1];const ga=H(ax,ay)-.3,gb=H(bx,by)-.3;
      if(k===3){const nx=-(by-ay),ny=bx-ax,l=Math.hypot(nx,ny)||1,o=.45;for(const sg of [1,-1]){const ox=nx/l*o*sg,oy=ny/l*o*sg;wp[k].push(ax+ox,ga,-(ay+oy),bx+ox,gb,-(by+oy),bx+ox,gb+h+.3,-(by+oy),ax+ox,ga,-(ay+oy),bx+ox,gb+h+.3,-(by+oy),ax+ox,ga+h+.3,-(ay+oy))}}
      else wp[k].push(ax,ga,-ay,bx,gb,-by,bx,gb+h+.3,-by,ax,ga,-ay,bx,gb+h+.3,-by,ax,ga+h+.3,-ay)}
    if(k!==2){walls.push(f);const id=walls.length-1;for(let i=0;i<f.length;i+=2){const key=Math.floor(f[i]/CELL)+','+Math.floor(f[i+1]/CELL);(wgrid[key]=wgrid[key]||new Set()).add(id)}}}
  wp.forEach((p,k)=>{if(!p.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:col(WC[k]),side:THREE.DoubleSide,transparent:k===0,opacity:k===0?.75:1}));m.castShadow=true;m.receiveShadow=true;scene.add(m)});
  // water bodies (ponds, basins, creek, World's Fair Park)
  if(Pp.ponds){const wp=[],rim=[];for(const [lvl,ring] of Pp.ponds){let o=v2(ring);if(area2(o)<0)o.reverse();const A=Math.abs(area2(o));let per=0;for(let i=0;i<o.length;i++)per+=o[i].distanceTo(o[(i+1)%o.length]);const round=4*Math.PI*A/(per*per);const n0=wp.length;triPoly(o,[],lvl,wp);if(round<0.25){for(let i=n0;i<wp.length;i+=3)wp[i+1]=H(wp[i],-wp[i+2])+0.12;continue}if(round<0.7)continue;const rr=densify(ring.concat([ring[0],ring[1]]),3);for(let i=2;i<rr.length;i+=2){const ax=rr[i-2],ay=rr[i-1],bx=rr[i],by=rr[i+1],ga=Math.min(H(ax,ay),lvl)-.6,gb=Math.min(H(bx,by),lvl)-.6,t=lvl+.35;rim.push(ax,ga,-ay,bx,gb,-by,bx,t,-by,ax,ga,-ay,bx,t,-by,ax,t,-ay)}}
    if(wp.length){for(let i=0;i<wp.length;i+=9){const ax=wp[i],az=wp[i+2],bx=wp[i+3],bz=wp[i+5],cx=wp[i+6],cz=wp[i+8];if((bz-az)*(cx-ax)-(bx-ax)*(cz-az)<0){for(let q=0;q<3;q++){const t2=wp[i+3+q];wp[i+3+q]=wp[i+6+q];wp[i+6+q]=t2}}}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));const nn=new Float32Array(wp.length);for(let i=1;i<nn.length;i+=3)nn[i]=1;g.setAttribute('normal',new THREE.BufferAttribute(nn,3));const uv=[];for(let i=0;i<wp.length;i+=3)uv.push(wp[i]/90,wp[i+2]/90);g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      const m=new THREE.Mesh(g,waterMat);m.receiveShadow=true;scene.add(m);const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(rim,3));rg.computeVertexNormals();const rm=new THREE.Mesh(rg,new THREE.MeshLambertMaterial({color:col('#a7a196'),side:THREE.DoubleSide}));rm.receiveShadow=true;scene.add(rm)}}
  // power lines strung between the measured poles
  if(Pp.wires&&Pp.wires.length){const lp=[];const w=Pp.wires;for(let i=0;i<w.length;i+=6){const ax=w[i],ay=w[i+1],bx=w[i+3],by=w[i+4];const ga=H(ax,ay)+w[i+2],gb=H(bx,by)+w[i+5];const d=Math.hypot(bx-ax,by-ay),nx=-(by-ay)/d,ny=(bx-ax)/d;
      for(const [o,dz] of [[-.7,0],[.7,0],[0,-.9]]){let px=null;for(let k=0;k<=10;k++){const t=k/10,x=ax+(bx-ax)*t+nx*o,y=ay+(by-ay)*t+ny*o,z=ga+(gb-ga)*t+dz-d*.025*4*t*(1-t);if(px)lp.push(...px,x,z,-y);px=[x,z,-y]}}
      // crossarm on each pole
      for(const [x,y,z] of [[ax,ay,ga],[bx,by,gb]])lp.push(x+nx*.9,z+.05,-(y+ny*.9),x-nx*.9,z+.05,-(y-ny*.9))}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));scene.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x2a2a2a})))}
  // retaining walls found as sharp steps in the scanned ground
  if(Pp.rwalls&&Pp.rwalls.length){const wp=[];for(const [pts,hs] of Pp.rwalls){for(let i=2;i<pts.length;i+=2){const k=i/2;const ax=pts[i-2],ay=pts[i-1],bx=pts[i],by=pts[i+1];const ab=Math.min(hs[2*k-2],H(ax,ay))-.6,bb=Math.min(hs[2*k],H(bx,by))-.6,at=Math.max(hs[2*k-1],H(ax,ay))+.35,bt=Math.max(hs[2*k+1],H(bx,by))+.35;wp.push(ax,ab,-ay,bx,bb,-by,bx,bt,-by,ax,ab,-ay,bx,bt,-by,ax,at,-ay)}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:col('#9e978a'),side:THREE.DoubleSide}));m.castShadow=m.receiveShadow=true;scene.add(m)}
  // statues (simple stand-ins)
  const stone=new THREE.MeshLambertMaterial({color:col('#c9c2b4')}),bronze=new THREE.MeshPhongMaterial({color:col('#5b4a33'),specular:col('#8a7a5a'),shininess:40});
  for(const st of Pp.statues){const g=new THREE.Group();const gy=H(st.x,st.y);g.position.set(st.x,gy,-st.y);
    const ped=new THREE.Mesh(new THREE.BoxGeometry(2.2,2,2.2),stone);ped.position.y=1;g.add(ped);
    const body=new THREE.Mesh(new THREE.BoxGeometry(.7,1.4,.45),bronze);body.position.y=3.0;const legs=new THREE.Mesh(new THREE.BoxGeometry(.6,1.0,.4),bronze);legs.position.y=2.0;const hd=new THREE.Mesh(new THREE.BoxGeometry(.38,.42,.38),bronze);hd.position.y=3.95;g.add(body,legs,hd);
    if(st.n.startsWith('Torch')){const arm=new THREE.Mesh(new THREE.BoxGeometry(.18,1.2,.18),bronze);arm.position.set(.42,4.1,0);g.add(arm);const torch=new THREE.Mesh(new THREE.CylinderGeometry(.08,.05,.6,6),bronze);torch.position.set(.42,4.95,0);g.add(torch);
      const fl=new THREE.Mesh(new THREE.ConeGeometry(.2,.6,8),new THREE.MeshBasicMaterial({color:col('#ff8a1c')}));fl.position.set(.42,5.5,0);g.add(fl)}
    else{const arm=new THREE.Mesh(new THREE.BoxGeometry(.16,1,.16),bronze);arm.position.set(.45,3.2,.2);arm.rotation.x=-.6;g.add(arm)}
    g.traverse(o=>o.castShadow=true);scene.add(g);
    const f=[];for(let k=0;k<8;k++){const a=k/8*Math.PI*2;f.push(st.x+Math.cos(a)*1.7,st.y+Math.sin(a)*1.7)}gridAdd(solids.length,f);solids.push({f,n:st.n.startsWith('Torch')?'The Torchbearer':st.n,top:gy+6})}
}
let LAMPS=[];

/* ---------- trees and shrubs ---------- */
/* ---------- trees: detailed near, simple far ---------- */
const TREES={list:[],far:{},near:[],used:new Set(),t:0,cap:0};
function leafTex(kind){return tex(256,256,(g,w,h)=>{g.clearRect(0,0,w,h);const r=rand(kind?77:31);
  if(kind===0){for(let i=0;i<340;i++){const x=16+r()*224,y=16+r()*224;if(Math.hypot(x-128,y-128)>112+r()*10)continue;const a=r()*6.28,L=8+r()*9,v=110+r()*145|0;g.fillStyle=`rgb(${v},${v},${v})`;g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.ellipse(0,0,L,L*.52,0,0,7);g.fill();g.strokeStyle='rgba(0,0,0,.22)';g.lineWidth=1;g.beginPath();g.moveTo(-L,0);g.lineTo(L,0);g.stroke();g.restore()}}
  else{for(let k=0;k<5;k++){const y0=30+k*46+r()*10;g.strokeStyle='rgb(90,90,90)';g.lineWidth=3;g.beginPath();g.moveTo(4,y0);g.lineTo(250,y0+(r()-.5)*10);g.stroke();
    for(let x=8;x<248;x+=3){const v=100+r()*130|0;g.strokeStyle=`rgb(${v},${v},${v})`;g.lineWidth=1.6;const len=(14+r()*10)*(1-x/400);for(const sg of [-1,1]){g.beginPath();g.moveTo(x,y0);g.lineTo(x+len*.5,y0+sg*len);g.stroke()}}}}},false)}
function barkTex(){return tex(64,256,(g,w,h)=>{g.fillStyle='#6a5442';g.fillRect(0,0,w,h);const r=rand(4);for(let i=0;i<260;i++){const x=r()*w,y=r()*h;g.fillStyle=r()<.5?'rgba(30,20,12,.35)':'rgba(190,170,150,.18)';g.fillRect(x,y,1+r()*3,6+r()*30)}})}
function genTree(seed,st){const r=rand(seed),W=[],WN=[],WU=[],L=[],LU=[];const V=THREE.Vector3;
  const seg=(a,b,ra,rb,N)=>{const d=new V().subVectors(b,a);const len=d.length();d.normalize();const u=Math.abs(d.y)<.9?new V(0,1,0):new V(1,0,0);const p=new V().crossVectors(d,u).normalize(),q=new V().crossVectors(d,p);
    for(let k=0;k<N;k++){const a1=k/N*6.283,a2=(k+1)/N*6.283;const n1=p.clone().multiplyScalar(Math.cos(a1)).addScaledVector(q,Math.sin(a1)),n2=p.clone().multiplyScalar(Math.cos(a2)).addScaledVector(q,Math.sin(a2));
      const v1=a.clone().addScaledVector(n1,ra),v2=a.clone().addScaledVector(n2,ra),v3=b.clone().addScaledVector(n2,rb),v4=b.clone().addScaledVector(n1,rb);
      for(const [v,n,uu,vv] of [[v1,n1,k/N,0],[v2,n2,(k+1)/N,0],[v3,n2,(k+1)/N,len],[v1,n1,k/N,0],[v3,n2,(k+1)/N,len],[v4,n1,k/N,len]]){W.push(v.x,v.y,v.z);WN.push(n.x,n.y,n.z);WU.push(uu,vv*.25)}}};
  const card=(c,s,dir)=>{let ax=dir?dir.clone():new V(r()-.5,r()-.5,r()-.5).normalize();let t1=new V().crossVectors(ax,new V(0,1,0));if(t1.lengthSq()<1e-3)t1.set(1,0,0);t1.normalize();const t2=new V().crossVectors(ax,t1).normalize();
    const P=[[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,-1,0,0],[1,1,1,1],[-1,1,0,1]];for(const [a,b2,uu,vv] of P){const v=c.clone().addScaledVector(t1,a*s/2).addScaledVector(t2,b2*s/2);L.push(v.x,v.y,v.z);LU.push(uu,vv)}};
  if(st.conifer){const Ht=10;seg(new V(0,0,0),new V(0,Ht*.55,0),.28,.16,6);seg(new V(0,Ht*.55,0),new V(0,Ht,0),.16,.03,5);
    const lv=st.levels;for(let i=0;i<lv;i++){const t=i/lv,y=Ht*(st.base+(1-st.base)*t),rad=st.rad*Math.pow(1-t,.9)*(.85+r()*.3)+.35;const n=6+(r()*3|0);
      for(let k=0;k<n;k++){const a=k/n*6.283+r()*.8;const dir=new V(Math.cos(a),-st.droop*.6,Math.sin(a)).normalize();const c=new V(0,y,0).addScaledVector(dir,rad*.5);
        card(c,rad*1.05,new V(Math.cos(a)*.3,1,Math.sin(a)*.3).normalize());if(r()<.6)card(c.clone().add(new V(0,.25,0)),rad*.8)}}
    card(new V(0,Ht*.97,0),1.4)}
  else{const grow=(a,dir,len,rad,depth)=>{const b=a.clone().addScaledVector(dir,len);const mid=a.clone().lerp(b,.5).add(new V((r()-.5)*len*.18,0,(r()-.5)*len*.18));
      if(depth<3){seg(a,mid,rad,rad*.86,depth?5:7);seg(mid,b,rad*.86,rad*.72,depth?5:7)}
      if(depth===st.depth-1&&r()<.8)card(mid,st.clump*1.1);if(depth>=st.depth){card(b,st.clump*(.75+r()*.5));card(b.clone().add(new V((r()-.5)*1.2,(r()-.2)*.9,(r()-.5)*1.2)),st.clump*(.8+r()*.4));card(b.clone().add(new V((r()-.5)*.8,(r()-.3)*.8,(r()-.5)*.8)),st.clump*(.7+r()*.4));if(r()<.7)card(mid,st.clump*.75);return}
      const n=st.split[0]+(r()*st.split[1]|0);for(let i=0;i<n;i++){const ang=i/n*6.283+r()*1.3,tilt=st.tilt*(.7+r()*.6);const nd=new V(Math.cos(ang)*Math.sin(tilt),Math.cos(tilt),Math.sin(ang)*Math.sin(tilt));nd.lerp(dir,.3).normalize();nd.y+=st.up;nd.normalize();
        grow(depth===0?a.clone().lerp(b,.85+r()*.15):b,nd,len*st.shrink*(.85+r()*.3),rad*.6,depth+1)}};
    grow(new V(0,0,0),new V((r()-.5)*.1,1,(r()-.5)*.1).normalize(),st.trunk,.34,0)}
  // normalise: base at 0, height 1, crown radius 1
  let maxY=0,maxR=0;for(let i=0;i<L.length;i+=3){maxY=Math.max(maxY,L[i+1]);maxR=Math.max(maxR,Math.hypot(L[i],L[i+2]))}
  const fix=(A)=>{for(let i=0;i<A.length;i+=3){A[i]/=maxR;A[i+1]/=maxY;A[i+2]/=maxR}};fix(W);fix(L);
  let cx=0,cy=0,cz=0;const nL=L.length/3;for(let i=0;i<L.length;i+=3){cx+=L[i];cy+=L[i+1];cz+=L[i+2]}cx/=nL;cy/=nL;cz/=nL;
  const LN=[];for(let i=0;i<L.length;i+=3){const n=new V(L[i]-cx,(L[i+1]-cy)*1.4+.35,L[i+2]-cz).normalize();LN.push(n.x,n.y,n.z)}
  const gw=new THREE.BufferGeometry();gw.setAttribute('position',new THREE.Float32BufferAttribute(W,3));gw.setAttribute('normal',new THREE.Float32BufferAttribute(WN,3));gw.setAttribute('uv',new THREE.Float32BufferAttribute(WU,2));
  const gl=new THREE.BufferGeometry();gl.setAttribute('position',new THREE.Float32BufferAttribute(L,3));gl.setAttribute('normal',new THREE.Float32BufferAttribute(LN,3));gl.setAttribute('uv',new THREE.Float32BufferAttribute(LU,2));
  return {gw,gl,conifer:!!st.conifer}}
const SPECIES=[
  {trunk:3.4,depth:3,split:[3,2],tilt:.95,shrink:.66,up:.05,clump:3.4},   // oak
  {trunk:4.2,depth:3,split:[2,2],tilt:.6,shrink:.72,up:.22,clump:3.2},    // maple
  {trunk:4.6,depth:3,split:[3,1],tilt:.75,shrink:.68,up:.15,clump:3.2},   // sycamore
  {trunk:1.8,depth:3,split:[3,2],tilt:1.0,shrink:.6,up:.02,clump:3.6},    // magnolia / round
  {conifer:true,levels:13,base:.2,rad:3.2,droop:.35},                      // pine
  {conifer:true,levels:16,base:.12,rad:2.6,droop:.55}];                    // spruce / cedar
function buildTrees(){
  const t=D.ltrees||[],n=t.length/4;const r=rand(5);const c=new THREE.Color();
  if(n){const kinds=[];for(let i=0;i<n;i++){const h=hash(t[4*i],t[4*i+1]),ht=t[4*i+2],rad=t[4*i+3];kinds.push(rad<ht*0.17&&h<.5?2:h<.7?0:1)}
    const cnt=[0,0,0];kinds.forEach(k=>cnt[k]++);
    const trunk=inst(new THREE.CylinderGeometry(.5,.7,1,6).translate(0,.5,0),new THREE.MeshLambertMaterial({color:col('#5e4532')}),n);
    const round=new THREE.IcosahedronGeometry(1,1);const cone=new THREE.ConeGeometry(1,1,8);const p1=new THREE.ConeGeometry(1,.55,8).translate(0,-.25,0),p2=new THREE.ConeGeometry(.72,.45,8).translate(0,.1,0),p3=new THREE.ConeGeometry(.45,.35,8).translate(0,.37,0);const pine=mergeGeos([p1,p2,p3]);
    const mats=new THREE.MeshLambertMaterial({color:0xffffff});const crowns=[inst(round,mats,cnt[0]),inst(cone,mats,cnt[1]),inst(pine,mats,cnt[2])];const idx=[0,0,0];
    const PAL=[['#4f8a3a','#5c9a3f','#467d34','#6a9f45','#c9732e','#a8432b','#c9a23a','#b8562e'],['#3b6a32','#2f5a2c','#45743a'],['#2d4d2a','#294627','#33552f']];
    for(let i=0;i<n;i++){const x=t[4*i],y=t[4*i+1],ht=t[4*i+2],rad=t[4*i+3],z=-y,gy=H(x,y)-0.2,kd=kinds[i],j=idx[kd]++,ry=r()*6.28;const tw=Math.max(.18,Math.min(.6,ht*.018));
      setM(trunk,i,x,gy,z,ry,tw,ht*(kd===0?.42:.3),tw);
      if(kd===0){const ch=Math.max(rad*.9,ht*.33);setM(crowns[0],j,x,gy+ht-ch,z,ry,rad,ch,rad)}else if(kd===1){const ch=ht*.75;setM(crowns[1],j,x,gy+ht-ch/2,z,ry,rad*.85,ch,rad*.85)}else{const ch=ht*.8;setM(crowns[2],j,x,gy+ht-ch*.62,z,ry,rad*1.05,ch,rad*1.05)}
      const pal=PAL[kd];const fall=kd===0&&r()<.3;const tint=fall?pal[4+(r()*4|0)]:pal[(r()*(kd?3:4))|0];c.copy(col(tint));crowns[kd].setColorAt(j,c);
      const hh=hash(y,x);const sp=kd===0?(hh<.4?0:hh<.7?1:2):kd===1?(hh<.6?3:5):(hh<.6?4:5);
      TREES.list.push({x,y,gy,ht,rad,ry,sp,tint,kd,j,i})}
    crowns.forEach(m=>{if(m.instanceColor)m.instanceColor.needsUpdate=true});
    TREES.far={trunk,crowns};
    // keep a copy of each far matrix so trees can be swapped back in
    TREES.saved={trunk:trunk.instanceMatrix.array.slice(),crowns:crowns.map(m=>m.instanceMatrix.array.slice())};
    // detailed near trees
    const cap=S.quality==='low'||isTouch?220:650;TREES.cap=cap;const lt=[leafTex(0),leafTex(1)],bark=barkTex();
    const woodM=new THREE.MeshLambertMaterial({map:bark});
    SPECIES.forEach((st,k)=>{const g=genTree(77+k*13,st);const lm=new THREE.MeshLambertMaterial({map:lt[g.conifer?1:0],alphaTest:.45,side:THREE.DoubleSide});
      const w=inst(g.gw,woodM,cap),l=inst(g.gl,lm,cap);l.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:lm.map,alphaTest:.45});
      l.setColorAt(0,c.set(0xffffff));for(const m of [w,l]){m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.count=0}TREES.near.push({w,l})})}
  const sh=D.props&&D.props.shrubs;if(sh&&sh.length){const ns=sh.length/2;const m=inst(new THREE.IcosahedronGeometry(1,0),new THREE.MeshLambertMaterial({color:0xffffff}),ns);const SP=['#3e6b33','#355f2c','#4a7a3a','#2f5527','#5b7f3b'];
    for(let i=0;i<ns;i++){const x=sh[2*i],y=sh[2*i+1],s2=.7+r()*.5;setM(m,i,x,H(x,y)+.35*s2,-y,r()*6,s2*1.1,s2*.75,s2*1.1);m.setColorAt(i,c.copy(col(SP[(r()*SP.length)|0])))}m.instanceColor.needsUpdate=true}
}
const _tc=new THREE.Color();
function updateTreeLOD(fx,fy){
  if(!TREES.list.length)return;const R=S.quality==='low'||isTouch?75:120,R2=R*R;
  const cand=[];for(const tr of TREES.list){const d=(tr.x-fx)**2+(tr.y-fy)**2;if(d<R2)cand.push([d,tr])}
  cand.sort((a,b)=>a[0]-b[0]);const pick=new Set();const per=TREES.near.map(()=>0);
  for(const [,tr] of cand){if(pick.size>=TREES.cap)break;if(per[tr.sp]>=TREES.cap)continue;pick.add(tr)}
  const F=TREES.far,SV=TREES.saved;let farDirty=false;
  for(const tr of TREES.used)if(!pick.has(tr)){F.trunk.instanceMatrix.array.set(SV.trunk.subarray(tr.i*16,tr.i*16+16),tr.i*16);F.crowns[tr.kd].instanceMatrix.array.set(SV.crowns[tr.kd].subarray(tr.j*16,tr.j*16+16),tr.j*16);farDirty=true}
  for(const tr of pick)if(!TREES.used.has(tr)){F.trunk.setMatrixAt(tr.i,ZERO);F.crowns[tr.kd].setMatrixAt(tr.j,ZERO);farDirty=true}
  if(farDirty){F.trunk.instanceMatrix.needsUpdate=true;F.crowns.forEach(m=>m.instanceMatrix.needsUpdate=true)}
  TREES.used=pick;const k=TREES.near.map(()=>0);
  for(const tr of pick){const N=TREES.near[tr.sp],q=k[tr.sp]++;setM(N.w,q,tr.x,tr.gy,-tr.y,tr.ry,tr.rad,tr.ht,tr.rad);setM(N.l,q,tr.x,tr.gy,-tr.y,tr.ry,tr.rad,tr.ht,tr.rad);N.l.setColorAt(q,_tc.copy(col(tr.tint)).multiplyScalar(1.6))}
  TREES.near.forEach((N,s2)=>{N.w.count=N.l.count=k[s2];N.w.instanceMatrix.needsUpdate=N.l.instanceMatrix.needsUpdate=true;if(N.l.instanceColor)N.l.instanceColor.needsUpdate=true});
}
let beacons=[];
function buildBeacons(){const geo=new THREE.CylinderGeometry(1.4,3.2,140,16,1,true);const bc=document.createElement('canvas');bc.width=4;bc.height=128;const bg=bc.getContext('2d'),gr=bg.createLinearGradient(0,0,0,128);gr.addColorStop(0,'#000');gr.addColorStop(.55,'#595959');gr.addColorStop(1,'#fff');bg.fillStyle=gr;bg.fillRect(0,0,4,128);const bt=new THREE.CanvasTexture(bc);
  D.landmarks.forEach(l=>{const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:col('#ff8200'),alphaMap:bt,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide,fog:false}));m.position.set(l.x,H(l.x,l.y)+70,-l.y);m.renderOrder=90;scene.add(m);beacons.push(m)});refreshBeacons()}
function refreshBeacons(){if(!D)return;D.landmarks.forEach((l,i)=>{beacons[i].visible=!document.body.classList.contains('photo')&&(!visited.has(l.n)||target===i)})}

/* ---------- people, traffic, boats, game day ---------- */
const routeCache={};
function route(ri){if(routeCache[ri])return routeCache[ri];const f=densify(D.roads[ri][1],4),n=f.length/2,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(f[2*i]-f[2*i-2],f[2*i+1]-f[2*i-1]));return routeCache[ri]={f,cum,len:cum[n-1],w:D.rw[D.roads[ri][0]]}}
function along(R,s,st){let k=st.k||0;const c=R.cum;while(k<c.length-2&&c[k+1]<s)k++;while(k>0&&c[k]>s)k--;st.k=k;const t=(s-c[k])/((c[k+1]-c[k])||1);const f=R.f;const ax=f[2*k],ay=f[2*k+1],bx=f[2*k+2],by=f[2*k+3];return [ax+(bx-ax)*t,ay+(by-ay)*t,bx-ax,by-ay]}
const PEOPLE=[],PM={},MAXP=520;
function buildPeople(){
  const mk=(g,n)=>{const m=inst(g,new THREE.MeshLambertMaterial({color:0xffffff}),n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return m};
  const legG=new THREE.BoxGeometry(.17,.86,.2).translate(0,-.43,0),armG=new THREE.BoxGeometry(.12,.6,.14).translate(0,-.3,0);
  PM.torso=mk(new THREE.BoxGeometry(.46,.62,.26),MAXP);PM.head=mk(new THREE.BoxGeometry(.27,.3,.27),MAXP);PM.hair=mk(new THREE.BoxGeometry(.29,.1,.29),MAXP);
  PM.legL=mk(legG,MAXP);PM.legR=mk(legG,MAXP);PM.armL=mk(armG,MAXP);PM.armR=mk(armG,MAXP);
  const r=rand(41),SH=['#ff8200','#ff8200','#ff8200','#f4f4f4','#58595b','#1f2a44','#7a2e2e','#3a6b8c','#2e6b3a','#e0c060'],PA=['#2f3e5c','#3d5a80','#2a2a2a','#c8b58e','#6b6f74','#9aa2ab'],SK=['#f3d5bd','#e0b48f','#c68e62','#8d5a3b','#5c3a24'],HA=['#1d1a18','#5a3a22','#d8b46a','#a8482a','#2b2420'];
  const c=new THREE.Color();
  for(let i=0;i<MAXP;i++){const p={i,ri:-1,s:0,dir:1,sp:1.1+r()*0.6,off:(r()-.5)*1.1,ph:r()*6,st:{},on:false,x:0,y:0,h:0,stat:false};PEOPLE.push(p);
    const sh=col(SH[(r()*SH.length)|0]),pa=col(PA[(r()*PA.length)|0]),sk=col(SK[(r()*SK.length)|0]),ha=col(HA[(r()*HA.length)|0]);
    PM.torso.setColorAt(i,sh);PM.armL.setColorAt(i,sh);PM.armR.setColorAt(i,sh);PM.legL.setColorAt(i,pa);PM.legR.setColorAt(i,pa);PM.head.setColorAt(i,sk);PM.hair.setColorAt(i,ha);for(const k in PM)PM[k].setMatrixAt(i,ZERO)}
  for(const k in PM)PM[k].instanceColor.needsUpdate=true;
}
let tents=null,TENTS=[];
function buildTents(){if(!NEY)return;const fc=D.special.neyland.field,r=rand(17),T2=[];const tr=D.ltrees||[];
  for(let i=0;i<tr.length&&T2.length<80;i+=4){const d=Math.hypot(tr[i]-fc[0],tr[i+1]-fc[1]);if(d<150||d>720||r()>.5)continue;const a=r()*6.28,x=tr[i]+Math.cos(a)*5,y=tr[i+1]+Math.sin(a)*5;if(blocked(x,y,2.4)||H(x,y)<0.8)continue;if(T2.some(t=>Math.hypot(t[0]-x,t[1]-y)<7))continue;T2.push([x,y,r()*1.5])}
  TENTS=T2;const n=T2.length;const canopy=inst(new THREE.ConeGeometry(2.6,1.1,4),new THREE.MeshLambertMaterial({color:0xffffff}),n),legs=inst(new THREE.CylinderGeometry(.04,.04,2.2,4),new THREE.MeshLambertMaterial({color:col('#d8d8d8')}),n*4);
  T2.forEach(([x,y,a],i)=>{const g=H(x,y);setM(canopy,i,x,g+2.75,-y,a+Math.PI/4);canopy.setColorAt(i,col(i%2?'#ff8200':'#f4f4f4'));for(let k=0;k<4;k++){const b=a+k*Math.PI/2+Math.PI/4,lx=x+Math.cos(b)*1.75,ly=y+Math.sin(b)*1.75;setM(legs,i*4+k,lx,H(lx,ly)+1.1,-ly)}});
  canopy.instanceColor.needsUpdate=true;tents=[canopy,legs];tents.forEach(m=>m.visible=false)}
function assignPeople(){
  const walk=D.props.walk||[];const fc=D.special.neyland?D.special.neyland.field:[0,0];const nearN=walk.filter(ri=>{const f=D.roads[ri][1];return Math.hypot(f[0]-fc[0],f[1]-fc[1])<700});
  const n=!S.life?0:S.gameday?MAXP:(S.quality==='high'?170:80);const r=rand(77);
  PEOPLE.forEach((p,i)=>{p.on=i<n;p.stat=false;p.st={};if(!p.on)return;
    if(S.gameday&&i>=150&&TENTS.length&&i%3===0){const t=TENTS[(r()*TENTS.length)|0];const a=r()*6.28,d=2+r()*2.5;p.stat=true;p.x=t[0]+Math.cos(a)*d;p.y=t[1]+Math.sin(a)*d;p.h=a+Math.PI;return}
    const pool=S.gameday&&i>=100&&nearN.length?nearN:walk;p.ri=pool[(r()*pool.length)|0];const R=route(p.ri);p.s=r()*R.len;p.dir=r()<.5?1:-1});
  for(const k in PM){for(let i=0;i<MAXP;i++)PM[k].setMatrixAt(i,ZERO);PM[k].instanceMatrix.needsUpdate=true}
  if(tents)tents.forEach(m=>m.visible=S.gameday);
  if(standsMat){standsMat.map=S.gameday?crowdTex:plainTex;standsMat.needsUpdate=true}
}
const _b=new THREE.Matrix4(),_l=new THREE.Matrix4(),_r=new THREE.Matrix4();
function partM(mesh,i,tx,ty,rx){_l.makeRotationX(rx);_l.setPosition(tx,ty,0);_r.multiplyMatrices(_b,_l);mesh.setMatrixAt(i,_r)}
function updatePeople(dt){
  if(!PM.torso)return;
  for(const p of PEOPLE){if(!p.on)continue;let x,y,h,mv=true;
    if(p.stat){x=p.x;y=p.y;h=p.h;mv=false}
    else{const R=route(p.ri);const dp=Math.hypot(p.x-pl.x,p.y-pl.y);const step=dp<1.3?0:p.sp*dt*p.dir;p.s+=step;if(p.s>R.len){p.s=R.len;p.dir=-1}if(p.s<0){p.s=0;p.dir=1}
      const a=along(R,p.s,p.st);const l=Math.hypot(a[2],a[3])||1;const off=p.off*Math.min(1,R.w/2.4)*p.dir;x=a[0]+a[3]/l*off;y=a[1]-a[2]/l*off;h=Math.atan2(a[2]*p.dir,-a[3]*p.dir);p.x=x;p.y=y;mv=step!==0}
    const far=Math.abs(x-pl.x)>260||Math.abs(y-pl.y)>260;
    if(far){if(!p.hid){for(const k in PM)PM[k].setMatrixAt(p.i,ZERO);p.hid=true}continue}p.hid=false;
    if(mv)p.ph+=dt*p.sp*4.4;const sw=mv?Math.sin(p.ph)*.55:Math.sin(t*1.3+p.i)*.05;
    _p.set(x,H(x,y),-y);_q.setFromEuler(_e.set(0,h,0));_s.set(1,1,1);_b.compose(_p,_q,_s);
    partM(PM.torso,p.i,0,1.22,0);partM(PM.head,p.i,0,1.7,0);partM(PM.hair,p.i,0,1.88,0);partM(PM.legL,p.i,-.11,.9,sw);partM(PM.legR,p.i,.11,.9,-sw);partM(PM.armL,p.i,-.3,1.5,-sw*.8);partM(PM.armR,p.i,.3,1.5,sw*.8)}
  for(const k in PM)PM[k].instanceMatrix.needsUpdate=true;
}
const CARS=[],CM={},MAXC=48;
function buildCars(){const mk=(g,n,m)=>{const x=inst(g,m||new THREE.MeshLambertMaterial({color:0xffffff}),n);x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return x};
  CM.body=mk(new THREE.BoxGeometry(1.86,.72,4.4),MAXC);CM.cab=mk(new THREE.BoxGeometry(1.66,.62,2.3),MAXC,new THREE.MeshPhongMaterial({color:col('#27313b'),specular:col('#8899aa'),shininess:80}));
  CM.wheel=mk(new THREE.CylinderGeometry(.36,.36,.26,10).rotateZ(Math.PI/2),MAXC*4,new THREE.MeshLambertMaterial({color:col('#1b1b1b')}));
  const hl=new THREE.MeshLambertMaterial({color:col('#e8e6dc'),emissive:0}),tl=new THREE.MeshLambertMaterial({color:col('#7a1a1a'),emissive:0});NIGHTMATS.push([hl,col('#fff3d0'),3],[tl,col('#ff2a1a'),2.2]);
  CM.hl=mk(new THREE.BoxGeometry(.32,.16,.06),MAXC*2,hl);CM.tl=mk(new THREE.BoxGeometry(.32,.14,.06),MAXC*2,tl);CM.hl.castShadow=CM.tl.castShadow=false;
  const r=rand(55),PAL=['#c9ccd1','#1d1f22','#f2f2f2','#8a1f1f','#2b4a7a','#6f7378','#ff8200','#3b5d3a','#d6c7a1','#4b4f56'];
  for(let i=0;i<MAXC;i++){CARS.push({i,ri:-1,s:0,dir:1,sp:9+r()*5,st:{},on:false,gy:0,v:0});CM.body.setColorAt(i,col(PAL[(r()*PAL.length)|0]))}CM.body.instanceColor.needsUpdate=true;
  for(const k in CM){const m=CM[k];for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO)}}
function assignCars(){const dr=D.props.drive||[];const n=!S.life?0:S.quality==='high'?MAXC:22;const r=rand(13);
  CARS.forEach((c,i)=>{c.on=i<n;c.st={};if(!c.on)return;c.ri=dr[(r()*dr.length)|0];const R=route(c.ri);c.s=r()*R.len;c.dir=r()<.5?1:-1;c.v=c.sp;const a=along(R,c.s,c.st);c.gy=H(a[0],a[1])});
  for(const k in CM){const m=CM[k];for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO);m.instanceMatrix.needsUpdate=true}}
let carNear=1e9;
let SGRID=null;function redAhead(x,y,fx,fy){const L=D.props.signals;if(!L||!SIG.r)return false;if(!SGRID){SGRID={};L.forEach((q,i)=>{const k=Math.floor(q[0]/30)+','+Math.floor(q[1]/30);(SGRID[k]=SGRID[k]||[]).push(i)})}
  const st=SIG.phase,gx=Math.floor(x/30),gy=Math.floor(y/30);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const i of SGRID[(gx+a)+','+(gy+b)]||[]){const q=L[i];if(q[4]*fx+q[5]*fy>-0.75)continue;const dx=q[0]-x,dy=q[1]-y,ah=dx*fx+dy*fy,sd=Math.abs(dx*fy-dy*fx);if(ah<3||ah>20||sd>q[6]+4)continue;
    const mine=q[7]===0?(st<2?st:2):(st>=2?st-2:2);if(mine===2||(mine===1&&ah>9))return true}return false}
function updateCars(dt){if(!CM.body)return;carNear=1e9;const dr=D.props.drive;
  for(const c of CARS){if(!c.on)continue;const R=route(c.ri);let a=along(R,c.s,c.st);const l=Math.hypot(a[2],a[3])||1;const fx=a[2]/l*c.dir,fy=a[3]/l*c.dir;
    const lane=R.w/4;const x=a[0]+fy*lane,y=a[1]-fx*lane;const dx=pl.x-x,dy=pl.y-y;const ahead=dx*fx+dy*fy,side=Math.abs(dx*fy-dy*fx);const dist=Math.hypot(dx,dy);carNear=Math.min(carNear,dist);
    let want=(ahead>0&&ahead<9&&side<2.2)||redAhead(x,y,fx,fy)?0:c.sp;for(const o of CARS){if(o===c||!o.on||o.ri!==c.ri||o.dir!==c.dir)continue;const g=(o.s-c.s)*c.dir;if(g>0&&g<7.5){want=0;break}}c.v+=(want-c.v)*Math.min(1,dt*(want<c.v?4:1));c.s+=c.v*dt*c.dir;
    if(c.s>R.len||c.s<0){if(dist>180){c.ri=dr[(Math.random()*dr.length)|0];const R2=route(c.ri);c.dir=Math.random()<.5?1:-1;c.s=c.dir>0?0:R2.len;c.st={}}else{c.dir=-c.dir;c.s=clamp(c.s,0,R.len)}}
    if(Math.abs(dx)>420||Math.abs(dy)>420){if(!c.hid){for(const k in CM){const m=CM[k],per=m.count/MAXC;for(let q=0;q<per;q++)m.setMatrixAt(c.i*per+q,ZERO)}c.hid=true}continue}c.hid=false;
    c.gy+=(groundAt(x,y,c.gy)-c.gy)*Math.min(1,dt*8);const hd=Math.atan2(fx,-fy);_p.set(x,c.gy,-y);_q.setFromEuler(_e.set(0,hd,0));_s.set(1,1,1);_b.compose(_p,_q,_s);
    partM(CM.body,c.i,0,.72,0);partM(CM.cab,c.i,0,1.36,0);
    const W4=[[-.9,.36,1.35],[.9,.36,1.35],[-.9,.36,-1.35],[.9,.36,-1.35]];W4.forEach(([wx,wy,wz],k)=>{_l.makeTranslation(wx,wy,wz);_r.multiplyMatrices(_b,_l);CM.wheel.setMatrixAt(c.i*4+k,_r)});
    for(const [k,z] of [['hl',2.21],['tl',-2.21]])for(const s of [-1,1]){_l.makeTranslation(s*.62,.82,z);_r.multiplyMatrices(_b,_l);CM[k].setMatrixAt(c.i*2+(s>0?1:0),_r)}}
  for(const k in CM)CM[k].instanceMatrix.needsUpdate=true}
/* ---------- KAT buses (real GTFS routes and stops) ---------- */
const BUSES=[],BM={},MAXB=40;let BUSL=[];
function busLine(o){if(o.R)return o.R;const f=densify(o.f,4),n=f.length/2,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(f[2*i]-f[2*i-2],f[2*i+1]-f[2*i-1]));return o.R={f,cum,len:cum[n-1]}}
function buildBuses(){if(!D.bus)return;BUSL=D.bus.lines;const mk=(g,n,m)=>{const x=inst(g,m||new THREE.MeshLambertMaterial({color:0xffffff}),n);x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return x};
  BM.body=mk(new THREE.BoxGeometry(2.55,2.55,12),MAXB,new THREE.MeshLambertMaterial({color:col('#eef0f2')}));
  BM.band=mk(new THREE.BoxGeometry(2.6,.55,11.4),MAXB);
  BM.win=mk(new THREE.BoxGeometry(2.6,.95,10.2),MAXB,new THREE.MeshPhongMaterial({color:col('#1d262f'),specular:col('#9aaabb'),shininess:90}));
  BM.wind=mk(new THREE.BoxGeometry(2.3,1.35,.06),MAXB,BM.win.material);
  BM.roof=mk(new THREE.BoxGeometry(1.9,.32,5),MAXB,new THREE.MeshLambertMaterial({color:col('#c9cdd1')}));
  const dm=new THREE.MeshLambertMaterial({color:col('#3a2a10'),emissive:col('#ff9a1a'),emissiveIntensity:.9});BM.dest=mk(new THREE.BoxGeometry(1.9,.3,.05),MAXB,dm);BM.dest.castShadow=false;
  BM.wheel=mk(new THREE.CylinderGeometry(.5,.5,.32,12).rotateZ(Math.PI/2),MAXB*4,new THREE.MeshLambertMaterial({color:col('#1b1b1b')}));
  for(let i=0;i<MAXB;i++)BUSES.push({i,on:false,li:0,s:0,v:0,st:{},wait:0,next:0,gy:0});
  for(const k in BM){const m=BM[k];for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO)}
  buildBusStops()}
function assignBuses(){if(!BM.body)return;const want=[];
  BUSL.forEach((o,li)=>{if(o.g&&!S.gameday)return;if(!S.life)return;const per=o.g?2:Math.max(1,Math.min(3,Math.round(o.L/1300*o.tr/30)));for(let k=0;k<per;k++)want.push([li,(k+.5)/per])});
  BUSES.forEach((b,i)=>{b.on=i<want.length&&i<MAXB;b.st={};b.wait=0;if(!b.on)return;b.li=want[i][0];const o=BUSL[b.li],R=busLine(o);b.s=R.len*want[i][1];b.v=8;b.next=nextStop(o,b.s);const a=along(R,b.s,b.st);b.gy=H(a[0],a[1]);BM.band.setColorAt(i,col(o.c))});
  if(BM.band.instanceColor)BM.band.instanceColor.needsUpdate=true;
  for(const k in BM){const m=BM[k];for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO);m.instanceMatrix.needsUpdate=true}}
function nextStop(o,s){for(let k=0;k<o.st.length;k++)if(o.st[k][0]>s+1)return k;return o.st.length}
function updateBuses(dt){if(!BM.body)return;
  for(const b of BUSES){if(!b.on)continue;const o=BUSL[b.li],R=busLine(o);
    const ns=b.next<o.st.length?o.st[b.next][0]:1e9;const toStop=ns-b.s;
    let a=along(R,b.s,b.st);const l=Math.hypot(a[2],a[3])||1;const fx=a[2]/l,fy=a[3]/l;const x=a[0]+fy*1.9,y=a[1]-fx*1.9;
    const dx=pl.x-x,dy=pl.y-y,ahead=dx*fx+dy*fy,side=Math.abs(dx*fy-dy*fx);
    let want=10.5;if(b.wait>0){b.wait-=dt;want=0;if(b.wait<=0)b.next++}else if(toStop<22)want=Math.max(1.2,toStop*.5);
    if(ahead>0&&ahead<13&&side<2.4)want=0;if(b.wait<=0&&redAhead(x,y,fx,fy))want=0;
    for(const c of BUSES){if(c===b||!c.on||c.li!==b.li)continue;const g=c.s-b.s;if(g>0&&g<16)want=0}
    b.v+=(want-b.v)*Math.min(1,dt*(want<b.v?2.5:.8));b.s+=b.v*dt;
    if(b.wait<=0&&toStop<1.2&&b.next<o.st.length){b.wait=8+Math.random()*6;b.s=ns}
    if(b.s>=R.len){b.s=0;b.st={};b.next=nextStop(o,0)}
    const hide=Math.abs(dx)>460||Math.abs(dy)>460;
    if(hide){if(!b.hid){for(const k in BM){const m=BM[k],per=m.count/MAXB;for(let q=0;q<per;q++)m.setMatrixAt(b.i*per+q,ZERO)}b.hid=true}continue}b.hid=false;
    b.gy+=(groundAt(x,y,b.gy)-b.gy)*Math.min(1,dt*6);const hd=Math.atan2(fx,-fy);_p.set(x,b.gy,-y);_q.setFromEuler(_e.set(0,hd,0));_s.set(1,1,1);_b.compose(_p,_q,_s);
    const pz=(m,x,y,z)=>{_l.makeTranslation(x,y,z);_r.multiplyMatrices(_b,_l);m.setMatrixAt(b.i,_r)};pz(BM.body,0,1.75,0);pz(BM.band,0,.95,0);pz(BM.win,0,2.05,-.4);pz(BM.wind,0,2.0,6.0);pz(BM.roof,0,3.13,-1);pz(BM.dest,0,2.86,6.04);
    [[-1.1,.5,3.9],[1.1,.5,3.9],[-1.1,.5,-3.4],[1.1,.5,-3.4]].forEach(([wx,wy,wz],k)=>{_l.makeTranslation(wx,wy,wz);_r.multiplyMatrices(_b,_l);BM.wheel.setMatrixAt(b.i*4+k,_r)})}
  for(const k in BM)BM[k].instanceMatrix.needsUpdate=true}
let STOPS=[];
function buildBusStops(){const SL=D.bus.stops;if(!SL.length)return;const n=SL.length,cols=8,rows=Math.ceil(n/cols);
  const t=tex(cols*128,rows*192,(g)=>{for(let k=0;k<n;k++){const cx=(k%cols)*128,cy=((k/cols)|0)*192;g.fillStyle='#0d3a78';g.fillRect(cx,cy,128,192);g.fillStyle='#ffffff';g.fillRect(cx+6,cy+6,116,54);
      g.fillStyle='#0d3a78';g.font='800 44px "Barlow Condensed",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('KAT',cx+64,cy+35);
      g.fillStyle='#ffffff';g.font='600 22px "Barlow Condensed",sans-serif';g.fillText('BUS STOP',cx+64,cy+80);
      const rs=SL[k][3];g.font='800 26px "Barlow Condensed",sans-serif';for(let j=0;j<Math.min(rs.length,6);j++){const bx=cx+8+(j%3)*38,by=cy+104+((j/3)|0)*40;g.fillStyle='#ffffff';g.fillRect(bx,by,36,34);g.fillStyle='#0d3a78';g.fillText(rs[j],bx+18,by+18)}}},false);
  const pos=[],uv=[],pole=inst(new THREE.CylinderGeometry(.045,.045,3,6),new THREE.MeshLambertMaterial({color:col('#8d939a')}),n);
  SL.forEach((s,k)=>{let x=s[0],y=s[1],dx=1,dy=0,bd=1e9,px=0,py=0;
    for(const o of BUSL){const f=o.f;for(let i=0;i<f.length-2;i+=2){const ax=f[i],ay=f[i+1],ex=f[i+2]-ax,ey=f[i+3]-ay,l2=ex*ex+ey*ey||1;const tt=clamp(((x-ax)*ex+(y-ay)*ey)/l2,0,1);const d=Math.hypot(ax+ex*tt-x,ay+ey*tt-y);if(d<bd){bd=d;px=ax+ex*tt;py=ay+ey*tt;const L=Math.sqrt(l2);dx=ex/L;dy=ey/L}}}
    if(bd<5.5){let nx=x-px,ny=y-py,nl=Math.hypot(nx,ny);if(nl<.3){nx=dy;ny=-dx;nl=1}x=px+nx/nl*5.5;y=py+ny/nl*5.5}
    const gy=H(x,y);STOPS.push([x,y,s[2],s[3]]);_p.set(x,gy+1.5,-y);_q.identity();_s.set(1,1,1);_m.compose(_p,_q,_s);pole.setMatrixAt(k,_m);
    const u0=(k%cols)/cols,u1=u0+1/cols,v1=1-((k/cols)|0)/rows,v0=v1-1/rows;const w=.32,hh=.48,cy=gy+2.55;
    for(const sd of [1,-1]){const ox=dx*.06*sd,oy=dy*.06*sd;const ex=-dy*w*sd,ey=dx*w*sd;  // plate faces along road
      const A=[x+ox-ex,y+oy-ey],Bq=[x+ox+ex,y+oy+ey];
      pos.push(A[0],cy-hh,-A[1],Bq[0],cy-hh,-Bq[1],Bq[0],cy+hh,-Bq[1],A[0],cy-hh,-A[1],Bq[0],cy+hh,-Bq[1],A[0],cy+hh,-A[1]);uv.push(u0,v0,u1,v0,u1,v1,u0,v0,u1,v1,u0,v1)}});
  pole.instanceMatrix.needsUpdate=true;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:t,side:THREE.DoubleSide}));m.castShadow=true;scene.add(m)}

function buildWalkwaySign(){const pw=D.roads.find(r=>r[3]==='Pedestrian Walkway'&&r[4]),pf=D.roads.filter(r=>r[3]==='Phillip Fulmer Way');if(!pw||!pf.length)return;
  const f=pw[1],hs=pw[4],w=pw[5]||D.rw[pw[0]];let best=null;
  for(let i=0;i<f.length-2;i+=2)for(const r of pf){const g=r[1];for(let j=0;j<g.length-2;j+=2){const ax=f[i],ay=f[i+1],bx=f[i+2],by=f[i+3],cx=g[j],cy=g[j+1],dx=g[j+2],dy=g[j+3];
    const den=(bx-ax)*(dy-cy)-(by-ay)*(dx-cx);if(Math.abs(den)<1e-9)continue;const t=((cx-ax)*(dy-cy)-(cy-ay)*(dx-cx))/den,u=((cx-ax)*(by-ay)-(cy-ay)*(bx-ax))/den;
    if(t>=0&&t<=1&&u>=0&&u<=1){best=[ax+(bx-ax)*t,ay+(by-ay)*t,bx-ax,by-ay,hs[i/2]+(hs[i/2+1]-hs[i/2])*t]}}}
  if(!best)return;const [x,y,ex,ey,h]=best,l=Math.hypot(ex,ey),tx=ex/l,ty=ey/l,nx=ty,ny=-tx;
  const t=tex(2048,96,(g,W,Hh)=>{g.fillStyle='#3b3026';g.font='700 84px Georgia,"Times New Roman",serif';g.textAlign='center';g.textBaseline='middle';if('letterSpacing' in g)g.letterSpacing='14px';g.fillText('UNIVERSITY  OF  TENNESSEE',W/2,Hh/2+4)},false);
  const m=new THREE.MeshLambertMaterial({map:t,transparent:true,alphaTest:.4,side:THREE.DoubleSide});const L=19,y0=h+0.12,y1=h+0.86;
  for(const sd of [1,-1]){const ox=x+nx*sd*(w/2+0.06),oy=y+ny*sd*(w/2+0.06);const dir=sd>0?1:-1;const A=[ox-tx*L/2*dir,oy-ty*L/2*dir],B=[ox+tx*L/2*dir,oy+ty*L/2*dir];
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([A[0],y0,-A[1],B[0],y0,-B[1],B[0],y1,-B[1],A[0],y0,-A[1],B[0],y1,-B[1],A[0],y1,-A[1]],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));g.computeVertexNormals();scene.add(new THREE.Mesh(g,m))}}
function buildLetters(){const L=D.props.letters||[];for(const [x,y,a,hh,w,text,colr,por] of L){const nx=Math.sin(a),ny=Math.cos(a),tx=-ny,ty=nx,gy=H(x,y);
  const t=tex(2048,128,(g,W,Hh)=>{g.fillStyle=colr;g.font='600 92px Georgia,"Times New Roman",serif';g.textAlign='center';g.textBaseline='middle';if('letterSpacing' in g)g.letterSpacing='10px';g.fillText(text,W/2,Hh/2+5,W-40)},false);
  const ht=w*128/2048,cy=gy+hh,ox=x+nx*.05,oy=y+ny*.05;const A=[ox-tx*w/2,oy-ty*w/2],B=[ox+tx*w/2,oy+ty*w/2];
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([A[0],cy-ht/2,-A[1],B[0],cy-ht/2,-B[1],B[0],cy+ht/2,-B[1],A[0],cy-ht/2,-A[1],B[0],cy+ht/2,-B[1],A[0],cy+ht/2,-A[1]],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));g.computeVertexNormals();
  scene.add(new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:t,transparent:true,alphaTest:.4,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})));
  if(por){const m=new THREE.MeshLambertMaterial({color:col('#ece7dc')}),cg=new THREE.CylinderGeometry(.32,.36,4.6,14),cols=inst(cg,m,4);const top=gy+4.6;
    for(let k=0;k<4;k++){const s=(k-1.5)*2.6;_p.set(x+tx*s+nx*2.2,gy+2.3,-(y+ty*s+ny*2.2));_q.identity();_s.set(1,1,1);_m.compose(_p,_q,_s);cols.setMatrixAt(k,_m)}cols.instanceMatrix.needsUpdate=true;
    const sl=new THREE.Mesh(new THREE.BoxGeometry(10.6,.7,3),m);sl.position.set(x+nx*1.5,top+.35,-(y+ny*1.5));sl.rotation.y=Math.atan2(nx,-ny);sl.castShadow=true;scene.add(sl)}}}
/* ---------- strip furniture: pole signs and traffic signals ---------- */
function buildPylons(){const L=D.props.pylons||[];if(!L.length)return;const cols=4,rows=Math.ceil(L.length/cols),CW=512,CH=256;
  const PAL=[['#c8102e','#ffffff'],['#ffd100','#1d1d1d'],['#0b4ea2','#ffffff'],['#1f7a3a','#ffffff'],['#f4f1ea','#b8202a'],['#232323','#ffc72c'],['#e35205','#ffffff']];
  const t=tex(cols*CW,rows*CH,(g)=>{L.forEach((s,k)=>{const cx=(k%cols)*CW,cy=((k/cols)|0)*CH;let h=0;for(const ch of s[3])h=(h*31+ch.charCodeAt(0))|0;const p=CHAIN[s[3]]||PAL[Math.abs(h)%PAL.length];
    g.fillStyle=p[0];g.fillRect(cx,cy,CW,CH);g.strokeStyle=p[1];g.lineWidth=10;g.strokeRect(cx+14,cy+14,CW-28,CH-28);g.fillStyle=p[1];g.textAlign='center';g.textBaseline='middle';
    const words=s[3].split(' ');let l1=s[3],l2='';if(s[3].length>11&&words.length>1){const m=Math.ceil(words.length/2);l1=words.slice(0,m).join(' ');l2=words.slice(m).join(' ')}
    g.font='800 '+(l2?74:96)+'px "Barlow Condensed",sans-serif';if(l2){g.fillText(l1,cx+CW/2,cy+CH/2-42,CW-60);g.fillText(l2,cx+CW/2,cy+CH/2+44,CW-60)}else g.fillText(l1,cx+CW/2,cy+CH/2+4,CW-60)})},false);
  const pm=inst(new THREE.CylinderGeometry(.16,.2,1,8).translate(0,.5,0),new THREE.MeshLambertMaterial({color:col('#5a5d61')}),L.length*2);
  const pos=[],uv=[];L.forEach(([x,y,a],k)=>{const gy=H(x,y),W=3.2,Hh=1.6,top=gy+7.2,c=Math.cos(a),s2=Math.sin(a);
    for(const sd of [-1,1]){const px=x+c*sd*1.1,py=y-s2*sd*1.1;_p.set(px,gy,-py);_q.identity();_s.set(1,top-Hh-gy+0.2,1);_m.compose(_p,_q,_s);pm.setMatrixAt(k*2+(sd>0?1:0),_m)}
    const u0=(k%cols)/cols,u1=u0+1/cols,v1=1-((k/cols)|0)/rows,v0=v1-1/rows;const ex=c*W/2,ey=s2*W/2,nx=s2*0.18,ny=-c*0.18;
    for(const sd of [1,-1]){const ox=x+nx*sd,oy=y+ny*sd;const A=[ox-ex*sd,oy-ey*sd],B=[ox+ex*sd,oy+ey*sd];
      pos.push(A[0],top-Hh,-A[1],B[0],top-Hh,-B[1],B[0],top,-B[1],A[0],top-Hh,-A[1],B[0],top,-B[1],A[0],top,-A[1]);uv.push(u0,v0,u1,v0,u1,v1,u0,v0,u1,v1,u0,v1)}
    const bx=new THREE.Mesh(new THREE.BoxGeometry(W+0.12,Hh+0.12,0.34),new THREE.MeshLambertMaterial({color:col('#3b3e42')}));bx.position.set(x,top-Hh/2,-y);bx.rotation.y=a;bx.castShadow=true;scene.add(bx)});
  pm.instanceMatrix.needsUpdate=true;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  const mat=new THREE.MeshLambertMaterial({map:t,side:THREE.DoubleSide,emissive:col('#ffffff'),emissiveMap:t,emissiveIntensity:0.12});scene.add(new THREE.Mesh(g,mat))}
const PED={hand:null,walk:null,list:[]};
function buildPedSignals(){const cr=D.props.cross||[],SG=D.props.signals||[];if(!cr.length||!SG.length)return;const L=[];
  for(let i=0;i<cr.length;i+=4){const x=cr[i],y=cr[i+1],a=cr[i+2],w=cr[i+3];const ux=Math.cos(a),uy=Math.sin(a),vx=-uy,vy=ux;let best=null,bd=45;
    for(const s of SG){const d=Math.hypot(s[0]-x,s[1]-y);if(d<bd&&Math.abs(s[4]*ux+s[5]*uy)>0.7){bd=d;best=s}}
    if(!best)continue;for(const sd of [1,-1])L.push([x+vx*sd*(w/2+0.9),y+vy*sd*(w/2+0.9),-vx*sd,-vy*sd,best[7]])}
  if(!L.length)return;const mk=(draw)=>{const t=tex(128,128,(g,W,Hh)=>{g.fillStyle='#141414';g.fillRect(0,0,W,Hh);draw(g)},false);return new THREE.MeshBasicMaterial({map:t})};
  const handM=mk(g=>{g.fillStyle='#ff7a1a';g.beginPath();g.ellipse(64,80,24,26,0,0,7);g.fill();for(const [x,h] of [[44,40],[56,52],[68,52],[80,44]])g.fillRect(x-5,80-h,10,h);g.save();g.translate(88,82);g.rotate(-0.6);g.fillRect(-5,-30,10,30);g.restore()});
  const walkM=mk(g=>{g.strokeStyle='#f4f4f4';g.fillStyle='#f4f4f4';g.lineWidth=11;g.lineCap='round';g.beginPath();g.arc(66,26,10,0,7);g.fill();g.beginPath();g.moveTo(64,42);g.lineTo(58,76);g.lineTo(44,108);g.moveTo(58,76);g.lineTo(76,106);g.moveTo(62,50);g.lineTo(44,66);g.moveTo(62,50);g.lineTo(84,62);g.stroke()});
  const n=L.length,metal=new THREE.MeshLambertMaterial({color:col('#7b8187')});
  const pole=inst(new THREE.CylinderGeometry(.06,.07,3.1,6).translate(0,1.55,0),new THREE.MeshLambertMaterial({color:col('#ffffff')}),n),box=inst(new THREE.BoxGeometry(.46,.46,.3),new THREE.MeshLambertMaterial({color:col('#ffffff')}),n);
  const pg=new THREE.PlaneGeometry(.36,.36);const hand=inst(pg,handM,n),walk=inst(pg,walkM,n);hand.castShadow=walk.castShadow=false;
  L.forEach(([x,y,fx,fy,ph],k)=>{const gy=H(x,y),onS=cumbDist(x,y)[0]<30;pole.setColorAt(k,onS?col('#1f2225'):col('#7b8187'));box.setColorAt(k,onS?col('#1d1f21'):col('#e0a72a'));_p.set(x,gy,-y);_q.identity();_s.set(1,1,1);_m.compose(_p,_q,_s);pole.setMatrixAt(k,_m);
    const ang=Math.atan2(fx,-fy);_q.setFromEuler(_e.set(0,ang,0));const bx=x+fx*0.25,by=y+fy*0.25;_p.set(bx,gy+2.65,-by);_m.compose(_p,_q,_s);box.setMatrixAt(k,_m);
    PED.list.push([k,bx+fx*0.16,gy+2.65,by+fy*0.16,ang,ph])});
  pole.instanceMatrix.needsUpdate=box.instanceMatrix.needsUpdate=true;PED.hand=hand;PED.walk=walk;PED.st=-1;setPed(0)}
function setPed(st){for(const [k,x,y,z,ang,ph] of PED.list){const go=ph===0?st>=2:st<2;_q.setFromEuler(_e.set(0,ang,0));_p.set(x,y,-z);
    _s.setScalar(go?0.001:1);_m.compose(_p,_q,_s);PED.hand.setMatrixAt(k,_m);_s.setScalar(go?1:0.001);_m.compose(_p,_q,_s);PED.walk.setMatrixAt(k,_m)}
  PED.hand.instanceMatrix.needsUpdate=PED.walk.instanceMatrix.needsUpdate=true}
const CHAIN={"McDonald's":['#da291c','#ffc72c'],"Chick-fil-A":['#dd0031','#ffffff'],"Taco Bell":['#702082','#ffffff'],"Chipotle":['#a81612','#ffffff'],"Starbucks":['#00704a','#ffffff'],"Subway":['#008938','#ffc600'],"Zaxby's":['#c8102e','#ffffff'],"Cook Out":['#c8102e','#ffffff'],"Raising Cane's":['#c8102e','#ffd100'],"Panda Express":['#d1222b','#ffffff'],"Whataburger":['#ff7f00','#ffffff'],"Domino's":['#006491','#ffffff'],"Papa John's":['#2d7b3f','#ffffff'],"Little Caesars":['#ff6a13','#ffffff'],"Jimmy John's":['#c8102e','#ffffff'],"Jersey Mike's Subs":['#003da5','#ffffff'],"Walgreens":['#e31837','#ffffff'],"Publix":['#3b8d36','#ffffff'],"Regions Bank":['#5b8f22','#ffffff'],"First Horizon Bank":['#004b8d','#ffffff'],"Tropical Smoothie Cafe":['#84bd00','#ffffff'],"Casey's General Store":['#c8102e','#ffd100'],"Moe's Southwest Grill":['#1d1d1d','#ffcc00'],"Jason's Deli":['#c8102e','#ffffff'],"CAVA":['#e2582c','#ffffff'],"Playa Bowls":['#00a3ad','#ffffff']};
const SIG={heads:null,lamps:[]};
function buildSignals(){const L=D.props.signals||[];if(!L.length)return;const metal=new THREE.MeshLambertMaterial({color:col('#ffffff')});const MG=col('#4a4e52'),MB=col('#1f2225'),HY=col('#d8b02a'),HB=col('#1d1f21');
  const pole=inst(new THREE.CylinderGeometry(.14,.18,6.4,8).translate(0,3.2,0),metal,L.length),arm=inst(new THREE.BoxGeometry(1,.16,.16).translate(.5,0,0),metal,L.length);
  let nh=0;L.forEach(s=>{nh+=Math.max(1,Math.min(3,Math.round(s[6]/3.6)))});
  const head=inst(new THREE.BoxGeometry(.36,1.05,.3),new THREE.MeshLambertMaterial({color:col('#ffffff')}),nh),visor=inst(new THREE.BoxGeometry(.4,1.1,.04),new THREE.MeshLambertMaterial({color:col('#1d1f21')}),nh);
  const lampG=new THREE.SphereGeometry(.12,8,6);const R=new THREE.MeshBasicMaterial({color:col('#ff2a1a')}),G=new THREE.MeshBasicMaterial({color:col('#27e06a')}),Y=new THREE.MeshBasicMaterial({color:col('#ffb81c')});
  const lr=inst(lampG,R,nh),ly=inst(lampG,Y,nh),lg=inst(lampG,G,nh);let hi=0;
  L.forEach(([x,y,ax,ay,fx,fy,len,ph],k)=>{const gy=H(x,y),onS=cumbDist(x,y)[0]<30;pole.setColorAt(k,onS?MB:MG);arm.setColorAt(k,onS?MB:MG);_p.set(x,gy,-y);_q.identity();_s.set(1,1,1);_m.compose(_p,_q,_s);pole.setMatrixAt(k,_m);
    const ang=Math.atan2(ay,ax);_p.set(x,gy+6.1,-y);_q.setFromEuler(_e.set(0,ang,0));_s.set(len,1,1);_m.compose(_p,_q,_s);arm.setMatrixAt(k,_m);
    const n=Math.max(1,Math.min(3,Math.round(len/3.6))),fa=Math.atan2(fx,-fy);
    for(let j=0;j<n;j++){const d=len*(j+1)/(n+0.4);const hx=x+ax*d,hy=y+ay*d;_q.setFromEuler(_e.set(0,fa,0));_s.set(1,1,1);
      _p.set(hx,gy+5.45,-hy);_m.compose(_p,_q,_s);head.setMatrixAt(hi,_m);head.setColorAt(hi,onS?HB:HY);_p.set(hx-fx*.17,gy+5.45,-(hy-fy*.17));_m.compose(_p,_q,_s);visor.setMatrixAt(hi,_m);
      const lamp=(m,dy,on)=>{_p.set(hx+fx*.17,gy+5.45+dy,-(hy+fy*.17));_s.setScalar(on?1:0.001);_m.compose(_p,_q,_s);m.setMatrixAt(hi,_m)};SIG.lamps.push([hi,hx+fx*.17,gy+5.45,hy+fy*.17,ph]);
      lamp(lr,.33,ph===0);lamp(ly,0,false);lamp(lg,-.33,ph===1);hi++}});
  for(const m of [pole,arm,head,visor,lr,ly,lg])m.instanceMatrix.needsUpdate=true;SIG.r=lr;SIG.y=ly;SIG.g=lg;SIG.t=0;SIG.phase=-1}
function updateSignals(dt){if(!SIG.r)return;SIG.t+=dt;const T=SIG.t%40;const st=T<17?0:T<20?1:T<37?2:3;if(st===SIG.phase)return;SIG.phase=st;
  // st 0: phase-0 green; 1: phase-0 yellow; 2: phase-1 green; 3: phase-1 yellow
  for(const [i,x,y,z,ph] of SIG.lamps){const mine=ph===0?(st<2?st:2):(st>=2?st-2:2);const on={r:mine===2,y:mine===1,g:mine===0};
    for(const [m,dy,k] of [[SIG.r,.33,'r'],[SIG.y,0,'y'],[SIG.g,-.33,'g']]){m.getMatrixAt(i,_m);_m.decompose(_p,_q,_s);_s.setScalar(on[k]?1:0.001);_m.compose(_p,_q,_s);m.setMatrixAt(i,_m)}}
  SIG.r.instanceMatrix.needsUpdate=SIG.y.instanceMatrix.needsUpdate=SIG.g.instanceMatrix.needsUpdate=true;if(PED.hand)setPed(st)}
/* ---------- stone arch viaduct (Clinch Ave over World's Fair Park) + lagoon steps ---------- */
function buildViaducts(){const at=tex(256,256,(g,W,Hh)=>{g.clearRect(0,0,W,Hh);g.fillStyle='#c9b48e';g.fillRect(0,0,W,Hh);g.fillStyle='rgba(0,0,0,.07)';for(let y=0;y<Hh;y+=12)g.fillRect(0,y,W,2);for(let y=0,r=0;y<Hh;y+=12,r++)for(let x=(r%2)*16;x<W;x+=32)g.fillRect(x,y,2,12);
    g.globalCompositeOperation='destination-out';g.beginPath();g.moveTo(34,Hh);g.lineTo(34,Hh*0.55);g.arc(W/2,Hh*0.55,W/2-34,Math.PI,0);g.lineTo(W-34,Hh);g.closePath();g.fill();g.globalCompositeOperation='source-over';
    g.fillStyle='#b39c74';g.fillRect(0,0,W,22);g.fillStyle='#ffd48a';for(let a=0;a<=12;a++){const t=Math.PI+a/12*Math.PI;g.beginPath();g.arc(W/2+Math.cos(t)*(W/2-30),Hh*0.55+Math.sin(t)*(W/2-30),3,0,7);g.fill()}},true);
  const stoneT=tex(128,128,(g,W,Hh)=>{g.fillStyle='#c9b48e';g.fillRect(0,0,W,Hh);g.fillStyle='rgba(0,0,0,.08)';for(let y=0,r=0;y<Hh;y+=16,r++){g.fillRect(0,y,W,2);for(let x=(r%2)*24;x<W;x+=48)g.fillRect(x,y,2,16)}});
  const smat=new THREE.MeshLambertMaterial({map:stoneT});const lm=new THREE.MeshBasicMaterial({color:col('#ffd48a')});
  for(const r of D.roads){if(r[3]!=='Clinch Avenue'||!r[2]||!r[4]||r[1].length<12)continue;const f=r[1],hs=r[4],n=f.length/2,ax=f[0],ay=f[1],bx=f[2*n-2],by=f[2*n-1],L=Math.hypot(bx-ax,by-ay),tx=(bx-ax)/L,ty=(by-ay)/L,W=(r[5]||D.rw[r[0]])+7;
    const hAt=s=>{let best=0,bd=1e9;for(let i=0;i<n;i++){const d=Math.abs((f[2*i]-ax)*tx+(f[2*i+1]-ay)*ty-s);if(d<bd){bd=d;best=hs[i]}}return best};
    const SL=22;const ns=Math.max(1,Math.round(L/SL)),sl=L/ns;
    for(let k=0;k<ns;k++){const s0=k*sl,s1=s0+sl,cx=ax+tx*(s0+sl/2),cy=ay+ty*(s0+sl/2),top=Math.min(hAt(s0),hAt(s1))-0.25,gr=Math.min(H(ax+tx*s0,ay+ty*s0),H(ax+tx*s1,ay+ty*s1),H(cx,cy))-0.6,ht=top-gr;if(ht<4)continue;
      const sh=new THREE.Shape();sh.moveTo(-sl/2,0);sh.lineTo(sl/2,0);sh.lineTo(sl/2,ht);sh.lineTo(-sl/2,ht);sh.lineTo(-sl/2,0);
      const pier=Math.max(2.2,sl*0.14),rad=Math.min(sl/2-pier,ht*0.55),spring=Math.max(0.5,Math.min(ht-rad-1.8,ht*0.35));
      const hole=new THREE.Path();hole.moveTo(-rad,0);hole.lineTo(-rad,spring);hole.absarc(0,spring,rad,Math.PI,0,true);hole.lineTo(rad,0);hole.lineTo(-rad,0);sh.holes.push(hole);
      const g=new THREE.ExtrudeGeometry(sh,{depth:W,bevelEnabled:false});g.translate(0,0,-W/2);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++){uv.setXY(i,uv.getX(i)/6,uv.getY(i)/6)}
      const m=new THREE.Mesh(g,smat);m.position.set(cx,gr,-cy);m.rotation.y=Math.atan2(ty,tx);m.castShadow=m.receiveShadow=true;scene.add(m);
      for(let a=0;a<=10;a++){const t=Math.PI*a/10;for(const sd of [1,-1]){const b=new THREE.Mesh(new THREE.SphereGeometry(.12,6,4),lm);const ox=-Math.cos(t)*(rad+0.15),oy=spring+Math.sin(t)*(rad+0.15);const nx=-ty,ny=tx;b.position.set(cx+tx*ox+nx*sd*(W/2+0.05),gr+oy,-(cy+ty*ox+ny*sd*(W/2+0.05)));scene.add(b)}}}}
  const ss=D.special.sunsphere;if(!ss)return;
  {const SP=[];let nA=0;for(const [plv,pr] of (D.props.ponds||[])){const a=[5,pr];let cx=0,cy=0;const n=a[1].length/2;for(let i=0;i<n;i++){cx+=a[1][2*i]/n;cy+=a[1][2*i+1]/n}if(Math.hypot(cx-ss[0],cy-ss[1])>200)continue;nA++;
    const ring=v2(a[1]);if(area2(ring)<0)ring.reverse();const N=ring.length,wl=Math.min(...ring.map(p=>H(p.x,p.y)))+0.1;
    const nr=ring.map((p,i)=>{const q=ring[(i+N-1)%N],r=ring[(i+1)%N];let dx=r.x-q.x,dy=r.y-q.y;const l=Math.hypot(dx,dy)||1;return [dy/l,-dx/l]});
    const at=(i,o)=>[ring[i].x+nr[i][0]*o,ring[i].y+nr[i][1]*o];
    const bs=ring.map(p=>Math.max(plv,H(p.x,p.y)+0.12)),tp=ring.map((p,i)=>{const q=at(i,3.4);return Math.max(bs[i]+1.2,H(q[0],q[1])+0.12)});const Y=(i,f)=>bs[i]+(tp[i]-bs[i])*f;
    for(let st=0;st<3;st++){const o0=st*1.1,o1=o0+1.1,f0=st/3,f1=(st+1)/3;for(let i=0;i<N;i++){const k=(i+1)%N,A=at(i,o0),B=at(k,o0),C2=at(k,o1),E=at(i,o1);
      SP.push(A[0],Y(i,f0),-A[1],B[0],Y(k,f0),-B[1],B[0],Y(k,f1),-B[1],A[0],Y(i,f0),-A[1],B[0],Y(k,f1),-B[1],A[0],Y(i,f1),-A[1], A[0],Y(i,f1),-A[1],B[0],Y(k,f1),-B[1],C2[0],Y(k,f1),-C2[1],A[0],Y(i,f1),-A[1],C2[0],Y(k,f1),-C2[1],E[0],Y(i,f1),-E[1])}}}
   window.__lag=[nA,SP.length];if(SP.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(SP,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:col('#bdb8ae'),side:THREE.DoubleSide}));m.receiveShadow=true;scene.add(m)}}
  // Sunsphere base pavilion: two decks with railings and a grey metal roof
  const [x,y]=ss,gy=H(x,y);const deckM=new THREE.MeshLambertMaterial({color:col('#7d6a58')}),roofM=new THREE.MeshLambertMaterial({color:col('#9aa0a4')}),railM=new THREE.MeshLambertMaterial({color:col('#d9d6cf')});
  for(const [yy,s2] of [[3.2,17],[7,15]]){const d=new THREE.Mesh(new THREE.CylinderGeometry(s2/2,s2/2,0.4,6),deckM);d.position.set(x,gy+yy,-y);d.castShadow=true;scene.add(d);const rl=new THREE.Mesh(new THREE.CylinderGeometry(s2/2,s2/2,1.0,6,1,true),railM);rl.position.set(x,gy+yy+0.7,-y);rl.material.transparent=true;rl.material.opacity=.55;scene.add(rl)}
  const core=new THREE.Mesh(new THREE.CylinderGeometry(5.5,5.5,10,6),deckM);core.position.set(x,gy+5,-y);core.castShadow=true;scene.add(core);
  const rf=new THREE.Mesh(new THREE.CylinderGeometry(3,7.5,1.6,6),roofM);rf.position.set(x,gy+10.8,-y);rf.castShadow=true;scene.add(rf)}
function buildPatSummitt(){const ix=286.4,iy=-357.6,ax=375,ay=-277;let dx=ax-ix,dy=ay-iy;const l=Math.hypot(dx,dy);dx/=l;dy/=l;const cx=ix+dx*34,cy=iy+dy*34;const face=Math.atan2(-dy,-dx);
  const R=10,span=1.9,N=24,hgt=2.4,th=0.6,stone=new THREE.MeshLambertMaterial({color:col('#d9d2c3')}),cap=new THREE.MeshLambertMaterial({color:col('#b9b1a1')});
  const t=tex(1024,128,(g,W,Hh)=>{g.fillStyle='#d9d2c3';g.fillRect(0,0,W,Hh);g.fillStyle='rgba(0,0,0,.06)';for(let y=0;y<Hh;y+=32)g.fillRect(0,y,W,2);for(let x=0;x<W;x+=64)g.fillRect(x,0,2,Hh);g.fillStyle='#3b3a37';g.font='italic 600 84px Georgia,serif';g.textAlign='center';g.textBaseline='middle';g.fillText('Pat Summitt',W/2,Hh/2+4)},true);t.wrapS=THREE.ClampToEdgeWrapping;
  const P=[],U=[];const pt=(a,r)=>[cx+Math.cos(a)*r,cy+Math.sin(a)*r];
  for(let k=0;k<N;k++){const a0=face-span/2+span*k/N,a1=face-span/2+span*(k+1)/N;const A=pt(a0,R),B=pt(a1,R),gA=H(A[0],A[1])-0.3,gB=H(B[0],B[1])-0.3;
    P.push(A[0],gA,-A[1],B[0],gB,-B[1],B[0],gB+hgt,-B[1],A[0],gA,-A[1],B[0],gB+hgt,-B[1],A[0],gA+hgt,-A[1]);U.push(0,0,0,0,0,0,0,0,0,0,0,0);const u0=k/N,u1=(k+1)/N;
    const Ai=pt(a0,R+th),Bi=pt(a1,R+th);P.push(Ai[0],gA,-Ai[1],Bi[0],gB+hgt,-Bi[1],Bi[0],gB,-Bi[1],Ai[0],gA,-Ai[1],Ai[0],gA+hgt,-Ai[1],Bi[0],gB+hgt,-Bi[1]);U.push(u0,0,u1,1,u1,0,u0,0,u0,1,u1,1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.computeVertexNormals();
  const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:t,side:THREE.DoubleSide}));m.castShadow=m.receiveShadow=true;scene.add(m);
  const CP=[];for(let k=0;k<N;k++){const a0=face-span/2+span*k/N,a1=face-span/2+span*(k+1)/N;const A=pt(a0,R-0.1),B=pt(a1,R-0.1),Ai=pt(a0,R+th+0.1),Bi=pt(a1,R+th+0.1);const yA=H(A[0],A[1])-0.3+hgt+0.2,yB=H(B[0],B[1])-0.3+hgt+0.2;CP.push(A[0],yA,-A[1],B[0],yB,-B[1],Bi[0],yB,-Bi[1],A[0],yA,-A[1],Bi[0],yB,-Bi[1],Ai[0],yA,-Ai[1])}
  const cg=new THREE.BufferGeometry();cg.setAttribute('position',new THREE.Float32BufferAttribute(CP,3));cg.computeVertexNormals();scene.add(new THREE.Mesh(cg,new THREE.MeshLambertMaterial({color:col('#b9b1a1'),side:THREE.DoubleSide})));
  // statue of Pat Summitt stands in the plaza behind the wall
  const sp=pt(face+Math.PI,4),sg=H(sp[0],sp[1]);const ped=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.4,1.2,16),cap);ped.position.set(sp[0],sg+0.6,-sp[1]);scene.add(ped);
  const br=new THREE.MeshLambertMaterial({color:col('#5a4632')});const body=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,1.9,10),br);body.position.set(sp[0],sg+2.15,-sp[1]);scene.add(body);const hd=new THREE.Mesh(new THREE.SphereGeometry(.24,10,8),br);hd.position.set(sp[0],sg+3.3,-sp[1]);scene.add(hd)}

/* ---------- tennis / pickleball courts and painted parking stalls ---------- */
function drapeGrid(f,holes,cell,lift,uvf,P,U,I,topY){ // fill polygon f with cell-size quads, each corner sat on the terrain (or at topY)
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<f.length;i+=2){x0=Math.min(x0,f[i]);x1=Math.max(x1,f[i]);y0=Math.min(y0,f[i+1]);y1=Math.max(y1,f[i+1])}
  if((x1-x0)*(y1-y0)>4e5)return;
  for(let x=x0;x<x1;x+=cell)for(let y=y0;y<y1;y+=cell){const cx=x+cell/2,cy=y+cell/2;if(!pip(cx,cy,f))continue;if(holes&&holes.some(h=>pip(cx,cy,h)))continue;
    const b=P.length/3;for(const [vx,vy] of [[x,y],[x+cell,y],[x+cell,y+cell],[x,y+cell]]){P.push(vx,(topY!=null?topY:H(vx,vy))+lift,-vy);const uv=uvf(vx,vy);U.push(uv[0],uv[1])}
    I.push(b,b+1,b+2,b,b+2,b+3)}}
function buildParkingLines(){
  const c=document.createElement('canvas');c.width=64;c.height=512;const g=c.getContext('2d');g.clearRect(0,0,64,512);g.fillStyle='#f4f4ee';
  // one tile = one 2.7 m stall wide x 16 m deep: 5 m stall, 6 m aisle, 5 m stall
  const ppm=512/16;g.fillRect(0,0,4,5*ppm);g.fillRect(0,11*ppm,4,5*ppm);g.fillRect(0,5*ppm-3,64,3);g.fillRect(0,11*ppm,64,3);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const P=[],U=[],I=[];
  const lot=(f,holes,topY)=>{let best=0,ang=0;for(let i=2;i<f.length;i+=2){const l=Math.hypot(f[i]-f[i-2],f[i+1]-f[i-1]);if(l>best){best=l;ang=Math.atan2(f[i+1]-f[i-1],f[i]-f[i-2])}}
    const ca=Math.cos(ang),sa=Math.sin(ang),ox=f[0],oy=f[1];drapeGrid(f,holes,3,topY!=null?0.06:0.1,(x,y)=>{const dx=x-ox,dy=y-oy;return [(dx*ca+dy*sa)/2.7,(-dx*sa+dy*ca)/16]},P,U,I,topY)};
  for(const a of D.areas)if(a[0]===6)lot(a[1],a[2]);
  // parking garage top decks
  for(const b of D.buildings)if(b.t===5&&!b.hide&&!b.uc&&!/demolition/.test(b.n||'')){const gm=gmaxOf(b);if(b.h>2.5)lot(b.p,null,gm+b.h);if(b.lv)for(const l of b.lv)if(l[1]&&l[1].length>=6&&l[0]>gm+2.5)lot(l[1],null,l[0])}
  if(!I.length)return;const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));geo.setIndex(I);geo.computeVertexNormals();
  const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:t,transparent:true,alphaTest:0.4,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.receiveShadow=true;m.renderOrder=1;scene.add(m)}
function courtTex(kind){return tex(256,512,(g,w,h)=>{ // court drawn lengthwise along v
  if(kind==='t'){g.fillStyle='#3d6db0';g.fillRect(0,0,w,h);const sx=w/10.97,sy=h/23.77;g.strokeStyle='#fbfbf8';g.lineWidth=4;
    g.strokeRect(2,2,w-4,h-4);const si=1.37*sx;g.beginPath();g.moveTo(si,0);g.lineTo(si,h);g.moveTo(w-si,0);g.lineTo(w-si,h);
    const sv=(23.77/2-6.40)*sy;g.moveTo(si,sv);g.lineTo(w-si,sv);g.moveTo(si,h-sv);g.lineTo(w-si,h-sv);g.moveTo(w/2,sv);g.lineTo(w/2,h-sv);g.moveTo(w/2,0);g.lineTo(w/2,8);g.moveTo(w/2,h);g.lineTo(w/2,h-8);g.stroke()}
  else{g.fillStyle='#3f7a52';g.fillRect(0,0,w,h);const sy=h/13.41,sx=w/6.10;g.fillStyle='#4f6fa8';g.fillRect(0,0,w,h);g.fillStyle='#5f8a55';g.fillRect(0,h/2-2.13*sy,w,4.26*sy);
    g.strokeStyle='#fbfbf8';g.lineWidth=4;g.strokeRect(2,2,w-4,h-4);g.beginPath();g.moveTo(0,h/2-2.13*sy);g.lineTo(w,h/2-2.13*sy);g.moveTo(0,h/2+2.13*sy);g.lineTo(w,h/2+2.13*sy);g.moveTo(w/2,0);g.lineTo(w/2,h/2-2.13*sy);g.moveTo(w/2,h);g.lineTo(w/2,h/2+2.13*sy);g.stroke()}
  },false)}
function buildCourts(){const C=D.props.courts||[];if(!C.length)return;const T={t:courtTex('t'),p:courtTex('p')};
  {const P=[],U=[],I=[];for(const ar of D.areas)if(ar[0]===13)drapeGrid(ar[1],ar[2],2,0.09,(x,y)=>[x/4,y/4],P,U,I);
   if(I.length){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));geo.setIndex(I);geo.computeVertexNormals();
    const st=tex(64,64,(g,w,h)=>{g.fillStyle='#4e7a5c';g.fillRect(0,0,w,h);noise(g,w,h,300,'rgba(0,0,0,.05)','rgba(255,255,255,.04)',1,2,7)});
    const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:st,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.receiveShadow=true;scene.add(m)}}
  const netM=new THREE.MeshLambertMaterial({color:col('#1d2226'),transparent:true,opacity:0.55,side:THREE.DoubleSide,depthWrite:false}),tapeM=new THREE.MeshLambertMaterial({color:col('#f4f4f0')}),postM=new THREE.MeshLambertMaterial({color:col('#2c3238')});
  for(const [cx,cy,ang,L,W,kind] of C){ // L along the court's length (ang), W across
    const ca=Math.cos(ang),sa=Math.sin(ang);const courts=kind==='t'?[[0,10.97,23.77]]:[[-6.9,6.10,13.41],[6.9,6.10,13.41]];
    for(const [off,cw,cl] of courts){const ux=cx+ca*off,uy=cy+sa*off;
      const P=[],U=[],I=[];const nu=4,nv=8;for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const a=(i/nu-0.5)*cw,l=(j/nv-0.5)*cl;const x=ux+ca*l-sa*a,y=uy+sa*l+ca*a;P.push(x,H(x,y)+0.12,-y);U.push(i/nu,j/nv)}
      for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const k=j*(nu+1)+i;I.push(k,k+1,k+nu+2,k,k+nu+2,k+nu+1)}
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));geo.setIndex(I);geo.computeVertexNormals();
      const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:T[kind],side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));m.receiveShadow=true;scene.add(m);
      // net across the middle, posts just outside the sidelines
      const nh=kind==='t'?1.0:0.9,nw=cw+(kind==='t'?1.8:0.6),g0=H(ux,uy)+0.12;const net=new THREE.Mesh(new THREE.PlaneGeometry(nw,nh*0.9),netM);net.position.set(ux,g0+nh*0.45,-uy);net.rotation.y=ang+Math.PI/2;scene.add(net);
      const tape=new THREE.Mesh(new THREE.BoxGeometry(nw,0.07,0.04),tapeM);tape.position.set(ux,g0+nh*0.93,-uy);tape.rotation.y=ang+Math.PI/2;scene.add(tape);
      for(const sgn of [-1,1]){const px=ux-sa*sgn*nw/2,py=uy+ca*sgn*nw/2;const post=new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,nh+0.07,6),postM);post.position.set(px,g0+(nh+0.07)/2,-py);scene.add(post)}}}}
/* ---------- Fort Sanders: wooden utility poles with overhead wires along the side streets ---------- */
function buildUtilityPoles(){const pts=[],LP=[];const wood=new THREE.MeshLambertMaterial({color:col('#6b5440')});
  for(const r of D.roads){const cls=D.rn[r[0]];if(r[2]||!['residential','tertiary','unclassified'].includes(cls))continue;const f=r[1];let cx=0,cy=0;for(let i=0;i<f.length;i+=2){cx+=f[i];cy+=f[i+1]}cx/=f.length/2;cy/=f.length/2;if(!(cx>-1000&&cx<-250&&cy>250&&cy<1000))continue;
    if(r[3]==='Cumberland Avenue')continue;const w=D.rw[r[0]],off=w/2+2.2;let acc=17,prev=null;
    for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=Math.hypot(dx,dy);if(l<0.1)continue;const nx=-dy/l,ny=dx/l;
      while(acc<=l){const x=ax+dx/l*acc+nx*off,y=ay+dy/l*acc+ny*off;if(!blocked(x,y,0.4)){const g=H(x,y);pts.push([x,y,g]);if(prev&&Math.hypot(prev[0]-x,prev[1]-y)<45)LP.push([prev,[x,y,g]]);prev=[x,y,g]}acc+=34}acc-=l}}
  if(!pts.length)return;const pole=inst(new THREE.CylinderGeometry(.13,.17,10,7).translate(0,5,0),wood,pts.length),arm=inst(new THREE.BoxGeometry(2.4,.12,.12),wood,pts.length);
  pts.forEach(([x,y,g],k)=>{setM(pole,k,x,g,-y,0);setM(arm,k,x,g+9.3,-y,hash(x,y)*0.2)});pole.instanceMatrix.needsUpdate=arm.instanceMatrix.needsUpdate=true;
  const lp=[];for(const [a,b] of LP){const d=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/d,ny=(b[0]-a[0])/d;for(const o of [-1,0,1]){let pv=null;for(let k=0;k<=10;k++){const t=k/10,x=a[0]+(b[0]-a[0])*t+nx*o,y=a[1]+(b[1]-a[1])*t+ny*o,z=a[2]+(b[2]-a[2])*t+9.4-d*.02*4*t*(1-t);if(pv)lp.push(...pv,x,z,-y);pv=[x,z,-y]}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(lp,3));scene.add(new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:col('#2a2a2a')})))}
/* ---------- storefront name signs (OSM shops) ---------- */
let SHOPS=[];
function buildShopSigns(){const L=D.props.shops||[];if(!L.length)return;const cols=4,rows=Math.ceil(L.length/cols),CW=512,CH=96;
  const PAL=[['#1f2a33','#f4efe2'],['#5a1f1f','#fbe9cf'],['#1d3b2e','#f1ead8'],['#232323','#ffd28a'],['#f3efe6','#2a2a2a'],['#0f2c4f','#f4f4f4']];
  const sizes=[];
  const t=tex(cols*CW,rows*CH,(g)=>{L.forEach((s,k)=>{const cx=(k%cols)*CW,cy=((k/cols)|0)*CH;let h=0;for(const ch of s[5])h=(h*31+ch.charCodeAt(0))|0;const p=CHAIN[s[5]]||PAL[Math.abs(h)%PAL.length];
      g.font='600 64px "Barlow Condensed",sans-serif';const tw=Math.min(CW-24,g.measureText(s[5]).width);sizes.push((tw+40)/CH);
      const bw=tw+40,bx=cx+(CW-bw)/2;g.fillStyle=p[0];g.fillRect(bx,cy,bw,CH);g.strokeStyle=p[1];g.globalAlpha=.35;g.lineWidth=3;g.strokeRect(bx+5,cy+5,bw-10,CH-10);g.globalAlpha=1;
      g.fillStyle=p[1];g.textAlign='center';g.textBaseline='middle';g.fillText(s[5],cx+CW/2,cy+CH/2+3,CW-24)})},false);
  t.anisotropy=renderer.capabilities.getMaxAnisotropy();
  const pos=[],uv=[],nor=[];const poles=[];
  L.forEach((s,k)=>{let [x,y,a,hgt,ew]=s;const free=a===null;const sh=free?1.1:.95;let w=Math.min(sh*sizes[k],free?4.5:Math.max(2.4,ew));const hsh=w/sizes[k];
    const fr=sizes[k]*CH/CW;const ucx=(k%cols+.5)/cols,uw=fr/cols/2,v1=1-((k/cols)|0)/rows,v0=v1-1/rows;
    let gy=H(x,y),cy=gy+(free?4.2:Math.min(hgt+0.3,3.65));if(free){poles.push([x,y,gy]);a=0}
    const nx=Math.sin(a),ny=Math.cos(a),ex=-ny*w/2,ey=nx*w/2;  // right-hand along facade when facing outward
    const sides=free?[1,-1]:[1];
    for(const sd of sides){const ux0=sd>0?ucx-uw:ucx+uw,ux1=sd>0?ucx+uw:ucx-uw;const ox=nx*.03*sd,oy=ny*.03*sd;const A=[x+ox-ex,y+oy-ey],Bq=[x+ox+ex,y+oy+ey];
      const P=sd>0?[A,Bq]:[Bq,A];const U=sd>0?[ucx-uw,ucx+uw]:[ucx-uw,ucx+uw];
      pos.push(P[0][0],cy-hsh/2,-P[0][1],P[1][0],cy-hsh/2,-P[1][1],P[1][0],cy+hsh/2,-P[1][1],P[0][0],cy-hsh/2,-P[0][1],P[1][0],cy+hsh/2,-P[1][1],P[0][0],cy+hsh/2,-P[0][1]);
      uv.push(U[0],v0,U[1],v0,U[1],v1,U[0],v0,U[1],v1,U[0],v1);for(let q=0;q<6;q++)nor.push(nx*sd,0,-ny*sd)}
    SHOPS.push([x,y,s[5],s[6]])});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
  const mat=new THREE.MeshLambertMaterial({map:t,transparent:true,alphaTest:.5,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});NIGHTMATS.push([mat,col('#ffffff'),.55]);mat.emissiveMap=t;
  const m=new THREE.Mesh(g,mat);scene.add(m);
  if(poles.length){const pm=inst(new THREE.BoxGeometry(.25,4.2,.25),new THREE.MeshLambertMaterial({color:col('#4b4c4f')}),poles.length);poles.forEach(([x,y,gy],k)=>{_p.set(x,gy+1.65,-y);_q.identity();_s.set(1,1,1);_m.compose(_p,_q,_s);pm.setMatrixAt(k,_m)});pm.instanceMatrix.needsUpdate=true}}

const BOATS=[];
function buildBoats(){const rv=D.water.find(w=>w[0]===250);if(!rv)return;const f=densify(rv[1],10);const n=f.length/2;const cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(f[2*i]-f[2*i-2],f[2*i+1]-f[2*i-1]));const R={f,cum,len:cum[n-1],w:200};
  const [x0,y0,x1,y1]=B;let s0=0,s1=R.len;for(let i=0;i<n;i++){const inb=f[2*i]>x0-200&&f[2*i]<x1+200&&f[2*i+1]>y0-200&&f[2*i+1]<y1+200;if(inb&&!s0)s0=cum[i];if(inb)s1=cum[i]}
  for(let k=0;k<3;k++){const g=new THREE.Group();const hull=new THREE.Mesh(new THREE.BoxGeometry(2.6,1.1,8),new THREE.MeshLambertMaterial({color:col(k===1?'#ff8200':'#f2f2f2')}));hull.position.y=.4;const cab=new THREE.Mesh(new THREE.BoxGeometry(2,1.3,3),new THREE.MeshLambertMaterial({color:col('#e8e8e8')}));cab.position.set(0,1.5,-.5);const bow=new THREE.Mesh(new THREE.ConeGeometry(1.3,2.2,4),hull.material);bow.rotation.x=Math.PI/2;bow.rotation.y=Math.PI/4;bow.position.set(0,.4,5);bow.scale.set(1,1,.5);
    g.add(hull,cab,bow);g.traverse(o=>o.castShadow=true);scene.add(g);BOATS.push({g,R,s:lerp(s0,s1,0.2+k*0.3),dir:k%2?-1:1,off:k%2?-35:30,st:{},s0,s1,sp:4+k})}}
function updateBoats(dt){for(const b of BOATS){b.s+=b.sp*b.dir*dt;if(b.s>b.s1){b.dir=-1;b.off=-b.off}if(b.s<b.s0){b.dir=1;b.off=-b.off}const a=along(b.R,b.s,b.st);const l=Math.hypot(a[2],a[3])||1;const x=a[0]+a[3]/l*b.off,y=a[1]-a[2]/l*b.off;b.g.position.set(x,0.35+Math.sin(t*1.3+b.off)*.08,-y);b.g.rotation.y=Math.atan2(a[2]*b.dir,-a[3]*b.dir)}}

/* ---------- sound ---------- */
const AU={ctx:null};
function initAudio(){if(AU.ctx||!S.sound)return;try{const ctx=new (window.AudioContext||window.webkitAudioContext)();AU.ctx=ctx;AU.master=ctx.createGain();AU.master.gain.value=0.8;AU.master.connect(ctx.destination);
  const nb=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),d=nb.getChannelData(0);let last=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;last=(last+0.02*w)/1.02;d[i]=last*3.5}AU.brown=nb;
  const wb=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),wd=wb.getChannelData(0);for(let i=0;i<wd.length;i++)wd[i]=Math.random()*2-1;AU.white=wb;
  const loop=(buf,type,f,q)=>{const s=ctx.createBufferSource();s.buffer=buf;s.loop=true;const fl=ctx.createBiquadFilter();fl.type=type;fl.frequency.value=f;if(q)fl.Q.value=q;const g=ctx.createGain();g.gain.value=0;s.connect(fl);fl.connect(g);g.connect(AU.master);s.start();return g};
  AU.wind=loop(AU.brown,'lowpass',500);AU.traffic=loop(AU.brown,'lowpass',160);AU.crowd=loop(AU.white,'bandpass',700,.6);AU.bike=loop(AU.white,'bandpass',1400,2);AU.birdT=0}catch(e){AU.ctx=null}}
function blip(f0,f1,dur,vol,type,pan){const c=AU.ctx;const o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f0,c.currentTime);o.frequency.exponentialRampToValueAtTime(f1,c.currentTime+dur);g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(vol,c.currentTime+0.01);g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+dur);
  let n=g;if(c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan||0;g.connect(p);n=p}o.connect(g);n.connect(AU.master);o.start();o.stop(c.currentTime+dur+.02)}
function step(vol){const c=AU.ctx;const s=c.createBufferSource();s.buffer=AU.white;const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=700+Math.random()*500;const g=c.createGain();g.gain.setValueAtTime(vol,c.currentTime);g.gain.exponentialRampToValueAtTime(0.0001,c.currentTime+0.07);s.connect(f);f.connect(g);g.connect(AU.master);s.start(0,Math.random()*.5,0.08)}
function bell(when,freq,vol){const c=AU.ctx;for(const [m,a,dec] of [[0.5,.5,4],[1,1,3],[1.19,.35,2.4],[1.56,.3,2],[2,.45,1.6],[2.51,.2,1.2],[3,.12,1]]){const o=c.createOscillator(),g=c.createGain();o.frequency.value=freq*m;g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(vol*a,when+0.005);g.gain.exponentialRampToValueAtTime(0.0001,when+dec);o.connect(g);g.connect(AU.master);o.start(when);o.stop(when+dec+.05)}}
function chime(hour,vol){if(!AU.ctx||!S.sound)return;const N={E4:329.6,'F#4':370,'G#4':415.3,B3:246.9,E3:164.8};const ph=[['G#4','F#4','E4','B3'],['E4','G#4','F#4','B3'],['E4','F#4','G#4','E4'],['G#4','E4','F#4','B3'],['B3','F#4','G#4','E4']];
  let tt=AU.ctx.currentTime+0.1;const seq=hour===null?[ph[0]]:[ph[1],ph[2],ph[3],ph[4]];for(const p of seq){for(const n of p){bell(tt,N[n],vol);tt+=0.62}tt+=0.7}
  if(hour!==null){tt+=0.8;for(let k=0;k<Math.min(hour,12);k++){bell(tt,N.E3,vol*1.1);tt+=2.1}}}
let lastHour=-1;
function updateAudio(dt,moving,speed){const c=AU.ctx;if(!c)return;AU.master.gain.value=S.sound?0.8:0;if(!S.sound)return;
  AU.wind.gain.value=0.035+0.02*Math.sin(t*.2);AU.traffic.gain.value=S.life?0.25*Math.max(0,1-carNear/70):0;
  let crowd=0;if(S.gameday&&NEY){const fc=D.special.neyland.field;crowd=0.06*Math.max(0,1-Math.hypot(pl.x-fc[0],pl.y-fc[1])/600)+0.012}AU.crowd.gain.value=crowd;
  AU.bike.gain.value=pl.bike&&moving?0.02*Math.min(1,speed/13):0;
  AU.birdT-=dt;if(AU.birdT<=0){AU.birdT=1.5+Math.random()*4;if(ENV.day>.5){const f=2600+Math.random()*1800,pan=Math.random()*2-1,k=2+(Math.random()*3|0);for(let i=0;i<k;i++)setTimeout(()=>{if(AU.ctx)blip(f*(1+Math.random()*.1),f*(1.25+Math.random()*.3),0.09+Math.random()*.06,0.03*ENV.day,'sine',pan)},i*140)}}}

/* ---------- map canvases ---------- */
let mapC,MS=0.5;
function buildMapCanvas(){
  const [x0,y0,x1,y1]=B;mapC=document.createElement('canvas');mapC.width=Math.ceil((x1-x0)*MS);mapC.height=Math.ceil((y1-y0)*MS);const g=mapC.getContext('2d');
  const tx=x=>(x-x0)*MS,ty=y=>(y1-y)*MS;g.fillStyle='#b9c99c';g.fillRect(0,0,mapC.width,mapC.height);
  const poly=(f,fill)=>{g.beginPath();for(let i=0;i<f.length;i+=2){i?g.lineTo(tx(f[i]),ty(f[i+1])):g.moveTo(tx(f[i]),ty(f[i+1]))}g.closePath();g.fillStyle=fill;g.fill()};
  const line=(f,w,c)=>{g.beginPath();for(let i=0;i<f.length;i+=2){i?g.lineTo(tx(f[i]),ty(f[i+1])):g.moveTo(tx(f[i]),ty(f[i+1]))}g.lineWidth=w;g.strokeStyle=c;g.lineCap=g.lineJoin='round';g.stroke()};
  g.fillStyle=AREA_C[5];for(let j=0;j<T.ny;j++)for(let i=0;i<T.nx;i++)if(T.h[j*T.nx+i]<3){const X=T.x0+i*T.step,Y=T.y0+j*T.step;g.fillRect(tx(X-T.step/2),ty(Y+T.step/2),T.step*MS+1,T.step*MS+1)}
  for(const [w,f] of D.water)if(w<250)line(f,w*MS,AREA_C[5]);
  for(const a of D.areas)poly(a[1],AREA_C[a[0]]);
  for(const r of D.roads){const cls=D.rn[r[0]];line(r[1],Math.max(1,D.rw[r[0]]*MS*(r[0]<14?1.3:1)),r[0]<14?'#fdfdfb':'#e2d9c6')}
  for(const b of D.buildings)poly(b.p,b.n?'#b8774f':'#a2968a');if(D.special.neyland)poly(D.special.neyland.outer,'#ff8200');
}
const mini=$('mini'),mg=mini.getContext('2d');
function drawMini(){if(!mapC)return;const Sz=mini.width,[x0,,,y1]=B;const z=1.4;
  mg.save();mg.clearRect(0,0,Sz,Sz);mg.beginPath();mg.arc(Sz/2,Sz/2,Sz/2,0,7);mg.clip();mg.fillStyle='#b9c99c';mg.fillRect(0,0,Sz,Sz);const px=(pl.x-x0)*MS,py=(y1-pl.y)*MS;
  mg.translate(Sz/2,Sz/2);mg.rotate(yaw);mg.scale(z,z);mg.drawImage(mapC,-px,-py);
  D.landmarks.forEach((l,i)=>{const lx=(l.x-x0)*MS-px,ly=(y1-l.y)*MS-py;mg.fillStyle=visited.has(l.n)?'#fff':'#ff8200';mg.strokeStyle='#222';mg.lineWidth=1.2/z;mg.beginPath();mg.arc(lx,ly,(i===target?7:4.5)/z,0,7);mg.fill();mg.stroke()});mg.restore();
  mg.save();mg.translate(Sz/2,Sz/2);mg.rotate(yaw-heading+Math.PI);mg.fillStyle='#ff8200';mg.strokeStyle='#fff';mg.lineWidth=3;mg.beginPath();mg.moveTo(0,-14);mg.lineTo(10,11);mg.lineTo(0,5);mg.lineTo(-10,11);mg.closePath();mg.fill();mg.stroke();mg.restore();
  mg.save();mg.translate(Sz/2,Sz/2);mg.rotate(yaw);mg.fillStyle='#222';mg.font='800 26px "Barlow Condensed",sans-serif';mg.textAlign='center';mg.fillText('N',0,-Sz/2+30);mg.restore()}
const mapc=$('mapc'),mcg=mapc.getContext('2d');let mapPick=null,mapView={s:1,ox:0,oy:0,dpr:1};
let mapZ=1,mapCx=null,mapCy=null,MAPBB=null;
function mapBBs(){const bb=f=>{let a=1e9,b=1e9,c=-1e9,d=-1e9;for(let i=0;i<f.length;i+=2){a=Math.min(a,f[i]);c=Math.max(c,f[i]);b=Math.min(b,f[i+1]);d=Math.max(d,f[i+1])}return [a,b,c,d]};
  MAPBB={areas:D.areas.map(a=>bb(a[1])),roads:D.roads.map(r=>bb(r[1])),bld:D.buildings.map(b=>bb(b.p)),water:D.water.map(w=>bb(w[1]))}}
function drawBig(){const rc=mapc.getBoundingClientRect();const dpr=Math.min(devicePixelRatio,2);const W=mapc.width=Math.round(rc.width*dpr),Hh=mapc.height=Math.round(rc.height*dpr);
  const [x0,y0,x1,y1]=B;if(mapCx===null){mapCx=(x0+x1)/2;mapCy=(y0+y1)/2}
  const s0=Math.min(W/mapC.width,Hh/mapC.height),sw=s0*MS*mapZ;mapCx=Math.max(x0,Math.min(x1,mapCx));mapCy=Math.max(y0,Math.min(y1,mapCy));
  mapView={sw,cx:mapCx,cy:mapCy,W,H:Hh,dpr};const Tp=(x,y)=>[W/2+(x-mapCx)*sw,Hh/2-(y-mapCy)*sw];
  mcg.fillStyle='#b9c99c';mcg.fillRect(0,0,W,Hh);mcg.imageSmoothingQuality='high';
  {const [a,b]=Tp(x0,y1);mcg.drawImage(mapC,a,b,mapC.width*s0*mapZ,mapC.height*s0*mapZ)}
  if(mapZ>1.6){ // redraw the vector map sharply at this zoom, only what is on screen
    if(!MAPBB)mapBBs();const vx0=mapCx-W/2/sw,vx1=mapCx+W/2/sw,vy0=mapCy-Hh/2/sw,vy1=mapCy+Hh/2/sw,vis=q=>q[2]>=vx0&&q[0]<=vx1&&q[3]>=vy0&&q[1]<=vy1;
    const path=f=>{mcg.beginPath();for(let i=0;i<f.length;i+=2){const [a,b]=Tp(f[i],f[i+1]);i?mcg.lineTo(a,b):mcg.moveTo(a,b)}};
    D.water.forEach((w,k)=>{if(w[0]<250&&vis(MAPBB.water[k])){path(w[1]);mcg.lineWidth=w[0]*sw;mcg.strokeStyle=AREA_C[5];mcg.lineCap=mcg.lineJoin='round';mcg.stroke()}});
    D.areas.forEach((a,k)=>{if(vis(MAPBB.areas[k])){path(a[1]);mcg.closePath();mcg.fillStyle=AREA_C[a[0]];mcg.fill()}});
    D.roads.forEach((r,k)=>{if(vis(MAPBB.roads[k])){path(r[1]);mcg.lineWidth=Math.max(1,D.rw[r[0]]*sw*(r[0]<14?1.3:1));mcg.strokeStyle=r[0]<14?'#fdfdfb':'#e2d9c6';mcg.lineCap=mcg.lineJoin='round';mcg.stroke()}});
    D.buildings.forEach((b,k)=>{if(vis(MAPBB.bld[k])){path(b.p);mcg.closePath();mcg.fillStyle=b.n?'#b8774f':'#a2968a';mcg.fill();if(mapZ>4){mcg.strokeStyle='rgba(60,40,30,.35)';mcg.lineWidth=dpr;mcg.stroke()}}});
    if(D.special.neyland){path(D.special.neyland.outer);mcg.closePath();mcg.fillStyle='#ff8200';mcg.fill()}
    if(mapZ>3.2){mcg.font=`500 ${11*dpr}px Barlow,sans-serif`;mcg.textAlign='center';mcg.lineWidth=3*dpr;const used=[];
      D.buildings.forEach((b,k)=>{if(!b.n||!vis(MAPBB.bld[k]))return;const q=MAPBB.bld[k];if((q[2]-q[0])*sw<45*dpr)return;let cx=0,cy=0,n=b.p.length/2;for(let i=0;i<b.p.length;i+=2){cx+=b.p[i];cy+=b.p[i+1]}const [a,c]=Tp(cx/n,cy/n);
        const tw=mcg.measureText(b.n).width;if(used.some(u=>Math.abs(u[0]-a)<(u[2]+tw)/2&&Math.abs(u[1]-c)<14*dpr))return;used.push([a,c,tw]);mcg.strokeStyle='rgba(255,255,255,.85)';mcg.strokeText(b.n,a,c);mcg.fillStyle='#3b2a20';mcg.fillText(b.n,a,c)})}}
  mcg.font=`600 ${13*dpr}px Barlow,sans-serif`;mcg.textAlign='center';
  D.landmarks.forEach(l=>{const [a,b]=Tp(l.x,l.y);mcg.fillStyle=visited.has(l.n)?'#fff':'#ff8200';mcg.strokeStyle='#222';mcg.lineWidth=1.5*dpr;mcg.beginPath();mcg.arc(a,b,6*dpr,0,7);mcg.fill();mcg.stroke();mcg.lineWidth=3*dpr;mcg.strokeStyle='rgba(255,255,255,.9)';mcg.strokeText(l.n,a,b-10*dpr);mcg.fillStyle='#1d1d1f';mcg.fillText(l.n,a,b-10*dpr)});
  if(mapPick){const [a,b]=Tp(mapPick[0],mapPick[1]);mcg.strokeStyle='#d00';mcg.lineWidth=3*dpr;mcg.beginPath();mcg.arc(a,b,10*dpr,0,7);mcg.stroke()}
  if(typeof MP!=='undefined')for(const r of MP.peers.values()){if(!r.has)continue;const [u,v]=Tp(r.x,r.y);mcg.fillStyle='#3ccf6e';mcg.strokeStyle='#fff';mcg.lineWidth=1.5*dpr;mcg.beginPath();mcg.arc(u,v,4.5*dpr,0,7);mcg.fill();mcg.stroke()}
  const [a,b]=Tp(pl.x,pl.y);mcg.save();mcg.translate(a,b);mcg.rotate(-heading+Math.PI);mcg.fillStyle='#ff8200';mcg.strokeStyle='#fff';mcg.lineWidth=2*dpr;mcg.beginPath();mcg.moveTo(0,-12*dpr);mcg.lineTo(9*dpr,10*dpr);mcg.lineTo(0,5*dpr);mcg.lineTo(-9*dpr,10*dpr);mcg.closePath();mcg.fill();mcg.stroke();mcg.restore()}
function mapZoomAt(f,sx,sy){const v=mapView;const wx=v.cx+(sx-v.W/2)/v.sw,wy=v.cy-(sy-v.H/2)/v.sw;const z=Math.max(1,Math.min(14,mapZ*f));const sw2=v.sw*z/mapZ;mapZ=z;mapCx=wx-(sx-v.W/2)/sw2;mapCy=wy+(sy-v.H/2)/sw2;if(mapZ===1){const [x0,y0,x1,y1]=B;mapCx=(x0+x1)/2;mapCy=(y0+y1)/2}drawBig()}
function mapPickAt(sx,sy){const v=mapView,dpr=v.dpr;const mx=v.cx+(sx-v.W/2)/v.sw,my=v.cy-(sy-v.H/2)/v.sw;
  let best=-1,bd=22*dpr;D.landmarks.forEach((l,i)=>{const d=Math.hypot(v.W/2+(l.x-v.cx)*v.sw-sx,v.H/2-(l.y-v.cy)*v.sw-sy);if(d<bd){bd=d;best=i}});
  if(best>=0){setTarget(best);mapPick=[D.landmarks[best].x,D.landmarks[best].y]}else{mapPick=[mx,my];setTarget(-1,{x:mx,y:my,n:'Dropped pin'})}drawBig()}
{const ptr=new Map();let moved=false,pinch=null;const loc=e=>{const rc=mapc.getBoundingClientRect(),d=mapView.dpr;return [(e.clientX-rc.left)*d,(e.clientY-rc.top)*d]};
  mapc.addEventListener('pointerdown',e=>{mapc.setPointerCapture(e.pointerId);ptr.set(e.pointerId,loc(e));moved=false;if(ptr.size===2){const [p,q]=[...ptr.values()];pinch={d:Math.hypot(p[0]-q[0],p[1]-q[1]),z:mapZ}}});
  mapc.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;const o=ptr.get(e.pointerId),n=loc(e);
    if(ptr.size===1){const dx=n[0]-o[0],dy=n[1]-o[1];if(!moved&&Math.hypot(dx,dy)<6*mapView.dpr)return;moved=true;mapc.style.cursor='grabbing';mapCx-=dx/mapView.sw;mapCy+=dy/mapView.sw;ptr.set(e.pointerId,n);drawBig()}
    else if(ptr.size===2&&pinch){ptr.set(e.pointerId,n);moved=true;const [p,q]=[...ptr.values()];const d=Math.hypot(p[0]-q[0],p[1]-q[1]);mapZoomAt(pinch.z*d/pinch.d/mapZ,(p[0]+q[0])/2,(p[1]+q[1])/2)}});
  const up=e=>{if(!ptr.has(e.pointerId))return;const p=ptr.get(e.pointerId);ptr.delete(e.pointerId);if(ptr.size<2)pinch=null;mapc.style.cursor='';if(!moved&&ptr.size===0&&e.type==='pointerup')mapPickAt(p[0],p[1])};
  mapc.addEventListener('pointerup',up);mapc.addEventListener('pointercancel',up);
  mapc.addEventListener('wheel',e=>{e.preventDefault();const [sx,sy]=loc(e);mapZoomAt(Math.exp(-e.deltaY*0.0018),sx,sy)},{passive:false});
  $('mzin').onclick=()=>mapZoomAt(1.6,mapView.W/2,mapView.H/2);$('mzout').onclick=()=>mapZoomAt(1/1.6,mapView.W/2,mapView.H/2);
  $('mzme').onclick=()=>{if(mapZ<3)mapZ=4;mapCx=pl.x;mapCy=pl.y;drawBig()};
  addEventListener('keydown',e=>{if(mode!=='map')return;if(e.key==='+'||e.key==='='){mapZoomAt(1.4,mapView.W/2,mapView.H/2)}else if(e.key==='-'||e.key==='_'){mapZoomAt(1/1.4,mapView.W/2,mapView.H/2)}});}

/* ---------- character ---------- */
const pl={x:0,y:0,h:0,gy:0,vy:0,bike:false,anim:0};let heading=0,yaw=0.6,pitch=0.32,dist=7.5,camDist=7.5;
const charG=new THREE.Group();scene.add(charG);let parts={};
function box(w,h,d,c){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),Array.isArray(c)?c:new THREE.MeshLambertMaterial({color:col(c)}));m.castShadow=true;return m}
function jerseyMat(shirt,num,back){const c=document.createElement('canvas');c.width=128;c.height=128;const g=c.getContext('2d');g.fillStyle=shirt;g.fillRect(0,0,128,128);g.fillStyle=shirt.toLowerCase()==='#f4f4f4'?'#ff8200':'#ffffff';g.font=`800 ${back?84:58}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(num,64,back?70:76);const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;return new THREE.MeshLambertMaterial({map:t})}
function makeChar(G,L){G=G||charG;L=L||look;
  while(G.children.length)G.remove(G.children[0]);
  const sh=OPT.shirt[L.shirt],pa=OPT.pants[L.pants],sk=OPT.skin[L.skin],ha=OPT.hair[L.hair],top=OPT.top[L.top],shorts=OPT.bottom[L.bottom]==='Shorts';
  const body=new THREE.Group();G.add(body);const P={body};
  const hip=new THREE.Group();hip.position.y=.92;body.add(hip);
  for(const s of [-1,1]){const lg=new THREE.Group();lg.position.x=s*.12;hip.add(lg);if(shorts){const u=box(.2,.4,.23,pa);u.position.y=-.2;lg.add(u);const lo=box(.16,.46,.18,sk);lo.position.y=-.62;lg.add(lo)}else{const l=box(.19,.84,.22,pa);l.position.y=-.42;lg.add(l)}const sh2=box(.2,.1,.3,'#2a2a2a');sh2.position.set(0,-.86,.04);lg.add(sh2);P[s<0?'ll':'lr']=lg}
  let torso;if(top==='Jersey'){const base=new THREE.MeshLambertMaterial({color:col(sh)});torso=box(.5,.64,.28,[base,base,base,base,jerseyMat(sh,'16',false),jerseyMat(sh,'16',true)])}else torso=box(top==='Hoodie'?.54:.5,top==='Hoodie'?.66:.62,top==='Hoodie'?.32:.28,sh);
  torso.position.y=1.24;body.add(torso);
  if(top==='T-shirt'){const st=box(.505,.07,.285,sh==='#FF8200'?'#ffffff':'#FF8200');st.position.y=1.38;body.add(st)}
  if(top==='Hoodie'){const hood=box(.34,.26,.12,sh);hood.position.set(0,1.62,-.19);body.add(hood);const pk=box(.36,.16,.02,new THREE.Color(sh).offsetHSL(0,0,-.08).getStyle());pk.position.set(0,1.06,.17);body.add(pk)}
  if(top==='Jersey'){for(const s of [-1,1]){const sl=box(.15,.08,.17,sh==='#FF8200'?'#ffffff':'#FF8200');sl.position.set(s*.33,1.32,0);body.add(sl)}}
  for(const s of [-1,1]){const ar=new THREE.Group();ar.position.set(s*.33,1.5,0);body.add(ar);const long=top==='Hoodie';const a=box(.14,long?.56:.32,.16,sh);a.position.y=long?-.27:-.15;ar.add(a);if(!long){const fa=box(.12,.26,.14,sk);fa.position.y=-.44;ar.add(fa)}const hd=box(.12,.12,.13,sk);hd.position.y=-.62;ar.add(hd);P[s<0?'al':'ar']=ar}
  const head=box(.3,.32,.3,sk);head.position.y=1.74;body.add(head);P.head=head;
  const hair=box(.32,.1,.32,ha);hair.position.y=1.92;body.add(hair);const hb=box(.32,.22,.08,ha);hb.position.set(0,1.8,-.13);body.add(hb);
  for(const s of [-1,1]){const e=box(.05,.05,.02,'#1b1b1b');e.position.set(s*.07,1.77,.155);body.add(e)}
  const hat=OPT.hat[L.hat];
  if(hat.includes('cap')){const c=hat.startsWith('Orange')?'#ff8200':'#f4f4f4';const t2=box(.33,.12,.33,c);t2.position.y=1.96;body.add(t2);const br=box(.3,.03,.16,c);br.position.set(0,1.92,.22);body.add(br)}
  if(hat==='Beanie'){const t2=box(.34,.18,.34,'#ff8200');t2.position.y=1.97;body.add(t2);const b2=box(.35,.06,.35,'#ffffff');b2.position.y=1.89;body.add(b2)}
  if(L.pack===0){const bp=box(.36,.46,.16,'#2f3a46');bp.position.set(0,1.22,top==='Hoodie'?-.24:-.22);body.add(bp)}
  const bk=new THREE.Group();G.add(bk);P.bike=bk;const bc=OPT.bike[L.bike];
  const wheelG=new THREE.TorusGeometry(.34,.045,6,20);const tm=new THREE.MeshLambertMaterial({color:col('#222222')});
  for(const z of [-.55,.55]){const w=new THREE.Mesh(wheelG,tm);w.rotation.y=Math.PI/2;w.position.set(0,.36,z);w.castShadow=true;bk.add(w)}
  const fr=box(.06,.06,1.0,bc);fr.position.set(0,.62,0);bk.add(fr);const sp=box(.06,.55,.06,bc);sp.position.set(0,.62,-.25);sp.rotation.x=.3;bk.add(sp);
  const fk=box(.06,.6,.06,bc);fk.position.set(0,.62,.5);fk.rotation.x=-.25;bk.add(fk);const hb2=box(.55,.05,.05,'#222222');hb2.position.set(0,.95,.45);bk.add(hb2);const seat=box(.14,.05,.24,'#222222');seat.position.set(0,.9,-.33);bk.add(seat);
  bk.visible=G===charG?pl.bike:false;if(G===charG)parts=P;return P;
}

/* ---------- multiplayer (Cloudflare relay; URL set in config.js) ---------- */
const MP={url:(window.UTK_MP_URL||'').trim(),ws:null,id:null,on:false,ok:false,retry:1,sendT:0,last:null,peers:new Map(),hiKey:''};
const LOOKK=['top','shirt','bottom','pants','skin','hair','hat','pack','bike'];
function myName(){let n=store.get('name','');if(!n){n='Vol'+(100+Math.floor(Math.random()*900));store.set('name',n)}return String(n).slice(0,16)}
function lookArr(){return LOOKK.map(k=>look[k]|0)}
function lookObj(a){const o={};LOOKK.forEach((k,i)=>{const n=OPT[k].length;o[k]=Math.max(0,Math.min(n-1,(a&&a[i])|0))});return o}
function mpStart(){if(MP.on||!MP.url)return;MP.on=true;mpConnect()}
function mpConnect(){let ws;try{ws=new WebSocket(MP.url)}catch(e){return}MP.ws=ws;
  ws.onopen=()=>{MP.ok=true;MP.retry=1;MP.hiKey='';mpHello()};
  ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(_){return}
    if(m.t==='welcome'){MP.id=m.id;for(const id of [...MP.peers.keys()])mpDrop(id);(m.all||[]).forEach(mpJoin);mpHud()}
    else if(m.t==='j'){mpJoin(m);mpHud()}else if(m.t==='p'){const r=MP.peers.get(m.id);if(r)mpPos(r,m.p)}else if(m.t==='q'){mpDrop(m.id);mpHud()}};
  ws.onclose=()=>{MP.ok=false;MP.ws=null;for(const id of [...MP.peers.keys()])mpDrop(id);mpHud();MP.retry=Math.min(30,MP.retry*2);setTimeout(mpConnect,MP.retry*1000)};
  ws.onerror=()=>{}}
function mpSend(o){if(MP.ok&&MP.ws&&MP.ws.readyState===1)MP.ws.send(JSON.stringify(o))}
function mpHello(){const n=myName(),l=lookArr(),k=n+'|'+l.join();if(k===MP.hiKey)return;MP.hiKey=k;mpSend({t:'hi',n,l});MP.last=null}
function nameTag(n){const c=document.createElement('canvas');const g=c.getContext('2d');g.font='600 40px "Barlow Condensed",sans-serif';const w=Math.ceil(g.measureText(n).width)+36;c.width=w;c.height=60;
  g.fillStyle='rgba(20,22,26,.72)';g.beginPath();g.moveTo(14,0);g.arcTo(w,0,w,60,14);g.arcTo(w,60,0,60,14);g.arcTo(0,60,0,0,14);g.arcTo(0,0,w,0,14);g.fill();
  g.fillStyle='#fff';g.font='600 40px "Barlow Condensed",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(n,w/2,32);
  const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthWrite:false}));sp.scale.set(w/60*.38,.38,1);sp.position.y=2.45;sp.renderOrder=5;return sp}
function mpJoin(m){if(!m||typeof m.id!=='string'||m.id===MP.id)return;let r=MP.peers.get(m.id);const n=String(m.n||'Vol').slice(0,16),lk=JSON.stringify(m.l||[]);
  if(!r){if(MP.peers.size>=59)return;r={G:new THREE.Group(),x:0,y:0,g:0,d:0,tx:0,ty:0,tg:0,td:0,b:0,v:0,anim:0,has:false,lk:'',n:''};scene.add(r.G);r.G.visible=false;MP.peers.set(m.id,r)}
  if(r.lk!==lk||r.n!==n){const L=lookObj(m.l);while(r.G.children.length)r.G.remove(r.G.children[0]);const body=new THREE.Group();r.G.add(body);r.parts=makeChar(body,L);r.tag=nameTag(n);r.G.add(r.tag);r.lk=lk;r.n=n}
  if(m.p)mpPos(r,m.p)}
function mpPos(r,p){if(!Array.isArray(p))return;r.tx=+p[0]||0;r.ty=+p[1]||0;r.tg=+p[2]||0;r.td=+p[3]||0;r.b=p[4]?1:0;r.v=+p[5]||0;if(!r.has){r.x=r.tx;r.y=r.ty;r.g=r.tg;r.d=r.td;r.has=true}r.seen=performance.now()}
function mpDrop(id){const r=MP.peers.get(id);if(!r)return;scene.remove(r.G);r.G.traverse(o=>{if(o.material&&o.material.map)o.material.map.dispose()});MP.peers.delete(id)}
function mpHud(){const el=$('mpc');if(!el)return;if(!MP.url){el.classList.add('hide');return}el.classList.remove('hide');const n=MP.peers.size+1;el.textContent=MP.ok?(n===1?'1 player online':n+' players online'):'Connecting…'}
function mpUpdate(dt,moving,speed){if(!MP.url)return;if(mode==='play')mpStart();
  if(MP.ok&&MP.id){MP.sendT-=dt;const p=[+pl.x.toFixed(2),+pl.y.toFixed(2),+(pl.gy+pl.h).toFixed(2),+heading.toFixed(2),pl.bike?1:0,moving?+speed.toFixed(1):0];
    const L=MP.last;const ch=!L||Math.hypot(p[0]-L[0],p[1]-L[1])>0.05||Math.abs(p[2]-L[2])>0.05||Math.abs(p[3]-L[3])>0.03||p[4]!==L[4]||(p[5]>0)!==(L[5]>0);
    if(MP.sendT<=0&&ch){mpSend({t:'p',p});MP.last=p;MP.sendT=1/8}}
  const k=Math.min(1,dt*10);
  for(const r of MP.peers.values()){if(!r.has||!r.parts)continue;r.G.visible=true;r.x+=(r.tx-r.x)*k;r.y+=(r.ty-r.y)*k;r.g+=(r.tg-r.g)*k;let e=r.td-r.d;while(e>Math.PI)e-=2*Math.PI;while(e<-Math.PI)e+=2*Math.PI;r.d+=e*k;
    if(Math.hypot(r.tx-r.x,r.ty-r.y)>30){r.x=r.tx;r.y=r.ty;r.g=r.tg}
    r.G.position.set(r.x,r.g,-r.y);r.G.children[0].rotation.y=r.d;const P=r.parts;P.bike.visible=!!r.b;r.anim+=dt*r.v*(r.b?1.6:2.3);
    if(r.b){P.ll.rotation.x=-1.1+Math.sin(r.anim)*.5;P.lr.rotation.x=-1.1-Math.sin(r.anim)*.5;P.al.rotation.x=P.ar.rotation.x=-1.0;P.body.position.set(0,.18,-.12);P.body.rotation.x=.25}
    else{const q=Math.min(1,r.v/3.6),sw=Math.sin(r.anim)*.7*q;P.ll.rotation.x=sw;P.lr.rotation.x=-sw;P.al.rotation.x=-sw;P.ar.rotation.x=sw;P.body.position.set(0,0,0);P.body.rotation.x=0}}}

/* ---------- collision & location ---------- */
function blocked(x,y,r){for(const id of wgrid[Math.floor(x/CELL)+','+Math.floor(y/CELL)]||[])if(lineD(x,y,walls[id])<r+.15)return true;
  if(H(x,y)<0.6&&bridgeH(x,y,pl.gy)===null)return true;for(const i of near(x,y)){const s=solids[i];if(pip(x,y,s.f)||segD(x,y,s.f)<r)return true}return false}
function freeSpot(x,y){if(!blocked(x,y,.6))return [x,y];for(let rad=4;rad<200;rad+=4)for(let k=0;k<16;k++){const a=k/16*Math.PI*2;const px=x+Math.cos(a)*rad,py=y+Math.sin(a)*rad;if(!blocked(px,py,.6))return [px,py]}return [x,y]}
function locate(){let best=null,bd=22;for(const i of near(pl.x,pl.y)){const s=solids[i];if(!s.n)continue;const d=segD(pl.x,pl.y,s.f);if(d<bd){bd=d;best=s.n}}
  let road=null,rd=12;for(const i of new Set(roadIdx[Math.floor(pl.x/CELL)+','+Math.floor(pl.y/CELL)]||[])){const r=D.roads[i];const d=lineD(pl.x,pl.y,r[1]);if(d<rd){rd=d;road=r[3]}}
  const title=best||road||'UT Knoxville';let sub=best?(road?'on '+road:'University of Tennessee'):(road==='Cumberland Avenue'?'The Strip':road?'Knoxville, Tennessee':'University of Tennessee');
  let T=title,U=sub;let sd=10;for(const s of SHOPS){const d=Math.hypot(s[0]-pl.x,s[1]-pl.y);if(d<sd){sd=d;T=s[2];U=(best&&best!==s[2]?best:road||'Knoxville')}}
  let bd2=9;for(const s of STOPS){const d=Math.hypot(s[0]-pl.x,s[1]-pl.y);if(d<bd2){bd2=d;T=s[2];U='KAT bus stop · Route'+(s[3].length>1?'s ':' ')+s[3].join(', ')}}
  $('wn').textContent=T;$('ws').textContent=U+' · '+$('clock').textContent}
function camHit(tx,ty,tz,dx,dy,dz,maxD){for(let d=0.8;d<maxD;d+=0.6){const x=tx+dx*d,y=ty+dy*d,z=tz+dz*d;const n2=-z;for(const i of near(x,n2)){const s=solids[i];if(y<s.top&&pip(x,n2,s.f))return d-0.5}}return maxD}

/* ---------- landmarks ---------- */
let target=-1,targetPt=null;
function setTarget(i,pt){target=i;targetPt=i>=0?D.landmarks[i]:pt||null;$('way').classList.toggle('hide',!targetPt);refreshBeacons();renderTour()}
$('wx').onclick=()=>{setTarget(-1);mapPick=null};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderTour(){const L=D.landmarks;$('tc').textContent=L.filter(l=>visited.has(l.n)).length+'/'+L.length;
  $('tour').innerHTML='<h2>Campus tour</h2>'+L.map((l,i)=>`<div class="r"><span class="chk ${visited.has(l.n)?'v':''}"></span><span><b>${esc(l.n)}</b><small>${esc(l.b)}</small></span><button data-g="${i}" ${i===target?'class="pri"':''}>Guide</button><button data-t="${i}">Go</button></div>`).join('')+
  (visited.size?'<div style="padding:8px 6px"><button id="reset" style="width:100%;box-shadow:none;border:1px solid var(--line)">Reset tour progress</button></div>':'')}
$('tour').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='reset'){visited.clear();store.set('visited',[]);refreshBeacons();renderTour();return}
  if(b.dataset.g!==undefined){const i=+b.dataset.g;setTarget(target===i?-1:i)}
  if(b.dataset.t!==undefined){const l=D.landmarks[+b.dataset.t];teleport(l.x,l.y,l.r+14);setTarget(+b.dataset.t)}});
function teleport(x,y,off){let px=x,py=y;if(off){const a=Math.atan2(pl.y-y,pl.x-x);px=x+Math.cos(a)*off;py=y+Math.sin(a)*off}[pl.x,pl.y]=freeSpot(px,py);pl.gy=H(pl.x,pl.y);heading=Math.atan2(x-pl.x,-(y-pl.y));yaw=heading+Math.PI}
let toastT=0;
function toast(k,n,b){$('tk').textContent=k;$('tn').textContent=n;$('tb').textContent=b;$('toast').classList.add('show');toastT=3.2}
function checkVisits(){D.landmarks.forEach((l,i)=>{if(visited.has(l.n))return;if(Math.hypot(pl.x-l.x,pl.y-l.y)<l.r){visited.add(l.n);store.set('visited',[...visited]);toast('Visited',l.n,l.b);if(l.n==='Ayres Hall')chime(null,0.12);if(target===i)setTarget(-1);refreshBeacons();renderTour()}})}

/* ---------- input ---------- */
const keys={};let mode='title',dragging=false,lastX=0,lastY=0,joy={x:0,y:0,id:null},lookId=null,pinch=null;
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;keys[e.code]=true;
  if(mode!=='play')return;
  if(e.code==='KeyB')toggleBike();if(e.code==='KeyM')openMap();if(e.code==='KeyV')setView(S.view==='first'?'third':'first');if(e.code==='KeyP')togglePhoto();if(e.code==='Space'){jump();e.preventDefault()}
  if(e.code==='Escape'&&document.body.classList.contains('photo'))togglePhoto();if(e.code.startsWith('Arrow'))e.preventDefault()});
addEventListener('keyup',e=>{keys[e.code]=false});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){if(lookId===null&&(e.clientX>innerWidth*0.35||document.body.classList.contains('photo'))){lookId=e.pointerId;lastX=e.clientX;lastY=e.clientY}return}dragging=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if((e.pointerType==='touch'&&e.pointerId===lookId)||dragging&&e.pointerType!=='touch'){yaw-=(e.clientX-lastX)*0.006;pitch=clamp(pitch+(e.clientY-lastY)*0.004,S.view==='first'?-0.9:0.02,1.35);lastX=e.clientX;lastY=e.clientY}});
const endLook=e=>{if(e.pointerId===lookId)lookId=null;dragging=false};canvas.addEventListener('pointerup',endLook);canvas.addEventListener('pointercancel',endLook);
canvas.addEventListener('wheel',e=>{dist=clamp(dist*(1+Math.sign(e.deltaY)*0.1),2.5,70);e.preventDefault()},{passive:false});
canvas.addEventListener('touchstart',e=>{if(e.touches.length===2){pinch={d:Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY),s:dist}}},{passive:true});
canvas.addEventListener('touchmove',e=>{if(pinch&&e.touches.length===2){const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);dist=clamp(pinch.s*pinch.d/d,2.5,70)}},{passive:true});
canvas.addEventListener('touchend',()=>{pinch=null},{passive:true});
const J=$('joy'),Ji=J.firstElementChild;
J.addEventListener('pointerdown',e=>{joy.id=e.pointerId;J.setPointerCapture(e.pointerId);moveJoy(e)});J.addEventListener('pointermove',e=>{if(e.pointerId===joy.id)moveJoy(e)});
const endJ=e=>{if(e.pointerId===joy.id){joy={x:0,y:0,id:null};Ji.style.transform=''}};J.addEventListener('pointerup',endJ);J.addEventListener('pointercancel',endJ);
function moveJoy(e){const r=J.getBoundingClientRect();let dx=(e.clientX-r.left-r.width/2)/(r.width/2),dy=(e.clientY-r.top-r.height/2)/(r.height/2);const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}joy.x=dx;joy.y=dy;Ji.style.transform=`translate(${dx*37}px,${dy*37}px)`}
$('jump').onclick=()=>jump();
function jump(){if(pl.h<=0.001&&!pl.bike)pl.vy=4.6}
function toggleBike(){pl.bike=!pl.bike;parts.bike.visible=pl.bike;$('bikeb').classList.toggle('on',pl.bike)}
$('bikeb').onclick=toggleBike;
function setView(v){S.view=v;store.set('settings',S);if(v==='first')pitch=0.32;renderSettings()}
function togglePhoto(){const on=!document.body.classList.contains('photo');document.body.classList.toggle('photo',on);$('photox').classList.toggle('hide',!on);$('photohint').classList.toggle('hide',!on);refreshBeacons();if(on){$('settings').classList.add('hide');mode='play'}}
$('photox').onclick=togglePhoto;$('photob').onclick=togglePhoto;

/* ---------- panels ---------- */
function openMap(){if(!mapC)return;$('bigmap').classList.remove('hide');mode='map';requestAnimationFrame(drawBig)}
$('mapb').onclick=openMap;mini.onclick=openMap;
$('mapx').onclick=()=>{$('bigmap').classList.add('hide');mode='play'};
$('tp').onclick=()=>{if(mapPick){teleport(mapPick[0],mapPick[1],target>=0?D.landmarks[target].r+14:0)}$('bigmap').classList.add('hide');mode='play'};
$('tourb').onclick=()=>$('tour').classList.toggle('hide');
$('helpb').onclick=()=>{$('help').classList.remove('hide')};$('helpx').onclick=()=>$('help').classList.add('hide');
function buildCustom(){const ni=$('pname');if(ni&&!ni.dataset.w){ni.dataset.w=1;ni.value=myName();ni.oninput=()=>{const v=ni.value.replace(/[<>]/g,'').trim().slice(0,16);if(v){store.set('name',v);clearTimeout(ni._t);ni._t=setTimeout(mpHello,600)}}}for(const el of document.querySelectorAll('#custom .sw')){const k=el.dataset.k;el.innerHTML='';OPT[k].forEach((v,i)=>{const b=document.createElement('button');if(el.classList.contains('tx'))b.textContent=v;else{b.style.background=v;b.setAttribute('aria-label',k+' '+(i+1))}if(look[k]===i)b.classList.add('sel');b.onclick=()=>{look[k]=i;store.set('look',look);makeChar();buildCustom();mpHello()};el.appendChild(b)})}}
let prevMode='title';
function openCustom(){prevMode=mode==='custom'?prevMode:mode;mode='custom';buildCustom();$('custom').classList.remove('hide');$('title').classList.add('hide');$('hud').classList.add('hide')}
$('cust1').onclick=openCustom;$('custb').onclick=openCustom;
$('custdone').onclick=()=>{$('custom').classList.add('hide');if(prevMode==='title'){mode='title';$('title').classList.remove('hide')}else startPlay()};
const SEG={live:[['Live',true],['Custom',false]],gameday:[['Off',false],['On',true]],life:[['Off',false],['On',true]],sound:[['Off',false],['On',true]],view:[['Third person','third'],['First person','first']],quality:[['High','high'],['Low','low']],ground:[['Detailed','detail'],['Aerial photo','photo'],['Stylized','paint']]};
function renderSettings(){for(const el of document.querySelectorAll('#settings .seg')){const k=el.dataset.s;el.innerHTML='';for(const [lbl,val] of SEG[k]){const b=document.createElement('button');b.textContent=lbl;if(S[k]===val)b.classList.add('sel');b.onclick=()=>{setSetting(k,val)};el.appendChild(b)}}
  $('hour').value=S.hour;$('hour').disabled=false;$('clocks').textContent=S.live?'Following the real time in Knoxville':'Drag to set the time'}
function setSetting(k,v){const was=S[k];S[k]=v;store.set('settings',S);
  if(k==='gameday'||k==='life'||(k==='quality'&&was!==v)){if(D){assignPeople();assignCars();assignBuses()}if(k==='gameday'&&v&&mode==='play')toast('Game day','Neyland is packed','Tailgates are up around the stadium')}
  if(k==='quality')applyQuality();if(k==='ground')applyGround();if(k==='sound'&&v)initAudio();if(k==='live'&&!v){const p=nyParts(new Date());S.hour=p.hour+p.minute/60}renderSettings();if(D)updateSky()}
$('hour').addEventListener('input',e=>{S.hour=+e.target.value;S.live=false;store.set('settings',S);$('clocks').textContent='Drag to set the time';for(const b of document.querySelectorAll('#settings .seg[data-s=live] button'))b.classList.toggle('sel',b.textContent==='Custom');updateSky()});
$('setb').onclick=()=>{renderSettings();$('settings').classList.remove('hide')};$('setx').onclick=()=>$('settings').classList.add('hide');
function startPlay(){mode='play';$('title').classList.add('hide');$('hud').classList.remove('hide');initAudio();if(AU.ctx&&AU.ctx.state==='suspended')AU.ctx.resume();
  if(isTouch){document.body.classList.add('touch');$('joy').classList.remove('hide');$('jump').classList.remove('hide')}
  if(!store.get('seenHelp2',false)){$('help').classList.remove('hide');store.set('seenHelp2',true)}}
$('play').onclick=startPlay;

/* ---------- loop ---------- */
const clock=new THREE.Clock();let t=0,locT=0,skyT=0,lampT=0,lastStep=0;const camT=new THREE.Vector3(),camDir=new THREE.Vector3();
function frame(dt){
  t+=dt;let moving=false,speed=0;
  skyT-=dt;if(skyT<=0){const p=updateSky();skyT=0.5;if(S.live&&p.minute<1&&p.hour!==lastHour&&lastHour>=0&&D.special.ayres){const d=Math.hypot(pl.x-D.special.ayres[0],pl.y-D.special.ayres[1]);if(d<800)chime(p.hour%12||12,0.14*(1-d/800))}lastHour=p.hour}
  if(mode==='play'){
    let f=0,s=0;
    if(keys.KeyW||keys.ArrowUp)f+=1;if(keys.KeyS||keys.ArrowDown)f-=1;if(keys.KeyD||keys.ArrowRight)s+=1;if(keys.KeyA||keys.ArrowLeft)s-=1;
    if(keys.KeyQ)yaw+=dt*1.8;if(keys.KeyE)yaw-=dt*1.8;let run=keys.ShiftLeft||keys.ShiftRight;
    if(joy.id!==null){f=-joy.y;s=joy.x;if(Math.hypot(joy.x,joy.y)>.92)run=true}
    const l=Math.hypot(f,s);
    if(l>0.08){const k=Math.min(1,l);f/=l;s/=l;speed=(pl.bike?13:run?7.5:3.6)*k;moving=true;
      const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw);const dx=(fx*f+rx*s)*speed*dt,dz=(fz*f+rz*s)*speed*dt;
      const nx=pl.x+dx,ny=pl.y-dz,R=pl.bike?.5:.35;const onDeck=pl.h<0.3&&bridgeH(pl.x,pl.y,pl.gy)!==null&&pl.gy-H(pl.x,pl.y)>3;const bl=(x,y)=>blocked(x,y,R)||(onDeck&&bridgeH(x,y,pl.gy)===null&&H(x,y)<pl.gy-3);if(!bl(nx,ny)){pl.x=nx;pl.y=ny}else if(!bl(nx,pl.y))pl.x=nx;else if(!bl(pl.x,ny))pl.y=ny;
      const want=Math.atan2(dx,dz);let d=want-heading;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;heading+=d*Math.min(1,dt*10);
      pl.anim+=dt*speed*(pl.bike?1.6:2.3);
      if(pl.bike&&f>0.5&&!dragging&&lookId===null&&S.view!=='first'){let e=(heading+Math.PI)-yaw;while(e>Math.PI)e-=2*Math.PI;while(e<-Math.PI)e+=2*Math.PI;yaw+=e*dt*1.2}
    }else pl.anim*=0.85;
    if(S.view==='first')heading=yaw+Math.PI;
    pl.vy-=12*dt;pl.h=Math.max(0,pl.h+pl.vy*dt);if(pl.h===0)pl.vy=0;
    const q=Math.min(1,l),sw=Math.sin(pl.anim)*(pl.bike?0:0.7*q);
    if(parts.ll){if(pl.bike){parts.ll.rotation.x=-1.1+Math.sin(pl.anim)*.5;parts.lr.rotation.x=-1.1-Math.sin(pl.anim)*.5;parts.al.rotation.x=parts.ar.rotation.x=-1.0;parts.body.position.set(0,.18,-.12);parts.body.rotation.x=.25}
      else{parts.ll.rotation.x=sw;parts.lr.rotation.x=-sw;parts.al.rotation.x=-sw;parts.ar.rotation.x=sw;parts.body.position.set(0,Math.abs(Math.sin(pl.anim))*.05*q,0);parts.body.rotation.x=0}}
    const ph=Math.floor(pl.anim/Math.PI);if(AU.ctx&&S.sound&&moving&&!pl.bike&&pl.h===0&&ph!==lastStep){step(run?0.09:0.06)}lastStep=ph;
    locT-=dt;if(locT<=0){locate();checkVisits();locT=.25}
    if(toastT>0){toastT-=dt;if(toastT<=0)$('toast').classList.remove('show')}
  }
  const tg=groundAt(pl.x,pl.y,pl.gy);pl.gy+=(tg-pl.gy)*Math.min(1,dt*18);const GY=pl.gy;charG.position.set(pl.x,GY+pl.h,-pl.y);charG.rotation.y=heading;
  charG.visible=!(mode==='play'&&S.view==='first');
  mpUpdate(dt,moving,speed);
  if(mode==='title'){const ay=D.special.ayres;const cx=ay[0]-40,cy=ay[1]-170;const a=t*0.05+2.2;const ty0=H(cx,cy);camT.set(cx,ty0,-cy);camera.position.set(cx+Math.sin(a)*380,ty0+115,-cy+Math.cos(a)*380);camera.lookAt(camT)}
  else if(mode==='custom'){camT.set(pl.x,GY+1.1+pl.h,-pl.y);const a=heading+Math.sin(t*.6)*.6;camera.position.set(pl.x+Math.sin(a)*4.2,GY+1.9,-pl.y+Math.cos(a)*4.2);camera.lookAt(camT)}
  else if(S.view==='first'){const lp=pitch-0.32;camera.position.set(pl.x,GY+1.66+pl.h+(pl.bike?.15:0),-pl.y);camDir.set(-Math.sin(yaw)*Math.cos(lp),-Math.sin(lp),-Math.cos(yaw)*Math.cos(lp));camera.lookAt(camera.position.x+camDir.x,camera.position.y+camDir.y,camera.position.z+camDir.z)}
  else{camT.set(pl.x,GY+1.6+pl.h,-pl.y);camDir.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));const hit=camHit(camT.x,camT.y,camT.z,camDir.x,camDir.y,camDir.z,dist);camDist=hit<camDist?hit:camDist+(hit-camDist)*Math.min(1,dt*3);
    camera.position.copy(camT).addScaledVector(camDir,camDist);{const cg=Math.max(0.35,H(camera.position.x,-camera.position.z))+0.7;if(camera.position.y<cg)camera.position.y=cg}camera.lookAt(camT)}
  sky.position.copy(camera.position);fill.position.set(camera.position.x,camera.position.y+1.5,camera.position.z);stars.position.copy(camera.position);
  const focus=mode==='title'?camT:charG.position;const sd=sun.userData.dir||SUNDIR;sun.position.copy(focus).addScaledVector(sd,250);sun.target.position.copy(focus);
  const sc=sun.shadow.camera;const want=mode==='title'?500:90;if(sc.right!==want){Object.assign(sc,{left:-want,right:want,top:want,bottom:-want,far:mode==='title'?1200:600});sc.updateProjectionMatrix()}
  for(const c of clouds){c.position.x+=c.userData.v*dt;if(c.position.x>3200)c.position.x=-3200}
  if(waterMat)waterMat.normalMap.offset.set(t*0.004,t*0.0025);
  lampT-=dt;if(lampT<=0&&LAMPS.length){lampT=0.6;const px=pl.x,py=pl.y;const near4=LAMPS.map(l=>[l,(l[0]-px)**2+(l[1]-py)**2]).sort((a,b)=>a[1]-b[1]).slice(0,4);near4.forEach(([l],k)=>lampLights[k].position.set(l[0],l[2]-0.3,-l[1]))}
  if(targetPt&&mode==='play'){const dx=targetPt.x-pl.x,dy=targetPt.y-pl.y;const d=Math.hypot(dx,dy);$('arrow').style.transform=`rotate(${Math.atan2(dx,dy)+yaw}rad)`;$('wt').textContent=`${targetPt.n} · ${d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km'}`;if(target<0&&d<12)setTarget(-1)}
  for(const b of beacons)b.material.opacity=.22+Math.sin(t*2)*.06;
  TREES.t-=dt;if(TREES.t<=0){TREES.t=0.35;const fp=mode==='title'?camT:charG.position;updateTreeLOD(fp.x,-fp.z)}
  updatePeople(dt);updateCars(dt);updateBuses(dt);updateSignals(dt);updateCranes(dt,t);updateBoats(dt);updateAudio(dt,moving,speed);
}
function loop(){const dt=Math.min(clock.getDelta(),.05);if(D){frame(dt);if(mode==='play'||mode==='map')drawMini()}renderer.render(scene,camera);requestAnimationFrame(loop)}

function build(data){
  D=data;B=D.bounds;
  buildTerrain();buildRoads();
  if(D.props)D.trees=D.trees.concat(D.props.trees);
  buildBuildings();buildNeyland();buildScans();buildSpecials();buildProps();buildTrees();buildBeacons();buildMapCanvas();
  buildPeople();buildCars();buildBuses();buildShopSigns();buildWalkwaySign();buildLetters();buildPylons();buildSignals();buildPedSignals();buildViaducts();buildPatSummitt();buildUtilityPoles();buildCourts();buildParkingLines();buildBoats();buildTents();
}
fetch('campus.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(data=>{
  build(data);const sp=D.special.spawn||[0,0];[pl.x,pl.y]=freeSpot(sp[0],sp[1]);
  if(D.special.ayres){heading=Math.atan2(D.special.ayres[0]-pl.x,-(D.special.ayres[1]-pl.y));yaw=heading+Math.PI}
  pl.gy=H(pl.x,pl.y);makeChar();renderTour();assignPeople();assignCars();assignBuses();updateSky();renderSettings();
  $('load').textContent=`${D.buildings.length} buildings, ${D.roads.length} roads and paths, ${D.landmarks.length} tour stops.`;$('play').disabled=false;
}).catch(e=>{$('load').textContent='Could not load the campus data. Try reloading the page.';console.error(e)});
loop();
}
