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
renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.CustomToneMapping;renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xcfe0ec,450,2700);
const camera=new THREE.PerspectiveCamera(60,1,0.25,9000);
const hemi=new THREE.HemisphereLight(0xdcecff,0x7d7a5c,0.8);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff1dc,2.2);sun.castShadow=true;sun.shadow.bias=-0.0005;sun.shadow.normalBias=0.03;
scene.add(sun,sun.target);
const fill=new THREE.PointLight(0xc8d6ff,0,18,1.2);scene.add(fill);
function AR0(){if(AR0.on){AR.fail=9;AR.hold=0;AR.ft=0;setPR(isTouch?1.1:1.25)}else renderer.setPixelRatio(Math.min(devicePixelRatio,isTouch?1.1:1.25))}
function applyQuality(){const hi=S.quality==='high';AR0();sun.castShadow=true;const m=hi?(isTouch?1024:2048):1024;if(sun.shadow.mapSize.x!==m){sun.shadow.mapSize.set(m,m);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}}resize()}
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
function flatMat(color,order,map){return groundPatch(new THREE.MeshLambertMaterial({color:map?0xffffff:col(color),map:map||null,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1.5,polygonOffsetUnits:-30-order*0.8}))}
function addFlat(pos,mat,order,uv){if(!pos.length)return;
  if(pos.length>54000&&!addFlat.on){const T={};for(let i=0,k=0;i<pos.length;i+=9,k+=6){const c=Math.floor(pos[i]/360)+','+Math.floor(pos[i+2]/360),t=T[c]=T[c]||{p:[],u:[]};for(let q=0;q<9;q++)t.p.push(pos[i+q]);if(uv)for(let q=0;q<6;q++)t.u.push(uv[k+q])}addFlat.on=true;let m=null;for(const c in T){m=addFlat(T[c].p,mat,order,uv?T[c].u:null);m.frustumCulled=true;farOut(m,620,9)}addFlat.on=false;return m}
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

/* ---------- shared shading: sky colour, near + far sun shadows, soft tone curve ---------- */
const LITE=isTouch||S.quality==='low';
const GU={zen:{value:new THREE.Color()},hor:{value:new THREE.Color()},sunC:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,1,0)},glow:{value:1},uNight:{value:0},uDay:{value:1},uPhoto:{value:0},uT:{value:0},tNz:{value:null},tRoof:{value:null},tAO:{value:null},aoB:{value:new THREE.Vector4(0,0,1,1)}};
const SKYGL=`uniform vec3 zen,hor,sunC,sunDir;uniform float glow,uNight,uDay;
vec3 skyCol(vec3 d){float h=max(d.y,0.);vec3 c=mix(hor,zen,1.-pow(1.-min(h*1.02,1.),2.6));float s=max(dot(d,sunDir),0.);float s2=s*s;c+=sunC*(pow(s,12.)*.30*glow+s2*s2*.10*glow);c=mix(c,hor*1.06,exp(-h*9.)*.55);return c;}
vec3 envCol(vec3 d){float a=atan(d.x,d.z);float l=.085+.045*sin(a*7.+.6)+.03*sin(a*19.+1.7)+.018*sin(a*53.);vec3 g=mix(vec3(.055,.075,.035),vec3(.12,.115,.10),step(.35,sin(a*11.)))*(uDay*.9+.05);return mix(d.y<-.02?g*1.4:g,skyCol(d),smoothstep(l-.02,l+.025,d.y));}
`;
const HASHGL=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ln(float f,float w,float a){float d=min(f,1.-f);return mix(clamp((w*.5-d)/max(a,1e-4)+.5,0.,1.),min(w,1.),smoothstep(.3,.8,a));}
`;
/* The sun lights everything through two shadow maps: a sharp one around the player, redrawn every frame,
   and one for the whole campus that is drawn only when the sun moves. */
const SHFN=`
	float shBil(sampler2D m,vec2 ms,vec2 p,float z){vec2 tx=1./ms,t=p*ms-.5,f=fract(t),b=(floor(t)+.5)*tx;return mix(mix(texture2DCompare(m,b,z),texture2DCompare(m,b+vec2(tx.x,0.),z),f.x),mix(texture2DCompare(m,b+vec2(0.,tx.y),z),texture2DCompare(m,b+tx,z),f.x),f.y);}
	float shBox(sampler2D m,vec2 ms,vec2 p,float z){vec2 tx=1./ms,t=p*ms,f=fract(t),b=(floor(t)-.5)*tx;vec3 w=vec3(1.-f.x,1.,f.x);
		return (dot(w,vec3(texture2DCompare(m,b,z),texture2DCompare(m,b+vec2(tx.x,0.),z),texture2DCompare(m,b+vec2(2.*tx.x,0.),z)))*(1.-f.y)
		+dot(w,vec3(texture2DCompare(m,b+vec2(0.,tx.y),z),texture2DCompare(m,b+tx,z),texture2DCompare(m,b+vec2(2.*tx.x,tx.y),z)))
		+dot(w,vec3(texture2DCompare(m,b+vec2(0.,2.*tx.y),z),texture2DCompare(m,b+vec2(tx.x,2.*tx.y),z),texture2DCompare(m,b+2.*tx,z)))*f.y)*.25;}
`;
const SUNSH=`
	{ vec4 c0=vDirectionalShadowCoord[0];vec3 p0=c0.xyz/c0.w;vec2 e0=abs(p0.xy-.5)*2.;float f0=smoothstep(.84,.98,max(e0.x,e0.y));if(p0.z>1.)f0=1.;
	#if defined( CHEAPSH )${LITE?' || 1':''}
	#define SHN shBil
	#else
	#define SHN shBox
	#endif
	float sh=1.;if(f0<1.)sh=SHN(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,p0.xy,p0.z+directionalLightShadows[0].shadowBias);
	#if NUM_DIR_LIGHT_SHADOWS > 1
	if(f0>0.){vec4 c1=vDirectionalShadowCoord[1];vec3 p1=c1.xyz/c1.w;float s1=1.;if(all(greaterThan(p1,vec3(0.)))&&all(lessThan(p1,vec3(1.)))){vec2 ms=directionalLightShadows[1].shadowMapSize;float z=p1.z+directionalLightShadows[1].shadowBias;
	s1=gl_FragCoord.w<.0045?shBil(directionalShadowMap[1],ms,p1.xy,z):SHN(directionalShadowMap[1],ms,p1.xy,z);}
	sh=mix(sh,s1,f0);}
	#endif
	SUNOUT }
`;
{const C=THREE.ShaderChunk;{const q=C.shadowmap_pars_fragment,k=q.indexOf('float getShadow(');C.shadowmap_pars_fragment=q.slice(0,k)+SHFN+q.slice(k)}
  let a=C.lights_fragment_begin,i=a.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'),j=a.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  C.lights_fragment_begin=a.slice(0,i)+`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	getDirectionalDirectLightIrradiance( directionalLights[0], geometry, directLight );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	if(directLight.visible&&receiveShadow&&dot(geometry.normal,directLight.direction)>-.2)${SUNSH.replace('SUNOUT','directLight.color*=sh;')}
	#endif
	#ifdef SUNVIS
	directLight.color*=gSun;
	#endif
	RE_Direct( directLight, geometry, material, reflectedLight );
#endif
`+a.slice(j);
  a=C.shadowmask_pars_fragment;i=a.indexOf('#if NUM_DIR_LIGHT_SHADOWS > 0');j=a.indexOf('#if NUM_SPOT_LIGHT_SHADOWS > 0');
  C.shadowmask_pars_fragment=a.slice(0,i)+`#if NUM_DIR_LIGHT_SHADOWS > 0
	if(receiveShadow)${SUNSH.replace('SUNOUT','shadow*=sh;')}
	#endif
	`+a.slice(j);
  // gentle filmic curve: keeps colours natural instead of pushing them to neon
  C.tonemapping_fragment=`#ifdef USE_FOG
	gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,(1.-exp(-pow(fogDepth/5200.,1.35)))*.92);
#endif
`+C.tonemapping_fragment;C.fog_fragment='';
  C.tonemapping_pars_fragment=C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`vec3 CustomToneMapping( vec3 color ){
	color=max(color*toneMappingExposure,0.);
	const mat3 A=mat3(.842479,.0423283,.0423757,.0784336,.878469,.0784336,.0792237,.0791661,.879142);
	const mat3 B=mat3(1.19688,-.0528969,-.0529716,-.0980209,1.1519,-.0980435,-.0990297,-.0989612,1.15107);
	color=A*color;color=clamp((log2(max(color,1e-8))+12.47393)/16.5,0.,1.);
	vec3 x2=color*color,x4=x2*x2;color=15.5*x4*x2-40.14*x4*color+31.96*x4-6.868*x2*color+.4298*x2+.1191*color-.00232;
	float l=dot(color,vec3(.2126,.7152,.0722));color=pow(max(color,0.),vec3(1.27));color=l+(color-l)*1.17;
	color=B*color;return pow(clamp(color,0.,1.),vec3(2.2)); }`)}
const sunFar=new THREE.DirectionalLight(0xffffff,0);sunFar.castShadow=true;sunFar.shadow.autoUpdate=false;sunFar.shadow.bias=-0.0007;sunFar.shadow.normalBias=0.35;
{const m=LITE?2048:4096;sunFar.shadow.mapSize.set(m,m);Object.assign(sunFar.shadow.camera,{left:-1300,right:1300,top:1300,bottom:-1300,near:50,far:4200})}
const FARCAST=[];let farDir=new THREE.Vector3(9,9,9),farT=0,farWant=false;
function updateFarShadow(force){ // campus-wide shadows: only when the sun has moved
  farWant=false;const d=sun.userData.dir;if(!d||!D)return;if(!force&&farDir.distanceTo(d)<0.02)return;farDir.copy(d);
  const cy=20;sunFar.target.position.set(0,cy,0);sunFar.position.set(d.x*2100,cy+d.y*2100,d.z*2100);
  // fit the box to the campus as the sun sees it
  const cam=sunFar.shadow.camera,R=new THREE.Matrix4().lookAt(sunFar.position,sunFar.target.position,new THREE.Vector3(0,1,0)),X=new THREE.Vector3().setFromMatrixColumn(R,0),Y=new THREE.Vector3().setFromMatrixColumn(R,1);let hx=0,hy=0;const v=new THREE.Vector3();
  for(const x of [B[0]-60,B[2]+60])for(const y of [B[1]-60,B[3]+60])for(const h of [0,60]){v.set(x,h-cy,-y);hx=Math.max(hx,Math.abs(v.dot(X)));hy=Math.max(hy,Math.abs(v.dot(Y)))}
  cam.left=-hx;cam.right=hx;cam.top=hy;cam.bottom=-hy;cam.updateProjectionMatrix();sunFar.updateMatrixWorld();sunFar.target.updateMatrixWorld();
  for(const m of FARCAST)m.visible=true;const hid=[];for(const m of NOFAR)if(m.visible){m.visible=false;hid.push(m)}
  sunFar.shadow.needsUpdate=true;const was=sun.shadow.autoUpdate;sun.shadow.autoUpdate=!sun.shadow.map;if(!farCam){farCam=new THREE.PerspectiveCamera(5,1,.1,1);farCam.position.set(0,5e4,0);farCam.lookAt(0,1e5,1)}renderer.render(scene,farCam);sun.shadow.autoUpdate=was;
  for(const m of FARCAST)m.visible=false;for(const m of hid)m.visible=true}
const NOFAR=[];let farCam=null;
/* ---------- only draw what can be seen ----------
   Copies of small things (lamps, benches, signals, people, cars) are sorted into: near enough to throw a shadow,
   near enough to see, and too far. The graphics card only gets the first two. */
let SHP=false;{const sm=renderer.shadowMap,r0=sm.render;sm.render=function(a,b,c){SHP=true;r0.call(sm,a,b,c);SHP=false}}
const SHR=128,CUL={S:[],H:[],G:[],x:1e9,z:0,fx:1e9,fz:0,h:0,dirty:true,ttl:null};
function cullSet(m,R){const n=m.count,o={m,n,R,A:m.instanceMatrix.array.slice(0,n*16),C:m.instanceColor?m.instanceColor.array.slice(0,n*3):null,a:n,b:n,cs:m.castShadow};
  Object.defineProperty(m,'count',{configurable:true,get:()=>SHP?o.b:o.a,set(){}});m.userData.cul=o;CUL.S.push(o);NOFAR.push(m)}
function cullFrom(k,R){for(const m of scene.children.slice(k))if(m.isInstancedMesh&&m.count>=100&&m.instanceMatrix.usage===THREE.StaticDrawUsage&&!m.userData.cul)cullSet(m,R)}
const getM=(m,i,q)=>{if(m.userData.cul)q.fromArray(m.userData.cul.A,i*16);else m.getMatrixAt(i,q)},putM=(m,i,q)=>{if(m.userData.cul){q.toArray(m.userData.cul.A,i*16);CUL.dirty=true}else m.setMatrixAt(i,q)};
/* whole meshes that are too small to matter from far away */
function farOut(m,R,k){if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();CUL.H.push([m,R,k||30]);return m}
/* hills far away need fewer triangles; the rim of every tile keeps all its points, so no gaps open between tiles */
function groundLOD(m,i0,j0,i1,j1,nx){const L=[m];for(const s of [2,4]){const I=[],ie=i0+Math.floor((i1-i0)/s)*s,je=j0+Math.floor((j1-j0)/s)*s,h=s/2,V=(i,j)=>j*nx+i;
    for(let j=j0;j<je;j+=s)for(let i=i0;i<ie;i+=s){const c=V(i+h,j+h),e=(a,b,di,dj,n)=>{for(let k=0;k<n;k++){const q=s/n;I.push(c,V(a+di*q*(k+1),b+dj*q*(k+1)),V(a+di*q*k,b+dj*q*k))}};
        e(i,j,1,0,j===j0?s:1);e(i+s,j,0,1,i+s===ie?s:1);e(i+s,j+s,-1,0,j+s===je?s:1);e(i,j+s,0,-1,i===i0?s:1)}
    for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++)if(i>=ie||j>=je){const a=V(i,j),b=a+1,c=a+nx,d=c+1;I.push(a,b,c,b,d,c)}
    const g=new THREE.BufferGeometry();for(const k in m.geometry.attributes)g.setAttribute(k,m.geometry.attributes[k]);g.setIndex(I);g.boundingBox=m.geometry.boundingBox;g.boundingSphere=m.geometry.boundingSphere;const w=new THREE.Mesh(g,m.material);w.receiveShadow=true;w.visible=false;scene.add(w);GROUND.parts.push(w);L.push(w)}CUL.G.push(L)}
function cullTick(force){const ttl=mode==='title',f=ttl?camT:charG.position,c=camera.position,h=Math.max(0,c.y-Math.max(.35,H(c.x,-c.z))-7);
  if(!force&&!CUL.dirty&&CUL.ttl===ttl&&Math.abs(c.x-CUL.x)+Math.abs(c.z-CUL.z)<10&&Math.abs(f.x-CUL.fx)+Math.abs(f.z-CUL.fz)<10&&Math.abs(h-CUL.h)<6)return;
  CUL.dirty=false;CUL.ttl=ttl;CUL.x=c.x;CUL.z=c.z;CUL.fx=f.x;CUL.fz=f.z;CUL.h=h;const fx=f.x,fz=f.z,cx=c.x,cz=c.z,S2=(ttl?4:SHR)**2,lk=S.quality==='high'?1:.72,far=[];
  for(const o of CUL.S){const A=o.A,C=o.C,m=o.m,T=m.instanceMatrix.array,E=C?m.instanceColor.array:null,R2=(o.R*lk+h*2.4)**2;let k=0;far.length=0;
    const put=i=>{const a=i*16,b=k*16;for(let q=0;q<16;q++)T[b+q]=A[a+q];if(E){E[3*k]=C[3*i];E[3*k+1]=C[3*i+1];E[3*k+2]=C[3*i+2]}k++};
    for(let i=0;i<o.n;i++){const j=i*16,x=A[j+12],z=A[j+14];if(A[j+5]===0&&A[j]===0)continue;const dx=x-fx,dz=z-fz;if(dx*dx+dz*dz<S2)put(i);else{const ex=x-cx,ez=z-cz;if(ex*ex+ez*ez<R2)far.push(i)}}
    o.b=k;for(const i of far)put(i);o.a=k;m.visible=k>0;m.castShadow=o.cs&&o.b>0;m.instanceMatrix.updateRange.count=k*16;m.instanceMatrix.needsUpdate=k>0;if(E){m.instanceColor.updateRange.count=k*3;m.instanceColor.needsUpdate=k>0}}
  for(const [m,R,q] of CUL.H){const b=m.geometry.boundingSphere,d=Math.hypot(b.center.x-cx,b.center.y-c.y,b.center.z-cz)-b.radius;m.visible=d<R*lk*(1+h/q)}
  for(const L of CUL.G){const b=L[0].geometry.boundingBox,d=Math.hypot(Math.max(b.min.x-cx,cx-b.max.x,0),Math.max(b.min.z-cz,cz-b.max.z,0)),k=h>22?(d<420+h*2?0:1):d<230*lk?0:d<680?1:2;L.forEach((m,i)=>{m.visible=i===k})}}
/* cut one big mesh into squares so that the parts out of view are skipped */
function tileMesh(m,size,R){const g=m.geometry,P=g.attributes.position,ix=g.index?g.index.array:null,n=ix?ix.length:P.count,T=new Map();
  for(let i=0;i<n;i+=3){const a=ix?ix[i]:i,b=ix?ix[i+1]:i+1,c=ix?ix[i+2]:i+2,k=Math.floor((P.getX(a)+P.getX(b)+P.getX(c))/3/size)+','+Math.floor((P.getZ(a)+P.getZ(b)+P.getZ(c))/3/size);let t=T.get(k);if(!t)T.set(k,t=[]);t.push(a,b,c)}
  const v=new THREE.Vector3(),out=[];scene.remove(m);for(const t of T.values()){const q=new THREE.BufferGeometry();for(const k in g.attributes)q.setAttribute(k,g.attributes[k]);q.setIndex(t);const bx=new THREE.Box3();for(const i of t)bx.expandByPoint(v.fromBufferAttribute(P,i));q.boundingSphere=bx.getBoundingSphere(new THREE.Sphere());q.boundingBox=bx;
    const w=new THREE.Mesh(q,m.material);w.castShadow=m.castShadow;w.receiveShadow=m.receiveShadow;w.renderOrder=m.renderOrder;w.customDepthMaterial=m.customDepthMaterial;scene.add(w);out.push(w);if(R<1e6)CUL.H.push([w,R,30])}return out}
/* moving things: each part is a set of copies; every copy in view gets a slot, nearest first */
function crew(M,N,small){const o={M,small,per:{},C:{},n:0,m:0,b:0,ids:[],t:0};for(const k in M){const m=M[k],p=o.per[k]=m.instanceMatrix.count/N,sm=small.includes(k);o.C[k]=m.instanceColor?m.instanceColor.array.slice():null;o['c'+k]=m.castShadow;Object.defineProperty(m,'count',{configurable:true,get:()=>p*(SHP?(sm?Math.min(o.b,o.m):o.b):sm?o.m:o.n),set(){}});m.instanceMatrix.updateRange.offset=0;NOFAR.push(m)}return o}
function muster(o,all,R,mid,dt){if(!o||(o.t-=dt)>0)return;o.t=.45;const c=mode==='title'?camT:camera.position,h=Math.max(0,camera.position.y-H(c.x,-c.z)-7),R2=(R+h*1.5)**2,M2=(mid+h*.4)**2,f=mode==='title'?camT:charG.position,L=[];
  for(const q of all){q.k=-1;if(!q.on)continue;const d=(q.x-c.x)**2+(q.y+c.z)**2;if(d<R2)L.push([d,q])}L.sort((a,b)=>a[0]-b[0]);
  let ch=L.length!==o.ids.length;o.n=L.length;o.m=o.b=0;L.forEach(([d,q],k)=>{q.k=k;if(d<M2)o.m=k+1;if((q.x-f.x)**2+(q.y+f.z)**2<SHR*SHR)o.b=k+1;if(o.ids[k]!==q.i){ch=true;o.ids[k]=q.i}});o.ids.length=L.length;
  for(const k in o.M){const m=o.M[k],C=o.C[k],p=o.per[k],sm=o.small.includes(k);m.visible=(sm?o.m:o.n)>0;m.castShadow=o['c'+k]&&(sm?Math.min(o.b,o.m):o.b)>0;if(ch&&C){const E=m.instanceColor.array;for(let s=0;s<L.length;s++){const i=L[s][1].i;for(let q=0;q<3*p;q++)E[s*3*p+q]=C[i*3*p+q]}m.instanceColor.needsUpdate=true}}}
function sendCrew(o){for(const k in o.M){const a=o.M[k].instanceMatrix,n=o.per[k]*(o.small.includes(k)?o.m:o.n);if(n){a.updateRange.count=n*16;a.needsUpdate=true}}}
let CRP=null,CRC=null,CRB=null;
/* one mesh per moving body part instead of one per box */
let CHARM=null;function packChar(G){CHARM=CHARM||new THREE.MeshLambertMaterial({vertexColors:true});const gs=[];G.traverse(o=>{if(!o.isMesh)gs.push(o)});for(const o of gs){const L=o.children.filter(m=>m.isMesh&&!m.children.length&&m.material.isMeshLambertMaterial&&!m.material.map&&!m.material.transparent);if(L.length<2)continue;
    const m=new THREE.Mesh(mergeC(L.map(q=>{q.updateMatrix();return [q.geometry.clone().applyMatrix4(q.matrix),q.material.color.toArray()]})),CHARM);m.castShadow=true;for(const q of L)o.remove(q);o.add(m)}}
/* sharpness follows the speed of the computer: up while it keeps up, down when it does not, and back again if fewer pixels do not help */
const AR={cur:0,g:[],s:0,good:0,fail:9,ft:0,last:null,hold:0};
const prMax=()=>Math.min(devicePixelRatio,S.quality==='high'?(isTouch?1.5:1.75):1),prMin=()=>Math.min(isTouch?.6:.7,prMax());
function setPR(v){AR.cur=clamp(v,prMin(),prMax());AR.g=[];AR.s=0;AR.good=0;renderer.setPixelRatio(AR.cur);resize();if(typeof TUFT!=='undefined'&&TUFT.m)TUFT.off=AR.cur<Math.min(.98,prMax()*.93)}
function autoRes(raw){if(AR.md!==(mode==='title')){AR.md=mode==='title';AR.fail=9;AR.last=null;AR.hold=0;AR.g=[];AR.s=0}if(document.hidden||raw>.3){AR.g=[];AR.s=0;return}AR.ft+=raw;AR.hold-=raw;if(AR.ft<2.5)return;AR.g.push(raw);AR.s+=raw;if(AR.s<1.3||AR.g.length<14)return;
  const L=AR.g.sort((a,b)=>a-b),n=L.length,a=L.slice(0,Math.ceil(n*.92)).reduce((p,c)=>p+c,0)/Math.ceil(n*.92),T=isTouch?.0315:.0208;AR.g=[];AR.s=0;
  if(AR.last){const l=AR.last;AR.last=null;if(a>l.a*.93){l.k++;if(l.k>1){setPR(l.top);AR.hold=60;AR.last=null;return}if(a>T){const c=AR.cur;setPR(AR.cur*.85);if(AR.cur<c)AR.last={a,top:l.top,k:l.k};return}}}
  if(a>T&&AR.cur>prMin()+.01&&AR.hold<=0){const top=AR.cur;AR.fail=AR.cur;AR.failT=AR.ft;setPR(AR.cur*clamp(Math.sqrt(T*.88/a),.72,.92));AR.last={a,top,k:0};return}
  if(a<T*.87&&AR.cur<prMax()-.01){const nx=Math.min(prMax(),AR.cur*1.12);if(nx<AR.fail*.98||AR.ft-(AR.failT||0)>90){if(++AR.good>=2)setPR(nx)}}else AR.good=0}
/* things that never move do not need their place worked out again every frame */
function stillMats(){const keep=new Set([sky,stars,...clouds]);for(const m of scene.children)if(m.isMesh&&!keep.has(m)&&!m.children.length&&m.position.lengthSq()===0&&m.quaternion.w===1&&m.scale.x===1&&m.scale.y===1&&m.scale.z===1&&(m.isInstancedMesh||m.geometry.attributes.position.count>8)){m.updateMatrix();m.updateMatrixWorld();m.matrixAutoUpdate=false}}

/* sky light for the shaded sides: spherical harmonics made from the same sky */
const probe=new THREE.LightProbe();scene.add(probe);
function updateProbe(day,night,sa){
  const z=GU.zen.value,h=GU.hor.value,s=GU.sunC.value,sd=GU.sunDir.value,g=GU.glow.value,c=probe.sh.coefficients;for(const v of c)v.set(0,0,0);
  const N=900,w=4*Math.PI/N,dir=new THREE.Vector3(),b=new Array(9),L=new THREE.Vector3();const up=Math.max(0,sa);
  const gr=[0.150*(0.9*up*2.1+0.55)*day+.004,0.148*(0.9*up*2.0+0.6)*day+.005,0.105*(0.9*up*1.8+0.7)*day+.008];
  for(let i=0;i<N;i++){const y=1-2*(i+.5)/N,r=Math.sqrt(1-y*y),a=i*2.399963;dir.set(r*Math.cos(a),y,r*Math.sin(a));
    if(y>0){const k=1-Math.pow(1-Math.min(1,y*1.02),2.6),d=Math.max(0,dir.dot(sd)),e=Math.exp(-y*9)*.55,g1=(Math.pow(d,12)*.30+Math.pow(d,4)*.10)*g;L.set(h.r+(z.r-h.r)*k+s.r*g1,h.g+(z.g-h.g)*k+s.g*g1,h.b+(z.b-h.b)*k+s.b*g1);L.x+=(h.r*1.06-L.x)*e;L.y+=(h.g*1.06-L.y)*e;L.z+=(h.b*1.06-L.z)*e}
    else L.set(gr[0],gr[1],gr[2]);
    {const l=L.x*.25+L.y*.62+L.z*.13;L.x+=(l-L.x)*.66;L.y+=(l-L.y)*.66;L.z+=(l-L.z)*.66}THREE.SphericalHarmonics3.getBasisAt(dir,b);for(let k=0;k<9;k++)c[k].addScaledVector(L,b[k]*w)}}
/* one small noise texture shared by every surface */
{const N=256,o=new Uint8Array(N*N*4);for(let ch=0;ch<4;ch++){const f=new Float32Array(N*N);let amp=1,tot=0;for(const c of [4,8,16,32,64,128]){const r=rand(17+ch*31+c),g=new Float32Array(c*c);for(let i=0;i<c*c;i++)g[i]=r();const s=c/N;
    for(let y=0;y<N;y++){const gy=y*s,j=gy|0,fy=gy-j,wy=fy*fy*(3-2*fy);for(let x=0;x<N;x++){const gx=x*s,i=gx|0,fx=gx-i,wx=fx*fx*(3-2*fx),i1=(i+1)%c,j1=(j+1)%c;const a=g[j*c+i]+(g[j*c+i1]-g[j*c+i])*wx,b=g[j1*c+i]+(g[j1*c+i1]-g[j1*c+i])*wx;f[y*N+x]+=(a+(b-a)*wy)*amp}}tot+=amp;amp*=.62}
    let lo=9,hi=-9;for(const v of f){if(v<lo)lo=v;if(v>hi)hi=v}for(let i=0;i<N*N;i++)o[i*4+ch]=255*(f[i]-lo)/(hi-lo)}
  const t=new THREE.DataTexture(o,N,N,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipMapLinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;GU.tNz.value=t}
/* soft contact shade on the ground around buildings and under trees */
function buildAO(){const N=LITE?1024:2048,[x0,y0,x1,y1]=B,p=40,X0=x0-p,Y0=y0-p,W=x1-x0+2*p,Hh=y1-y0+2*p;const c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,N,N);const sx=N/W,sy=N/Hh;
  for(const [bl,al] of [[11,.42],[3.4,.5]]){g.save();g.shadowColor=`rgba(0,0,0,${al})`;g.shadowBlur=bl*sx*1.6;g.shadowOffsetX=N*2;g.fillStyle='#000';for(const b of D.buildings){if(b.base)continue;const f=b.p;g.beginPath();for(let i=0;i<f.length;i+=2){const X=(f[i]-X0)*sx-N*2,Y=(Y0+Hh-f[i+1])*sy;i?g.lineTo(X,Y):g.moveTo(X,Y)}g.fill()}g.restore()}
  const L=D.ltrees||[];for(let i=0;i<L.length;i+=4){const r=Math.max(1.2,L[i+3])*1.15*sx,X=(L[i]-X0)*sx,Y=(Y0+Hh-L[i+1])*sy,q=g.createRadialGradient(X,Y,0,X,Y,r);q.addColorStop(0,'rgba(10,20,10,.34)');q.addColorStop(.55,'rgba(10,20,10,.2)');q.addColorStop(1,'rgba(10,20,10,0)');g.fillStyle=q;g.fillRect(X-r,Y-r,2*r,2*r)}
  const t=new THREE.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=THREE.LinearMipMapLinearFilter;t.anisotropy=4;GU.tAO.value=t;GU.aoB.value.set(X0,Y0,1/W,1/Hh)}
const AOGL=`uniform sampler2D tAO;uniform vec4 aoB;float aoAt(vec2 xz){vec2 u=vec2(xz.x-aoB.x,-xz.y-aoB.y)*aoB.zw;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)return 1.;return texture2D(tAO,u).r;}
`;
/* ---------- sky, sun and time ---------- */
const skyU=GU;
const sky=new THREE.Mesh(new THREE.SphereGeometry(6000,32,16),new THREE.ShaderMaterial({uniforms:Object.assign({uCl:{value:new THREE.Vector2()}},GU),side:THREE.BackSide,depthWrite:false,fog:false,
  vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader:SKYGL+`uniform sampler2D tNz;uniform vec2 uCl;varying vec3 vD;
  float cd(vec2 p){return texture2D(tNz,p*.050+uCl).r*.55+texture2D(tNz,p*.133-uCl*.7+.31).g*.28+texture2D(tNz,p*.37+uCl*1.4+.17).b*.17;}
  void main(){vec3 d=normalize(vD);vec3 c=skyCol(vec3(d.x,max(d.y,0.),d.z));float s=max(dot(d,sunDir),0.);c+=sunC*(smoothstep(.99985,.99995,s)*24.+pow(s,350.)*1.1);
    if(d.y>.012){vec2 p=d.xz/(d.y+.16)*3.1;float a=cd(p),b=cd(p+sunDir.xz*.55);float m=smoothstep(.535,.70,a)*smoothstep(.012,.16,d.y);float lit=clamp(.62+(a-b)*4.2,0.,1.);
      vec3 cc=mix(mix(zen,hor,.62)*.92,sunC*.52+hor*.62,lit);c=mix(c,cc,m*(.80-.25*smoothstep(.75,.95,a)));}
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }`}));
sky.renderOrder=59;sky.frustumCulled=false;scene.add(sky);
let stars,clouds=[],mountains=[];
{const n=1600,p=new Float32Array(n*3),r=rand(3);for(let i=0;i<n;i++){const a=r()*Math.PI*2,e=Math.asin(0.08+r()*0.92);p[3*i]=Math.cos(a)*Math.cos(e)*5000;p[3*i+1]=Math.sin(e)*5000;p[3*i+2]=Math.sin(a)*Math.cos(e)*5000}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));stars=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:1.7,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false}));stars.frustumCulled=false;scene.add(stars)}
function nyParts(d){try{const f=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hour12:false});const p={};for(const x of f.formatToParts(d))p[x.type]=+x.value;if(p.hour===24)p.hour=0;return p}catch(e){const u=new Date(d.getTime()-5*3600000);return {year:u.getUTCFullYear(),month:u.getUTCMonth()+1,day:u.getUTCDate(),hour:u.getUTCHours(),minute:u.getUTCMinutes()}}}
function simDate(){const now=new Date();if(S.live)return now;const p=nyParts(now);const off=Math.round((Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-now.getTime())/900000)/4;return new Date(Date.UTC(p.year,9,18)+(S.hour+4)*3600000)}
function solar(date){const rad=Math.PI/180,lat=35.954,lon=-83.929;const d=date.getTime()/86400000-10957.5;const g=(357.529+0.98560028*d)*rad,q=280.459+0.98564736*d;const L=(q+1.915*Math.sin(g)+0.02*Math.sin(2*g))*rad,e=(23.439-3.6e-7*d)*rad;
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L)),dec=Math.asin(Math.sin(e)*Math.sin(L));const gmst=((18.697374558+24.06570982441908*d)%24+24)%24;const ha=(gmst*15+lon)*rad-ra,la=lat*rad;
  const alt=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha));const az=Math.atan2(-Math.sin(ha),Math.tan(dec)*Math.cos(la)-Math.sin(la)*Math.cos(ha));return {alt,az}}
const SUNDIR=new THREE.Vector3(),ENV={day:1,night:0,dusk:0};
const C_=(a,b,t)=>new THREE.Color(a).lerp(new THREE.Color(b),t);
function updateSky(){
  const {alt,az}=solar(simDate());const sa=Math.sin(alt);
  SUNDIR.set(Math.sin(az)*Math.cos(alt),sa,-Math.cos(az)*Math.cos(alt)).normalize();
  const day=smooth(-0.12,0.22,sa),dusk=Math.max(0,1-Math.abs(sa-0.02)/0.2)*smooth(-0.2,-0.02,sa),night=1-smooth(-0.2,0.02,sa);ENV.day=day;ENV.night=night;ENV.dusk=dusk;
  const zen=C_(C_('#070c18','#2f68b4',day),'#3f558c',dusk*0.5),hor=C_(C_('#10182a','#cfdfec',day),'#f0a86c',dusk*0.85),sunC=C_('#ffb070','#fff1dc',smooth(0,.4,sa));
  GU.zen.value.copy(zen).convertSRGBToLinear();GU.hor.value.copy(hor).convertSRGBToLinear().multiplyScalar(1+.22*day);GU.sunC.value.copy(sunC).convertSRGBToLinear().multiplyScalar(sa>-0.05?smooth(-.05,.05,sa):0);GU.sunDir.value.copy(SUNDIR);GU.glow.value=0.7+dusk*1.6;GU.uNight.value=night;GU.uDay.value=0.04+0.96*day;
  scene.fog.color.copy(GU.hor.value).lerp(GU.zen.value,.10);
  const above=sa>-0.03;
  if(above){sun.color.copy(C_('#ff9f5a','#fff0dc',smooth(0.02,0.42,sa))).convertSRGBToLinear();sun.intensity=2.45*smooth(-0.03,0.20,sa)+0.03}
  else{sun.color.copy(col('#9fb4ff'));sun.intensity=0.10}
  sun.userData.dir=above?SUNDIR.clone():new THREE.Vector3(0.35,0.75,-0.55).normalize();
  if(Math.abs(sa-updateSky.sa)>.004||updateSky.sa===undefined){updateSky.sa=sa;updateProbe(day,night,above?sa:0);probe.intensity=1.65+night*.5;farWant=true}
  hemi.intensity=0.02;
  renderer.toneMappingExposure=0.98+0.45*night;
  stars.material.opacity=night*0.9;
  mountains.forEach((m,i)=>{m.material.color.copy(GU.hor.value).lerp(new THREE.Color(.10,.17,.24).multiplyScalar(.1+.9*day),i?.42:.28)});
  NIGHTMATS.forEach(([m,c,k])=>{m.emissive.copy(c).multiplyScalar(night*k)});
  if(glowPts)glowPts.material.opacity=night;
  for(const l of lampLights)l.intensity=night*1.4;fill.intensity=night*0.5;
  if(neyLight)neyLight.intensity=night*1.2;
  if(waterMat)waterMat.color.copy(C_(C_('#0d1726','#33513f',day),'#6a5a7a',dusk*.4)).convertSRGBToLinear();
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
function H(x,y){if(NEY&&x>NEY.bb[0]&&x<NEY.bb[2]&&y>NEY.bb[1]&&y<NEY.bb[3]&&pip(x,y,NEY.f2))return NEY.base;return Hraw(x,y)}
function Hfar(x,y){const [x0,y0,x1,y1]=B;const dx=Math.max(x0-x,0,x-x1),dy=Math.max(y0-y,0,y-y1);const d=Math.hypot(dx,dy);const h=H(x,y);if(!d)return h;const t=Math.min(1,d/400);return h*(1-t)+14*t}
function bridgeH(x,y,cur){let best=null,bd=1e9;for(const s of bgrid[Math.floor(x/CELL)+','+Math.floor(y/CELL)]||[]){const dx=s[2]-s[0],dy=s[3]-s[1];const l=dx*dx+dy*dy||1;let t=((x-s[0])*dx+(y-s[1])*dy)/l;const ex=s[6]/2/Math.sqrt(l);if(t<-ex||t>1+ex)continue;t=clamp(t,0,1);const d=Math.hypot(s[0]+t*dx-x,s[1]+t*dy-y);if(d>s[6]/2+.4)continue;const h=s[4]+(s[5]-s[4])*t;const e=Math.abs(h-cur);if(e<3&&e<bd){bd=e;best=h}}return best}
function groundAt(x,y,cur){const h=H(x,y);const b=bridgeH(x,y,cur);return b!==null&&b>h-0.5?b:h}
const AREA_C={1:'#86ae5a',2:'#79a64f',3:'#678f3e',4:'#4a7536',5:'#3f7aa8',6:'#7c7f84',7:'#cfc5b0',8:'#b49d77',9:'#c9a46e',10:'#55a043',11:'#4a4e54',12:'#4fb6dc',13:'#4e7a5c'};
function seamless(w,h,draw){return tex(w,h,(g)=>{for(const ox of [-w,0,w])for(const oy of [-h,0,h]){g.save();g.translate(ox,oy);draw(g,w,h);g.restore()}})}
/* natural grass colour: lusher and drier patches, shared by the lawn and the blades that stand on it */
const GRASSGL=`vec3 grassTone(vec2 p,sampler2D t){float a=texture2D(t,p*.0092).r,b=texture2D(t,p*.041+.37).g,c=texture2D(t,p*.19+.11).b;float d=clamp(a*1.15+b*.55-.60+(c-.5)*.32,0.,1.);return mix(vec3(.078,.136,.032),vec3(.180,.190,.070),d)*(.90+.22*c);}
`;
function groundTextures(){const R=s=>rand(s);
  // only the grain is stored here (average mid grey); the colour comes from the shader
  const grass=seamless(512,512,(g,w,h)=>{g.fillStyle='rgb(112,116,104)';g.fillRect(0,0,w,h);const r=R(5);for(let i=0;i<15000;i++){const x=r()*w,y=r()*h,l=5+r()*11,a=-1.57+(r()-.5)*2.4,v=r();const q=v<.4?60+r()*30:v<.8?130+r()*50:185+r()*45;g.strokeStyle=`rgba(${q*1.02|0},${q|0},${q*.82|0},${.35+r()*.4})`;g.lineWidth=.8+r()*1.1;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}});
  const dirt=seamless(512,512,(g,w,h)=>{g.fillStyle='rgb(120,114,108)';g.fillRect(0,0,w,h);const r=R(6);for(let i=0;i<9000;i++){const x=r()*w,y=r()*h,s=1.5+r()*5,q=60+r()*140;g.fillStyle=`rgba(${q|0},${q*.95|0},${q*.88|0},${.3+r()*.5})`;g.save();g.translate(x,y);g.rotate(r()*3.14);g.fillRect(-s,-s*.22,s*2,s*.44);g.restore()}});
  const pave=seamless(512,512,(g,w,h)=>{g.fillStyle='rgb(128,128,127)';g.fillRect(0,0,w,h);const r=R(7);for(let i=0;i<9000;i++){g.fillStyle=r()<.5?'rgba(0,0,0,.07)':'rgba(255,255,255,.09)';const s=1+r()*2.2;g.fillRect(r()*w,r()*h,s,s)}
    for(let i=0;i<22;i++){const x=r()*w,y=r()*h,rad=20+r()*70,gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,r()<.6?'rgba(50,46,40,.12)':'rgba(255,255,250,.08)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-rad,y-rad,2*rad,2*rad)}
    g.fillStyle='rgba(40,37,32,.55)';for(let k=0;k<w;k+=128){g.fillRect(k,0,2,h);g.fillRect(0,k,w,2)}});
  const asph=seamless(512,512,(g,w,h)=>{g.fillStyle='rgb(126,126,126)';g.fillRect(0,0,w,h);const r=R(8);for(let i=0;i<16000;i++){g.fillStyle=r()<.55?'rgba(0,0,0,.20)':'rgba(255,255,255,.15)';const s=1+r()*1.8;g.fillRect(r()*w,r()*h,s,s)}
    for(let i=0;i<8;i++){g.strokeStyle='rgba(15,15,15,.45)';g.lineWidth=1.3;g.beginPath();let x=r()*w,y=r()*h;g.moveTo(x,y);for(let k=0;k<7;k++){x+=(r()-.5)*60;y+=(r()-.5)*60;g.lineTo(x,y)}g.stroke()}});
  return {grass,dirt,pave,asph}}
function detailMat(){
  const splat=new THREE.TextureLoader().load('splat.jpg');splat.anisotropy=4;const T2=groundTextures();
  const m=new THREE.MeshPhongMaterial({map:splat,specular:0,shininess:1});m.extensions={derivatives:true};
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU,{tG:{value:T2.grass},tD:{value:T2.dirt},tP:{value:T2.pave},tA:{value:T2.asph},tPh:{value:photoTex}});
    sh.vertexShader='varying vec2 vWP;varying vec3 vUp;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=position.xz;vUp=vec3(position.y,normal.xz);');
    sh.fragmentShader='uniform sampler2D tG,tD,tP,tA,tNz,tPh;varying vec2 vWP;varying vec3 vUp;float gA=1.;\n'+HASHGL+AOGL+GRASSGL+(LITE?'vec2 gdx,gdy;float gfar=0.;float gr2(sampler2D t,vec2 p,float k){return gfar>=1.?1.:mix(texture2DGradEXT(t,p,gdx*k,gdy*k).g*2.,1.,gfar);}\n':'vec2 gdx,gdy;float gfar=0.;float gr2(sampler2D t,vec2 p,float k){if(gfar>=1.)return 1.;const mat2 M=mat2(.86,.5,-.5,.86);return mix(mix(texture2DGradEXT(t,p,gdx*k,gdy*k).g,texture2DGradEXT(t,M*p*.23+.37,M*gdx*k*.23,M*gdy*k*.23).g,.38)*2.,1.,gfar);}\n')+
      sh.fragmentShader.replace('#include <map_fragment>',`{vec3 s0=texture2D(map,vUv).rgb;float wa0=max(0.,1.-s0.r-s0.g-s0.b);vec4 nz=texture2D(tNz,vWP*.11),nb=texture2D(tNz,vWP*.021+.2);
      // sharper, more natural edges between lawn, mulch, paving and asphalt
      vec4 W=vec4(s0.r*1.18,s0.g*.55,s0.b*.76,wa0);W=pow(max(W+(nz.r-.5)*vec4(.20,.26,-.10,-.10),0.),vec4(7.));W/=max(W.x+W.y+W.z+W.w,1e-5);
      gdx=dFdx(vWP);gdy=dFdy(vWP);gfar=smoothstep(120.,190.,1./gl_FragCoord.w);vec3 c=vec3(0.);
      if(W.x>.004)c+=grassTone(vWP,tNz)*mix(1.,gr2(tG,vWP/2.6,1./2.6),.85)*W.x;if(W.y>.004)c+=vec3(.115,.078,.050)*gr2(tD,vWP/2.4,1./2.4)*(.8+.4*nb.g)*W.y;
      if(W.z>.004)c+=vec3(.345,.325,.280)*gr2(tP,vWP/6.,1./6.)*(.84+.32*nb.r)*W.z;if(W.w>.004)c+=vec3(.088,.088,.090)*gr2(tA,vWP/4.,1./4.)*(.80+.42*nb.b)*W.w;
      vec3 ph=pow(texture2D(tPh,vUv).rgb,vec3(2.2));float pl=dot(ph,vec3(.33));c*=mix(1.,clamp(pl/.18,.72,1.25),.22*W.x+.10);
      {float st=1.-dot(vUp.yz,vUp.yz);st=smoothstep(.91,.82,sqrt(max(st,0.)))*(1.-W.x);if(st>.01){vec2 t=normalize(vec2(-vUp.z,vUp.y)+1e-4),q=vec2(dot(vWP,t)/.9,vUp.x/.42),fw=max(fwidth(q),vec2(1e-3));float rw=floor(q.y);q.x+=.5*mod(rw,2.);float mo=max(ln(fract(q.x),.03,fw.x),ln(fract(q.y),.06,fw.y));vec3 sc=vec3(.33,.30,.25)*(1.+(h21(vec2(floor(q.x),rw))-.5)*.3)*(.85+.3*nz.g);c=mix(c,mix(sc,sc*.5,mo),st);}} // steep banks read as stone walls
      gA=aoAt(vWP);diffuseColor.rgb=c;}`).replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=gA;reflectedLight.directDiffuse*=mix(1.,gA,.45);')};
  return m}
/* contact shade and light wear for everything laid on the ground: roads, walks, lines, lots */
function groundPatch(m,wear){m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU);sh.vertexShader='varying vec2 vWP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xz;');
  sh.fragmentShader='uniform sampler2D tNz;varying vec2 vWP;\n'+AOGL+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  {float a=aoAt(vWP);vec4 n=texture2D(tNz,vWP*.017),k=texture2D(tNz,vWP*.23+.4);diffuseColor.rgb*=mix(1.,a,.62)*(1.+(n.r-.5)*${wear||'.30'})*(1.+(k.g-.5)*.16);}`)};return m}
/* grass blades around the player */
const TUFT={m:null,mask:null,x:1e9,y:1e9,N:0};
function buildTufts(){if(LITE)return;const im=new Image();im.onload=()=>{const W=1368,Hh=1281,c=document.createElement('canvas');c.width=W;c.height=Hh;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,W,Hh);const X=x=>photoU(x)*W,Y=y=>(1-photoV(y))*Hh,k=Math.abs(X(1)-X(0));
    g.strokeStyle=g.fillStyle='#000';g.lineJoin=g.lineCap='round';for(const r of D.roads){if(r[2])continue;const f=r[1];g.lineWidth=((r[5]||D.rw[r[0]])+1.1)*k;g.beginPath();for(let i=0;i<f.length;i+=2)i?g.lineTo(X(f[i]),Y(f[i+1])):g.moveTo(X(f[i]),Y(f[i+1]));g.stroke()}
    const poly=f=>{g.beginPath();for(let i=0;i<f.length;i+=2)i?g.lineTo(X(f[i]),Y(f[i+1])):g.moveTo(X(f[i]),Y(f[i+1]));g.closePath()};g.lineWidth=1.2*k;for(const b of D.buildings){poly(b.p);g.fill();g.stroke()}for(const a of D.areas)if([5,6,7,9,11,12,13].includes(a[0])){poly(a[1]);g.fill()}
    for(const b of D.buildings)for(const d of b.dr||[]){g.lineWidth=(d[4]==='P'?6.6:3.6)*k;g.beginPath();g.moveTo(X(d[0]),Y(d[1]));g.lineTo(X(d[0]+d[2]*(d[4]==='P'?5.4:3)),Y(d[1]+d[3]*(d[4]==='P'?5.4:3)));g.stroke()}
    for(const q of D.props.courts||[]){g.save();g.translate(X(q[0]),Y(q[1]));g.rotate(-q[2]);g.fillRect(-q[3]/2*k-3,-q[4]/2*k-3,q[3]*k+6,q[4]*k+6);g.restore()}
    try{const d=g.getImageData(0,0,W,Hh).data,m=new Uint8Array(W*Hh);for(let i=0;i<m.length;i++){const r=d[4*i],a=d[4*i+1],b=d[4*i+2];m[i]=r>120&&r>a*1.6&&r>b*1.9?1:0}TUFT.mask={m,W,Hh,X,Y}}catch(e){}TUFT.x=1e9};im.src='splat.jpg';
  const t=cutout(256,128,(g,w,h)=>{g.clearRect(0,0,w,h);const r=rand(9);for(let i=0;i<64;i++){const x=14+r()*(w-28),H0=h*(.35+r()*.6),b=(r()-.5)*46,v=110+r()*130|0,ww=2.2+r()*2.6;g.fillStyle=`rgb(${v},${v},${v*.86|0})`;g.beginPath();g.moveTo(x-ww,h);g.quadraticCurveTo(x-ww*.4+b*.3,h-H0*.6,x+b,h-H0);g.quadraticCurveTo(x+ww*.7+b*.3,h-H0*.55,x+ww,h);g.fill()}},[170,170,148]);
  const P=[],U=[],N=[],I=[];for(const a of [0,1.57]){const c=Math.cos(a)*.42,s=Math.sin(a)*.42,k=P.length/3;P.push(-c,0,-s,c,0,s,c,1,s,-c,1,-s);U.push(0,0,1,0,1,1,0,1);for(let i=0;i<4;i++)N.push(0,1,0);I.push(k,k+1,k+2,k,k+2,k+3)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);
  const m=new THREE.MeshPhongMaterial({map:t,specular:0,shininess:1,side:THREE.DoubleSide,alphaToCoverage:true});m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU);sh.vertexShader='uniform float uT;uniform sampler2D tNz;varying vec3 vTn;varying float vH;\n'+GRASSGL+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n{vec4 w=instanceMatrix*vec4(position,1.);vTn=grassTone(w.xz,tNz);vH=position.y;float s=sin(uT*1.9+w.x*.7+w.z*.9)*.10*position.y*position.y;transformed.x+=s;transformed.z+=s*.6;}');
    sh.fragmentShader='#define CHEAPSH\nvarying vec3 vTn;varying float vH;\n'+sh.fragmentShader.replace('#include <map_fragment>','vec4 bt=texture2D(map,vUv);{float a=(bt.a-.38)/max(fwidth(bt.a),.02)+.5;if(a<.06)discard;diffuseColor.a=clamp(a,0.,1.);float fd=smoothstep(9.,24.,length(vViewPosition));diffuseColor.rgb=vTn*mix((.62+bt.g*.62)*mix(.66,1.30,vH),1.02,fd*.8);}').replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);')};
  const M=new THREE.InstancedMesh(g,m,7000);M.count=0;M.frustumCulled=false;M.receiveShadow=true;M.castShadow=false;M.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(M);TUFT.m=M}
function updateTufts(fx,fy){const T=TUFT;if(!T.m||!T.mask)return;T.m.visible=S.ground==='detail'&&!T.off;if(Math.hypot(fx-T.x,fy-T.y)<1.6)return;T.x=fx;T.y=fy;const {m,W,Hh,X,Y}=T.mask;let n=0;
  for(const [st,r0,r1] of [[.46,0,9],[.80,9,17],[1.30,17,27]]){const a=Math.floor((fx-r1)/st),b=Math.ceil((fx+r1)/st),c=Math.floor((fy-r1)/st),d=Math.ceil((fy+r1)/st);
    for(let i=a;i<=b;i++)for(let j=c;j<=d;j++){const h1=hash(i*.37+st,j*.71),h2=hash(j*.53,i*.29+st),x=(i+h1)*st,y=(j+h2)*st,dd=Math.hypot(x-fx,y-fy);if(dd<r0||dd>=r1||n>=7000)continue;const px=X(x)|0,py=Y(y)|0;if(px<0||py<0||px>=W||py>=Hh||!m[py*W+px])continue;const hh=H(x,y),sl=Math.hypot(H(x+.8,y)-hh,H(x,y+.8)-hh)/.8;if(sl>.62)continue;const f=(1-smooth(13,28,dd))*(1-smooth(.30,.62,sl)*.8),s=(.13+h2*.13)*(.12+.88*f);setM(T.m,n++,x,hh-.02,-y,h1*6.28,.8+h2*.5+(st-.42)*.55,s,.8+h2*.5+(st-.42)*.55)}}
  T.m.count=n;T.m.instanceMatrix.needsUpdate=true}
function applyGround(){const p=S.ground==='photo'||S.ground==='detail';if(GROUND.mesh)for(const q of GROUND.parts)q.material=S.ground==='detail'?(GROUND.det=GROUND.det||detailMat()):S.ground==='photo'?GROUND.photo:GROUND.mk();if(GROUND.x){}GU.uPhoto.value=S.ground==='photo'?1:0;GU.tRoof.value=roofTex}
function buildTerrain(){
  T=D.terrain;const [x0,y0,x1,y1]=B;
  if(D.special.neyland){const f=D.special.neyland.outer;let bb=[1e9,1e9,-1e9,-1e9];for(let i=0;i<f.length;i+=2){bb[0]=Math.min(bb[0],f[i]);bb[2]=Math.max(bb[2],f[i]);bb[1]=Math.min(bb[1],f[i+1]);bb[3]=Math.max(bb[3],f[i+1])}const fc=D.special.neyland.field;const sc=(D.scan||[]).find(g=>g.n==='Neyland Stadium');NEY={f,f2:f.map((v,i)=>{const k=i&~1,dx=f[k]-fc[0],dy=f[k+1]-fc[1],q=1-9/Math.hypot(dx,dy);return i&1?fc[1]+dy*q:fc[0]+dx*q}),bb,base:sc?sc.field:Hraw(fc[0],fc[1])}}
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
  GROUND.photo=new THREE.MeshLambertMaterial({map:photoTex,color:new THREE.Color(0.6,0.6,0.6)});GROUND.mk=()=>GROUND.paint||(GROUND.paint=new THREE.MeshLambertMaterial({map:mkGtex()}));const TL=80;GROUND.parts=[];for(let tj=0;tj<ny-1;tj+=TL)for(let ti=0;ti<nx-1;ti+=TL){const ix=[],bx=new THREE.Box3(),v3=new THREE.Vector3();for(let j=tj;j<Math.min(ny-1,tj+TL);j++)for(let i=ti;i<Math.min(nx-1,ti+TL);i++){const a=j*nx+i,b=a+1,c2=a+nx,d=c2+1;ix.push(a,b,c2,b,d,c2);if(!((i+j)&7))bx.expandByPoint(v3.set(P[3*a],P[3*a+1],P[3*a+2]))}for(const q of [[ti,tj],[Math.min(nx-1,ti+TL),tj],[ti,Math.min(ny-1,tj+TL)],[Math.min(nx-1,ti+TL),Math.min(ny-1,tj+TL)]]){const a=q[1]*nx+q[0];bx.expandByPoint(v3.set(P[3*a],P[3*a+1],P[3*a+2]))}const g=new THREE.BufferGeometry();g.setAttribute('position',geo.attributes.position);g.setAttribute('normal',geo.attributes.normal);g.setAttribute('uv',geo.attributes.uv);g.setIndex(ix);g.boundingBox=bx;g.boundingSphere=bx.getBoundingSphere(new THREE.Sphere());g.boundingSphere.radius+=25;const tm=new THREE.Mesh(g,GROUND.photo);tm.receiveShadow=true;scene.add(tm);GROUND.parts.push(tm);groundLOD(tm,ti,tj,Math.min(nx-1,ti+TL),Math.min(ny-1,tj+TL),nx)}GROUND.mesh=GROUND.parts[0];
  // river surface with moving ripples
  const nt=(()=>{const N=256,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d');const hgt=new Float32Array(N*N);const r=rand(5);const waves=[];for(let k=0;k<14;k++)waves.push([1+Math.floor(r()*6),Math.floor(r()*6)-3,r()*6.28,0.3+r()]);
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){let v=0;for(const [a,b,p,amp] of waves)v+=Math.sin((a*x+b*y)/N*6.283+p)*amp;hgt[y*N+x]=v}
    const im=g.createImageData(N,N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const dx=hgt[y*N+(x+1)%N]-hgt[y*N+(x+N-1)%N],dy=hgt[((y+1)%N)*N+x]-hgt[((y+N-1)%N)*N+x];const l=Math.hypot(dx,dy,4);const k=4*(y*N+x);im.data[k]=128+127*(-dx/l);im.data[k+1]=128+127*(-dy/l);im.data[k+2]=128+127*(4/l);im.data[k+3]=255}
    g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(90,90);return t})();
  const W=(nx-1)*ST,Hh=(ny-1)*ST;waterMat=new THREE.MeshPhongMaterial({color:col('#2c6a93'),specular:col('#c7dcef'),shininess:120,normalMap:nt,normalScale:new THREE.Vector2(.35,.35)});
  waterMat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU);sh.vertexShader='varying vec3 vWq;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWq=(modelMatrix*vec4(position,1.)).xyz;');sh.fragmentShader='varying vec3 vWq;\n'+SKYGL+sh.fragmentShader.replace('#include <emissivemap_fragment>','{vec3 V=normalize(cameraPosition-vWq),N=normalize((vec4(normal,0.)*viewMatrix).xyz);N=normalize(mix(vec3(0.,1.,0.),N,.45));vec3 R=reflect(-V,N);R.y=abs(R.y);float f=.03+.97*pow(1.-max(dot(V,N),0.),5.);totalEmissiveRadiance+=envCol(normalize(R))*f*(uDay*.9+.1);diffuseColor.rgb*=1.-f;}')};const wp=new THREE.Mesh(new THREE.PlaneGeometry(W,Hh),waterMat);wp.rotation.x=-Math.PI/2;wp.position.set(X0+W/2,0.35,-(Y0+Hh/2));wp.receiveShadow=true;scene.add(wp);
  const BIG=7000,bp=[],E=[X0,Y0,X0+W,Y0+Hh],yl=14;const quad=(ax,ay,bx,by)=>bp.push(ax,yl,-ay,bx,yl,-ay,bx,yl,-by,ax,yl,-ay,bx,yl,-by,ax,yl,-by);
  quad(-BIG,-BIG,BIG,E[1]);quad(-BIG,E[3],BIG,BIG);quad(-BIG,E[1],E[0],E[3]);quad(E[2],E[1],BIG,E[3]);
  const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.Float32BufferAttribute(bp,3));bg.computeVertexNormals();const fm=new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide});fm.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU);sh.vertexShader='varying vec2 vWP;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=position.xz;');sh.fragmentShader='uniform sampler2D tNz;varying vec2 vWP;\n'+GRASSGL+sh.fragmentShader.replace('#include <color_fragment>','{float a=texture2D(tNz,vWP*.0011).r,b=texture2D(tNz,vWP*.0043+.3).g,c=texture2D(tNz,vWP*.019).b;float f=smoothstep(.40,.60,a*.6+b*.4+(c-.5)*.22);diffuseColor.rgb=mix(grassTone(vWP*.2,tNz)*.9,vec3(.052,.080,.030)*(.7+.7*c),f);}')};scene.add(new THREE.Mesh(bg,fm));
  // Smokies on the horizon
  for(const [rad,hmax,seed] of [[3300,280,3],[2900,210,9]]){const r=rand(seed),pos=[],N=200,hs=[];for(let i=0;i<=N;i++)hs.push(i===N?hs[0]:40+hmax*(0.35+0.65*Math.abs(Math.sin(i*0.19+seed))*r()));
    for(let i=0;i<N;i++){const a1=i/N*Math.PI*2,a2=(i+1)/N*Math.PI*2;const xa=Math.cos(a1)*rad,za=Math.sin(a1)*rad,xb=Math.cos(a2)*rad,zb=Math.sin(a2)*rad;pos.push(xa,0,za,xb,0,zb,xb,hs[i+1],zb,xa,0,za,xb,hs[i+1],zb,xa,hs[i],za)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x9fb3c6,fog:false,side:THREE.DoubleSide}));scene.add(m);mountains.push(m)}
}

/* ---------- roads ---------- */
const ROAD_TEX={};
function roadTextures(){
  const worn=(g,w,h,sd,n)=>{const r=rand(sd);for(let i=0;i<n;i++){g.fillStyle=r()<.55?`rgba(0,0,0,${.05+r()*.15})`:`rgba(255,255,255,${.04+r()*.12})`;const s=.7+r()*1.6;g.fillRect(r()*w,r()*h,s,s)}};
  const crack=(g,w,h,sd,n)=>{const r=rand(sd);for(let i=0;i<n;i++){g.strokeStyle='rgba(18,18,18,.42)';g.lineWidth=1.1+r()*.9;g.beginPath();let x=r()*w,y=r()*h;g.moveTo(x,y);for(let k=0;k<9;k++){x+=(r()-.5)*46;y+=(r()-.45)*46;g.lineTo(x,y)}g.stroke()}};
  const asph=(g,w,h,lines)=>{g.fillStyle='#5a5a5a';g.fillRect(0,0,w,h);worn(g,w,h,4,26000);
    for(const y of [.17,.36,.64,.83]){const gr=g.createLinearGradient(0,h*y-h*.07,0,h*y+h*.07);gr.addColorStop(0,'rgba(24,24,24,0)');gr.addColorStop(.5,'rgba(24,24,24,.20)');gr.addColorStop(1,'rgba(24,24,24,0)');g.fillStyle=gr;g.fillRect(0,h*y-h*.07,w,h*.14)}crack(g,w,h,14,5);
    const r=rand(3);const ln=(y,t,c)=>{g.fillStyle=c;g.fillRect(0,y,w,t);g.fillStyle='rgba(90,90,90,.5)';for(let i=0;i<260;i++)g.fillRect(r()*w,y+r()*t,1+r()*3,1+r()*2)};
    if(lines){ln(16,9,'#d8d5ca');ln(h-25,9,'#d8d5ca');ln(h/2-15,9,'#cda738');ln(h/2+6,9,'#cda738')}};
  ROAD_TEX.major=tex(512,512,(g,w,h)=>asph(g,w,h,true));
  ROAD_TEX.minor=tex(512,512,(g,w,h)=>{asph(g,w,h,false);g.fillStyle='#d6d3c8';for(let x=0;x<w;x+=256)g.fillRect(x,h/2-4,128,8);const r=rand(8);g.fillStyle='rgba(90,90,90,.5)';for(let i=0;i<200;i++)g.fillRect(r()*w,h/2-4+r()*8,1+r()*3,1+r()*2)});
  ROAD_TEX.service=tex(512,512,(g,w,h)=>{g.fillStyle='#686867';g.fillRect(0,0,w,h);worn(g,w,h,6,24000);crack(g,w,h,24,7)});
  ROAD_TEX.concrete=tex(512,256,(g,w,h)=>{g.fillStyle='#bab4a8';g.fillRect(0,0,w,h);const r=rand(7);for(let x=0;x<w;x+=128){const v=(r()-.5)*.09;g.fillStyle=v>0?`rgba(255,255,250,${v})`:`rgba(40,36,30,${-v})`;g.fillRect(x,0,128,h)}worn(g,w,h,7,9000);
    for(let i=0;i<16;i++){const x=r()*w,y=r()*h,q=16+r()*50,gr=g.createRadialGradient(x,y,0,x,y,q);gr.addColorStop(0,'rgba(60,54,44,.13)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-q,y-q,2*q,2*q)}
    for(let x=0;x<w;x+=128){g.fillStyle='rgba(66,60,50,.75)';g.fillRect(x,0,3,h);g.fillStyle='rgba(255,255,255,.22)';g.fillRect(x+3,0,2,h)}g.fillStyle='rgba(70,64,52,.35)';g.fillRect(0,0,w,5);g.fillRect(0,h-5,w,5)});
  ROAD_TEX.brick=tex(512,256,(g,w,h)=>{g.fillStyle='#5c3a2e';g.fillRect(0,0,w,h);const r=rand(12);for(let y=0;y<h;y+=16)for(let x=((y/16)%2)*16-16;x<w;x+=32){const t=r();g.fillStyle=`rgb(${118+t*40|0},${70+t*22|0},${54+t*16|0})`;g.fillRect(x+1,y+1,30,14)}worn(g,w,h,5,5000);g.fillStyle='#b9ad9b';g.fillRect(0,0,w,9);g.fillRect(0,h-9,w,9)});
  ROAD_TEX.gravel=tex(256,128,(g,w,h)=>{g.fillStyle='#a08d70';g.fillRect(0,0,w,h);noise(g,w,h,6000,'rgba(80,60,40,.25)','rgba(255,250,230,.22)',1,3,8)});
  ROAD_TEX.cycle=tex(256,128,(g,w,h)=>{g.fillStyle='#8a6a58';g.fillRect(0,0,w,h);noise(g,w,h,3000,'rgba(0,0,0,.1)','rgba(255,255,255,.06)',1,2,9)});
  ROAD_TEX.steps=tex(256,128,(g,w,h)=>{g.fillStyle='#bdb6a9';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=16){g.fillStyle='rgba(40,36,30,.55)';g.fillRect(x,0,4,h);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(x+4,0,2,h)}noise(g,w,h,1500,'rgba(0,0,0,.06)','rgba(255,255,255,.06)',1,2,9)});
}
let PIERS=[];function dirAt(x,y){let best=0,bd=1e9;for(const r of D.roads){if(!r[2])continue;const f=r[1];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=dx*dx+dy*dy||1;const t=clamp(((x-ax)*dx+(y-ay)*dy)/l,0,1);const d=Math.hypot(ax+t*dx-x,ay+t*dy-y);if(d<bd){bd=d;best=Math.atan2(dx,-dy)}}}return best}
const ROAD_KIND={motorway:['major',12],trunk:['major',12],primary:['major',10],secondary:['major',10],tertiary:['major',10],motorway_link:['minor',10],trunk_link:['minor',10],primary_link:['minor',10],secondary_link:['minor',10],tertiary_link:['minor',10],residential:['minor',10],unclassified:['minor',10],living_street:['minor',10],service:['service',8],pedestrian:['brick',4],footway:['concrete',5],cycleway:['cycle',6],path:['gravel',5],steps:['steps',5]};
/* cut the first `m` corners of a freshly made ribbon into k strips across, each corner set on the ground */
function splitAcross(G,n0,u0,m,k,off){if(k<2)return;const P=G.pos.splice(n0),U=G.uv.splice(u0);for(let i=0;i<m;i+=6){const p=j=>[P[3*(i+j)],P[3*(i+j)+2],U[2*(i+j)],U[2*(i+j)+1]],a=p(0),b=p(1),c=p(2),d=p(4);const at=(x,y,t)=>[x[0]+(y[0]-x[0])*t,x[1]+(y[1]-x[1])*t,x[2]+(y[2]-x[2])*t,x[3]+(y[3]-x[3])*t];
    for(let q=0;q<k;q++){const t0=q/k,t1=(q+1)/k,A=at(a,b,t0),B_=at(a,b,t1),C=at(c,d,t0),E=at(c,d,t1);for(const v of [A,B_,C,B_,E,C]){G.pos.push(v[0],H(v[0],-v[1])+off,v[1]);G.uv.push(v[2],v[3])}}}
  for(let i=m*3;i<P.length;i++)G.pos.push(P[i]);for(let i=m*2;i<U.length;i++)G.uv.push(U[i])}
let PVG=null;function padLift(x,y){if(!PVG){PVG={};const add=(ax,ay,bx,by,h)=>{const q=[ax,ay,bx,by,h];for(let a=Math.floor((Math.min(ax,bx)-h)/20);a<=Math.floor((Math.max(ax,bx)+h)/20);a++)for(let b=Math.floor((Math.min(ay,by)-h)/20);b<=Math.floor((Math.max(ay,by)+h)/20);b++){const k=a+','+b;(PVG[k]=PVG[k]||[]).push(q)}};
    for(const r of D.roads){if(r[2])continue;const f=densify(r[1],16),h=(r[5]||D.rw[r[0]])/2;for(let i=2;i<f.length;i+=2)add(f[i-2],f[i-1],f[i],f[i+1],h)}for(const b of D.buildings)for(const d of b.dr||[]){const p=d[4]==='P'||d[4]==='T';add(d[0],d[1],d[0]+d[2]*(p?5.2:3),d[1]+d[3]*(p?5.2:3),p?3.1:d[4]==='M'?d[5]/2+.5:1.4)}}
  for(const s of PVG[Math.floor(x/20)+','+Math.floor(y/20)]||[]){const dx=s[2]-s[0],dy=s[3]-s[1],l=dx*dx+dy*dy||1,t=clamp(((x-s[0])*dx+(y-s[1])*dy)/l,0,1);if(Math.hypot(s[0]+dx*t-x,s[1]+dy*t-y)<s[4])return .2}return 0}
let STG=null;function onStreet(x,y,pad){if(!STG){STG={};const ft=['pedestrian','footway','cycleway','path','steps','service'];for(const r of D.roads){if(r[2]||ft.includes(D.rn[r[0]]))continue;const f=densify(r[1],20),h=(r[5]||D.rw[r[0]])/2;for(let i=2;i<f.length;i+=2){const s=[f[i-2],f[i-1],f[i],f[i+1],h];for(let a=Math.floor((Math.min(s[0],s[2])-h)/CELL);a<=Math.floor((Math.max(s[0],s[2])+h)/CELL);a++)for(let b=Math.floor((Math.min(s[1],s[3])-h)/CELL);b<=Math.floor((Math.max(s[1],s[3])+h)/CELL);b++){const k=a+','+b;(STG[k]=STG[k]||[]).push(s)}}}}
  for(const s of STG[Math.floor(x/CELL)+','+Math.floor(y/CELL)]||[]){const dx=s[2]-s[0],dy=s[3]-s[1],l=dx*dx+dy*dy||1,t=clamp(((x-s[0])*dx+(y-s[1])*dy)/l,0,1);if(Math.hypot(s[0]+dx*t-x,s[1]+dy*t-y)<s[4]+pad)return true}return false}
function offStreet(f){const p=densify(f,1.2),n=p.length/2,out=[];let cur=[],cut=false;for(let i=0;i<n;i++){const x=p[2*i],y=p[2*i+1];if(onStreet(x,y,-.35)){cut=true;if(cur.length)out.push({f:cur});cur=[]}else if(!cur.length||i===n-1||!(i&1))cur.push(x,y)}if(cur.length)out.push({f:cur});if(!cut)return [{f,whole:true}];return out}
function buildRoads(){
  roadTextures();PIERS=[];
  const groups={},deck=[];const foot=['pedestrian','footway','cycleway','path','steps'];
  D.roads.forEach((r,ri)=>{const cls=D.rn[r[0]],w=r[5]||D.rw[r[0]];const f=densify(r[1],r[2]?5:foot.includes(cls)?2.5:3.6);const n=f.length/2;let yf;const [kind,rep]=ROAD_KIND[cls];const G=groups[cls]=groups[cls]||{pos:[],uv:[],kind};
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
    }else{const off=foot.includes(cls)?0.22:0.18;yf=(i,x,y)=>H(x,y)+off;if(foot.includes(cls)){for(const q of offStreet(f))if(q.f.length>=4)ribbon(q.f,w,yf,G.pos,q.whole,G.uv,rep)}else{const n0=G.pos.length,u0=G.uv.length;ribbon(f,w,yf,G.pos,true,G.uv,rep);splitAcross(G,n0,u0,(f.length/2-1)*6,Math.max(1,Math.ceil(w/3.7)),off)}}
    if(r[3]){for(let k=0;k<r[1].length;k+=2){const key=Math.floor(r[1][k]/CELL)+','+Math.floor(r[1][k+1]/CELL);(roadIdx[key]=roadIdx[key]||[]).push(ri)}}});
  D.rn.forEach((cls,i)=>{const G=groups[cls];if(G){const o=foot.includes(cls)?40+foot.indexOf(cls):33-i;addFlat(G.pos,flatMat(0xffffff,o,ROAD_TEX[G.kind]),o,G.uv)}});
  PIERS=PIERS.filter(([x,y])=>{for(const r of D.roads){if(r[2]||foot.includes(D.rn[r[0]]))continue;const f=r[1],lim=D.rw[r[0]]/2+1.5;for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=dx*dx+dy*dy||1;const t=clamp(((x-ax)*dx+(y-ay)*dy)/l,0,1);if(Math.hypot(ax+dx*t-x,ay+dy*t-y)<lim)return false}}return true});
  if(PIERS.length){const pm=inst(new THREE.BoxGeometry(1,1,1).translate(0,.5,0),new THREE.MeshLambertMaterial({color:col('#b3aea3')}),PIERS.length);PIERS.forEach(([x,y,b,t,w],i)=>{const hd=dirAt(x,y);setM(pm,i,x,b,-y,hd,w*.8,t-b,1.8)})}
  if(deck.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(deck,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({color:col('#cfcac0'),side:THREE.DoubleSide}));m.castShadow=m.receiveShadow=true;scene.add(m)}
}

/* concrete curbs along the streets */
function buildCurbs(){const L=D.props.curbs;if(!L)return;const cells={},c=new THREE.Color('#aaa69c').convertSRGBToLinear();
  for(const q of L){let x=q[0]/100,y=q[1]/100;const f=[x,y];for(let i=2;i<q.length;i+=2){x+=q[i]/100;y+=q[i+1]/100;f.push(x,y)}const p=densify(f,4),n=p.length/2,k=Math.floor(p[0]/300)+','+Math.floor(p[1]/300),G=cells[k]=cells[k]||{P:[],N:[],I:[]};
    const at=[];for(let i=0;i<n;i++){let ax=0,ay=0;if(i>0){const l=Math.hypot(p[2*i]-p[2*i-2],p[2*i+1]-p[2*i-1])||1;ax+=(p[2*i]-p[2*i-2])/l;ay+=(p[2*i+1]-p[2*i-1])/l}if(i<n-1){const l=Math.hypot(p[2*i+2]-p[2*i],p[2*i+3]-p[2*i+1])||1;ax+=(p[2*i+2]-p[2*i])/l;ay+=(p[2*i+3]-p[2*i+1])/l}const l=Math.hypot(ax,ay)||1;at.push([p[2*i],p[2*i+1],ay/l,-ax/l,H(p[2*i],p[2*i+1])])} // third and fourth: away from the street
    // street face, top, back
    const pr=[[0,.10],[.02,.315],[.17,.315],[.19,.08]],nr=[[-1,.12],[0,1],[1,.1]];for(let i=0;i<n-1;i++){const a=at[i],b=at[i+1];for(let s=0;s<3;s++){const [o0,h0]=pr[s],[o1,h1]=pr[s+1],v=G.P.length/3;for(const [q2,o,h] of [[a,o0,h0],[b,o0,h0],[b,o1,h1],[a,o1,h1]]){G.P.push(q2[0]+q2[2]*o,q2[4]+h,-(q2[1]+q2[3]*o));G.N.push(q2[2]*nr[s][0],nr[s][1],-q2[3]*nr[s][0])}G.I.push(v,v+2,v+1,v,v+3,v+2)}}}
  const mat=groundPatch(new THREE.MeshPhongMaterial({color:c,specular:0,shininess:1,side:THREE.DoubleSide}));for(const k in cells){const G=cells[k],g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(G.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(G.N,3));g.setIndex(G.I);g.computeBoundingSphere();const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.castShadow=false;scene.add(m);farOut(m,340,30)}}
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
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(P,3));sg.computeVertexNormals();const sm=new THREE.Mesh(sg,groundPatch(new THREE.MeshPhongMaterial({color:col('#a8a296'),specular:0,side:THREE.DoubleSide}),'.5'));sm.castShadow=sm.receiveShadow=true;scene.add(sm);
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
/* ---------- wall, roof, trim and glass materials ----------
   Windows, bricks and panels are drawn by the shader in real metres, so every wall gets whole windows
   that line up, sit back in the wall, reflect the sky and never get cut by a corner, a roof or the ground. */
//            w    h   sill deep   panesX panesY arch bar    surface trim blinds gap    frame colour
const WS={brick:   [[1.75,2.15,.95,.17],[2,2,0,.055],[0,1,.55,1.1],[.78,.75,.68],3.9,3.9],
  gothic:  [[1.95,2.35,.85,.24],[3,3,0,.045],[0,2,.4,1.2],[.10,.10,.10],4.3,4.1],
  wb:      [[1.7,2.2,.85,.16],[2,3,0,.05],[0,3,.5,1.2],[.80,.77,.70],3.9,3.8],
  arched:  [[1.75,2.7,.8,.34],[2,3,1,.05],[1,2,.3,1.5],[.74,.70,.62],3.9,4.2],
  panel:   [[1.65,1.95,.9,.14],[2,2,0,.055],[4,2,.55,1.2],[.82,.80,.75],3.8,3.7],
  punched: [[2.1,1.8,.95,.26],[2,1,0,.05],[2,1,.6,1.0],[.13,.12,.11],3.9,3.8],
  punchbr: [[2.1,1.8,.95,.24],[2,1,0,.05],[0,1,.6,1.0],[.13,.12,.11],3.9,3.8],
  ribbon:  [[9,1.75,.95,.18],[2,1,0,.05],[2,0,.55,0],[.16,.16,.165],3.6,3.9],
  ribbonbr:[[9,1.75,.95,.18],[2,1,0,.05],[0,1,.55,0],[.16,.16,.165],3.6,3.9],
  curtain: [[9,3.0,.55,.07],[2,2,0,.055],[7,0,.25,0],[.36,.37,.38],3.0,4.1],
  house:   [[.95,1.5,.75,.08],[1,2,0,.05],[3,4,.6,1.0],[.86,.85,.82],2.7,2.9],
  houseb:  [[.95,1.5,.75,.10],[1,2,0,.05],[0,4,.6,1.0],[.86,.85,.82],2.7,2.9],
  plain:   [[0,0,0,0],[1,1,0,.05],[4,0,0,9],[.2,.2,.2],99,4.2],
  plainbr: [[0,0,0,0],[1,1,0,.05],[0,0,0,9],[.2,.2,.2],99,4.2],
  metal:   [[0,0,0,0],[1,1,0,.05],[5,0,0,9],[.2,.2,.2],99,4.2],
  louver:  [[0,0,0,0],[1,1,0,.05],[6,0,0,9],[.2,.2,.2],99,4.2],
  garage:  [[9,1.45,1.05,.5],[1,1,0,.02],[2,0,0,.7],[.3,.3,.3],8.2,3.15],
  loft:    [[1.15,2.05,.75,.16],[2,2,3,.05],[0,1,.45,.9],[.16,.13,.11],2.9,3.9],
  loftst:  [[1.15,2.05,.75,.16],[2,2,3,.05],[4,2,.45,.9],[.30,.26,.22],2.9,3.9],
  church:  [[1.5,5.2,1.5,.32],[2,5,2,.05],[0,2,0,2.2],[.10,.10,.11],4.6,9.5],
  churchst:[[1.5,5.2,1.5,.32],[2,5,2,.05],[1,2,0,2.2],[.10,.10,.11],4.6,9.5],
  clere:   [[9,.95,2.6,.14],[2,1,0,.05],[5,0,0,.0],[.2,.2,.21],4.2,4.4],
  stone:   [[1.75,2.2,.9,.24],[2,2,0,.05],[1,2,.5,1.2],[.72,.69,.62],3.9,4.0]};
const WSI={};Object.keys(WS).forEach((k,i)=>WSI[k]=i);
let WALLMAT=null,TRIMMAT=null,ROOFMAT=null,GLASSMAT=null;
function makeBuildingMats(){
  const NS=Object.keys(WS).length,S0=[],S1=[],S2=[],S3=[];for(const k in WS){const w=WS[k];S0.push(new THREE.Vector4(...w[0]));S1.push(new THREE.Vector4(...w[1]));S2.push(new THREE.Vector4(...w[2]));S3.push(new THREE.Vector3(...w[3]))}
  const wm=new THREE.MeshPhongMaterial({vertexColors:true,specular:0x000000,shininess:1});wm.extensions={derivatives:true};
  wm.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU,{S0:{value:S0},S1:{value:S1},S2:{value:S2},S3:{value:S3}});
    sh.vertexShader='attribute vec4 aW,aF,aG,aX;varying vec4 vW,vF,vG,vX;varying vec3 vWp,vWn;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=aW;vF=aF;vG=aG;vX=aX;vWp=position;vWn=normal;');
    sh.fragmentShader=`#define SUNVIS\n#define NS ${NS}\n${LITE?'#define LITE\n':''}uniform vec4 S0[NS],S1[NS],S2[NS];uniform vec3 S3[NS];uniform sampler2D tNz;varying vec4 vW,vF,vG,vX;varying vec3 vWp,vWn;float gAO=1.,gSun=1.;vec3 gEm=vec3(0.),gN;\n`+SKYGL+HASHGL+`
float arcD(vec2 p,vec2 s,float k){float hw=s.x*.5;
  if(k<1.5){float sp=s.y-hw;return p.y>sp?length(vec2(p.x,p.y-sp))-hw:-1.;}
  if(k<2.5){float sp=s.y-hw*1.732;return p.y>sp?length(vec2(abs(p.x)+hw,p.y-sp))-s.x:-1.;}
  float r=hw*1.7,cy=s.y-r;return p.y>cy?length(vec2(p.x,p.y-cy))-r:-1.;}
float mk(vec2 p,vec2 s,float k,vec2 f){vec3 e=clamp(.5-vec3((abs(p.x)-s.x*.5)/f.x,-p.y/f.y,(p.y-s.y)/f.y),0.,1.);float m=e.x*e.y*e.z;if(k>.5)m=min(m,clamp(.5-arcD(p,s,k)/max(f.x,f.y),0.,1.));return m;}
`+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  {vec3 N=normalize(vWn);gN=N;vec3 T=vec3(N.z,0.,-N.x);vec3 tc=cameraPosition-vWp;float dist=length(tc);vec3 V=tc/dist;vec3 Vt=vec3(dot(V,T),V.y,max(dot(V,N),.06));
  vec2 uv=vW.xy;vec2 fw=max(fwidth(uv),vec2(1e-3));
  int si=int(vF.z+.5);
  #if __VERSION__ >= 300
  vec4 a0=S0[si],a1=S1[si],a2=S2[si];vec3 fcol=S3[si];
  #else
  vec4 a0=S0[0],a1=S1[0],a2=S2[0];vec3 fcol=S3[0];
  #endif
  float mt=a2.x,sd=floor(vF.w*10.+.5)*.1,nb=floor(vF.x+.5);
  vec3 base=diffuseColor.rgb,wc=base;
  float gr=mix(vG.z,vG.w,clamp(uv.x/max(vW.z,.01),0.,1.));
  vec4 n1=texture2D(tNz,uv*.37+sd),n2=texture2D(tNz,uv*vec2(.041,.029)+sd*1.7);
  // ---- wall surface
  if(mt<.5){ // brick
    vec2 Bk=vec2(.2134,.0762);float ry=uv.y/Bk.y,row=floor(ry),x=uv.x/Bk.x+.5*mod(row,2.),fd=1.-smoothstep(.22,.75,fw.y/Bk.y+.35*fw.x/Bk.x);
    float r=h21(vec2(floor(x),row)+sd),mo=max(ln(fract(x),.055,fw.x/Bk.x)*fd,ln(fract(ry),.15,fw.y/Bk.y));
    vec3 bc=base*(1.+(r-.5)*.36*fd);bc=mix(bc,base*vec3(.64,.59,.58),step(.89,r)*fd*.65);bc=mix(bc,base*vec3(1.14,1.09,1.0),step(r,.12)*fd*.6);
    vec3 mor=mix(vec3(dot(base,vec3(.4))),vec3(.46,.42,.36),.62);wc=mix(bc,mor,mo*.62);wc*=1.+(n1.r-.5)*.26;
  }else if(mt<1.5){ // cut stone
    vec2 Bk=vec2(.92,.41);float ry=uv.y/Bk.y,row=floor(ry),x=uv.x/Bk.x+.5*mod(row,2.)+.21*h21(vec2(row,sd));float r=h21(vec2(floor(x),row)+sd);float mo=max(ln(fract(x),.02,fw.x/Bk.x),ln(fract(ry),.045,fw.y/Bk.y));
    wc=base*(1.+(r-.5)*.24)*(1.+(n1.g-.5)*.22);wc=mix(wc,base*.58,mo*.7);
  }else if(mt<2.5){ // precast panels
    float pw=max(1.5,(vW.z-2.*vX.x)/max(nb,1.));float jx=ln(fract((uv.x-vX.x)/pw),.018/pw,fw.x/pw),jy=ln(fract(uv.y/vX.y),.022/vX.y,fw.y/vX.y);float r=h21(vec2(floor((uv.x-vX.x)/pw),floor(uv.y/vX.y))+sd);
    wc=base*(1.+(r-.5)*.07)*(1.+(n1.b-.5)*.12);wc=mix(wc,base*.5,max(jx,jy)*.8);
  }else if(mt<3.5){ // lap siding
    float ry=uv.y/.17,f=fract(ry),fd=1.-smoothstep(.25,.8,fw.y/.17);wc=base*(1.-(.42*smoothstep(.80,1.,f)-.05*f)*fd-.06*(1.-fd))*(1.+(n1.r-.5)*.07);
  }else if(mt<4.5){wc=base*(1.+(n1.r-.5)*.10);
  }else if(mt<5.5){float f=ln(fract(uv.x/.42),.12,fw.x/.42);wc=base*(1.-.26*f)*(1.+(n1.g-.5)*.05);
  }else if(mt<6.5){float ry=uv.y/.14,f=fract(ry),fd=1.-smoothstep(.25,.8,fw.y/.14);wc=base*mix(.62,.32+.75*f,fd);wc=mix(wc,base*.9,ln(fract(uv.x/1.6),.05,fw.x/1.6));
  }else{wc=base*(1.+(n1.b-.5)*.06);}
  wc*=1.+(n2.r-.5)*.30;                                                    // weathering
  wc*=1.-.16*smoothstep(.52,.85,texture2D(tNz,vec2(uv.x*.43,uv.y*.021)+sd).a)*smoothstep(0.,6.,uv.y-gr);   // rain streaks
  vec3 stone=vec3(.60,.545,.455)*(1.+(n1.g-.5)*.22);
  float win=0.;
  // ---- windows
  if(nb>.5&&a0.x>.1){
    float bw=max(.2,(vW.z-2.*vX.x)/nb),fh=vX.y,bx=(uv.x-vX.x)/bw,bi=floor(bx),fi=floor(uv.y/fh);
    vec2 sz=vec2(min(a0.x,bw-a2.w),min(a0.y,fh-a0.z-.35));vec2 p=vec2((bx-bi-.5)*bw,uv.y-fi*fh-a0.z);
    float gl=mix(vG.x,vG.y,clamp((bi+.5)/nb,0.,1.)),wb=fi*fh+a0.z;
    float on=step(-.5,bi)*step(bi,nb-.5)*step(gl+.28,wb)*step(vX.z+.12,wb)*step(wb+sz.y,vX.w)*step(.4,sz.x);
    if(on>.5){float K=a1.z;
      // trim around the opening
      if(a2.y>.5){float t=0.;
        if(a2.y<1.5){t=max(mk(p+vec2(0.,.17),vec2(sz.x+.34,.17),0.,fw),mk(p-vec2(0.,K>.5?sz.y+.0:sz.y),vec2(sz.x+.42,.27),0.,fw)*(K>.5?0.:1.));if(K>.5)t=max(t,mk(p+vec2(0.,0.),sz+vec2(.36,.2),K,fw));}
        else if(a2.y<2.5)t=max(mk(p+vec2(0.,.19),sz+vec2(.42,.44),K,fw),mk(p+vec2(0.,.19),vec2(sz.x+.62,.19),0.,fw));
        else if(a2.y<3.5)t=mk(vec2(p.x,uv.y),vec2(sz.x+.95,1e3),0.,fw);
        else t=max(mk(p+vec2(0.,.12),sz+vec2(.24,.27),0.,fw),mk(p-vec2(0.,sz.y+.1),vec2(sz.x+.34,.09),0.,fw));
        vec3 tcx=a2.y>3.5?fcol*(.96+(n1.g-.5)*.05):a2.y>2.5?vec3(.71,.665,.57)*(1.+(n1.g-.5)*.10):stone;
        if(a2.y>2.5&&a2.y<3.5)tcx*=1.-.35*ln(fract((uv.y+.02)/(fh*.5)),.016,fw.y/(fh*.5));
        wc=mix(wc,tcx,t);
        wc*=1.-.34*clamp((.30+p.y+.19)/.30,0.,1.)*step(p.y,-.19)*step(abs(p.x),sz.x*.5+.2)*step(-.60,p.y)*(1.-smoothstep(20.,90.,dist)); // shade under the sill
      }
      float mO=mk(p,sz,K,fw);
      if(mO>.003){
        float rec=a0.w*(1.-smoothstep(110.,260.,dist));
        vec2 q=p;float mI=1.;
        #ifndef LITE
        q=p-Vt.xy*min(rec/Vt.z,1.1);mI=mk(q,sz,K,fw);
        #endif
        vec3 Lt=vec3(dot(sunDir,T),sunDir.y,dot(sunDir,N));
        float sv=Lt.z>.01?mk(q+Lt.xy*min(rec/max(Lt.z,.05),3.),sz,K,vec2(.05)+fw):0.;
        // frame and bars
        vec2 np=vec2(a1.x,a1.y);if(a0.x>5.)np.x=max(1.,floor(bw/1.55+.5));
        vec2 g=vec2(q.x/sz.x+.5,q.y/sz.y)*np,ps=sz/np;float bar=max(ln(fract(g.x),a1.w/ps.x,fw.x/ps.x),ln(fract(g.y),a1.w/ps.y,fw.y/ps.y));
        bar=max(bar,1.-mk(q-vec2(0.,a1.w*1.1),sz-vec2(a1.w*2.2),K,fw));
        if(a0.w>.45)bar=0.;
        // glass: reflection of the sky over a room with blinds
        vec2 pid=floor(g);float r1=h21(vec2(bi*7.31+sd*91.,fi*3.17+sd*13.)),r2=h21(pid*1.7+r1*31.),r3=fract(r1*17.3);
        vec3 gn=normalize(N+T*(r2-.5)*.05+vec3(0.,(fract(r2*9.)-.5)*.05,0.));float nv=max(dot(V,gn),0.);
        float fr=.10+.90*pow(1.-nv,5.);vec3 rf=envCol(reflect(-V,gn));
        vec3 room=vec3(.040,.043,.046);
        #ifndef LITE
        if(dist<90.){vec3 rd=vec3(-Vt.xy,-Vt.z);float hx=bw*.5,lo=-a0.z,hi=fh-a0.z-.2;vec3 tt=vec3((rd.x>0.?hx-q.x:hx+q.x)/max(abs(rd.x),1e-3),(rd.y>0.?hi-q.y:q.y-lo)/max(abs(rd.y),1e-3),(4.2+2.*r3)/Vt.z);float tm=min(tt.x,min(tt.y,tt.z)),dz=tm*Vt.z;
          float w=tm==tt.y?(rd.y>0.?.62:.30):tm==tt.x?.46:.40;vec3 rc=mix(vec3(.78,.74,.66),vec3(.62,.68,.72),r3)*w*(.05+.17*exp(-dz/2.2));
          if(tm==tt.y&&rd.y>0.&&r1>.45){float lx=fract((q.x+rd.x*tm)/1.5+.5),lz=fract(dz/1.5);rc+=vec3(.15,.145,.125)*step(.18,lx)*step(lx,.82)*step(.36,lz)*step(lz,.66);}
          room=mix(rc,room,smoothstep(45.,90.,dist));}
        #endif
        if(a0.w>.45){room=vec3(.018)+.05*step(.55,1.-q.y/sz.y)*vec3(.5);fr=0.;rf=vec3(0.);}
        room*=uDay*1.25+.02;
        float bl=step(1.-a2.z,r3)*(.15+.8*fract(r1*7.7));float inb=smoothstep(-fw.y,fw.y,q.y-sz.y*(1.-bl))*step(.001,bl);
        vec3 blc=mix(vec3(.60,.57,.50),vec3(.42,.44,.45),step(.6,r2))*(.90+.10*sin(q.y*110.)*(1.-smoothstep(.01,.03,fw.y)));
        room=mix(room,blc*(uDay*.34+.02+.35*sv*uDay*max(Lt.z,0.)),inb*.92);
        if(uNight>.01){float lit=step(.58,h21(vec2(bi+3.,fi+7.)+sd*5.));room+=lit*uNight*mix(vec3(1.0,.66,.32),vec3(.95,.86,.66),r2)*(.42+.35*inb)*(a0.w>.45?.35:1.);}
        vec3 gc=rf*fr*(uDay*.85+.12)+room*(1.-fr);
        float gA=mO*mI*(1.-bar);
        vec3 rev=a2.y>.5?mix(wc,stone,.6):base*.9;
        vec3 rn=q.y<0.?vec3(0.,1.,0.):q.y>sz.y?vec3(0.,-1.,0.):(q.x>0.?-T:T);
        wc=mix(wc,mix(rev*.86,fcol,mI),mO);wc=mix(wc,vec3(.015),gA);gEm=gc*gA;
        gN=normalize(mix(N,rn,mO*(1.-mI)*.9));
        gSun=mix(1.,mix(q.y<0.?1.:.8,sv,mI),mO);
        gAO*=mix(1.,mix(.62,.80,mI),mO);win=gA;
      }
    }
    // clear glass spandrels between floors
    if(mt>6.5&&win<.01){float jx=ln(fract((uv.x-vX.x)/(bw/max(1.,floor(bw/1.55+.5)))),.045,fw.x/1.5);wc=mix(wc,fcol,jx*.8);wc*=.92;}
  }
  // ---- stone base, soft shade at the foot, under the eaves and in inner corners
  float fb=max((gr>-1.35&&min(vG.z,vG.w)>-1.5)?smoothstep(fw.y,-fw.y,uv.y+.02):smoothstep(fw.y,-fw.y,uv.y-gr-.42),smoothstep(fw.y,-fw.y,uv.y-gr-.26));
  if(vF.y<3.5&&mt<4.5&&win<.5){vec3 fs=(mt>2.5&&mt<3.5)?vec3(.33,.31,.285):stone*.86;wc=mix(wc,fs*(1.+(n1.b-.5)*.3)*(1.-.22*ln(fract(uv.x/1.2),.012,fw.x/1.2)),fb*step(a0.w,.45));}
  float hy=max(uv.y-gr,0.);gAO*=1.-.46*exp(-hy/.45)-.16*exp(-hy/2.6);
  gAO*=1.-.34*exp(-max(vX.w+.45-uv.y,0.)/.40);
  float cf=mod(floor(vF.y+.5),4.);if(cf>.5){if(cf<1.5||cf>2.5)gAO*=1.-.38*exp(-max(uv.x,0.)/1.3);if(cf>1.5)gAO*=1.-.38*exp(-max(vW.z-uv.x,0.)/1.3);}
  wc*=1.-.10*exp(-hy/.5);
  diffuseColor.rgb=wc;}`)
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=gEm;')
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=gAO;reflectedLight.directDiffuse*=mix(1.,gAO,.3);')};
  WALLMAT=wm;
  // stone, metal, paint and wood parts
  const tm=new THREE.MeshPhongMaterial({vertexColors:true,specular:0x000000,shininess:1});
  tm.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU);sh.vertexShader='varying vec3 vWp,vWn;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=position;vWn=normal;');
    sh.fragmentShader='uniform sampler2D tNz;varying vec3 vWp,vWn;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    {vec3 an=abs(vWn);vec2 q=an.y>.6?vWp.xz:vec2(vWp.x+vWp.z*.83,vWp.y);vec4 n=texture2D(tNz,q*.43),m=texture2D(tNz,q*.061);diffuseColor.rgb*=(1.+(n.r-.5)*.20)*(1.+(m.g-.5)*.18);}`)};
  TRIMMAT=tm;
  // roofs
  const rm=new THREE.MeshPhongMaterial({vertexColors:true,specular:0x000000,shininess:1,side:THREE.DoubleSide});rm.extensions={derivatives:true};
  rm.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU);sh.vertexShader='attribute vec3 aR;varying vec3 vR,vWp,vWn;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=aR;vWp=position;vWn=normal;');
    sh.fragmentShader=`uniform sampler2D tNz,tRoof;uniform float uPhoto;varying vec3 vR,vWp,vWn;vec3 rN;float rAO=1.;\n`+HASHGL+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    {vec3 N=normalize(vWn);rN=N;vec2 uv=vR.xy,fw=max(fwidth(uv),vec2(1e-3));vec3 base=diffuseColor.rgb,c=base;vec4 n=texture2D(tNz,vWp.xz*.11),n2=texture2D(tNz,vWp.xz*.013+.3);vec3 T=normalize(vec3(N.z,0.,-N.x)+vec3(1e-5,0.,0.));
    if(vR.z<.5){ // slate and shingles
      vec2 k=vec2(.31,.20);float ry=uv.y/k.y,row=floor(ry),x=uv.x/k.x+.5*mod(row,2.),fd=1.-smoothstep(.3,1.,fw.y/k.y),r=h21(vec2(floor(x),row));c=base*(1.+(r-.5)*.46*fd)*(1.-.45*smoothstep(.22,0.,fract(ry))*fd-.06*(1.-fd));c=mix(c,base*.55,ln(fract(x),.07,fw.x/k.x)*fd*.6);
      c*=1.+(h21(vec2(floor(x*.2),floor(row*.25)))-.5)*.12*(1.-smoothstep(.3,1.,fw.y/.8));}
    else if(vR.z<1.5){ // clay tiles
      float kx=.27,ry=uv.y/.36,row=floor(ry),x=uv.x/kx,fd=1.-smoothstep(.25,.8,fw.x/kx),r=h21(vec2(floor(x),row));float a=(fract(x)-.5)*6.2832;c=base*(1.+(r-.5)*.34*fd)*(1.-.42*smoothstep(.2,0.,fract(ry))*fd)*(1.-.30*fd*pow(abs(fract(x)-.5)*2.,3.));rN=normalize(N+T*sin(a)*.55*fd);c*=1.-.07*(1.-fd);}
    else if(vR.z<2.5){ // standing seam metal
      float x=uv.x/.48,l=ln(fract(x),.10,fw.x/.48);c=base*(1.-.30*l)*(1.+(h21(vec2(floor(x),1.))-.5)*.06);}
    else if(vR.z<3.5){ // flat membrane roofs
      float j=max(ln(fract(uv.x/3.1),.016,fw.x/3.1),ln(fract(uv.y/12.),.004,fw.y/12.));c=base*(1.+(n.r-.5)*.24)*(1.+(n2.g-.5)*.34);c=mix(c,base*.72,j*.6);c*=1.-.26*smoothstep(.60,.74,n2.b)*smoothstep(.35,.6,n.g);}
    c*=1.+(n.b-.5)*.24;c*=1.+(n2.r-.5)*.26;
    if(uPhoto>.5&&vR.z>-.5&&N.y>.3){vec2 pu=vec2(${photoU(0)}+vWp.x*${photoU(1)-photoU(0)},${photoV(0)}-vWp.z*${photoV(1)-photoV(0)});c=pow(texture2D(tRoof,pu).rgb,vec3(2.2))*.9;}
    diffuseColor.rgb=c;}`).replace('#include <normal_fragment_maps>','{vec3 nv=normalize((viewMatrix*vec4(rN,0.)).xyz);if(dot(nv,normal)<0.)nv=-nv;normal=nv;}')};
  ROOFMAT=rm;
  // shop fronts and entrance glass
  const gm=new THREE.MeshPhongMaterial({vertexColors:true,specular:0x000000,shininess:1,side:THREE.DoubleSide});
  gm.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU);sh.vertexShader='varying vec3 vWp,vWn;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=position;vWn=normal;');
    sh.fragmentShader='varying vec3 vWp,vWn;\n'+SKYGL+HASHGL+sh.fragmentShader.replace('#include <emissivemap_fragment>',`{vec3 N=normalize(vWn),V=normalize(cameraPosition-vWp);if(dot(N,V)<0.)N=-N;vec3 T=vec3(N.z,0.,-N.x);vec2 pc=floor(vec2(dot(vWp,T)/1.4,vWp.y/2.8));vec3 gn=normalize(N+(h21(pc)-.5)*.03*T);float fr=.10+.90*pow(1.-max(dot(V,gn),0.),5.);
      float far=length(cameraPosition-vWp);vec3 q=vWp-V*(2.6/max(dot(V,N),.3)),q2=vWp-V*(1.0/max(dot(V,N),.3));float a1=h21(floor(vec2(dot(q,T)*.8,q.y*1.25))),a2=h21(floor(vec2(dot(q2,T)*.55+.3,q2.y*.45))),fd=1.-smoothstep(18.,60.,far);
      float sh=mix(.62,mix(.34+.75*a1*a1,.16+.3*a1,step(.80,a2)),fd);vec3 room=vColor*mix(vec3(1.),vec3(.8+.5*a2,.95,.75+.5*a1),fd*.6)*sh*(uDay*.85+.03)+uNight*vec3(.95,.66,.36)*(.30+.45*sh);
      totalEmissiveRadiance+=envCol(reflect(-V,gn))*fr*(uDay*.85+.12)+room*(1.-fr);diffuseColor.rgb=vec3(.02);}`)};
  GLASSMAT=gm;
}
/* ---------- building geometry ---------- */
class Bag{constructor(){this.P=[];this.N=[];this.C=[];this.I=[];this.R=[]}
  v(p,n,c){this.P.push(p[0],p[1],p[2]);this.N.push(n[0],n[1],n[2]);this.C.push(c[0],c[1],c[2]);return this.P.length/3-1}
  nrm(a,b,d){const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l]}
  quad(a,b,c,d,col){const n=this.nrm(a,b,Math.hypot(d[0]-a[0],d[1]-a[1],d[2]-a[2])>1e-4?d:c),i=this.v(a,n,col);this.v(b,n,col);this.v(c,n,col);this.v(d,n,col);this.I.push(i,i+1,i+2,i,i+2,i+3)}
  tri(a,b,c,col){const n=this.nrm(a,b,c),i=this.v(a,n,col);this.v(b,n,col);this.v(c,n,col);this.I.push(i,i+1,i+2)}
  // flat shape given as [s,h] points placed by a frame function
  shape(F,o,pts,col,holes){const c=pts.map(p=>new THREE.Vector2(p[0],p[1])),hs=(holes||[]).map(h=>h.map(p=>new THREE.Vector2(p[0],p[1])));if(area2(c)<0)c.reverse();let T;try{T=THREE.ShapeUtils.triangulateShape(c,hs)}catch(e){return}const all=c.concat(...hs);for(const t of T)this.tri(F(all[t[0]].x,o,all[t[0]].y),F(all[t[1]].x,o,all[t[1]].y),F(all[t[2]].x,o,all[t[2]].y),col)}
  box(F,s0,s1,o0,o1,h0,h1,c,back){this.quad(F(s0,o1,h0),F(s1,o1,h0),F(s1,o1,h1),F(s0,o1,h1),c);this.quad(F(s1,o1,h0),F(s1,o0,h0),F(s1,o0,h1),F(s1,o1,h1),c);this.quad(F(s0,o0,h0),F(s0,o1,h0),F(s0,o1,h1),F(s0,o0,h1),c);this.quad(F(s0,o1,h1),F(s1,o1,h1),F(s1,o0,h1),F(s0,o0,h1),c);this.quad(F(s0,o0,h0),F(s1,o0,h0),F(s1,o1,h0),F(s0,o1,h0),c);if(back)this.quad(F(s1,o0,h0),F(s0,o0,h0),F(s0,o0,h1),F(s1,o0,h1),c)}
}
const BCELL=310,BCH={};
function chunkOf(x,y){const k=Math.floor(x/BCELL)+','+Math.floor(y/BCELL);return BCH[k]=BCH[k]||{w:Object.assign(new Bag(),{W:[],F:[],G:[],X:[]}),t:new Bag(),r:new Bag(),g:new Bag()}}
const L3=h=>{const c=new THREE.Color(h).convertSRGBToLinear();return [c.r,c.g,c.b]},K3=(c,k)=>[c[0]*k,c[1]*k,c[2]*k],M3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const COL={stone:L3('#cfc4ae'),stone2:L3('#c2b69f'),white:L3('#ece8df'),dark:L3('#25272a'),bronze:L3('#3b352f'),steel:L3('#8f9498'),conc:L3('#b5b0a5'),conc2:L3('#a29d92'),glass:L3('#1d252b'),glassw:L3('#75695a'),orange:L3('#FF8200'),sign:L3('#2d3034'),wood:L3('#5a3822'),galv:L3('#a9adb0'),gutter:L3('#d9d5cb')};
// a frame standing on a wall: s = along the wall (to the right as you face it), o = out from it, h = up
const frameAt=(x,y,nx,ny,g)=>(s,o,h)=>[x-ny*s+nx*o,g+h,-(y+nx*s+ny*o)];
function arcPts(hw,r,sp,n){const cx=r-hw,a1=Math.acos(clamp(-cx/r,-1,1)),L=[];for(let i=0;i<=n;i++){const a=Math.PI+(a1-Math.PI)*i/n;L.push([cx+r*Math.cos(a),sp+r*Math.sin(a)])}const R=L.slice(0,-1).reverse().map(p=>[-p[0],p[1]]);return L.concat(R)}
/* one piece of wall: whole windows are fitted to its own length */
function wallPiece(W,a,c,yb,yt,o){const dx=c[0]-a[0],dy=c[1]-a[1],len=Math.hypot(dx,dy);if(len<.02||yt-yb<.02)return;const w=WS[o.st],n=[dy/len,0,dx/len],bay=w[4],sm=w[0][0]>5;
  const mar=sm?Math.min(.35,len*.05):Math.min(.75,len*.06);let nb=bay>50?0:Math.round((len-2*mar)/bay);if(!nb&&bay<50&&len-2*mar>(sm?1.6:1.5)&&len>2.2)nb=1;if(o.nowin)nb=0;const m=nb?(sm?mar:Math.max(mar,(len-nb*bay*1.12)/2)):0;
  const g0=o.g0-o.y0,g1=o.g1-o.y0,k0=o.sk!=null?o.sk-o.y0:g0+(o.gd||0),k1=o.sk!=null?o.sk-o.y0:g1+(o.gd||0);
  const u0=o.u0||0,L=o.len||len;const i=W.P.length/3;
  for(const [p,y,u] of [[a,yb,0],[c,yb,len],[c,yt,len],[a,yt,0]]){W.v([p[0],y,-p[1]],n,o.col);W.W.push(u+u0,y-o.y0,L,yt-o.y0);W.F.push(nb,o.fl||0,WSI[o.st],o.sd);W.G.push(k0,k1,g0,g1);W.X.push(m,o.fh,yb-o.y0,(o.lim!=null?o.lim:yt-.45)-o.y0)}
  W.I.push(i,i+1,i+2,i,i+2,i+3);return {nb,m,bw:nb?(len-2*m)/nb:0,len}}
// any flat shape on a wall plane, in the wall material (gables, bays)
function wallShape(W,F,o,pts,op){const c=pts.map(p=>new THREE.Vector2(p[0],p[1]));if(area2(c)<0)c.reverse();let T;try{T=THREE.ShapeUtils.triangulateShape(c,[])}catch(e){return}const p0=F(0,o,0),pn=F(0,o+1,0),n=[pn[0]-p0[0],0,pn[2]-p0[2]],i=W.P.length/3;
  for(const p of c){W.v(F(p.x,o,p.y),n,op.col);W.W.push(p.x+50,p.y+(op.dy||0),100,99);W.F.push(0,op.fl==null?4:op.fl,WSI[op.st],op.sd);W.G.push(-9,-9,op.gr==null?-9:op.gr,op.gr==null?-9:op.gr);W.X.push(0,4,-99,op.top==null?99:op.top)}
  for(const t of T)W.I.push(i+t[0],i+t[1],i+t[2])}
/* pull a profile [[out,up],...] along an outline with proper corners */
function sweep(G,pts,closed,prof,y,col){const n=pts.length;if(n<2)return;const at=[];
  for(let i=0;i<n;i++){const p=closed?pts[(i-1+n)%n]:pts[i-1],c=pts[i],q=closed?pts[(i+1)%n]:pts[i+1];let ax,ay,bx,by;if(p){const l=Math.hypot(c[0]-p[0],c[1]-p[1])||1;ax=(c[0]-p[0])/l;ay=(c[1]-p[1])/l}if(q){const l=Math.hypot(q[0]-c[0],q[1]-c[1])||1;bx=(q[0]-c[0])/l;by=(q[1]-c[1])/l}if(!p){ax=bx;ay=by}if(!q){bx=ax;by=ay}
    let nx=ay+by,ny=-ax-bx;const l=Math.hypot(nx,ny);if(l<.05){nx=ay;ny=-ax}else{nx/=l;ny/=l}const k=Math.min(2.2,1/Math.max(.3,nx*ay-ny*ax));at.push([c[0],c[1],nx*k,ny*k])}
  const m=closed?n:n-1;for(let i=0;i<m;i++){const a=at[i],b=at[(i+1)%n];if(Math.hypot(b[0]-a[0],b[1]-a[1])<.03)continue;for(let k=0;k<prof.length-1;k++){const [o0,h0]=prof[k],[o1,h1]=prof[k+1];const Y=typeof y==='function'?y:()=>y;const P=(v,o,h)=>[v[0]+v[2]*o,Y(v)+h,-(v[1]+v[3]*o)];G.quad(P(a,o0,h0),P(b,o0,h0),P(b,o1,h1),P(a,o1,h1),prof[k][2]||col)}}
  if(!closed)for(const [v,f] of [[at[0],1],[at[n-1],0]]){const q=prof.map(([o,h])=>[v[0]+v[2]*o,(typeof y==='function'?y(v):y)+h,-(v[1]+v[3]*o)]);for(let k=1;k<q.length-1;k++)f?G.tri(q[0],q[k+1],q[k],col):G.tri(q[0],q[k],q[k+1],col)}}
function capPoly(G,rings,y,col,type,sd){const R=rings.map(r=>{const o=[];for(let i=0;i<r.length;i+=2)o.push(new THREE.Vector2(r[i],r[i+1]));return o});if(area2(R[0])<0)R[0].reverse();let T;try{T=THREE.ShapeUtils.triangulateShape(R[0],R.slice(1))}catch(e){return}const all=[].concat(...R),i=G.P.length/3;let ang=0,bl=0;for(let k=0;k<R[0].length;k++){const a=R[0][k],b=R[0][(k+1)%R[0].length],l=a.distanceTo(b);if(l>bl){bl=l;ang=Math.atan2(b.y-a.y,b.x-a.x)}}const c=Math.cos(ang),s=Math.sin(ang);
  for(const p of all){G.v([p.x,y,-p.y],[0,1,0],col);G.R.push(p.x*c+p.y*s,-p.x*s+p.y*c,type)}for(const t of T)G.I.push(i+t[0],i+t[1],i+t[2])}
function roofTri(G,P,col,type){ // P: [[x,y,h],...] one sloped face
  let nx=0,ny=0,nz=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];nx+=(a[1]-b[1])*(a[2]+b[2]);ny+=(a[2]-b[2])*(a[0]+b[0]);nz+=(a[0]-b[0])*(a[1]+b[1])}let l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;if(nz<0){nx=-nx;ny=-ny;nz=-nz}const h=Math.hypot(nx,ny);const ux=h>1e-3?-ny/h:1,uy=h>1e-3?nx/h:0,sl=h>1e-3?1/h:0;
  const c=P.map(p=>new THREE.Vector2(p[0],p[1]));if(area2(c)<0){c.reverse();P=P.slice().reverse()}let T;try{T=THREE.ShapeUtils.triangulateShape(c,[])}catch(e){return}const i=G.P.length/3;for(const p of P){G.v([p[0],p[2],-p[1]],[nx,nz,-ny],col);G.R.push(p[0]*ux+p[1]*uy,sl?p[2]*sl:p[0]*-uy+p[1]*ux,type)}for(const t of T)G.I.push(i+t[0],i+t[1],i+t[2])}
const isRedW=h=>{const c=new THREE.Color(h);return c.r>c.g*1.28&&c.r>c.b*1.42};
/* calmer brick: the flat orange of the old textures becomes real fired-clay reds and browns */
function wallTone(h,brick,k){const c=new THREE.Color(h),q={};c.getHSL(q);if(brick||isRedW(h)){c.setHSL(clamp(.031+(q.h>.5?0:q.h)*.5,.034,.078),Math.min(q.s*.82,.37),clamp(q.l*1.04,.29,.52))}else c.setHSL(q.h,Math.min(q.s*.85,.34),clamp(q.l,.2,.86));c.convertSRGBToLinear();return [c.r*k,c.g*k,c.b*k]}
const roofTone=h=>{const c=new THREE.Color(h),q={};c.getHSL(q);c.setHSL(q.h,Math.min(q.s,.34),clamp(q.l*.92,.14,.40));c.convertSRGBToLinear();return [c.r,c.g,c.b]};
function wallStyle(b,st,wall,fv){const br=isRedW(wall);if(fv==='wb')return 'wb';if(fv==='stone')return 'arched';
  if(b.t===6||/Church|Cathedral|Chapel/.test(b.n||''))return br?'church':'churchst';
  if(b.cren)return 'gothic';
  switch(st){case 'brick':return br?'brick':'stone';case 'stucco':return 'panel';case 'glass':return 'curtain';case 'modern':return br?'ribbonbr':'ribbon';case 'garage':return 'garage';case 'punched':return br?'punchbr':'punched';case 'shop':return br?'loft':'loftst';case 'plain':return b.t===5?'garage':/Arena|Boling|Aquatic|Sports|Tennis|RecSports|Practice|Pavilion/.test(b.n||'')?'clere':br?'plainbr':'plain';case 'house':return br?'houseb':'house'}return 'brick'}
function buildBuildings(){
  makeBuildingMats();const SHINGLE=['#4f463f','#47494d','#5d463b','#56534e'];
  D.buildings.forEach((b,bi)=>{
    if(b.scan){let mx=0;const sg=D.scan.find(g=>g.n===b.n);if(sg)for(const v of sg.z)mx=Math.max(mx,v);gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top:(sg?sg.base+mx/10:gmaxOf(b)+b.h)});return}
    if(b.ucf)buildConstruction(b,true);
    if(b.rot){const [rx,ry,rr]=b.rot,g0=H(rx,ry)-0.5,top=(b.lv&&b.lv.length?Math.max(...b.lv.map(l=>l[0])):gmaxOf(b)+b.h)+1.2;const mt=tex(64,256,(c,w,h)=>{c.fillStyle='#b9c0c6';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=24){c.fillStyle='#6e8597';c.fillRect(0,y+6,w,12);c.fillStyle='rgba(255,255,255,.25)';c.fillRect(0,y+6,w,2);c.fillStyle='#9aa3aa';c.fillRect(0,y+20,w,3)}});
      const cg=new THREE.CylinderGeometry(rr,rr,top-g0,28,1,false);const uv=cg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*8,uv.getY(i)*(top-g0)/14);const cm=new THREE.Mesh(cg,new THREE.MeshPhongMaterial({map:mt,specular:col('#cfd8e0'),shininess:60}));cm.position.set(rx,(g0+top)/2,-ry);cm.castShadow=true;scene.add(cm);
      const cap=new THREE.Mesh(new THREE.CylinderGeometry(rr+0.4,rr+0.4,0.8,28),new THREE.MeshLambertMaterial({color:col('#8c9196')}));cap.position.set(rx,top+0.4,-ry);scene.add(cap)}
    if(b.uc){buildConstruction(b);gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top:gmaxOf(b)+15});return}
    if(b.arena){if(b.n==='Thompson-Boling Arena')buildArena(chunkOf(408,-262));return}
    if(b.union){gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top:46});buildUnion(chunkOf(64,377),b);return}
    if(b.hide){gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top:gmaxOf(b)+b.h});return}
    const r=rand(bi*7919+11);r();const k0=.93+r()*.14,sd=Math.round(r()*97)/10,st=styleOf(b),wall=wallOf(b,st),fv=b.fv||'';
    if(b.n==='Thompson-Boling Assembly Center and Arena')b.h=Math.min(b.h,9);
    if(b.n==='Ayres Hall'&&!b.lh)b.h=15;
    if(b.n==='Ayres Hall'&&b.lv)b.lv=b.lv.slice(0,1);
    const gmax=gmaxOf(b);
    if(b.lh&&b.lh>gmax+2.5){if(b.lv&&b.lv.length)b.h=b.lv[0][0]-gmax;else b.h=b.lh-gmax}else if(b.lv&&b.lv.length&&b.lv[0][0]<=gmax+2.5)b.lv=null;
    let outer=v2(b.p);if(area2(outer)<0)outer.reverse();const gs=outer.map(p=>H(p.x,p.y)),gmin=Math.min(...gs)-1.2;
    const cx=outer.reduce((a,p)=>a+p.x,0)/outer.length,cy=outer.reduce((a,p)=>a+p.y,0)/outer.length,Q=chunkOf(cx,cy),W=Q.w,TR=Q.t,RF=Q.r,GL=Q.g;
    const ws=wallStyle(b,st,wall,fv),spec=WS[ws],brick=spec[2][0]<.5,wc=ws==='curtain'?K3(M3(wallTone(wall,false,k0),[.20,.205,.205],.62),1):wallTone(wall,brick,k0),stone=K3(COL.stone,k0),church=ws.startsWith('church');
    // floors: one floor line for the whole building so windows match from wing to wing
    const y0=b.zb||b.zbr?(b.zb||gmax+b.zbr):gmax+.25,yT0=gmax+b.h;let fh=spec[5];{const t=yT0-y0-(church?0:.35),n=Math.max(1,Math.round(t/fh));if(!church&&t>2.4)fh=clamp(t/n,ws.startsWith('house')?2.5:2.9,ws.startsWith('house')?3.6:5.6);else if(church)fh=clamp(t-.25,3.9,9.5)}
    const DEC=(f,k)=>f.map((v,i)=>i%k===0?b.p[0]+v/100:i%k===1?b.p[1]+v/100:v/100);
    const rf=b.rf||[],rfAt=i=>rf.find(e=>e.l===i),lvls=[];
    const src=[[yT0,outer,b.zb||(b.zbr?gmax+b.zbr:gmin)]];const TIER=b.tier&&!(b.lv&&b.lv.length),LIBR=/Library/.test(b.n||'');if(TIER){const hl=hull(outer);src.length=0;for(const [sc,fr] of [[1,.2],[.93,.33],[.86,.46],[.79,.59],[.72,.72],[.64,.85],[.5,1]])src.push([gmax+b.h*fr,(sc===1?outer:hl).map(p=>new THREE.Vector2(cx+(p.x-cx)*sc,cy+(p.y-cy)*sc)),src.length?src[src.length-1][0]:gmin])}
    else for(const l of (b.lv||[]).slice(1)){const g=v2(l[1]);if(area2(g)<0)g.reverse();let yt=Math.max(l[0],gmax+2.5);const sn=y0+Math.round((yt-y0-.35)/fh)*fh+.35;if(!LIBR&&Math.abs(sn-yt)<1.3&&sn>yT0+1.2)yt=sn;src.push([yt,g,Math.max(gmin,Math.min(yt-1,Math.max(l[2],yT0)))])}
    src.forEach(([yt,ring,yb],i)=>{const e=rfAt(i);lvls.push({yt,ring,yb,e,i,par:e&&(e.k==='flat'||e.k==='cren')&&!ws.startsWith('house')&&b.h>4&&!b.gr?(st==='garage'?1.05:.85):0})});
    // walls, from the top level down; where an upper level stands flush on a lower wall they become one wall
    let pieces=[];const order=lvls.slice().sort((a,c)=>c.yt-a.yt);
    for(const L of order){const add=[],R=L.ring,n=R.length;
      for(let i=0;i<n;i++){const a=R[i],c=R[(i+1)%n],dx=c.x-a.x,dy=c.y-a.y,len=Math.hypot(dx,dy);if(len<.02)continue;const tx=dx/len,ty=dy/len,p=R[(i-1+n)%n],q=R[(i+2)%n];
        const cs=((a.x-p.x)*dy-(a.y-p.y)*dx)<-1e-3?1:0,ce=(dx*(q.y-c.y)-dy*(q.x-c.x))<-1e-3?2:0;const cov=[];
        if(!TIER)for(const P of pieces){if(P.dead||P.L===L||P.yb<L.yt-3.5)continue;const s0=(P.a[0]-a.x)*tx+(P.a[1]-a.y)*ty,s1=(P.c[0]-a.x)*tx+(P.c[1]-a.y)*ty;if(s1-s0<.98*Math.hypot(P.c[0]-P.a[0],P.c[1]-P.a[1])||s0<-.35||s1>len+.35)continue;if(Math.abs((P.a[0]-a.x)*ty-(P.a[1]-a.y)*tx)>.3||Math.abs((P.c[0]-a.x)*ty-(P.c[1]-a.y)*tx)>.3)continue;P.dead=true;cov.push([Math.max(0,s0),Math.min(len,s1),P])}
        cov.sort((u,v)=>u[0]-v[0]);let s=0;const at=u=>[a.x+tx*u,a.y+ty*u];
        const put=(u0,u1,yt,par,fs,fe,o)=>{if(u1-u0>.03)add.push({a:at(u0),c:at(u1),yb:L.yb,yt,par,fl:(fs?1:0)+(fe?2:0),L:o||L,base:L})};
        for(const [u0,u1,P] of cov){put(s,Math.max(s,u0),L.yt,L.par,s===0&&cs,u0>len-.05&&ce);put(Math.max(s,u0),u1,P.yt,P.par,(u0<.05&&cs)||(P.fl&1),(u1>len-.05&&ce)||(P.fl&2),P.L);s=u1}
        put(s,len,L.yt,L.par,s===0&&cs,ce)}
      pieces=pieces.filter(P=>!P.dead).concat(add)}
    for(const hh of (b.holes||[]).map(v2)){if(area2(hh)>0)hh.reverse();for(let i=0;i<hh.length;i++){const a=hh[i],c=hh[(i+1)%hh.length];pieces.push({a:[a.x,a.y],c:[c.x,c.y],yb:gmin,yt:yT0,par:lvls[0].par,fl:0,L:lvls[0],base:lvls[0]})}}
    // entrances: open a clear stretch in the wall they stand on
    const drs=(b.dr||[]).map(d=>({x:d[0],y:d[1],nx:d[2],ny:d[3],k:d[4],w:d[5],main:d[6]}));
    for(const d of drs){let best=null;for(const P of pieces){if(P.base.i!==0)continue;const dx=P.c[0]-P.a[0],dy=P.c[1]-P.a[1],len=Math.hypot(dx,dy);if(len<.6)continue;if((dy*d.nx-dx*d.ny)/len<.97)continue;const s=((d.x-P.a[0])*dx+(d.y-P.a[1])*dy)/len,o=Math.abs((d.x-P.a[0])*dy-(d.y-P.a[1])*dx)/len;if(o>.6||s<0||s>len)continue;if(!best||o<best.o)best={o,P,s,len,dx,dy}}
      d.g=-1e9;const F0=frameAt(d.x,d.y,d.nx,d.ny,0);const gw=d.k==='P'||d.k==='T'?2:d.w*.4;for(const s of [-gw,0,gw])for(const o of [0,.9,1.8]){const q=F0(s,o,0);d.g=Math.max(d.g,Math.min(H(q[0],-q[2]),H(d.x,d.y)+1.1))}d.g+=.06;
      if(d.k==='H'&&b.porch!=null){const f=b.p,k2=(b.porch+1)%(f.length/2);d.g=Math.min(H(f[2*b.porch],f[2*b.porch+1]),H(f[2*k2],f[2*k2+1]))+.62}
      if(b.zb||b.zbr)d.skip=true;if(!best){if(d.k!=='G')d.top=yT0;continue}d.top=best.P.yt;d.P=best.P;if(b.base&&(d.k==='P'||d.k==='T')){const u=D.buildings.find(q=>q!==b&&q.n===b.n&&(q.zb||q.zbr));if(u){const gm=gmaxOf(u);d.top=u.lh>gm+2.5?u.lh:gm+u.h}}
      const hgt={P:99,T:99,A:4.5,C:5.2,M:3.5,B:2.75,H:2.6,G:3.0,S:2.5}[d.k],W2=d.k==='P'||d.k==='T'?d.w/2+.1:d.k==='M'?d.w/2+.5:d.k==='A'||d.k==='C'?d.w/2+.25:d.w/2+.35,P=best.P,len=best.len,s0=Math.max(0,best.s-W2),s1=Math.min(len,best.s+W2),at=u=>[P.a[0]+best.dx*u/len,P.a[1]+best.dy*u/len];d.hgt=hgt;
      const parts=[];if(s0>.05)parts.push(Object.assign({},P,{a:P.a,c:at(s0),fl:P.fl&1}));parts.push(Object.assign({},P,{a:at(s0),c:at(s1),fl:(s0<.05?P.fl&1:0)|(s1>len-.05?P.fl&2:0),sk:d.g+hgt}));if(s1<len-.05)parts.push(Object.assign({},P,{a:at(s1),c:P.c,fl:P.fl&2}));
      pieces.splice(pieces.indexOf(P),1,...parts)}
    // glass bays on a few big buildings
    const bays=[];
    for(const P of pieces){const dx=P.c[0]-P.a[0],dy=P.c[1]-P.a[1],len=Math.hypot(dx,dy),n=Math.max(2,Math.ceil(len/6));const g0=H(P.a[0],P.a[1]),g1=H(P.c[0],P.c[1]);let gd=0;for(let i=1;i<n;i++){const t=i/n;gd=Math.max(gd,H(P.a[0]+dx*t,P.a[1]+dy*t)-(g0+(g1-g0)*t))}
      const up=P.base.i>0||!!(b.zb||b.zbr);const o={st:ws,col:wc,y0,fh,sd,g0:up?-99:g0,g1:up?-99:g1,gd,fl:P.fl+(up?4:0),lim:P.yt-(st==='garage'?.2:.5),sk:P.sk};
      const top=P.yt+P.par,f=wallPiece(W,P.a,P.c,P.yb,top,o);P.fit=f;P.len=len;
      if(b.gb&&!up&&len>=(b.sutower?8:22)&&P.sk==null){const cnt=b.sutower?1:Math.max(1,Math.floor(len/30)),bw=b.sutower?4.2:Math.min(9,len/(cnt*2.2)),yy0=Math.max(P.yb,Math.min(g0,g1)+.5),yy1=P.yt-(b.sutower?3:1.5),nx=dy/len,ny=-dx/len;
        for(let k=0;k<cnt;k++){const u=len*(k+.5)/cnt,F=frameAt(P.a[0]+dx/len*u,P.a[1]+dy/len*u,nx,ny,0),h=bw/2;const A=F(-h,.42,0),C=F(h,.42,0);wallPiece(W,[A[0],-A[2]],[C[0],-C[2]],yy0,yy1,Object.assign({},o,{st:'curtain',col:K3(L3('#7d858a'),k0),lim:yy1,fl:4,sk:null}));
          for(const s of [-1,1])TR.box(F,s>0?h:-h-.32,s>0?h+.32:-h,0,.6,yy0-.8,yy1+.3,stone);TR.box(F,-h-.32,h+.32,0,.6,yy1,yy1+.42,stone);TR.box(F,-h-.32,h+.32,0,.6,yy0-.8,yy0,stone)}}
      // brick piers between bays on long plain walls
      if((ws==='brick'||ws==='panel'||ws==='stone')&&f&&f.nb>=5&&!up&&P.yt-P.yb>7){const nx=dy/len,ny=-dx/len,ev=f.nb>9?3:2,off=((f.nb%ev)/2)|0;for(let k=off||ev;k<f.nb;k+=ev){const u=f.m+k*f.bw,F=frameAt(P.a[0]+dx/len*u,P.a[1]+dy/len*u,nx,ny,0);const op={st:ws==='panel'?'plain':ws==='stone'?'stone':'plainbr',col:K3(wc,.97),sd,fl:4};
        const h=.36,yy=P.yt-.55,v=(s,o2)=>{const q=F(s,o2,0);return [q[0],-q[2]]};for(const [p,q2] of [[v(-h,0),v(-h,.2)],[v(-h,.2),v(h,.2)],[v(h,.2),v(h,0)]])wallPiece(W,p,q2,P.yb,yy,Object.assign({},o,{st:op.st,nowin:true,col:op.col,fl:0,u0:3}));TR.quad(F(-h,.2,yy),F(h,.2,yy),F(h,0,yy+.25),F(-h,0,yy+.25),stone)}}}
    // trim lines
    const ring0=outer.map(p=>[p.x,p.y]),dress=(st==='brick'||st==='stucco')&&!ws.startsWith('house')&&!church;
    if(dress&&!b.zb&&!b.zbr&&!b.base&&b.h>6&&ws!=='wb'){const y=y0+fh+.18;sweep(TR,ring0,true,[[0,-.16],[.10,-.13],[.10,.10],[0,.16]],y,stone)}
    let top=yT0;
    for(const L of lvls){const e=L.e,yt=L.yt;top=Math.max(top,yt+L.par);const area=Math.abs(area2(L.ring));
      if(!e){capPoly(RF,[[].concat(...L.ring.map(p=>[p.x,p.y]))],yt,K3(L3('#8d8c88'),k0),3);if(b.tier){const cc=[].concat(...L.ring.map(p=>[p.x,p.y])),f=L.ring.map(p=>[p.x,p.y]);sweep(TR,f,true,[[0,-.5],[.12,-.45],[.12,.5],[-.3,.5],[-.3,0]],yt,K3(L3('#b39a80'),k0))}continue}
      const flatc=K3(M3(L3(e.q||'#8d8c88'),[.27,.265,.255],.35),k0*(e.k==='flat'||e.k==='cren'?.74:.70));
      if(e.k==='flat'||e.k==='cren'){
        for(const c of e.c||[])capPoly(RF,c.map(q=>DEC(q,2)),yt+.02,flatc,3);
        for(const q of e.x||[]){const f=DEC(q.slice(1),2),pts=[];for(let i=0;i<f.length;i+=2)pts.push([f[i],f[i+1]]);const cl=!!q[0];let ar=0;for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];ar+=a[0]*c[1]-c[0]*a[1]}if(cl&&ar<0)pts.reverse();
          if(!L.par){sweep(TR,pts,cl,[[0,-.05],[.12,-.05],[.12,.22],[-.3,.22],[-.3,0]],yt,K3(COL.stone,k0));continue}
          const cop=brick||dress?stone:st==='glass'?K3(L3('#7f868c'),k0):M3(K3(wc,.9),COL.steel,.35);
          if(e.k==='cren'){const n2=pts.length,mm=cl?n2:n2-1;sweep(TR,pts,cl,[[-.35,L.par],[-.35,0]],yt,K3(wc,.9));sweep(TR,pts,cl,[[0,-.55],[.22,-.42],[.22,-.18],[0,-.1]],yt,stone);
            for(let i=0;i<mm;i++){const a=pts[i],c=pts[(i+1)%n2],dx=c[0]-a[0],dy=c[1]-a[1],len=Math.hypot(dx,dy);if(len<.8)continue;const cnt=Math.max(1,Math.round(len/2.1)),stp=len/cnt,F=frameAt(a[0],a[1],dy/len,-dx/len,yt+L.par);TR.box(F,0,len,-.38,.05,-.02,.1,stone);for(let k=0;k<cnt;k++){const s0=k*stp+stp*.24,s1=k*stp+stp*.76;const p0=F(s0,.03,0),p1=F(s1,.03,0),o={st:'plainbr',col:wc,y0,fh,sd,g0:-99,g1:-99,fl:4,nowin:true};wallPiece(W,[p0[0],-p0[2]],[p1[0],-p1[2]],yt+L.par,yt+L.par+.75,o);const q0=F(s1,-.36,0),q1=F(s0,-.36,0);wallPiece(W,[q0[0],-q0[2]],[q1[0],-q1[2]],yt+L.par,yt+L.par+.75,o);wallPiece(W,[p1[0],-p1[2]],[q0[0],-q0[2]],yt+L.par,yt+L.par+.75,o);wallPiece(W,[q1[0],-q1[2]],[p0[0],-p0[2]],yt+L.par,yt+L.par+.75,o);TR.box(F,s0-.06,s1+.06,-.42,.09,.75,.87,stone)}}}
          else{sweep(TR,pts,cl,[[0,L.par-.02],[.07,L.par-.02],[.07,L.par+.13],[-.36,L.par+.13],[-.36,L.par]],yt,cop);sweep(TR,pts,cl,[[-.32,L.par],[-.32,0]],yt,K3(wc,.88));
            if(dress)sweep(TR,pts,cl,[[0,-.60],[.12,-.52],[.12,-.40],[.34,-.24],[.34,-.06],[0,0]],yt,stone);
            else if(st==='punched'||ws==='loft'||ws==='loftst')sweep(TR,pts,cl,[[0,-.34],[.16,-.26],[.16,-.06],[0,0]],yt,ws.startsWith('loft')?K3(stone,.92):cop)}}
        if(e.k==='cren')top=Math.max(top,yt+2.4)}
      else{ // sloped roof
        const type=e.k==='red'?1:(e.k==='pitch'&&area>900&&!b.rc)?2:0,rc=K3(roofTone(b.rc&&e.k!=='red'?b.rc:e.k==='red'?'#824737':e.k==='pitch'?SHINGLE[bi%4]:'#595f66'),k0),zmin=-e.o*e.s,tr=ws.startsWith('house')?COL.white:e.k==='pitch'?K3(COL.white,.86):K3(stone,1.04);
        for(const f of e.f){const g=DEC(f,3),P=[];for(let i=0;i<g.length;i+=3)P.push([g[i],g[i+1],yt+g[i+2]]);roofTri(RF,P,rc,type);let mx=0,my=0;for(const p of P){mx+=p[0]/P.length;my+=p[1]/P.length;top=Math.max(top,p[2])}
          for(let i=0;i<P.length;i++){let a=P[i],c=P[(i+1)%P.length];if(a[2]-yt>zmin+.04||c[2]-yt>zmin+.04)continue;let dx=c[0]-a[0],dy=c[1]-a[1];const l=Math.hypot(dx,dy);if(l<.05)continue;dx/=l;dy/=l;let nx=dy,ny=-dx;if((mx-a[0])*nx+(my-a[1])*ny>0){nx=-nx;ny=-ny;const t=a;a=c;c=t}
            const F=frameAt(a[0],a[1],nx,ny,yt+zmin),th=e.k==='pitch'?.2:.32;TR.quad(F(0,.03,-th),F(l,.03,-th),F(l,.03,.03),F(0,.03,.03),tr);TR.quad(F(0,-e.o-.25,-th),F(l,-e.o-.25,-th),F(l,.03,-th),F(0,.03,-th),K3(tr,.9));
            if(e.k!=='pitch')TR.quad(F(0,-e.o-.02,-th-.45),F(l,-e.o-.02,-th-.45),F(l,-e.o+.2,-th),F(0,-e.o+.2,-th),tr);
            else if(l>4)TR.box(F,0,l,.03,.14,-.10,.02,K3(tr,.94))}}
        if(e.c)for(const c of e.c){capPoly(RF,c.map(q=>DEC(q,2)),yt+e.z,flatc,3);const f=DEC(c[0],2),pts=[];for(let i=0;i<f.length;i+=2)pts.push([f[i],f[i+1]]);let ar=0;for(let i=0;i<pts.length;i++){const a=pts[i],d=pts[(i+1)%pts.length];ar+=a[0]*d[1]-d[0]*a[1]}if(ar<0)pts.reverse();sweep(TR,pts,true,[[.05,-.06],[.05,.12],[-.22,.12],[-.22,0]],yt+e.z,K3(rc,.8))}
        for(const g0 of e.g||[]){const g=DEC(g0,2).slice(0,4),h=g0[4]/100,sa=g0[5]/100,dx=g[2]-g[0],dy=g[3]-g[1],len=Math.hypot(dx,dy);if(len<1||h<.4)continue;const F=frameAt(g[0],g[1],dy/len,-dx/len,yt);
          wallShape(W,F,0,[[0,0],[len,0],[sa,h]],{st:ws.startsWith('house')?ws:brick?'plainbr':ws==='churchst'?'churchst':'plain',col:wc,sd,dy:yt-y0});
          const ov=e.o,sl=e.s,rk=(s0,h0,s1,h1)=>{const th=.24;TR.quad(F(s0,ov,h0-th),F(s1,ov,h1-th),F(s1,ov,h1+.03),F(s0,ov,h0+.03),tr);TR.quad(F(s0,-.05,h0-th),F(s1,-.05,h1-th),F(s1,ov,h1-th),F(s0,ov,h0-th),K3(tr,.85))};rk(-ov,-ov*sl,sa,h);rk(sa,h,len+ov,-ov*sl);
          if(h>1.5){const hh=church?Math.min(2.6,h*.42):Math.min(1.25,h*.42),wd=church?1.5:.8,y1=h*(church?.26:.24);TR.box(F,sa-wd/2-.12,sa+wd/2+.12,0,.07,y1-.12,y1+hh+.12,tr);if(ws.startsWith('house')&&h>2){GL.quad(F(sa-wd/2,.08,y1),F(sa+wd/2,.08,y1),F(sa+wd/2,.08,y1+hh),F(sa-wd/2,.08,y1+hh),COL.glass);TR.box(F,sa-wd/2,sa+wd/2,.07,.1,y1+hh*.48,y1+hh*.52,tr)}else{for(let q=0;q<6;q++){const z=y1+hh*q/6;TR.quad(F(sa-wd/2,.12,z),F(sa+wd/2,.12,z),F(sa+wd/2,.08,z+hh/6),F(sa-wd/2,.08,z+hh/6),K3(tr,.55))}}}}
        for(const q of e.d||[]){const x=b.p[0]+q[0]/100,y=b.p[1]+q[1]/100,nx=q[2]/1000,ny=q[3]/1000,big=b.dm,dw=big?1.35:.95,fh2=big?2.2:1.55,gh=dw*.85,F=frameAt(x,y,nx,ny,yt),in0=-.75,z0=.75*e.s-.05,dep=(fh2+gh)/e.s+.4,wh=COL.white;
          TR.quad(F(-dw,in0,z0),F(dw,in0,z0),F(dw,in0,z0+fh2),F(-dw,in0,z0+fh2),wh);TR.tri(F(-dw,in0,z0+fh2),F(dw,in0,z0+fh2),F(0,in0,z0+fh2+gh),wh);TR.quad(F(-dw,in0-dep,z0),F(-dw,in0,z0),F(-dw,in0,z0+fh2),F(-dw,in0-dep,z0+fh2),wh);TR.quad(F(dw,in0,z0),F(dw,in0-dep,z0),F(dw,in0-dep,z0+fh2),F(dw,in0,z0+fh2),wh);
          const ww=dw*.56,wy0=z0+.38,wy1=z0+fh2-.12;GL.quad(F(-ww,in0+.02,wy0),F(ww,in0+.02,wy0),F(ww,in0+.02,wy1),F(-ww,in0+.02,wy1),COL.glass);TR.box(F,-.03,.03,in0,in0+.05,wy0,wy1,wh);TR.box(F,-ww,ww,in0,in0+.05,(wy0+wy1)/2-.03,(wy0+wy1)/2+.03,wh);TR.box(F,-ww-.12,ww+.12,in0,in0+.12,wy0-.12,wy0,wh);
          for(const s of [-1,1]){const A=F(s*(dw+.2),in0+.22,z0+fh2-.2*gh/dw),Bq=F(0,in0+.22,z0+fh2+gh+.04),C=F(0,in0-dep-.6,z0+fh2+gh+.04),E=F(s*(dw+.2),in0-dep-.6,z0+fh2-.2*gh/dw);roofTri(RF,[A,Bq,C,E].map(v=>[v[0],-v[2],v[1]]),rc,type);TR.quad(F(s*(dw+.2),in0+.23,z0+fh2-.2*gh/dw-.14),F(0,in0+.23,z0+fh2+gh-.12),F(0,in0+.23,z0+fh2+gh+.05),F(s*(dw+.2),in0+.23,z0+fh2-.2*gh/dw+.03),wh);TR.quad(F(0,in0+.23,z0+fh2+gh-.12),F(s*(dw+.2),in0+.23,z0+fh2-.2*gh/dw-.14),F(s*(dw+.2),in0+.23,z0+fh2-.2*gh/dw+.03),F(0,in0+.23,z0+fh2+gh+.05),wh)}}
        if(e.k==='pitch'&&ws.startsWith('house')&&b.roof&&r()<.55){const [qx,qy,an,RL]=b.roof,u=(r()-.5)*RL*.5,F=frameAt(qx+Math.cos(an)*u-Math.sin(an)*.9,qy+Math.sin(an)*u+Math.cos(an)*.9,Math.cos(an),Math.sin(an),yt);let zt=0;for(const f of e.f)for(let i=2;i<f.length;i+=3)zt=Math.max(zt,f[i]/100);const bc=wallTone('#8a4a38',true,k0),P=(s,o)=>{const q=F(s,o,0);return [q[0],-q[2]]};for(const [p,q] of [[P(-.45,.35),P(.45,.35)],[P(.45,.35),P(.45,-.35)],[P(.45,-.35),P(-.45,-.35)],[P(-.45,-.35),P(-.45,.35)]])wallPiece(W,p,q,yt+.2,yt+zt+.95,{st:'plainbr',col:bc,y0:yt,fh:3,sd,g0:-99,g1:-99,fl:4,nowin:true});TR.box(F,-.53,.53,-.43,.43,zt+.95,zt+1.1,COL.conc,true);TR.box(F,-.2,.2,-.2,.2,zt+1.1,zt+1.45,L3('#7a4636'),true)}}
      const zt=yt+(e.z||0);
      if(e.p){const f=DEC(e.p,2),pts=[];for(let i=0;i<f.length;i+=2)pts.push([f[i],f[i+1]]);let ar=0;for(let i=0;i<pts.length;i++){const a=pts[i],c=pts[(i+1)%pts.length];ar+=a[0]*c[1]-c[0]*a[1]}if(ar<0)pts.reverse();const ph=3.3;for(let i=0;i<pts.length;i++)wallPiece(W,pts[i],pts[(i+1)%pts.length],zt,zt+ph,{st:'louver',col:K3(M3(wc,COL.steel,.45),.95),y0:zt,fh:4,sd,g0:zt,g1:zt,fl:4,nowin:true});const fl=[].concat(...pts);capPoly(RF,[fl],zt+ph-.12,flatc,3);sweep(TR,pts,true,[[0,-.2],[.1,-.2],[.1,.1],[-.25,.1],[-.25,-.12]],zt+ph,K3(COL.steel,.8));top=Math.max(top,zt+ph)}
      for(const q of e.u||[])roofUnit(Q,b.p[0]+q[0]/100,b.p[1]+q[1]/100,q[2]/100,q[3],zt,r)}
    if(st==='shop'&&((b.aw&&b.aw.length)||b.chain))shopFront(Q,b,outer,yT0,k0,r);
    if(b.porch!=null)housePorch(Q,b,k0);
    for(const d of drs)if(!d.skip)entrance(Q,b,d,{ws,wc,brick,stone,sd,k0,y0,fh,r,rk:lvls[0].e&&lvls[0].e.k,yT0});
    gridAdd(solids.length,b.p);solids.push({f:b.p,n:b.n||'',top});
  });
  const mk=(G,mat,ex,sh)=>{if(!G.P.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(G.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(G.N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(G.C,3));for(const [k,a,n] of ex)g.setAttribute(k,new THREE.Float32BufferAttribute(a,n));g.setIndex(G.I);g.computeBoundingSphere();const m=new THREE.Mesh(g,mat);m.castShadow=sh;m.receiveShadow=true;scene.add(m);if(mat===TRIMMAT)farOut(m,460,9);G.P=G.N=G.C=G.I=null};
  for(const k in BCH){const Q=BCH[k];mk(Q.w,WALLMAT,[['aW',Q.w.W,4],['aF',Q.w.F,4],['aG',Q.w.G,4],['aX',Q.w.X,4]],true);mk(Q.t,TRIMMAT,[],true);while(Q.r.R.length<Q.r.P.length)Q.r.R.push(0,0,-1);mk(Q.r,ROOFMAT,[['aR',Q.r.R,3]],true);mk(Q.g,GLASSMAT,[],false);delete BCH[k]}
  buildNameSigns();applyGround();
}
/* ---------- Student Union: built from its real outline, the scanned south roof and photos of the Cumberland side ---------- */
function buildUnion(Q,b){
  const W=Q.w,T=Q.t,RF=Q.r,GL=Q.g,A=.4365007,ca=Math.cos(A),sa=Math.sin(A),X=(u,v)=>[15.2+u*ca-v*sa,390.6+u*sa+v*ca],Hu=(u,v)=>{const p=X(u,v);return H(p[0],p[1])};
  const wc=wallTone('#b0603f',true,1),stone=K3(COL.stone,1.02),pale=K3(COL.white,.86),tile=K3(roofTone('#a5563f'),1.15),grey=K3(L3('#8d8c88'),.72),alu=L3('#a9b0b4'),dk=COL.dark,FH=4.35,Y0=30.65,sd=3.7;
  const fr=(u,v,nu,nv,g)=>{const p=X(u,v);return frameAt(p[0],p[1],nu*ca-nv*sa,nu*sa+nv*ca,g)};
  const wall=(p,q,yb,yt,o)=>wallPiece(W,X(p[0],p[1]),X(q[0],q[1]),yb,yt,Object.assign({st:'brick',col:wc,y0:Y0,fh:FH,sd,g0:Hu(p[0],p[1]),g1:Hu(q[0],q[1]),gd:.2,fl:0,lim:yt-1.35},o));
  const low=(p,q)=>Math.min(Hu(p[0],p[1]),Hu(q[0],q[1]))-1.2;
  const ring=(R,yt,o)=>{o=o||{};const n=R.length,P=o.par==null?.85:o.par;for(let i=0;i<n;i++){const p=R[i],q=R[(i+1)%n],s=(o.seg||{})[i]||{};if(s.skip)continue;const e=Object.assign({},s);wall(p,q,o.yb!=null?o.yb:low(p,q),yt+P,Object.assign(o.up?{g0:-99,g1:-99,fl:4}:{},e))}
    const pts=R.map(p=>X(p[0],p[1]));sweep(T,pts,true,[[0,P-.02],[.08,P-.02],[.08,P+.16],[-.38,P+.16],[-.38,P]],yt,stone);sweep(T,pts,true,[[-.34,P],[-.34,0]],yt,K3(wc,.88));
    if(!o.plain)for(const y of o.bands||[Y0+FH-.05,yt-.75])sweep(T,pts,true,[[0,-.2],[.1,-.16],[.1,.16],[0,.2]],y,stone);
    capPoly(RF,[[].concat(...pts)],yt+.02,grey,3)};
  // a big window: glass set in a frame with bars
  const glaze=(F,s0,s1,o,h0,h1,nx,ny,fc,tr)=>{GL.quad(F(s0,o,h0),F(s1,o,h0),F(s1,o,h1),F(s0,o,h1),K3(COL.glass,1.25));const c=fc||alu;for(let i=0;i<=nx;i++){const s=s0+(s1-s0)*i/nx;T.box(F,s-.045,s+.045,o,o+.09,h0,h1,c)}for(let i=0;i<=ny;i++){const h=h0+(h1-h0)*i/ny;T.box(F,s0,s1,o,o+.08,h-.045,h+.045,c)}
    if(tr){const w=tr;T.box(F,s0-w,s0,0,o+.16,h0-w,h1+w,stone);T.box(F,s1,s1+w,0,o+.16,h0-w,h1+w,stone);T.box(F,s0,s1,0,o+.16,h1,h1+w,stone);T.box(F,s0-w-.08,s1+w+.08,0,o+.22,h0-w*.8,h0,stone)}};
  const doors=(F,s0,s1,o,g,n)=>{glaze(F,s0,s1,o,g,g+3.3,n*2,1,dk);T.box(F,s0,s1,o,o+.12,g+2.35,g+2.47,dk);for(let i=0;i<n;i++){const c=s0+(s1-s0)*(i+.5)/n;for(const k of [-1,1])T.box(F,c+k*.1-.025,c+k*.1+.025,o+.1,o+.17,g+.85,g+1.5,alu)}};
  // main block with the two wings that face Cumberland
  const YT=44.4,R=[[-32.2,-57.8],[-2.1,-57.8],[-2.1,-55.8],[19.5,-55.8],[19.5,-57.4],[59.1,-57.4],[59.1,-60.4],[73.3,-60.4],[73.3,-48.3],[72.6,-48.3],[72.6,-14.8],[71.3,-14.8],[71.3,2.3],[73,2.3],[73,25.9],[69.2,25.9],[69.2,26.5],[62.6,26.5],[62.6,25.9],[59.1,25.9],[59.1,8],[47.8,8],[47.8,-14],[0,-14],[0,19.3],[-9.8,19.3],[-9.8,20.7],[-20.5,20.7],[-20.5,19.4],[-30.1,19.4],[-30.1,5.2],[-31.9,5.2],[-31.9,-1],[-29.6,-1],[-29.6,-9.5],[-32,-9.5]];
  ring(R,YT,{seg:{16:{nowin:true},20:{nowin:true},21:{nowin:true},22:{nowin:true},23:{nowin:true},26:{nowin:true},33:{nowin:true}}});
  // stone centre panels with the tall windows, one on each wing
  const panel=(uc,v,w,big)=>{const g=Hu(uc,v+1),F=fr(uc,v,0,1,0),h=w/2;T.box(F,-h,h,-.45,.18,YT-1.5,YT+2.1,stone,true);T.box(F,-h-.1,h+.1,-.5,.3,YT+2.1,YT+2.32,pale,true);T.box(F,-h,h,0,.12,YT-1.62,YT-1.5,K3(stone,.8));
    if(big){glaze(F,-h*.70,h*.70,.06,Y0+FH+.9,YT-2.1,4,6,alu,.42);T.box(F,-h,h,0,.26,Y0+FH-.4,Y0+FH+.35,stone);glaze(F,-h*.62,h*.62,.06,Math.max(g+.7,Y0+.75),Y0+3.4,4,2,dk,.3)}
    else{glaze(F,-h*.62,h*.62,.06,Y0+2*FH+.5,YT-2.05,4,2,alu,.35);glaze(F,-h*.62,h*.62,.06,Y0+FH+.95,Y0+2*FH-.9,4,2,alu,.35);T.box(F,-h,h,0,.22,Y0+FH-.4,Y0+FH+.3,stone);glaze(F,-h*.62,h*.62,.06,Math.max(g+.7,Y0+.75),Y0+3.4,4,2,dk,.3)}};
  panel(65.9,26.5,6.6,true);panel(-15.15,20.7,10.7,false);
  // entrance block and tower
  const EB=[[47.8,-4],[59.1,-4],[59.1,18.7],[47.8,18.7]],YE=47.4;ring(EB,YE,{seg:{0:{up:1,nowin:true},1:{nowin:true},2:{nowin:true},3:{nowin:true}},bands:[YT-.75,YE-.7]});
  {const F=fr(53.2,18.7,0,1,0),g=Math.max(Hu(53.2,19.5),Hu(53.2,21))+.05;T.box(F,-5.6,-3.1,0,.16,g-1.2,Y0+FH,stone);T.box(F,3.1,5.6,0,.16,g-1.2,Y0+FH,stone);
    doors(F,-3,3,.1,g,3);const B=[[-3.05,0],[-1.7,2.0],[1.7,2.0],[3.05,0]],y1=Y0+FH-.55,y2=Y0+FH+1.0,y3=YT-.5,y4=YT+1.4,PT=(p,h)=>F(p[0],p[1],h);
    for(let i=0;i<3;i++){const a=B[i],c=B[i+1],l=Math.hypot(c[0]-a[0],c[1]-a[1]),n=[-(c[1]-a[1])/l,(c[0]-a[0])/l],f=(s,o,h)=>F(a[0]+(c[0]-a[0])*s/l+n[0]*o,a[1]+(c[1]-a[1])*s/l+n[1]*o,h);
      T.box(f,0,l,-.2,.12,y1,y2,stone);T.box(f,0,l,-.2,.02,y3,y4,stone);T.box(f,-.05,l+.05,-.2,.16,y4,y4+.25,pale);glaze(f,.14,l-.14,0,y2,y3,i===1?3:2,7,alu);for(const s of [0,l])T.box(f,s-.14,s+.14,-.05,.1,y2,y3,stone);
      for(const h of [Y0+2*FH-.25])T.box(f,0,l,-.1,.1,h-.22,h+.22,stone)}
    T.shape((s,o,h)=>F(s,h,y1),0,B,K3(stone,.7));
    // tapering glass lantern on top of the bay
    const top=y4+5.2,tp=[[-1.0,-.1],[-.62,.75],[.62,.75],[1.0,-.1]],lg=K3(L3('#9fc4c6'),.55);for(let i=0;i<3;i++){const a=[B[i][0]*.9,B[i][1]*.86],c=[B[i+1][0]*.9,B[i+1][1]*.86];GL.quad(PT(a,y4+.2),PT(c,y4+.2),PT(tp[i+1],top),PT(tp[i],top),lg)}
    for(let i=0;i<4;i++){const a=[B[i][0]*.92,B[i][1]*.88],c=tp[i];for(const [e,q] of [[-.09,.09]])T.quad(PT([a[0]+e,a[1]+.04],y4+.2),PT([a[0]+q,a[1]+.04],y4+.2),PT([c[0]+q,c[1]+.04],top+.1),PT([c[0]+e,c[1]+.04],top+.1),pale)}
    for(let k=1;k<5;k++){const t=k/5,m=B.map((p,i)=>[p[0]*.9*(1-t)+tp[i][0]*t,p[1]*.86*(1-t)+tp[i][1]*t+.05]),y=y4+.2+(top-y4-.2)*t;for(let i=0;i<3;i++)T.quad(PT(m[i],y-.04),PT(m[i+1],y-.04),PT(m[i+1],y+.04),PT(m[i],y+.04),pale)}
    T.shape((s,o,h)=>F(s,h,top),0,tp,pale)}
  {const u0=48.4,u1=58.4,v0=7.2,v1=17.2,YW=57.2,TR4=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];ring(TR4,YW,{yb:YE-.5,up:1,seg:{0:{nowin:true},1:{nowin:true},2:{nowin:true},3:{nowin:true}},bands:[YE+1.6,YW-.9],par:.6});
    for(const [u,v,nu,nv] of [[(u0+u1)/2,v1,0,1],[(u0+u1)/2,v0,0,-1],[u1,(v0+v1)/2,1,0],[u0,(v0+v1)/2,-1,0]]){const F=fr(u,v,nu,nv,0);T.box(F,-2.35,-1.75,-.5,.28,YE+1.4,YW+1.9,stone,true);T.box(F,1.75,2.35,-.5,.28,YE+1.4,YW+1.9,stone,true);T.box(F,-2.45,2.45,-.55,.34,YW+1.5,YW+2.1,pale,true);T.box(F,-1.75,1.75,0,.2,YE+1.4,YE+2.3,stone);
      T.quad(F(-1.75,.04,YE+2.3),F(1.75,.04,YE+2.3),F(1.75,.04,YW+1.5),F(-1.75,.04,YW+1.5),K3(dk,1.1));for(const s of [-.62,.62])T.box(F,s-.17,s+.17,0,.2,YE+2.3,YW+1.5,stone);for(let k=0;k<11;k++)T.box(F,-1.75,1.75,.03,.12,YE+2.8+k*.86,YE+2.86+k*.86,K3(alu,.55));
      for(const s of [-3.55,3.55]){T.box(F,s-.42,s+.42,0,.08,YE+3.4,YW-1.6,stone);T.quad(F(s-.22,.1,YE+3.7),F(s+.22,.1,YE+3.7),F(s+.22,.1,YW-1.9),F(s-.22,.1,YW-1.9),K3(dk,1.2))}}}
  // the glass atrium between the wings
  {const YA=43.5,F=fr(0,0,0,1,0),L=47.8,n=5,g=Math.min(Hu(2,1),Hu(24,1),Hu(45,1)),pw=1.7,bw=(L-pw)/n,G=(s,o,h)=>F(-s,o,h);// facing north s runs the other way round
    const S=(a,c,o0,o1,h0,h1,col)=>T.box(G,a,c,o0,o1,h0,h1,col);const f=(s,o,h)=>F(s-L,o,h);wall([47.8,-.5],[0,-.5],g-1.2,YA,{st:'plainbr',nowin:true});
    for(let i=0;i<=n;i++){const s=i*bw,op={st:'plainbr',nowin:true,g0:g,g1:g};const u=L-s;for(const [p,q] of [[[u,-.5],[u,.55]],[[u,.55],[u-pw,.55]],[[u-pw,.55],[u-pw,-.5]]])wall(p,q,g-1.2,YA-.1,op);T.box(f,s-.12,s+pw+.12,0,.72,g-1,g+3.2,stone);T.box(f,s-.12,s+pw+.12,0,.70,Y0+2*FH+.2,Y0+2*FH+.5,stone);
      if(i<n){const a=s+pw+.35,c=s+bw-.35;glaze(f,a,c,-.38,g+.15,g+3.2,4,1,dk);T.box(f,s+pw,s+bw,-.48,-.2,g+3.2,g+4.5,K3(L3('#8f979b'),1));glaze(f,a,c,-.38,g+4.5,YA-1.0,4,6,alu);T.box(f,a+(c-a)*.5-.12,a+(c-a)*.5+.12,-.4,-.15,g+4.5,YA-1,alu)}}
    T.box(f,-.05,L+.05,-.5,.75,YA-.75,YA-.1,stone);
    const e=YA-.1,rg=49.0,b0=[-.2,1.15],b1=48,vr=-7.6,vb=-15;roofTri(RF,[[...X(b0[0],b0[1]),e-.1],[...X(b1,b0[1]),e-.1],[...X(b1,vr),rg],[...X(b0[0],vr),rg]],tile,1);roofTri(RF,[[...X(b0[0],vb),YT+.1],[...X(b1,vb),YT+.1],[...X(b1,vr),rg],[...X(b0[0],vr),rg]],tile,1);T.box(f,0,L,1.0,1.2,e-.28,e,pale);
    T.box(fr(23.9,vr,0,1,0),-24,24,-.18,.18,rg-.05,rg+.16,K3(tile,.8));
    for(const [u,nu] of [[-.05,-1],[47.85,1]]){const E=fr(u,vr,nu,0,0),s=nu>0?1:-1;wallShape(W,E,0,[[-8.6,e-1.2],[8.6,e-1.2],[8.6*1,e-.1],[0,rg-.05],[-8.6,e-.1]],{st:'plainbr',col:wc,sd})}}
  // round glass stair bays on the streets and the court
  const bow=(u,v,nu,nv,hw,dep,y1)=>{const g=Math.min(Hu(u,v),Hu(u+nu*2,v+nv*2)),F=fr(u,v,nu,nv,0),N=6;let p=null;for(let i=0;i<=N;i++){const a=Math.PI*i/N,q=[-hw*Math.cos(a),dep*Math.sin(a)];if(p){const l=Math.hypot(q[0]-p[0],q[1]-p[1]),n=[-(q[1]-p[1])/l,(q[0]-p[0])/l],a0=p,f=(s,o,h)=>F(a0[0]+(q[0]-a0[0])*s/l+n[0]*o,a0[1]+(q[1]-a0[1])*s/l+n[1]*o,h);glaze(f,0,l,0,g+1,y1,1,9,alu);T.box(f,-.02,l+.02,-.2,.08,g-1.2,g+1,stone);T.box(f,-.02,l+.02,-.2,.12,y1,y1+1,stone);for(const y of [Y0+FH,Y0+2*FH])if(y>g+2)T.box(f,0,l,-.1,.07,y-.3,y+.2,stone)}p=q}
    T.shape((s,o,h)=>F(s,h,y1+1),0,[...Array(N+1).keys()].map(i=>{const a=Math.PI*i/N;return [-hw*Math.cos(a),dep*Math.sin(a)]}),grey);for(const s of [-1,1])T.box(F,s*hw-.35,s*hw+.35,0,.3,g-1.2,y1+1,stone)};
  bow(71.3,-6.3,1,0,3.6,1.5,YT-1.4);bow(-29.6,-5.3,-1,0,3.2,1.8,YT-1.4);bow(52.5,-57.4,0,-1,3.6,3.6,YT-1.4);
  // side entrances
  for(const [u,v,nu,nv] of [[72.6,-43,1,0],[34,-57.4,0,-1],[-32.1,-34,-1,0]]){const F=fr(u,v,nu,nv,0),g=Math.max(Hu(u+nu*.8,v+nv*.8),Hu(u+nu*2,v+nv*2))+.05;T.box(F,-3.1,3.1,0,.35,g-1,g+4.6,stone);T.box(F,-3.4,3.4,0,1.7,g+3.6,g+3.95,pale);doors(F,-2.2,2.2,.37,g,2)}
  // red roof and machinery over the east wing
  const gable=(u0,u1,v0,v1,ye,yr,ov,um)=>{um=um||(u0+u1)/2;const P=(u,v,h)=>[...X(u,v),h],k0=(yr-ye)/(um-u0),k1=(yr-ye)/(u1-um);roofTri(RF,[P(u0-ov,v0-ov,ye-ov*k0),P(um,v0-ov,yr),P(um,v1+ov,yr),P(u0-ov,v1+ov,ye-ov*k0)],tile,1);roofTri(RF,[P(u1+ov,v0-ov,ye-ov*k1),P(um,v0-ov,yr),P(um,v1+ov,yr),P(u1+ov,v1+ov,ye-ov*k1)],tile,1);
    for(const [v,nv] of [[v0,-1],[v1,1]]){const E=fr(um,v,0,nv,0),a=nv<0?u0-um:um-u1,c=nv<0?u1-um:um-u0;wallShape(W,E,0,[[a,ye-.2],[c,ye-.2],[c,ye],[0,yr-.05],[a,ye]],{st:'plainbr',col:wc,sd});for(const [s,h] of [[a,0],[c,0]]){const d=s>0?1:-1,q=(y,o)=>[E(0,o,yr+y),E(s+d*ov,o,ye-ov*(s===a?(nv<0?k0:k1):(nv<0?k1:k0))+y)],t0=q(-.32,ov),t1=q(.04,ov);d>0?T.quad(t0[0],t0[1],t1[1],t1[0],pale):T.quad(t0[1],t0[0],t1[0],t1[1],pale)}}
    for(const [u,k,s] of [[u0,k0,-1],[u1,k1,1]]){const E=fr(u,(v0+v1)/2,s,0,0),h=(v1-v0)/2+ov;T.box(E,-h,h,ov-.06,ov+.12,ye-ov*k-.28,ye-ov*k+.02,pale)}
    T.box(fr(um,(v0+v1)/2,1,0,0),-(v1-v0)/2-ov,(v1-v0)/2+ov,-.17,.17,yr-.05,yr+.15,K3(tile,.8))};
  const attic=(u0,u1,v0,v1,yb,yt,o)=>{const C=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];for(let i=0;i<4;i++)wall(C[i],C[(i+1)%4],yb,yt,Object.assign({g0:-99,g1:-99,fl:4,nowin:true,st:'plainbr',lim:yt-.1},o))};
  attic(57,69,-45,-18,YT,YT+1.6);gable(57,69,-45,-18,YT+1.6,YT+5.2,.7);
  let q=1;const rr=()=>{q=(q*16807)%2147483647;return q/2147483647};for(const [u,v,k] of [[-20,-20,0],[-12,-34,0],[4,-28,1],[14,-40,0],[26,-26,1],[36,-38,0],[42,-26,0],[-22,8,1],[64,14,0]]){const p=X(u,v);roofUnit(Q,p[0],p[1],A,k,YT,rr)}
  // the south wing: flat two-storey aisle, tall gabled hall
  const link=[[59.1,-93.5],[65.2,-93.5],[65.5,-60.3],[59.1,-60.3]];ring(link,34.2,{bands:[33.4],seg:{0:{skip:1},2:{skip:1}}});
  const SW=[[55.9,-166.2],[64.6,-166.2],[64.6,-167.1],[73.6,-167.1],[75.4,-166],[75.4,-161.9],[76.5,-161.9],[76.5,-157.3],[75.5,-93.4],[57.9,-93.4],[57.6,-103.1],[56.2,-103.1]],YS=41.5;ring(SW,YS,{bands:[Y0+FH-.05,YS-.75],seg:{2:{nowin:true}}});
  {const v0=-161,v1=-106,E=44.4;attic(64.2,76.6,v0,v1,YS,E,{});gable(64.2,76.6,v0,v1,E,51.2,.8,70.7);
    // south front: stone gable window, doors onto the plaza
    const F=fr(70,-167.1,0,-1,0),g=Math.max(Hu(70,-168),Hu(70,-169.5),24)+.05;T.box(F,-3.4,3.4,-.45,.2,YS-1.4,YS+1.9,stone,true);T.box(F,-3.5,3.5,-.5,.32,YS+1.9,YS+2.1,pale,true);glaze(F,-2.3,2.3,.06,Y0+FH+.6,YS-1.8,4,3,alu,.4);glaze(F,-2.3,2.3,.06,g+4.4,Y0+FH-.7,4,Math.max(1,Math.round((Y0+FH-5-g)/1.3)),alu,.4);doors(F,-2.3,2.3,.1,g,3);
    const K=fr(70.4,v0,0,-1,0);T.box(K,-.95,.95,0,.14,E+.4,E+4.6,stone);for(let i=0;i<9;i++)T.box(K,-.6,.6,.12,.2,E+.8+i*.4,E+.95+i*.4,K3(dk,2.2));
    // tall windows between piers along the street side
    const L=v1-v0,L2=50,w0=-156.4,n=8;for(let i=0;i<=n;i++){const s=L2*(i+.5)/n,uu=76.5-(w0+s+157.3)/63.9,F2=fr(uu,w0+s,1,.0156,0),g2=Hu(77.5,w0+s);if(i===n){T.box(F2,-L2/n/2-.5,-L2/n/2+.5,.0,.85,g2-1.2,YS-.6,wc);T.box(F2,-L2/n/2-.6,-L2/n/2+.6,.0,.95,YS-.6,YS-.3,stone);continue}glaze(F2,-1.7,1.7,.42,Math.max(g2+.9,YS-13),YS-1.5,3,5,alu,.3);T.box(F2,-L2/n/2-.5,-L2/n/2+.5,.0,.85,g2-1.2,YS-.6,wc);T.box(F2,-L2/n/2-.6,-L2/n/2+.6,.0,.95,YS-.6,YS-.3,stone)}
    // dormers in the roof on that side
    for(let i=0;i<4;i++){const v=v0+L*(i+.5)/4,F3=fr(75.0,v,1,0,0),z=E+1.85;T.box(F3,-2.2,2.2,-3,.0,z-1,z+1.7,pale);glaze(F3,-2,2,.02,z+.1,z+1.5,4,1,dk);const Pq=(s,o,h)=>{const p=F3(s,o,h);return [p[0],-p[2],p[1]]};roofTri(RF,[Pq(-2.4,.4,z+1.65),Pq(2.4,.4,z+1.65),Pq(2.4,-2.6,z+2.5),Pq(-2.4,-2.6,z+2.5)],tile,1)}}
  // name over the Cumberland doors
}
/* ---------- Thompson-Boling Arena: eight-sided hall on a raised plaza with the street running under it (heights from the scan) ---------- */
function buildArena(Q){const S=D.special.arena;if(!S)return;const W=Q.w,T=Q.t,RF=Q.r,GL=Q.g,two=f=>{const o=[];for(let i=0;i<f.length;i+=2)o.push([f[i],f[i+1]]);let a=0;o.forEach((p,i)=>{const q=o[(i+1)%o.length];a+=p[0]*q[1]-q[0]*p[1]});if(a<0)o.reverse();return o};
  const tan=wallTone('#cdbfa4',false,1),conc=K3(COL.conc,1.02),stone=K3(COL.stone,1),br=wallTone('#a2644a',true,1),dk=COL.dark,white=K3(L3('#d9d8d2'),.92),alu=L3('#a9b0b4'),PZ=26.2;
  const each=(R,fn)=>R.forEach((a,i)=>{const c=R[(i+1)%R.length],dx=c[0]-a[0],dy=c[1]-a[1],l=Math.hypot(dx,dy);if(l>.1)fn(a,c,l,dx/l,dy/l,frameAt(a[0],a[1],dy/l,-dx/l,0),i)});
  const low=(a,c)=>{let g=1e9;for(let i=0;i<=6;i++)g=Math.min(g,H(a[0]+(c[0]-a[0])*i/6,a[1]+(c[1]-a[1])*i/6));return g};
  const wall=(a,c,y0,y1,o)=>wallPiece(W,a,c,y0,y1,Object.assign({st:'plain',col:tan,y0:PZ,fh:4,sd:2.3,g0:-99,g1:-99,fl:4,lim:y1-.3},o));
  const block=(f,yt,o)=>{const R=two(f);each(R,(a,c)=>wall(a,c,low(a,c)-1.2,yt+.7,Object.assign({g0:H(a[0],a[1]),g1:H(c[0],c[1]),fl:0},o)));sweep(T,R,true,[[0,.68],[.08,.68],[.08,.84],[-.35,.84],[-.35,.7]],yt,stone);sweep(T,R,true,[[-.3,.7],[-.3,0]],yt,K3(o.col,.85));capPoly(RF,[[].concat(...R)],yt+.02,K3(L3('#a9a69d'),.8),3);gridAdd(solids.length,f);solids.push({f,n:'Thompson-Boling Arena',top:yt+1})};
  // the hall
  const O=two(S.oct),YT=50.4;gridAdd(solids.length,S.oct);solids.push({f:S.oct,n:'Thompson-Boling Arena',top:52});
  each(O,(a,c,l,ux,uy,F)=>{const g=low(a,c)-1.2;wall(a,c,g,PZ+.1,{col:conc,st:'panel',nowin:true,fl:0,g0:H(a[0],a[1]),g1:H(c[0],c[1])});
    wall(a,c,PZ,PZ+6.2,{col:conc,nowin:true});wall(a,c,PZ+6.2,YT+1.1,{col:tan,nowin:true});
    const n=Math.max(2,Math.round(l/7.2)),b=l/n;for(let i=0;i<n;i++){const s0=i*b+.7,s1=(i+1)*b-.7;GL.quad(F(s0,.08,PZ+.35),F(s1,.08,PZ+.35),F(s1,.08,PZ+4.9),F(s0,.08,PZ+4.9),K3(COL.glass,1.2));for(let k=0;k<=4;k++){const s=s0+(s1-s0)*k/4;T.box(F,s-.05,s+.05,.05,.17,PZ+.35,PZ+4.9,alu)}T.box(F,s0,s1,.05,.16,PZ+2.6,PZ+2.72,alu);T.box(F,s0,s1,.05,.16,PZ+4.8,PZ+4.95,alu);
      T.box(F,i*b-.5,i*b+.5,0,.75,g,PZ+6.2,conc)}T.box(F,l-.5,l,0,.75,g,PZ+6.2,conc);T.box(F,-.3,l+.3,0,1.9,PZ+5.5,PZ+6.3,stone);T.quad(F(-.3,0,PZ+5.5),F(l+.3,0,PZ+5.5),F(l+.3,1.9,PZ+5.5),F(-.3,1.9,PZ+5.5),K3(stone,.6));
    // upright metal ribs
    const m=Math.round(l/1.8);for(let i=0;i<=m;i++){const s=l*i/m;T.box(F,s-.13,s+.13,0,.22,PZ+6.3,YT-1.7,K3(tan,1.05))}
    T.box(F,-.12,l+.12,0,.34,YT-1.7,YT+1.1,K3(tan,.86));T.box(F,-.2,l+.2,-.4,.45,YT+1.1,YT+1.32,white);for(const y of [PZ+13.2])T.box(F,-.05,l+.05,0,.26,y,y+.35,K3(tan,.9))});
  capPoly(RF,[[].concat(...O)],YT+.05,white,3);{const cx=O.reduce((a,p)=>a+p[0],0)/O.length,cy=O.reduce((a,p)=>a+p[1],0)/O.length,C=O.map(p=>[p[0]+(cx-p[0])*.12,p[1]+(cy-p[1])*.12]);each(C,(a,c)=>roofTri(RF,[[a[0],a[1],YT+.1],[c[0],c[1],YT+.1],[cx,cy,YT+1.7]],white,3));for(let k=0;k<7;k++){const F=frameAt(cx+(k-3)*3.4*.47,cy+(k-3)*3.4*.88,.88,-.47,YT+1.4);T.box(F,-1.1,1.1,-1.6,1.6,0,2.2,K3(COL.galv,.95),true)}let q=7;const rr=()=>{q=(q*16807)%2147483647;return q/2147483647};for(const [k,t] of [[1,.62],[3,.6],[4,.66],[6,.6]]){const p=O[k];roofUnit(Q,cx+(p[0]-cx)*t,cy+(p[1]-cy)*t,.49,k%3,YT+.6,rr)}}
  // the plaza deck: a slab you can walk on and under
  {const P=two(S.plaza),lip=.95;capPoly(RF,[[].concat(...P)],PZ,K3(L3('#c3bdb0'),.86),3);each(P,(a,c,l,ux,uy,F)=>{T.box(F,-.05,l+.05,-.35,.12,PZ-1.3,PZ,conc);const n=Math.ceil(l/3);let open=false;for(let i=0;i<n;i++){const p=F(l*(i+.5)/n,1.5,0),h=H(p[0],-p[2]),s0=l*i/n,s1=l*(i+1)/n;if(h>PZ-1.1)continue;T.box(F,s0,s1,-.3,.05,PZ,PZ+lip,conc,true);const road=onStreet(p[0],-p[2],5);if(!road)T.box(F,s0,s1,-.4,0,h-1.5,PZ-1.3,K3(conc,.93))}});
    // underside and columns
    const R=P.map(p=>new THREE.Vector2(p[0],p[1]));for(const t of THREE.ShapeUtils.triangulateShape(R,[]))T.tri([R[t[0]].x,PZ-1.3,-R[t[0]].y],[R[t[2]].x,PZ-1.3,-R[t[2]].y],[R[t[1]].x,PZ-1.3,-R[t[1]].y],K3(conc,.55));
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of P){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1])}for(let x=x0;x<x1;x+=11)for(let y=y0;y<y1;y+=11){if(!pip(x,y,S.plaza)||pip(x,y,S.oct)||onStreet(x,y,1.6)||H(x,y)>PZ-3)continue;const F=frameAt(x,y,.47,-.88,0);T.box(F,-.45,.45,-.45,.45,H(x,y)-1,PZ-1.3,conc,true)}
    // walking surface
    const add=(x0,y0,x1,y1,w)=>{const s=[x0,y0,x1,y1,PZ,PZ,w],m=w/2+1.5;for(let a=Math.floor((Math.min(x0,x1)-m)/CELL);a<=Math.floor((Math.max(x0,x1)+m)/CELL);a++)for(let b=Math.floor((Math.min(y0,y1)-m)/CELL);b<=Math.floor((Math.max(y0,y1)+m)/CELL);b++)(bgrid[a+','+b]=bgrid[a+','+b]||[]).push(s)};
    add(371,-160,430,-190,24);add(425,-180,468,-196,24);add(468,-196,478,-235,14);add(384,-182,372,-203,12);add(300,-291,348,-300,22);add(340,-306,434,-332,24);add(350,-312,342,-280,12)}
  // low practice court roof and gym on the south side, garage on the north side
  block([348,-322,397,-345,386,-365,338,-340],24.4,{col:br,st:'plainbr',nowin:true});
  block([319,-331,338,-340,386,-365,389,-367,375,-394,364,-389,360,-396,355,-394,346,-396,348,-394,314,-366,318,-358,308,-352],33.6,{col:br,st:'brick',y0:20,fh:4.6});
  const GP=[484,-130,517,-52,518,-47,515,-46,518,-38,521,-40,538,2,535,3,538,10,542,9,576,90,568,94,548,102,544,104,529,110,498,26,499,25,479,-24,481,-25,480,-28,486,-30,484,-34,472,-29,439,-107,450,-116];
  block(GP,22.6,{col:conc,st:'garage',y0:22.6-3.15*5,fh:3.15});
  // walkway from the garage roof to the plaza
  {const a=[424,-172],c=[446,-113],dx=c[0]-a[0],dy=c[1]-a[1],l=Math.hypot(dx,dy),F=frameAt(a[0],a[1],dy/l,-dx/l,0),h=(s)=>PZ+(23.4-PZ)*s/l;for(const o of [-3,3])T.quad(F(0,o,h(0)-.8),F(l,o,h(l)-.8),F(l,o,h(l)+1),F(0,o,h(0)+1),conc),T.quad(F(l,o,h(l)-.8),F(0,o,h(0)-.8),F(0,o,h(0)+1),F(l,o,h(l)+1),conc);T.quad(F(0,3,h(0)),F(l,3,h(l)),F(l,-3,h(l)),F(0,-3,h(0)),K3(conc,1.05));T.quad(F(0,-3,h(0)-.8),F(l,-3,h(l)-.8),F(l,3,h(l)-.8),F(0,3,h(0)-.8),K3(conc,.6));for(const s of [l*.3,l*.65]){const p=F(s,0,0);T.box(F,s-.5,s+.5,-1.5,1.5,H(p[0],-p[2])-1,h(s)-.8,conc,true)}}
}
/* rooftop machinery */
function roofUnit(Q,x,y,a,kind,z,r){const T=Q.t,F=frameAt(x,y,Math.cos(a),Math.sin(a),z),c=K3(COL.galv,.85+r()*.2),dk=COL.dark;
  if(kind===0){const w=1.5+r()*1.1,d=1.0+r()*.5,h=1.35+r()*.5;T.box(F,-w,w,-d,d,.25,h,c,true);T.box(F,-w*.9,w*.9,-d*.8,d*.8,0,.25,K3(dk,2),true);for(let i=0;i<5;i++)T.quad(F(-w*.8,d+.02,.45+i*.17),F(w*.1,d+.02,.45+i*.17),F(w*.1,d+.05,.55+i*.17),F(-w*.8,d+.05,.55+i*.17),K3(c,.45));fan(T,F,w*.45,0,h+.01,.55);T.box(F,-w-.7,-w,-d*.5,d*.5,.3,h*.8,K3(c,.9),true)}
  else if(kind===1){const w=.7;for(const s of [-1.1,1.1]){T.box(F,s-w,s+w,-w,w,.15,1.15,c,true);T.box(F,s-w+.08,s+w-.08,w,w+.03,.3,1.0,K3(dk,1.6));fan(T,F,s,0,1.16,.5)}}
  else if(kind===2){const w=1.7,d=1.1;T.box(F,-w,w,-d,d,0,.35,COL.gutter,true);const G=Q.g,t=[F(-w*.4,0,.95),F(w*.4,0,.95)],b=[F(-w,d,.35),F(w,d,.35),F(w,-d,.35),F(-w,-d,.35)],g=K3(COL.glassw,1.4);G.quad(b[0],b[1],t[1],t[0],g);G.quad(b[2],b[3],t[0],t[1],g);G.tri(b[1],b[2],t[1],g);G.tri(b[3],b[0],t[0],g)}
  else for(const [s,o,h] of [[0,0,1.1],[.8,.5,.7],[-.6,.9,.85]]){T.box(F,s-.13,s+.13,o-.13,o+.13,0,h,c,true);T.box(F,s-.22,s+.22,o-.22,o+.22,h,h+.14,K3(c,.8),true)}}
function fan(T,F,s,o,h,r){for(let i=0;i<10;i++){const a=i/10*6.283,b=(i+1)/10*6.283;T.tri(F(s,o,h+.02),F(s+Math.cos(b)*r,o+Math.sin(b)*r,h+.02),F(s+Math.cos(a)*r,o+Math.sin(a)*r,h+.02),K3(COL.dark,1.5))}}
/* ---------- entrances ---------- */
const NAMESIGNS=[];
function beam(T,F,s0,h0,s1,h1,th,o0,o1,c){T.quad(F(s0,o1,h0),F(s1,o1,h1),F(s1,o1,h1+th),F(s0,o1,h0+th),c);T.quad(F(s0,o1,h0+th),F(s1,o1,h1+th),F(s1,o0,h1+th),F(s0,o0,h0+th),c);T.quad(F(s1,o0,h1),F(s0,o0,h0),F(s0,o0,h0+th),F(s1,o0,h1+th),c);T.quad(F(s0,o0,h0),F(s1,o0,h1),F(s1,o1,h1),F(s0,o1,h0),K3(c,.8))}
function apron(T,F,s0,s1,o0,o1,g,c){const ns=Math.max(1,Math.ceil((s1-s0)/1.2)),no=Math.max(1,Math.ceil((o1-o0)/1.2));const p=(i,j)=>{const q=F(s0+(s1-s0)*i/ns,o0+(o1-o0)*j/no,0);return [q[0],H(q[0],-q[2])+.205,q[2]]};
  for(let i=0;i<ns;i++)for(let j=0;j<no;j++){const a=p(i,j+1),b=p(i+1,j+1),d=p(i+1,j),e=p(i,j);T.quad(a,b,d,e,K3(c,(i+j)%2?1:.965))}}
function door(Q,F,s0,s1,h1,o,col,kind,hs){const T=Q.t,G=Q.g,w=s1-s0,m=(s0+s1)/2,st=Math.min(.12,w*.13);
  if(kind==='panel'||kind==='wood'||kind==='steel'){T.box(F,s0+.01,s1-.01,o-.05,o,0,h1,col);
    if(kind==='panel'){const g=K3(col,.72);for(const [a,b,c,d] of [[.14,.45,.10,.38],[.55,.86,.10,.38],[.14,.45,.45,.92],[.55,.86,.45,.92]])T.box(F,s0+w*a,s0+w*b,o,o+.018,h1*c,h1*d,g)}
    if(kind==='wood'){for(let i=1;i<4;i++)T.box(F,s0+w*i/4-.012,s0+w*i/4+.012,o,o+.012,.04,h1-.04,K3(col,.55));for(const h of [.22,.76])T.box(F,s0+.03,s1-.1,o,o+.022,h1*h,h1*h+.07,COL.dark)}
    if(kind==='steel')T.box(F,m-.13,m+.13,o,o+.012,h1*.62,h1*.86,COL.dark)}
  else{const lo=kind==='half'?h1*.40:.26;T.box(F,s0+.01,s0+st,o-.05,o,0,h1,col);T.box(F,s1-st,s1-.01,o-.05,o,0,h1,col);T.box(F,s0+st,s1-st,o-.05,o,h1-.13,h1,col);T.box(F,s0+st,s1-st,o-.05,o,0,lo,col);G.quad(F(s0+st,o-.03,lo),F(s1-st,o-.03,lo),F(s1-st,o-.03,h1-.13),F(s0+st,o-.03,h1-.13),COL.glass);if(kind==='half')T.box(F,s0+st+.06,s1-st-.06,o,o+.015,.14,lo-.10,K3(col,.8))}
  const x=hs>0?s1-st*.7:s0+st*.7;if(kind==='panel'||kind==='wood'){T.box(F,x-.03,x+.03,o,o+.07,h1*.45,h1*.45+.06,L3('#b08d3c'))}else T.box(F,x-.02,x+.02,o+.03,o+.07,h1*.36,h1*.60,COL.steel)}
/* a deep pointed arch with moulding, transom, bright doors and dark side lights, like the newer UT halls */
function archDoor(Q,F,hw,r,sp,o0,o1,bw,pr,colS,o){const T=Q.t,G=Q.g,N=9,A=arcPts(hw,r,sp,N),B2=arcPts(hw+bw,r+bw,sp,N),dcol=o.door||COL.white,path=[[-hw,0],...A,[hw,0]],oc=o1+pr;
  for(let i=0;i<path.length-1;i++){const p=path[i],q=path[i+1];T.quad(F(q[0],oc,q[1]),F(p[0],oc,p[1]),F(p[0],o0,p[1]),F(q[0],o0,q[1]),K3(colS,.93))}
  if(bw>0){for(let i=0;i<A.length-1;i++){const c=K3(colS,i%2?1.03:.95);T.quad(F(A[i][0],oc,A[i][1]),F(A[i+1][0],oc,A[i+1][1]),F(B2[i+1][0],oc,B2[i+1][1]),F(B2[i][0],oc,B2[i][1]),c);T.quad(F(B2[i][0],oc,B2[i][1]),F(B2[i+1][0],oc,B2[i+1][1]),F(B2[i+1][0],o1-.02,B2[i+1][1]),F(B2[i][0],o1-.02,B2[i][1]),c)}
    const n=Math.max(3,Math.round(sp/.42));for(const s of [-1,1])for(let k=0;k<n;k++)T.box(F,s>0?hw:-hw-bw,s>0?hw+bw:-hw,o1-.02,oc,sp*k/n,sp*(k+1)/n,K3(colS,k%2?1.03:.95))}
  const top=s=>sp+Math.sqrt(Math.max(0,r*r-Math.pow(Math.abs(s)+r-hw,2))),fr=o.frame||COL.white,dw=Math.min(o.dw||1.9,2*hw-.24),ht=Math.min(sp+.25,2.45),tr=ht+.2;
  const up=[[-hw,tr]];if(sp>tr)up.push(...A);else up.push(...A.filter(p=>p[1]>tr));up.push([hw,tr]);if(sp<=tr){let s=hw;while(top(s)<tr&&s>0)s-=.02;up[0][0]=-s;up[up.length-1][0]=s}
  G.shape(F,o0+.02,up,COL.glass);T.box(F,-hw,hw,o0,o0+.10,ht,tr,fr);
  const nb=hw>1.5?5:hw>1.1?3:2;for(let i=1;i<=nb;i++){const s=-hw+2*hw*i/(nb+1);T.box(F,s-.035,s+.035,o0,o0+.08,tr,top(s),fr)}if(top(0)-tr>1.3){const h=tr+(top(0)-tr)*.48;let s=hw;while(s>0&&top(s)<h)s-=.02;T.box(F,-s,s,o0,o0+.07,h-.035,h+.035,fr)}
  const two=dw>1.25;if(two){door(Q,F,-dw/2,0,ht,o0+.09,dcol,o.kind||'glass',1);door(Q,F,0,dw/2,ht,o0+.09,dcol,o.kind||'glass',-1)}else door(Q,F,-dw/2,dw/2,ht,o0+.09,dcol,o.kind||'glass',1);
  for(const s of [-1,1]){const a=s>0?dw/2:-hw,b=s>0?hw:-dw/2;if(b-a<.1)continue;if(b-a<.3){T.box(F,a,b,o0,o0+.09,0,ht,fr);continue}G.quad(F(a,o0+.02,.02),F(b,o0+.02,.02),F(b,o0+.02,ht),F(a,o0+.02,ht),COL.glass);T.box(F,a,a+.07,o0,o0+.09,0,ht,fr);T.box(F,b-.07,b,o0,o0+.09,0,ht,fr);T.box(F,a,b,o0,o0+.08,0,.32,fr);T.box(F,a,b,o0,o0+.07,1.18,1.24,fr)}}
function lantern(Q,F,s,o,h){Q.t.box(F,s-.03,s+.03,o,o+.16,h+.36,h+.42,COL.dark);Q.t.box(F,s-.10,s+.10,o+.06,o+.26,h,h+.05,COL.dark);Q.t.box(F,s-.12,s+.12,o+.04,o+.28,h+.32,h+.40,COL.dark);Q.t.box(F,s-.08,s+.08,o+.08,o+.24,h+.05,h+.32,L3('#ffe7b8'))}
// stone framed window with lights, bars and a chequered band over it
function stoneWindow(Q,F,sc,h0,w,h,n,o,colS,chk){const T=Q.t,G=Q.g,a=sc-w/2,b=sc+w/2,f=.17;G.quad(F(a,o+.02,h0),F(b,o+.02,h0),F(b,o+.02,h0+h),F(a,o+.02,h0+h),COL.glass);
  T.box(F,a-f,a,o,o+.10,h0,h0+h,colS);T.box(F,b,b+f,o,o+.10,h0,h0+h,colS);T.box(F,a-f,b+f,o,o+.10,h0+h,h0+h+f*1.2,colS);T.box(F,a-f-.08,b+f+.08,o,o+.16,h0-.2,h0,colS);
  for(let i=1;i<n;i++){const s=a+w*i/n;T.box(F,s-.055,s+.055,o,o+.09,h0,h0+h,colS)}T.box(F,a,b,o,o+.06,h0+h*.63,h0+h*.63+.06,K3(COL.white,.9));for(let i=0;i<n;i++){const s=a+w*(i+.5)/n;T.box(F,s-.015,s+.015,o,o+.045,h0,h0+h,K3(COL.white,.85))}
  if(chk){const q=.29,m=Math.round((w+2*f)/q),s0=sc-m*q/2,y=h0+h+f*1.2+.06;for(let i=0;i<m;i++)for(let j=0;j<2;j++)if((i+j)%2)T.quad(F(s0+i*q,o+.03,y+j*q),F(s0+(i+1)*q,o+.03,y+j*q),F(s0+(i+1)*q,o+.03,y+(j+1)*q),F(s0+i*q,o+.03,y+(j+1)*q),colS);T.box(F,s0,s0+m*q,o,o+.05,y+2*q,y+2*q+.09,colS)}}
function entrance(Q,b,d,o){const F=frameAt(d.x,d.y,d.nx,d.ny,d.g),T=Q.t,G=Q.g,W=Q.w,{wc,stone,sd,k0,y0,fh,r}=o,H0=(d.top||d.g+6)-d.g,dy=d.g-y0,named=d.main&&b.n&&!/Garage|Parking/.test(b.n);
  const bop={st:'plainbr',col:o.brick?wc:wallTone('#94604a',true,k0),sd,dy,fl:4,gr:dy-.2},sideW=(s,oa,ob,h0,h1)=>{const p=s>0?F(s,ob,0):F(s,oa,0),q=s>0?F(s,oa,0):F(s,ob,0);wallPiece(W,[p[0],-p[2]],[q[0],-q[2]],d.g+h0,d.g+h1,{st:'plainbr',col:bop.col,y0,fh,sd,g0:d.g-.2,g1:d.g-.2,fl:4,nowin:true,u0:20,lim:99})};
  if(d.k==='P'||d.k==='T'){
    const hw=d.w/2,tall=d.k==='T',D1=1.2,Hs=Math.max(5.4,Math.min(H0+.25,tall?16:12.6)),gw=hw-.55,Ha=Hs+.35+gw*(H0>9?1.02:.8),wi=Math.min(5.5,d.w-1.5),hi=Math.min(5.15,Hs-.7),ah=Math.min(2.02,wi/2-.78),ar=ah*1.52,asp=hi-.62-Math.sqrt(ar*ar-(ar-ah)*(ar-ah)),D2=D1+1.05;
    const front=tall?[[-hw,-1],[hw,-1],[hw,Hs+.7],[-hw,Hs+.7]]:[[-hw,-1],[hw,-1],[hw,Hs],[gw,Hs],[gw,Hs+.35],[0,Ha],[-gw,Hs+.35],[-gw,Hs],[-hw,Hs]];wallShape(W,F,D1,front,bop);const Ht=tall?Hs+.7:Hs;for(const s of [-1,1])sideW(s*hw,-.05,D1,-1,Ht);
    const B_=frameAt(d.x,d.y,-d.nx,-d.ny,d.g);
    if(tall){T.box(F,-hw-.08,hw+.08,-.05,D1+.12,Hs-.5,Hs-.22,stone);T.box(F,-hw-.05,hw+.05,-.4,D1+.05,Hs+.7,Hs+.84,stone);const n=Math.max(3,Math.round(d.w/1.5)),st=(d.w+.1)/(2*n-1);for(let i=0;i<n;i++){const s=-hw-.05+i*2*st;wallShape(W,F,D1+.02,[[s,Hs+.84],[s+st,Hs+.84],[s+st,Hs+1.6],[s,Hs+1.6]],bop);wallShape(W,B_,-(D1-.36),[[-s-st,Hs+.84],[-s,Hs+.84],[-s,Hs+1.6],[-s-st,Hs+1.6]],bop);sideW(s+st,D1-.36,D1+.02,Hs+.84,Hs+1.6);const p=F(s,D1-.36,0),q=F(s,D1+.02,0);wallPiece(W,[p[0],-p[2]],[q[0],-q[2]],d.g+Hs+.84,d.g+Hs+1.6,{st:'plainbr',col:bop.col,y0,fh,sd,g0:-99,g1:-99,fl:4,nowin:true,lim:99});T.box(F,s-.05,s+st+.05,D1-.42,D1+.08,Hs+1.6,Hs+1.73,stone)}
      capPoly(Q.r,[[[-hw,-.4],[hw,-.4],[hw,D1],[-hw,D1]].flatMap(p=>{const q=F(p[0],p[1],0);return [q[0],-q[2]]})],d.g+Hs+.3,K3(COL.conc,.7),3)}
    else{const z1=Ha-.42,z0=Hs+.02,bk=-(o.rk&&o.rk!=='flat'&&o.rk!=='cren'?6.2:3.2),rc=o.rk==='red'?K3(L3('#824737'),k0):K3(L3('#595f66'),k0);
      for(const s of [-1,1])roofTri(Q.r,[F(s*(hw+.02),D1-.3,z0),F(0,D1-.3,z1),F(0,bk,z1),F(s*(hw+.02),bk,z0)].map(v=>[v[0],-v[2],v[1]]),rc,o.rk==='red'?1:0);
      wallShape(W,B_,-(D1-.42),[[-gw,Hs-.1],[gw,Hs-.1],[gw,Hs+.35],[0,Ha],[-gw,Hs+.35]],bop);if(bk>-4)wallShape(W,B_,-bk,[[-hw,-.2],[hw,-.2],[hw,Hs],[0,z1],[-hw,Hs]],bop);
      if(bk>-4)for(const s of [-1,1]){const p=s>0?F(hw,0,0):F(-hw,bk,0),q=s>0?F(hw,bk,0):F(-hw,0,0);wallPiece(W,[p[0],-p[2]],[q[0],-q[2]],d.g+H0-.3,d.g+Hs,{st:'plainbr',col:bop.col,y0,fh,sd,g0:-99,g1:-99,fl:4,nowin:true,lim:99})}
      beam(T,F,-gw-.12,Hs+.30,0,Ha+.02,.27,D1-.48,D1+.12,stone);beam(T,F,0,Ha+.02,gw+.12,Hs+.30,.27,D1-.48,D1+.12,stone);T.box(F,-.2,.2,D1-.42,D1+.10,Ha+.2,Ha+.72,stone);for(const s of [-1,1])T.box(F,s>0?gw-.02:-hw-.10,s>0?hw+.10:-gw+.02,D1-.62,D1+.14,Hs-.04,Hs+.36,stone);
      const vh=Math.min(1.5,(Ha-Hs)*.42),vy=Hs+(Ha-Hs)*.26;if(vh>.6){T.box(F,-.42,.42,D1,D1+.07,vy-.12,vy+vh+.12,stone);for(let q=0;q<7;q++)T.quad(F(-.28,D1+.12,vy+vh*q/7),F(.28,D1+.12,vy+vh*q/7),F(.28,D1+.08,vy+vh*(q+1)/7),F(-.28,D1+.08,vy+vh*(q+1)/7),K3(COL.dark,1.6))}}
    // stone bands and tall windows above the porch
    for(const h of [hi+.55,(hi+Hs)/2+.35,Hs-.62]){if(h>hi+.4&&h<Hs-.3)T.box(F,-hw-.05,hw+.05,-.05,D1+.055,h,h+.2,stone)}
    const wn=Math.min(3.1,d.w-3.2),lv=[];for(let h=hi+1.35;h+2.9<Hs+.7;h+=Math.max(3.5,fh))lv.push(h);if(!lv.length&&Hs-hi>2.6)lv.push(hi+.95);for(const h of lv)stoneWindow(Q,F,0,h,wn,Math.min(1.95,Hs-h-.5),4,D1,stone,Hs-h>3.1);
    // porch
    const A=arcPts(ah,ar,asp,9);wallShape(W,F,D2,[[-wi/2,-1],[-ah,-1],...A,[ah,-1],[wi/2,-1],[wi/2,hi],[-wi/2,hi]],bop);for(const s of [-1,1])sideW(s*wi/2,D1-.02,D2,-1,hi);
    T.box(F,-wi/2-.10,wi/2+.10,D1-.1,D2+.12,hi,hi+.26,stone);T.box(F,-wi/2-.02,wi/2+.02,D1-.1,D2+.02,hi+.26,hi+.40,K3(stone,.92));
    for(const s of [-1,1]){for(let k=0,h=.46;h<hi-.05;k++,h+=.36){const L=k%2?.30:.50;T.box(F,s>0?wi/2-L:-wi/2-.03,s>0?wi/2+.03:-wi/2+L,D2-(k%2?.5:.3),D2+.03,h,Math.min(hi,h+.34),K3(stone,k%3?1:.95))}T.box(F,s>0?ah+.42:-wi/2-.06,s>0?wi/2+.06:-ah-.42,D1,D2+.06,-1,.44,stone);T.box(F,s>0?wi/2:-hw-.06,s>0?hw+.06:-wi/2,-.05,D1+.06,-1,.44,stone);
      lantern(Q,F,s*(ah+.62+(wi/2-ah-.62)*.35),D2+.03,2.25)}
    archDoor(Q,F,ah,ar,asp,D1+.05,D2,.40,.07,stone,{dw:2.0});
    apron(T,F,-wi/2-.5,wi/2+.5,D1,D2+3.0,d.g,COL.conc);
    const P=(s,o2)=>{const q=F(s,o2,0);return [q[0],-q[2]]};const poly=[].concat(P(-hw,-.2),P(hw,-.2),P(hw,D1),P(wi/2,D1),P(wi/2,D2),P(-wi/2,D2),P(-wi/2,D1),P(-hw,D1));gridAdd(solids.length,poly);solids.push({f:poly,n:'',top:d.g+Hs});
    if(named)NAMESIGNS.push({n:b.n,p:F(hw+1.9,D2+1.7,0),nx:d.nx,ny:d.ny});return}
  if(d.k==='A'||d.k==='C'){const ch=d.k==='C',hw=ch?1.2:.98,ar=hw*1.5,sp=ch?2.35:1.95,at=sp+Math.sqrt(ar*ar-(ar-hw)*(ar-hw)),W2=Math.min(d.w/2+.05,hw+.56),D1=.42,hs=at+.22,ha=hs+W2*.55,A=arcPts(hw,ar,sp,9),c=o.brick?stone:K3(COL.stone2,k0);
    if(H0<ha+.2&&H0<at+.3){return entrance(Q,b,Object.assign(d,{k:'B',w:1.9}),o)}
    T.shape(F,D1,[[-W2,-.9],[-hw,-.9],...A,[hw,-.9],[W2,-.9],[W2,hs],[0,ha],[-W2,hs]],c);T.quad(F(W2,D1,-.9),F(W2,-.02,-.9),F(W2,-.02,hs),F(W2,D1,hs),c);T.quad(F(-W2,-.02,-.9),F(-W2,D1,-.9),F(-W2,D1,hs),F(-W2,-.02,hs),c);
    beam(T,F,-W2-.12,hs-.07,0,ha-.0,.2,-.05,D1+.10,K3(c,1.05));beam(T,F,0,ha,W2+.12,hs-.07,.2,-.05,D1+.10,K3(c,1.05));for(let k=1;k<9;k++){const h=k*.42;if(h<hs)for(const s of [-1,1])T.box(F,s>0?hw+.14:-W2,s>0?W2:-hw-.14,D1,D1+.006,h-.012,h+.012,K3(c,.62))}
    archDoor(Q,F,hw,ar,sp,.05,D1,.14,.05,K3(c,1.06),{dw:ch?2.0:1.7,kind:ch?'wood':'glass',door:ch?COL.wood:r()<.5?COL.white:COL.bronze,frame:ch?COL.bronze:COL.white});for(const s of [-1,1])lantern(Q,F,s*(W2+.28),.02,2.2);
    apron(T,F,-1.5,1.5,.05,3.0,d.g,COL.conc);if(named)NAMESIGNS.push({n:b.n,p:F(W2+1.8,2.2,0),nx:d.nx,ny:d.ny});return}
  if(d.k==='M'){const hw=d.w/2,fr=o.ws==='curtain'?COL.steel:COL.bronze,hh=Math.min(2.9,H0-.5),dh=2.3,o0=.16,wide=d.w>=3;T.box(F,-hw-.08,hw+.08,-.02,o0-.05,-.8,hh,K3(COL.dark,.9));G.quad(F(-hw,o0-.03,.06),F(hw,o0-.03,.06),F(hw,o0-.03,hh),F(-hw,o0-.03,hh),COL.glass);
    T.box(F,-hw-.08,hw+.08,-.02,o0+.02,dh,dh+.09,fr);T.box(F,-hw-.08,hw+.08,-.02,o0+.02,hh-.1,hh,fr);T.box(F,-hw-.08,hw+.08,-.02,o0+.02,-.8,.08,fr);const dw=Math.min(1.9,d.w-.5);for(const s of wide?[-hw,-dw/2,dw/2,hw]:[-hw,hw])T.box(F,s-.05,s+.05,-.02,o0+.03,0,hh,fr);if(hw-dw/2>1.6)for(const s of [-1,1])T.box(F,s*(hw+dw/2)/2-.03,s*(hw+dw/2)/2+.03,0,o0+.02,0,hh,fr);
    door(Q,F,-dw/2,0,dh,o0+.03,fr,'glass',1);door(Q,F,0,dw/2,dh,o0+.03,fr,'glass',-1);
    if(H0>hh+.6){const cd=d.main?2.3:1.5,cw=hw+(d.main?.7:.35),cc=o.brick?K3(COL.white,.85):M3(K3(wc,.8),COL.white,.3);T.box(F,-cw,cw,-.02,cd,hh+.06,hh+.32,cc);T.box(F,-cw-.03,cw+.03,-.02,cd+.03,hh+.26,hh+.36,K3(COL.steel,.7));T.box(F,-cw+.2,cw-.2,.3,cd-.2,hh+.045,hh+.06,L3('#fff3d6'));if(d.main)for(const s of [-1,1]){T.box(F,s*(cw-.25)-.07,s*(cw-.25)+.07,cd-.35,cd-.21,-1,hh+.06,K3(fr,1.2),true)}}
    apron(T,F,-hw-.5,hw+.5,0,3.0,d.g,COL.conc);if(named&&d.x<600)NAMESIGNS.push({n:b.n,p:F(hw+2.0,2.4,0),nx:d.nx,ny:d.ny});return}
  if(d.k==='B'){const hw=Math.min(.95,d.w/2),two=hw>.7,cs=[COL.bronze,COL.dark,K3(COL.white,.8),L3('#4a5b50'),L3('#5b3630')],cl=cs[(r()*cs.length)|0],kd=r()<.6?'glass':'half',tr=o.brick?stone:K3(COL.white,.86),hh=2.25,tp=H0>3.6?2.75:2.35;
    T.box(F,-hw-.16,-hw,-.02,.12,-.6,tp,tr);T.box(F,hw,hw+.16,-.02,.12,-.6,tp,tr);T.box(F,-hw-.24,hw+.24,-.02,.17,tp,tp+.2,tr);T.box(F,-hw,hw,-.02,.05,-.6,tp,K3(COL.dark,.8));if(tp>2.5){G.quad(F(-hw,.06,hh+.06),F(hw,.06,hh+.06),F(hw,.06,tp),F(-hw,.06,tp),COL.glass);T.box(F,-hw,hw,.02,.10,hh,hh+.07,cl);if(two)T.box(F,-.025,.025,.02,.09,hh,tp,cl)}
    if(two){door(Q,F,-hw,0,hh,.10,cl,kd,1);door(Q,F,0,hw,hh,.10,cl,kd,-1)}else door(Q,F,-hw,hw,hh,.10,cl,kd,1);
    if(H0>3.7&&r()<.7){const z=tp+.34,cd=1.15,c=r()<.5?COL.dark:K3(COL.steel,.75);T.box(F,-hw-.45,hw+.45,-.02,cd,z,z+.13,c);for(const s of [-1,1])beam(T,F,s>0?hw+.3:-hw-.34,z+.1,s>0?hw+.34:-hw-.3,z+.1,.03,0,cd-.1,c)}else for(const s of [-1,1])lantern(Q,F,s*(hw+.42),.02,2.0);
    apron(T,F,-hw-.4,hw+.4,0,2.0,d.g,COL.conc);return}
  if(d.k==='H'){const po=b.porch!=null,F2=po?F:frameAt(d.x,d.y,d.nx,d.ny,d.g+.36),hw=.48,cs=['#7a1f1f','#1f2b3d','#23382c','#202224','#5a3822','#e9e5db','#8a5a2a','#33475c'],cl=L3(cs[(r()*cs.length)|0]),wh=COL.white,hh=2.08;
    T.box(F2,-hw-.13,-hw,-.02,.09,0,hh+.02,wh);T.box(F2,hw,hw+.13,-.02,.09,0,hh+.02,wh);T.box(F2,-hw-.2,hw+.2,-.02,.13,hh+.34,hh+.5,wh);T.box(F2,-hw-.13,hw+.13,-.02,.06,hh,hh+.34,wh);G.quad(F2(-hw,.075,hh+.05),F2(hw,.075,hh+.05),F2(hw,.075,hh+.29),F2(-hw,.075,hh+.29),COL.glass);door(Q,F2,-hw,hw,hh,.07,cl,r()<.45?'half':'panel',1);
    if(r()<.55)lantern(Q,F2,hw+.42,0,1.6);
    if(!po){T.box(F2,-.85,.85,-.02,1.15,-1.2,-.02,COL.conc);T.box(F2,-.7,.7,1.15,1.45,-1.2,-.19,COL.conc2);for(const s of [-1,1]){T.box(F2,s*.8-.02,s*.8+.02,1.05,1.09,0,.9,COL.dark);T.box(F2,s*.8-.02,s*.8+.02,0,1.09,.86,.9,COL.dark)}
      if(H0>3.2&&r()<.6){const z=2.62,dp=1.2,w=.95,rc=K3(L3('#4f463f'),k0);for(const s of [-1,1]){roofTri(Q.r,[F2(s*(w+.15),-.05,z),F2(0,-.05,z+.62),F2(0,dp+.12,z+.62),F2(s*(w+.15),dp+.12,z)].map(v=>[v[0],-v[2],v[1]]),rc,0);T.box(F2,s*w-.06,s*w+.06,dp-.12,dp,0,z,wh,true)}T.tri(F2(-w-.05,dp+.02,z),F2(w+.05,dp+.02,z),F2(0,dp+.02,z+.56),wh);T.box(F2,-w-.08,w+.08,-.02,dp+.04,z-.14,z+.02,wh)}
      apron(T,F,-.6,.6,1.45,2.6,d.g,COL.conc)}return}
  if(d.k==='G'){const hw=3.5,hh=Math.min(2.55,H0-.4);T.box(F,-hw,hw,-.02,.04,-.8,hh,L3('#0b0c0d'));for(let i=0;i<3;i++)G.quad(F(-hw+1+i*2,.05,hh-.35),F(-hw+2+i*2,.05,hh-.35),F(-hw+2+i*2,.05,hh-.28),F(-hw+1+i*2,.05,hh-.28),L3('#fff6da'));
    T.box(F,-hw-.35,-hw,-.02,.35,-.8,hh+.4,COL.conc);T.box(F,hw,hw+.35,-.02,.35,-.8,hh+.4,COL.conc);T.box(F,-hw-.35,hw+.35,-.02,.42,hh,hh+.42,COL.conc);for(let i=0;i<14;i++)T.box(F,-hw+.1+i*(2*hw-.2)/14,-hw+.1+(i+1)*(2*hw-.2)/14,.62,.70,hh-.28,hh-.12,i%2?COL.dark:L3('#f2c21a'));for(const s of [-2,2])T.box(F,s-.02,s+.02,.65,.67,hh-.12,hh+.4,COL.steel);
    T.box(F,-.35,.35,.9,3.4,-.6,.33,COL.conc2);T.box(F,-.16,.16,2.6,2.9,.33,1.45,L3('#d9a520'));for(let i=0;i<8;i++)T.box(F,.2+i*.38,.2+(i+1)*.38,1.5,1.56,1.05,1.15,i%2?COL.white:COL.orange);T.box(F,-.12,.2,1.4,1.66,.33,1.2,COL.dark);
    NAMESIGNS.push({n:'P',p:F(hw+.9,.5,0),nx:d.nx,ny:d.ny,park:hh});apron(T,F,-hw,hw,0,4.5,d.g,K3(COL.conc2,.8));return}
  if(d.k==='S'){const hw=d.w/2,c=K3(COL.steel,.8),hh=2.15;T.box(F,-hw-.1,hw+.1,-.02,.06,-.6,hh+.1,K3(c,.6));if(hw>.7){door(Q,F,-hw,0,hh,.10,c,'steel',1);door(Q,F,0,hw,hh,.10,c,'steel',-1)}else door(Q,F,-hw,hw,hh,.10,c,'steel',1);T.box(F,-.16,.16,-.02,.2,hh+.35,hh+.55,COL.dark);apron(T,F,-hw-.3,hw+.3,0,1.6,d.g,COL.conc)}
}
/* shops: glass front on a low base, framed door, awning */
function shopFront(Q,b,ring,yt,k0,r){const raw=b.p,nn=raw.length/2,ms=[],AWL=(b.aw&&b.aw.length)?b.aw:[...Array(nn).keys()],CC=b.chain&&CHAIN[b.chain],T=Q.t,G=Q.g;for(const k of AWL){const k2=(k+1)%nn;ms.push([(raw[2*k]+raw[2*k2])/2,(raw[2*k+1]+raw[2*k2+1])/2])}
  const awc=K3(L3(CC?CC[0]:(b.awc||'#a8332c')),k0*.92),fr=COL.bronze,kick=K3(L3('#77716a'),k0),n=ring.length;
  for(let i=0;i<n;i++){const a=ring[i],e=ring[(i+1)%n],dx=e.x-a.x,dy=e.y-a.y,len=Math.hypot(dx,dy);if(len<4)continue;const mx=(a.x+e.x)/2,my=(a.y+e.y)/2;if(!ms.some(m=>Math.hypot(m[0]-mx,m[1]-my)<1.5))continue;
    const nx=dy/len,ny=-dx/len,g0=Math.min(H(a.x,a.y),H(e.x,e.y),H(mx,my)),F=frameAt(a.x,a.y,nx,ny,0),s0=.5,s1=len-.5,z0=g0+.2;
    if(CC){const bc=K3(L3(CC[0]),k0*.95),ac=K3(L3(CC[1]),k0);T.box(F,-.12,len+.12,-.1,.14,yt-1.3,yt+.98,bc);T.box(F,-.12,len+.12,-.1,.17,yt-1.45,yt-1.3,ac)}
    const nd=Math.max(1,Math.round(len/11)),ds=[];for(let k=0;k<nd;k++)ds.push(s0+(s1-s0)*(k+.5)/nd+(((i*7+k*3)%5)/5-.4)*1.6);
    T.box(F,s0-.12,s1+.12,-.02,.05,g0-.6,z0+3.12,K3(fr,.7));G.quad(F(s0,.07,z0+.5),F(s1,.07,z0+.5),F(s1,.07,z0+2.95),F(s0,.07,z0+2.95),COL.glassw);T.box(F,s0,s1,0,.13,g0-.6,z0+.5,kick);T.box(F,s0-.12,s1+.12,0,.16,z0+2.95,z0+3.12,fr);T.box(F,s0,s1,0,.11,z0+2.32,z0+2.38,fr);
    const m=Math.max(1,Math.round((s1-s0)/2.3));for(let k=0;k<=m;k++){const u=s0+(s1-s0)*k/m;if(ds.some(q=>Math.abs(q-u)<.62)&&k&&k<m)continue;T.box(F,u-.05,u+.05,0,.12,z0+.3,z0+2.95,fr)}
    for(const u of ds){T.box(F,u-.58,u+.58,.02,.135,g0-.3,z0+2.95,K3(fr,.85));door(Q,(s,o,h)=>F(s+u,o,h+z0),-.5,.5,2.25,.17,b.awc||CC?fr:K3(awc,.8),'glass',1);G.quad(F(u-.46,.15,z0+2.34),F(u+.46,.15,z0+2.34),F(u+.46,.15,z0+2.86),F(u-.46,.15,z0+2.86),COL.glassw)}
    const h1=z0+3.35,h0=z0+2.72,dp=1.35;for(let k=0,q=Math.max(1,Math.round((s1-s0)/.55));k<q;k++){const u0=s0+(s1-s0)*k/q,u1=s0+(s1-s0)*(k+1)/q,c=(CC||k%2)?awc:K3(COL.white,.86);T.quad(F(u0,dp,h0),F(u1,dp,h0),F(u1,.1,h1),F(u0,.1,h1),c);T.quad(F(u0,dp,h0-.26),F(u1,dp,h0-.26),F(u1,dp,h0),F(u0,dp,h0),c);T.quad(F(u1,dp-.02,h0),F(u0,dp-.02,h0),F(u0,.1,h1-.03),F(u1,.1,h1-.03),K3(c,.5))}
    for(const u of [s0,s1]){T.tri(F(u,.1,h1),F(u,dp,h0),F(u,.1,h0),awc);T.tri(F(u,dp,h0),F(u,.1,h1),F(u,.1,h0),awc)}}}
/* front porches on the Fort Sanders houses */
function housePorch(Q,b,k0){const raw=b.p,nn=raw.length/2,k=b.porch,k2=(k+1)%nn,T=Q.t;let ax=raw[2*k],ay=raw[2*k+1],ex=raw[2*k2],ey=raw[2*k2+1],mx=0,my=0;for(let i=0;i<nn;i++){mx+=raw[2*i]/nn;my+=raw[2*i+1]/nn}
  let dx=ex-ax,dy=ey-ay;const len=Math.hypot(dx,dy);dx/=len;dy/=len;let nx=dy,ny=-dx;if(((ax+ex)/2-mx)*nx+((ay+ey)/2-my)*ny<0){nx=-nx;ny=-ny;const t=[ax,ay];ax=ex;ay=ey;ex=t[0];ey=t[1]}
  const g0=Math.min(H(ax,ay),H(ex,ey)),pw=Math.min(len-.6,Math.max(3,len*.78)),u0=(len-pw)/2,u1=u0+pw,dp=2.3,F=frameAt(ax,ay,nx,ny,g0),fl=.62,rf=3.25,wh=K3(COL.white,k0),deck=K3(L3('#7d7264'),k0),rc=K3(L3('#55534f'),k0),sm=(u0+u1)/2;
  T.box(F,u0,u1,-.02,dp,fl-.16,fl,deck);T.box(F,u0,u1,dp-.06,dp+.02,-.6,fl-.02,wh);for(const s of [u0,u1])T.box(F,s-.03,s+.03,0,dp,-.6,fl-.02,wh);
  for(const s of [0])roofTri(Q.r,[F(u0-.25,-.02,rf+.75),F(u1+.25,-.02,rf+.75),F(u1+.25,dp+.3,rf),F(u0-.25,dp+.3,rf)].map(v=>[v[0],-v[2],v[1]]),rc,0);T.box(F,u0-.25,u1+.25,dp+.2,dp+.32,rf-.2,rf+.02,wh);T.box(F,u0-.1,u1+.1,dp-.3,dp-.05,rf-.34,rf-.02,wh);T.quad(F(u0-.2,0,rf-.03),F(u1+.2,0,rf-.03),F(u1+.2,dp+.2,rf-.03),F(u0-.2,dp+.2,rf-.03),K3(wh,.8));for(const [s,q] of [[u0-.25,1],[u1+.25,-1]]){T.tri(F(s,0,rf-.03),F(s,dp+.3,rf-.03),F(s,0,rf+.75),wh);T.tri(F(s,dp+.3,rf-.03),F(s,0,rf-.03),F(s,0,rf+.75),wh)}
  const nc=Math.max(2,Math.round(pw/2.3)),cs=[];for(let i=0;i<=nc;i++){const u=u0+.16+(pw-.32)*i/nc;if(Math.abs(u-sm)<.5)continue;cs.push(u);T.box(F,u-.14,u+.14,dp-.32,dp-.04,fl,fl+.55,wh,true);T.box(F,u-.09,u+.09,dp-.27,dp-.09,fl+.55,rf-.34,wh,true);T.box(F,u-.14,u+.14,dp-.32,dp-.04,rf-.46,rf-.34,wh,true)}
  for(let i=0;i<cs.length-1;i++){const a=cs[i],c=cs[i+1];if(a<sm&&c>sm)continue;T.box(F,a,c,dp-.21,dp-.15,fl+.82,fl+.9,wh,true);T.box(F,a,c,dp-.21,dp-.15,fl+.1,fl+.16,wh,true);const m=Math.round((c-a)/.16);for(let q=1;q<m;q++){const s=a+(c-a)*q/m;T.quad(F(s-.02,dp-.17,fl+.16),F(s+.02,dp-.17,fl+.16),F(s+.02,dp-.17,fl+.82),F(s-.02,dp-.17,fl+.82),wh)}}
  for(let s=0;s<3;s++)T.box(F,sm-.75,sm+.75,dp,dp+.3*(s+1),-.6,fl-.2*(s+1)+.02,s%2?wh:K3(wh,.92))}
/* name signs by the main doors: dark panel, orange edge */
function buildNameSigns(){const L=NAMESIGNS;if(!L.length)return;const cols=5,CW=400,CH=136,rows=Math.min(15,Math.ceil(L.length/cols)),Bg=new Bag();
  const t=tex(2048,2048,(g,w,h)=>{g.fillStyle='#2d3034';g.fillRect(0,0,w,h);g.textAlign='center';g.textBaseline='middle';L.slice(0,75).forEach((s,i)=>{const x=(i%cols)*CW,y=((i/cols)|0)*CH;if(s.park!=null){g.fillStyle='#1f5fae';g.fillRect(x,y,CW,CH);g.fillStyle='#fff';g.font='800 118px "Barlow Condensed",Arial,sans-serif';g.fillText('P',x+CW/2,y+CH/2+6);return}
      g.fillStyle='#FF8200';g.fillRect(x,y,CW,CH);g.fillStyle='#2d3034';g.fillRect(x+7,y+7,CW-14,CH-14);g.fillStyle='#f3f1ec';let nm=s.n.replace(/ \(.*\)$/,''),l=[nm];if(nm.length>20){const q=nm.split(' ');let b=1,bd=1e9;for(let k=1;k<q.length;k++){const d=Math.abs(q.slice(0,k).join(' ').length-q.slice(k).join(' ').length);if(d<bd){bd=d;b=k}}l=[q.slice(0,b).join(' '),q.slice(b).join(' ')]}
      g.font=(l.length>1?'700 40px ':'700 52px ')+'"Barlow Condensed","Arial Narrow",Arial,sans-serif';if(l.length>1){g.fillText(l[0],x+CW/2,y+CH/2-21,CW-40);g.fillText(l[1],x+CW/2,y+CH/2+23,CW-40)}else g.fillText(l[0],x+CW/2,y+CH/2+3,CW-40)})},false);
  const P=[],U=[],N=[],I=[];L.slice(0,75).forEach((s,i)=>{const x=s.p[0],y=-s.p[2],g=H(x,y)+.2,pk=s.park!=null,w=pk?.95:1.95,h=pk?.95:.68,z=pk?s.park-.2:.55,F=frameAt(x,y,s.nx,s.ny,g);if(!pk){Bg.box(F,-w/2-.05,w/2+.05,-.09,.02,z-.05,z+h+.05,COL.sign,true);for(const q of [-1,1])Bg.box(F,q*(w/2-.15)-.05,q*(w/2-.15)+.05,-.09,.0,-.9,z,COL.sign,true)}else Bg.box(F,-w/2-.03,w/2+.03,-.12,.02,z-.03,z+h+.03,COL.steel,true);
    const u0=(i%cols)*CW/2048,u1=u0+CW/2048,v1=1-((i/cols)|0)*CH/2048,v0=v1-CH/2048;for(const [o,d] of [[.028,1],[pk?-.125:-.098,-1]]){const k=P.length/3;for(const [a,b] of [[-1,0],[1,0],[1,1],[-1,1]]){P.push(...F(a*w/2*d,o,z+h*b));N.push(s.nx*d,0,-s.ny*d)}const c=pk?(u1-u0)*.33:0;U.push(u0+c,v0,u1-c,v0,u1-c,v1,u0+c,v1);I.push(k,k+1,k+2,k,k+2,k+3)}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:t}));m.receiveShadow=true;scene.add(m);
  const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.Float32BufferAttribute(Bg.P,3));bg.setAttribute('normal',new THREE.Float32BufferAttribute(Bg.N,3));bg.setAttribute('color',new THREE.Float32BufferAttribute(Bg.C,3));bg.setIndex(Bg.I);const bm=new THREE.Mesh(bg,TRIMMAT);bm.castShadow=bm.receiveShadow=true;scene.add(bm)}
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
  const ft=tex(1024,480,(x)=>{for(let i=0;i<20;i++){x.fillStyle=i%2?'#4c7337':'#587f40';x.fillRect(i*1024/20,0,1024/20+1,480)}
    const ez=1024/12;for(let s=0;s<2;s++){const x0=s?1024-ez:0;{x.fillStyle='#456f35';x.fillRect(x0,0,ez,480)}}
    x.strokeStyle='#fff';x.lineWidth=4;for(let k=0;k<=10;k++){const xx=ez+k*(1024-2*ez)/10;x.beginPath();x.moveTo(xx,0);x.lineTo(xx,480);x.stroke()}x.strokeRect(2,2,1020,476);
    },false);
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
  /* seating bowl: decks measured from the scan and rebuilt as clean surfaces (field axes: +x is the south end) */
  const BZ=g.base,LX=x=>x<0?0:1,rrR=(a,A,B,rc)=>{const c=Math.cos(a),s=Math.sin(a),Ax=A[LX(c)],rq=Array.isArray(rc)?rc[LX(c)]:rc,By=Array.isArray(B)?B[LX(c)]:B;let lo=0,hi=260;for(let k=0;k<34;k++){const m=(lo+hi)/2,u=Math.abs(c*m),v=Math.abs(s*m),dx=Math.max(0,u-(Ax-rq)),dy=Math.max(0,v-(By-rq));if(u<=Ax&&v<=By&&Math.hypot(dx,dy)<=rq)lo=m;else hi=m}return lo};
  const rI=a=>rrR(a,[61,61.5],38,22),rL=a=>rrR(a,[94.5,96],71,54),rN=a=>rrR(a,[106,106],83.5,66),rO=a=>rrR(a,[122.5,120.5],[98.5,95],[82,78]);
  const BX0=-45,BX1=47,BY=85.6,zone=a=>{const s=Math.abs(Math.sin(a)),x=Math.cos(a)*BY/Math.max(s,1e-4);return s>.3&&x>BX0&&x<BX1?1:Math.cos(a)<0?0:2};
  const hLow=t=>FH+1.5+(BZ+20-FH-1.5)*(.55*t+.45*t*t),hUp=d=>BZ+28.1+.42*d+.0104*d*d;
  // the mapped outline as a radius, so the outside wall meets the ground; the ramp building on one corner is kept apart
  const OF=[];{const f=NEY.f;for(let i=0;i<f.length;i+=2){const u=f[i]-cx,v=f[i+1]-cy;OF.push([u*ca+v*sa,-u*sa+v*ca])}}
  const rP=a=>{const c=Math.cos(a),q=Math.sin(a);let m=0;for(let i=0;i<OF.length;i++){const p=OF[i],n=OF[(i+1)%OF.length],ex=n[0]-p[0],ey=n[1]-p[1],d=c*ey-q*ex;if(Math.abs(d)<1e-6)continue;const t=(p[0]*ey-p[1]*ex)/d,k=(p[0]*q-p[1]*c)/d;if(t>0&&k>=-1e-4&&k<=1.0001)m=Math.max(m,t)}return m};
  const ANX=a=>a>2.38&&a<3.0;
  const AWEST=W2(Math.PI/2,10)[0]<W2(-Math.PI/2,10)[0]?Math.PI/2:-Math.PI/2;
  const R0=[],E=[],TOP=[],HT=[];for(let i=0;i<NA;i++){const a=i/NA*Math.PI*2,z=zone(a);R0.push(rI(a));const ro=z===1?101/Math.max(.3,Math.abs(Math.sin(a))):rO(a);const pr=rP(a),q=z===1?Math.sin(a)*(Math.sin(AWEST)):0;E.push((q>0?97/Math.abs(Math.sin(a)):Math.max(z===1?95/Math.abs(Math.sin(a)):ro,ANX(a)||pr-ro>9?0:pr+.3))-R0[i]);TOP.push(BZ+(z===1&&q<0?33.5:z===2?44.9:47.6));HT.push([FH+1.5])}
  {let q=TOP.slice();for(let k=0;k<2;k++){const p=q.slice();for(let i=0;i<NA;i++){let t=0;for(let j=-3;j<=3;j++)t+=p[(i+j+NA)%NA];q[i]=t/7}}q.forEach((v,i)=>TOP[i]=v)}
  // angles: even steps plus an exact cut on each side of the press boxes
  const AN=[];for(let i=0;i<=240;i++)AN.push(i/240*Math.PI*2);for(const [x,y] of [[BX0,BY],[BX1,BY],[BX0,-BY],[BX1,-BY]]){const a=(Math.atan2(y,x)+Math.PI*2)%(Math.PI*2);AN.push(a-1e-5,a+1e-5)}AN.sort((p,q)=>p-q);
  const mkS=()=>({P:[],U:[],C:[]}),Se=mkS(),Co=mkS(),Dk=mkS();const V3=(a,r,h)=>{const [x,y]=W2(a,r);return [x,h,-y]};
  const qd=(S,A,B,C2,D2,c,uv)=>{S.P.push(...A,...B,...C2,...A,...C2,...D2);const cc=Array.isArray(c)?c:[c.r,c.g,c.b];for(let k=0;k<6;k++)S.C.push(...cc);S.U.push(...(uv||[0,0,1,0,1,1,0,0,1,1,0,1]))};
  const cL=col('#97a1ab'),cL2=col('#8d98a3'),cU=col('#cbbfa9'),cU2=col('#c1b59f'),cCon=col('#b7b0a2'),cTan=col('#c9bb9f'),cDark=col('#15181b'),cWall=col('#2a2e33'),cRoof=col('#a9adb1'),cSof=col('#6c7075'),cSt=col('#d8cfbd');
  let arc=0;const SEC=9.2;
  for(let i=1;i<AN.length;i++){const a=AN[i-1],b=AN[i],m=(a+b)/2,z=zone(m);if(b-a<5e-5)continue;const ia=rI(a),ib=rI(b),la=rL(a),lb=rL(b),mid=(ia+la)/2,du=(b-a)*(mid+8),u0=arc,u1=arc+du;arc=u1;
    // lower deck
    const n=6;for(let k=0;k<n;k++){const t0=k/n,t1=(k+1)/n,R=(p,q,t)=>p+(q-p)*t,v0=t0*(la-ia)/.86,v1=t1*(la-ia)/.86;qd(Se,V3(a,R(ia,la,t0),hLow(t0)),V3(b,R(ib,lb,t0),hLow(t0)),V3(b,R(ib,lb,t1),hLow(t1)),V3(a,R(ia,la,t1),hLow(t1)),Math.floor(u0/SEC/3)%2?cL:cL2,[u0/4,v0/4,u1/4,v0/4,u1/4,v1/4,u0/4,v0/4,u1/4,v1/4,u0/4,v1/4])}
    // concourse between the decks, with the front edge of the upper deck above it
    const zc=BZ+20;qd(Co,V3(a,la,zc),V3(b,lb,zc),V3(b,lb+7,zc),V3(a,la+7,zc),cCon);qd(Dk,V3(a,la+7,zc),V3(b,lb+7,zc),V3(b,lb+7,BZ+28.6),V3(a,la+7,BZ+28.6),cWall);
    qd(Co,V3(a,la-.2,BZ+26.7),V3(b,lb-.2,BZ+26.7),V3(b,lb-.2,BZ+29.0),V3(a,la-.2,BZ+29.0),cSt);qd(Co,V3(a,la-.2,BZ+29.0),V3(b,lb-.2,BZ+29.0),V3(b,lb+.2,BZ+29.0),V3(a,la+.2,BZ+29.0),cSt);qd(Co,V3(a,la+.2,BZ+28.1),V3(b,lb+.2,BZ+28.1),V3(b,lb+.2,BZ+29.0),V3(a,la+.2,BZ+29.0),cCon);qd(Dk,V3(a,la-.2,BZ+26.7),V3(b,lb-.2,BZ+26.7),V3(b,lb+7,BZ+26),V3(a,la+7,BZ+26),cSof);
    // upper deck
    const ea=z===1?BY/Math.abs(Math.sin(a)):rO(a)-1.6,eb=z===1?BY/Math.abs(Math.sin(b)):rO(b)-1.6,n2=5;for(let k=0;k<n2;k++){const d0=(ea-la)*k/n2,d1=(ea-la)*(k+1)/n2,f0=(eb-lb)*k/n2,f1=(eb-lb)*(k+1)/n2;qd(Se,V3(a,la+d0,hUp(d0)),V3(b,lb+f0,hUp(f0)),V3(b,lb+f1,hUp(f1)),V3(a,la+d1,hUp(d1)),Math.floor(u0/SEC/3)%2?cU:cU2,[u0/4,d0/3.3,u1/4,f0/3.3,u1/4,f1/3.3,u0/4,d0/3.3,u1/4,f1/3.3,u0/4,d1/3.3])}
    if(z===2){const h0=hUp(ea-la),h1=hUp(eb-lb);qd(Co,V3(a,ea,h0),V3(b,eb,h1),V3(b,eb,h1+1.3),V3(a,ea,h0+1.3),cCon)}
    if(z===0){const ra=rN(a),rb=rN(b),oa=rO(a)+.6,ob=rO(b)+.6,T=BZ+47.5;qd(Co,V3(a,ra,T),V3(b,rb,T),V3(b,ob,T+.6),V3(a,oa,T+.6),cRoof);qd(Dk,V3(a,ra,T-1.5),V3(b,rb,T-1.5),V3(b,ob,T-1.5),V3(a,oa,T-1.5),cSof);qd(Co,V3(a,ra,T-1.5),V3(b,rb,T-1.5),V3(b,rb,T),V3(a,ra,T),cSt);qd(Dk,V3(a,ea,hUp(ea-la)),V3(b,eb,hUp(eb-lb)),V3(b,eb,T-1.4),V3(a,ea,T-1.4),cWall)}}
  // stairs down the decks and doorways into them
  const ang1=u=>{let t=0;for(let i=1;i<AN.length;i++){const a=AN[i-1],b=AN[i],d=(b-a)*((rI((a+b)/2)+rL((a+b)/2))/2+8);if(t+d>=u)return a+(b-a)*(u-t)/d;t+=d}return 0},NS=Math.round(arc/SEC);
  for(let k=0;k<NS;k++){const a=ang1((k+.5)*arc/NS),li=rI(a),ll=rL(a),z=zone(a),end=z===1?BY/Math.abs(Math.sin(a)):rO(a)-1.6,w=(r,m)=>m/r;
    const strip=(r0,r1,hf,n)=>{for(let q=0;q<n;q++){const p=r0+(r1-r0)*q/n,s=r0+(r1-r0)*(q+1)/n;qd(Co,V3(a-w(p,.55),p,hf(p)+.07),V3(a+w(p,.55),p,hf(p)+.07),V3(a+w(s,.55),s,hf(s)+.07),V3(a-w(s,.55),s,hf(s)+.07),cCon)}};
    strip(li,ll,r=>hLow((r-li)/(ll-li)),6);strip(ll+.3,end,r=>hUp(r-ll),5);
    const vom=(r,hf,ht)=>{const h=hf(r),b=a+w(r,SEC/2),e=1.35,back=r+(ht/ (hf(r+1)-hf(r)))*.98;const A=V3(b-w(r,e),r,h-.4),B=V3(b+w(r,e),r,h-.4),C=V3(b+w(r,e),r,h+ht),D3=V3(b-w(r,e),r,h+ht),G=V3(b-w(back,e),back,h+ht),K=V3(b+w(back,e),back,h+ht);qd(Dk,A,B,C,D3,cDark);qd(Co,D3,C,K,G,cCon);for(const [s,F1,F2] of [[-1,D3,G],[1,C,K]]){const L0=V3(b+s*w(r,e),r,h-.4);Co.P.push(...L0,...F1,...F2);for(let q=0;q<3;q++)Co.C.push(cCon.r,cCon.g,cCon.b);Co.U.push(0,0,1,0,1,1)}};
    if(k%2===0){vom(li+(ll-li)*.56,r=>hLow((r-li)/(ll-li)),2.3);if(end-ll>17)vom(ll+7,r=>hUp(r-ll),2.4)}
    // columns in the concourse
    const p=ll+.6,t=w(p,.35);qd(Co,V3(a-t,p,BZ+20),V3(a+t,p,BZ+20),V3(a+t,p,BZ+26.8),V3(a-t,p,BZ+26.8),cCon)}
  const rowsTex=tex(128,256,(c,w,h)=>{c.fillStyle='#f4f4f2';c.fillRect(0,0,w,h);for(let y=0;y<4;y++){const o=h-(y+1)*64;c.fillStyle='#8c8c8a';c.fillRect(0,o,w,22);c.fillStyle='#5e5f60';c.fillRect(0,o+22,w,5);c.fillStyle='#ffffff';c.fillRect(0,o+27,w,15);c.fillStyle='#b4b4b2';c.fillRect(0,o+42,w,22)}c.fillStyle='rgba(0,0,0,.10)';for(let x=0;x<w;x+=16)c.fillRect(x,0,1.5,h)});
  const mkM=(S,mat)=>{const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(S.P,3));q.setAttribute('color',new THREE.Float32BufferAttribute(S.C,3));q.setAttribute('uv',new THREE.Float32BufferAttribute(S.U,2));q.computeVertexNormals();const m=new THREE.Mesh(q,mat);m.castShadow=m.receiveShadow=true;scene.add(m);return m};
  standsMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:rowsTex});plainTex=rowsTex;mkM(Se,standsMat);
  mkM(Co,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));mkM(Dk,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  // goal posts and the big board over the south stands
  {const gm=new THREE.MeshLambertMaterial({color:col('#e9e4d2')}),yaw=Math.atan2(sa,ca),cylT=(x,y,h0,h1,r)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h1-h0,8),gm);const p=[cx+x*ca-y*sa,cy+x*sa+y*ca];m.position.set(p[0],(h0+h1)/2,-p[1]);m.castShadow=true;scene.add(m)};
    for(const s of [-1,1]){const x=s*(hL-.2);cylT(x+s*2,0,FH,FH+3.05,.14);for(const y of [-2.82,2.82])cylT(x,y,FH+3.05,FH+13.7,.07);const b=new THREE.Mesh(new THREE.BoxGeometry(.13,.13,5.7),gm);b.position.set(cx+x*ca,FH+3.05,-(cy+x*sa));b.rotation.y=yaw;scene.add(b);const q=new THREE.Mesh(new THREE.BoxGeometry(2,.16,.16),gm);q.position.set(cx+(x+s)*ca,FH+3.05,-(cy+(x+s)*sa));q.rotation.y=yaw;scene.add(q)}
    const bt=tex(1024,320,(c,w,h)=>{c.fillStyle='#0d0f11';c.fillRect(0,0,w,h);c.strokeStyle='#30353a';c.lineWidth=16;c.strokeRect(8,8,w-16,h-16);c.fillStyle='#14181c';c.fillRect(60,54,w-120,h-108);c.fillStyle='#e9e4d2';c.font='700 74px Georgia,serif';c.textAlign='center';c.textBaseline='middle';c.fillText('KNOXVILLE',w/2,h/2+4)},false);
    const dm=new THREE.MeshLambertMaterial({color:col('#23272b')}),fm=new THREE.MeshBasicMaterial({map:bt,color:0xd0d0d0}),B=new THREE.Mesh(new THREE.BoxGeometry(2.4,13.5,44),[dm,fm,dm,dm,dm,dm]);const bx=117.6;B.position.set(cx+bx*ca,BZ+55.5,-(cy+bx*sa));B.rotation.y=yaw;B.castShadow=true;scene.add(B);for(const y of [-17,-6,6,17])cylT(bx,y,BZ+42,BZ+49,.45)}
  // ramp building on the river-side corner: level slabs with open sides
  {const pts=[];for(let i=0;i<=26;i++){const a=2.385+(2.995-2.385)*i/26;pts.push([a,Math.max(rP(a),rO(a)+1)])}const top=BZ+31,lv=6,mt=new THREE.MeshLambertMaterial({color:0xffffff,side:THREE.DoubleSide}),A1=mkS(),D1=mkS(),cS=col('#cdc0a6');let gmin=1e9;for(const [a,q] of pts){const w=W2(a,q+2.5);gmin=Math.min(gmin,Hraw(w[0],w[1]))}gmin-=1;
    const ring=[[pts[0][0],rO(pts[0][0])-2],...pts,[pts[26][0],rO(pts[26][0])-2]],step=(top-gmin)/lv;for(let i=1;i<ring.length;i++){const [a,p]=ring[i-1],[b,q]=ring[i];qd(D1,V3(a,p-.9,gmin),V3(b,q-.9,gmin),V3(b,q-.9,top),V3(a,p-.9,top),cWall);for(let k=1;k<=lv;k++){const y=gmin+k*step;qd(A1,V3(a,p,y-.5),V3(b,q,y-.5),V3(b,q,y+1.0),V3(a,p,y+1.0),cS);qd(A1,V3(a,p,y-.5),V3(b,q,y-.5),V3(b,q-1,y-.5),V3(a,p-1,y-.5),cCon);qd(A1,V3(a,p,y+1),V3(b,q,y+1),V3(b,q-1,y+1),V3(a,p-1,y+1),cCon)}
      if(i%3===0||i===ring.length-1){const t=.45/q;qd(A1,V3(b-t,q+.12,gmin),V3(b+t,q+.12,gmin),V3(b+t,q+.12,top+1),V3(b-t,q+.12,top+1),cS)}qd(A1,V3(a,p,top),V3(b,q,top),V3(b,rO(b)-1,top),V3(a,rO(a)-1,top),cCon)}
    mkM(A1,mt);mt.vertexColors=true;mt.color.set(0xffffff);mkM(D1,mt)}
  // outer shell like the real stadium: brick arcade at the bottom, open white steel frame above, grey fascia ring on top.
  // Floors run level: the arcade steps down bay by bay as the ground falls towards the river.
  const brickT=tex(1024,1024,(c,w,h)=>{const r=rand(12);c.fillStyle='#7d5240';c.fillRect(0,0,w,h);const bw=17,bh=7;for(let y=0,k=0;y<h;y+=bh,k++)for(let x=-(k%2)*bw/2;x<w;x+=bw){const v=r();c.fillStyle=v<.15?'#66412f':v<.55?'#865744':v<.85?'#8f6049':'#79503f';c.fillRect(x,y,bw-1.2,bh-1.4)}
      for(let x=0;x<w;x+=512){const cx=x+256,rad=118,sp=560;c.fillStyle='#c6baa2';c.beginPath();c.moveTo(cx-rad-34,h);c.lineTo(cx-rad-34,sp);c.arc(cx,sp,rad+34,Math.PI,0);c.lineTo(cx+rad+34,h);c.fill();c.strokeStyle='rgba(90,78,60,.55)';c.lineWidth=2.5;for(let k=0;k<=14;k++){const a=Math.PI+k/14*Math.PI;c.beginPath();c.moveTo(cx+Math.cos(a)*rad,sp+Math.sin(a)*rad);c.lineTo(cx+Math.cos(a)*(rad+34),sp+Math.sin(a)*(rad+34));c.stroke()}for(let y=sp;y<h;y+=46)for(const s of [-1,1]){c.beginPath();c.moveTo(cx+s*rad,y);c.lineTo(cx+s*(rad+34),y);c.stroke()}
        const g=c.createLinearGradient(0,sp-rad,0,h);g.addColorStop(0,'#14110f');g.addColorStop(1,'#2d2824');c.fillStyle=g;c.beginPath();c.moveTo(cx-rad,h);c.lineTo(cx-rad,sp);c.arc(cx,sp,rad,Math.PI,0);c.lineTo(cx+rad,h);c.fill();c.strokeStyle='rgba(150,150,150,.35)';c.lineWidth=3;for(let q=-4;q<=4;q++){c.beginPath();c.moveTo(cx+q*25,h);c.lineTo(cx+q*25,sp+10);c.stroke()}
        c.fillStyle='#c9bea8';c.fillRect(x,0,40,h);c.fillRect(x+472,0,40,h);c.fillStyle='rgba(80,70,55,.4)';c.fillRect(x+38,0,3,h);c.fillRect(x+470,0,3,h);for(let q=0;q<3;q++)for(let p=0;p<7;p++)if((p+q)%2)c.fillStyle='#c6baa2',c.fillRect(cx-84+p*24,250+q*24,24,24)}
      c.fillStyle='#cfc4ae';c.fillRect(0,0,w,46);c.fillRect(0,150,w,26);c.fillStyle='rgba(60,50,40,.35)';c.fillRect(0,46,w,6);c.fillRect(0,176,w,4)});
  const trussT=tex(256,256,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='#aeb2b5';c.lineWidth=13;c.strokeRect(5,5,w-10,h-10);c.lineWidth=6.5;c.beginPath();c.moveTo(0,0);c.lineTo(w,h);c.moveTo(w,0);c.lineTo(0,h);c.stroke();c.fillStyle='#c98a56';c.fillRect(0,h-50,w,5);c.fillRect(0,h-30,w,4);for(let x=0;x<w;x+=16)c.fillRect(x,h-50,3,34)});
  const backT=tex(128,128,(c,w,h)=>{c.fillStyle='#43474b';c.fillRect(0,0,w,h);const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(0,0,0,.55)');g.addColorStop(.5,'rgba(0,0,0,.15)');g.addColorStop(1,'rgba(150,150,145,.25)');c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle='#8d8f8e';c.fillRect(0,h-13,w,13);c.fillStyle='#2a2d30';for(let x=0;x<w;x+=32)c.fillRect(x,0,3,h)});
  const S={b:[],bu:[],t:[],tu:[],d:[],du:[],f:[],r:[],p:[]};let acc=0,prev=null;
  {const RS=[];for(let i=0;i<NA;i++){let t=0;for(let q=-4;q<=4;q++){const k=(i+q+NA)%NA;t+=R0[k]+E[k]*DR}RS.push(Math.max(t/9,R0[i]+E[i]*DR-.4)+.6)}
   const PT=[],BAY={},NB_=[];for(let ai=0;ai<=NA;ai++){const a0=ai%NA,a=ai/NA*Math.PI*2,ro=RS[a0];const [x,y]=W2(a,ro),[xi,yi]=W2(a,ro-2.8),[xo,yo]=W2(a,ro+0.6),[xr,yr]=W2(a,zone(a)===2?rO(a)-1.7:ro-7);const o3=W2(a,ro+3.5),T=TOP[a0],gr=Math.max(H(x,y),H(o3[0],o3[1]));if(prev)acc+=Math.hypot(x-prev.x,y-prev.y);prev={x,y,xi,yi,xo,yo,xr,yr,T,gr,u:acc};PT.push(prev)}
   const nb=Math.max(8,Math.round(acc/16)),bl=acc/nb,bayOf=u=>Math.min(nb-1,Math.floor(u/bl));for(const p of PT){const k=bayOf(p.u);BAY[k]=Math.max(BAY[k]===undefined?-1e9:BAY[k],p.gr)}
   let mg=1e9;for(const p of PT)mg=Math.min(mg,p.gr);for(let k=0;k<nb;k++)NB_.push(mg+Math.ceil((BAY[k]-mg-.8)/3)*3+11.5);
   const q=(arr,uv,A,B,C2,D2,uu)=>{arr.push(...A,...B,...C2,...A,...C2,...D2);if(uv)uv.push(...uu)};let lastB=null;
   for(let i=1;i<PT.length;i++){let p=PT[i-1];const c1=PT[i],cuts=[];for(let k=bayOf(p.u)+1;k*bl<c1.u-1e-3&&k<nb;k++)if(k*bl>p.u+1e-3)cuts.push(k*bl);cuts.push(c1.u);
     for(const cu of cuts){const f=(cu-PT[i-1].u)/((c1.u-PT[i-1].u)||1),c={};for(const k in c1)c[k]=PT[i-1][k]+(c1[k]-PT[i-1][k])*f;const bt=NB_[bayOf((p.u+c.u)/2)],y0=bt-11.5,u0=p.u/bl,u1=c.u/bl,vv=y=>(y-mg)/5.75;
       if(lastB!==null&&lastB!==bt){const hi=Math.max(bt,lastB)-11.25,g=p.gr-1;q(S.p,null,[p.x,g,-p.y],[p.xo,g,-p.yo],[p.xo,hi,-p.yo],[p.x,hi,-p.y]);const b0=Math.min(bt,lastB),b1=Math.max(bt,lastB);q(S.p,null,[p.x+(p.xo-p.x)*.05,b0,-(p.y+(p.yo-p.y)*.05)],[p.xi,b0,-p.yi],[p.xi,b1,-p.yi],[p.x+(p.xo-p.x)*.05,b1,-(p.y+(p.yo-p.y)*.05)])}lastB=bt;
       const lo=Math.min(p.gr,c.gr)-1;q(S.b,S.bu,[p.x,y0,-p.y],[c.x,y0,-c.y],[c.x,bt,-c.y],[p.x,bt,-p.y],[u0,0,u1,0,u1,1,u0,0,u1,1,u0,1]);
       if(lo<y0)q(S.p,null,[p.xo,lo,-p.yo],[c.xo,lo,-c.yo],[c.xo,y0+.25,-c.yo],[p.xo,y0+.25,-p.yo]),q(S.p,null,[p.xo,y0+.25,-p.yo],[c.xo,y0+.25,-c.yo],[c.x,y0+.25,-c.y],[p.x,y0+.25,-p.y]);
       q(S.t,S.tu,[p.x,bt,-p.y],[c.x,bt,-c.y],[c.x,Math.max(bt,c.T-3),-c.y],[p.x,Math.max(bt,p.T-3),-p.y],[u0*3,vv(bt),u1*3,vv(bt),u1*3,vv(Math.max(bt,c.T-3)),u0*3,vv(bt),u1*3,vv(Math.max(bt,c.T-3)),u0*3,vv(Math.max(bt,p.T-3))]);
       q(S.d,S.du,[p.xi,p.gr-1,-p.yi],[c.xi,c.gr-1,-c.yi],[c.xi,c.T+0.3,-c.yi],[p.xi,p.T+0.3,-p.yi],[u0*3,vv(p.gr-1),u1*3,vv(c.gr-1),u1*3,vv(c.T+.3),u0*3,vv(p.gr-1),u1*3,vv(c.T+.3),u0*3,vv(p.T+.3)]);
       q(S.p,null,[p.x,bt,-p.y],[c.x,bt,-c.y],[c.xi,bt,-c.yi],[p.xi,bt,-p.yi]);
       q(S.f,null,[p.xo,p.T-3.2,-p.yo],[c.xo,c.T-3.2,-c.yo],[c.xo,c.T+0.4,-c.yo],[p.xo,p.T+0.4,-p.yo]);
       q(S.f,null,[p.xo,p.T-3.2,-p.yo],[c.xo,c.T-3.2,-c.yo],[c.x,c.T-3.2,-c.y],[p.x,p.T-3.2,-p.y]);
       q(S.r,null,[p.xo,p.T+0.4,-p.yo],[c.xo,c.T+0.4,-c.yo],[c.xr,c.T+0.4,-c.yr],[p.xr,p.T+0.4,-p.yr]);p=c}}}
  const addM=(pos,uv,mat)=>{const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(uv)g2.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g2.computeVertexNormals();const m2=new THREE.Mesh(g2,mat);m2.castShadow=m2.receiveShadow=true;scene.add(m2)};
  addM(S.b,S.bu,new THREE.MeshLambertMaterial({map:brickT,side:THREE.DoubleSide}));
  addM(S.t,S.tu,new THREE.MeshLambertMaterial({map:trussT,transparent:true,alphaTest:.5,side:THREE.DoubleSide}));
  addM(S.d,S.du,new THREE.MeshLambertMaterial({map:backT,side:THREE.DoubleSide}));
  if(S.p.length)addM(S.p,null,new THREE.MeshLambertMaterial({color:col('#a89f8d'),side:THREE.DoubleSide}));
  addM(S.f,null,new THREE.MeshLambertMaterial({color:col('#a7abaf'),side:THREE.DoubleSide}));
  addM(S.r,null,new THREE.MeshLambertMaterial({color:col('#bfc2c4'),side:THREE.DoubleSide}));
  {// west-side tower (club seats, press box): tan block with glass bands, rising above the rim
    const cand=[0,Math.PI/2,Math.PI,-Math.PI/2].map(a=>[a,W2(a,10)[0]]).sort((p,q)=>p[1]-q[1]);const aw=cand[0][0];const rx=Math.cos(aw)*ca-Math.sin(aw)*sa,ry=Math.cos(aw)*sa+Math.sin(aw)*ca,tgx=-ry,tgy=rx;const ai=Math.round(((aw%(2*Math.PI))+2*Math.PI)%(2*Math.PI)/(2*Math.PI)*NA)%NA;
    const ro=R0[ai]+E[ai]*DR;const [tx,ty]=W2(aw,104),[ix,iy]=W2(aw,103);const gr=Math.min(H(tx,ty),H(ix,iy))-1,top=BZ+60,ht=top-gr;
    const tt=tex(1024,1024,(c,w,h)=>{const r=rand(6);c.fillStyle='#c9bb9f';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=128)for(let x=0;x<w;x+=128){const v=r();c.fillStyle=v<.5?`rgba(255,250,235,${v*.16})`:`rgba(70,58,40,${(v-.5)*.16})`;c.fillRect(x,y,128,128)}for(let i=0;i<900;i++){c.fillStyle='rgba(80,66,44,.05)';c.fillRect(r()*w,r()*h,2+r()*3,20+r()*90)}for(let y=0;y<h;y+=128){const g=c.createLinearGradient(0,y+42,0,y+84);g.addColorStop(0,'#232c34');g.addColorStop(.25,'#3d5260');g.addColorStop(1,'#66808f');c.fillStyle=g;c.fillRect(0,y+42,w,42);for(let x=0;x<w;x+=32){const v=r();if(v<.4){c.fillStyle=`rgba(205,200,184,${.25+v*.5})`;c.fillRect(x+2,y+42,28,8+v*50)}c.fillStyle='#8d9194';c.fillRect(x,y+42,3,42)}c.fillStyle='rgba(30,26,20,.55)';c.fillRect(0,y+38,w,5);c.fillStyle='#ded3bb';c.fillRect(0,y+84,w,6);c.fillStyle='rgba(60,50,36,.35)';c.fillRect(0,y+90,w,3);c.fillRect(0,y,w,2)}for(let x=0;x<w;x+=256){c.fillStyle='#bdae91';c.fillRect(x,0,26,h);c.fillStyle='rgba(50,42,30,.4)';c.fillRect(x+26,0,4,h);c.fillStyle='rgba(255,250,235,.35)';c.fillRect(x,0,3,h)}});
    const L=BX1-BX0,geo=new THREE.BoxGeometry(L,ht,17);const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*L/28,uv.getY(i)*ht/28);tt.wrapS=tt.wrapT=THREE.RepeatWrapping;
    const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:tt}));const WM=(o)=>{const [x,y]=W2(aw,o),q=1;return [x+ca*q,y+sa*q]};const [mx,my]=WM(94.2);m.position.set(mx,gr+ht/2,-my);m.rotation.y=Math.atan2(tgy,tgx);m.castShadow=m.receiveShadow=true;scene.add(m);
    const cap=new THREE.Mesh(new THREE.BoxGeometry(L+2,0.8,19),new THREE.MeshLambertMaterial({color:col('#8f9396')}));cap.position.set(mx,top+0.4,-my);cap.rotation.y=m.rotation.y;scene.add(cap);
    {// Gate 21-style 'NEYLAND STADIUM' lettering on a stone band across the outer face
      const sw=Math.min(L*0.8,80),sh=sw*128/1024;const st=tex(1024,128,(c,w,h)=>{c.fillStyle='#e6dcc8';c.fillRect(0,0,w,h);c.fillStyle='#3a3f44';c.fillRect(0,8,w,h-16);c.fillStyle='#f2efe8';c.font='700 78px Georgia,"Times New Roman",serif';c.textAlign='center';c.textBaseline='middle';if('letterSpacing' in c)c.letterSpacing='14px';c.fillText('NEYLAND STADIUM',w/2,h/2+4,w-60)},false);
      const sg=new THREE.Mesh(new THREE.PlaneGeometry(sw,sh),new THREE.MeshBasicMaterial({map:st}));const [sx,sy]=WM(102.9);sg.position.set(sx,gr+ht*0.6,-sy);sg.rotation.y=Math.atan2(rx,-ry);scene.add(sg);
      // brick plinth with arches along the bottom of the tower
      const bt=tex(512,128,(c,w,h)=>{c.fillStyle='#835543';c.fillRect(0,0,w,h);c.fillStyle='rgba(0,0,0,.12)';for(let y=0;y<h;y+=8)c.fillRect(0,y,w,1);c.fillStyle='#d8cdb8';c.fillRect(0,0,w,10);for(let x=32;x<w;x+=128){c.fillStyle='#2a2522';c.beginPath();c.moveTo(x,h);c.lineTo(x,50);c.arc(x+32,50,32,Math.PI,0);c.lineTo(x+64,h);c.fill();c.strokeStyle='#d8cdb8';c.lineWidth=5;c.beginPath();c.arc(x+32,50,34,Math.PI,0);c.stroke()}});bt.wrapS=THREE.RepeatWrapping;
      const pl2=new THREE.Mesh(new THREE.PlaneGeometry(L,9),new THREE.MeshLambertMaterial({map:bt}));bt.repeat.set(Math.max(1,Math.round(L/24)),1);const [px2,py2]=WM(102.85);pl2.position.set(px2,gr+4.5,-py2);pl2.rotation.y=sg.rotation.y;scene.add(pl2)}
    {// Gate 21: red brick corner tower with a big stone-trimmed arch, at the south end of the west stands
      const sd=tgy>0?-1:1,ex=mx+rx*1.8+tgx*sd*67,ey=my+ry*1.8+tgy*sd*67,th=26,g0=H(ex+rx*7.5,ey+ry*7.5)+.05;
      const gt=tex(256,512,(c,w,h)=>{c.fillStyle='#7f4f3d';c.fillRect(0,0,w,h);c.fillStyle='rgba(0,0,0,.13)';for(let y=0;y<h;y+=6)c.fillRect(0,y,w,1);
        c.fillStyle='#ddd2bd';c.fillRect(0,0,w,18);c.fillRect(0,150,w,10);c.fillRect(0,300,w,8);
        for(const x of [36,100,164]){c.fillStyle='#2b3540';c.fillRect(x+6,36,44,100);c.fillStyle='#ddd2bd';c.fillRect(x+4,32,48,6);c.fillRect(x+4,172,48,6);c.fillStyle='#2b3540';c.fillRect(x+6,184,44,100)}
        c.fillStyle='#ddd2bd';c.beginPath();c.moveTo(48,h);c.lineTo(48,400);c.arc(128,400,80,Math.PI,0);c.lineTo(208,h);c.fill();
        c.fillStyle='#1f2226';c.beginPath();c.moveTo(62,h);c.lineTo(62,400);c.arc(128,400,66,Math.PI,0);c.lineTo(194,h);c.fill();
        c.fillStyle='#ff8200';c.fillRect(110,316,36,28);c.fillStyle='#fff';c.font='bold 22px sans-serif';c.textAlign='center';c.fillText('21',128,338)});
      const gm=new THREE.Mesh(new THREE.BoxGeometry(18,th,12),new THREE.MeshLambertMaterial({map:gt}));gm.position.set(ex,g0+th/2,-ey);gm.rotation.y=m.rotation.y;gm.castShadow=gm.receiveShadow=true;scene.add(gm);
      const gc=new THREE.Mesh(new THREE.BoxGeometry(19.2,1.2,13.2),new THREE.MeshLambertMaterial({color:col('#ddd2bd')}));gc.position.set(ex,g0+th+0.7,-ey);gc.rotation.y=m.rotation.y;scene.add(gc);const gb=new THREE.Mesh(new THREE.BoxGeometry(18.3,9,12.3),new THREE.MeshLambertMaterial({color:col('#b5aa96')}));gb.position.set(ex,g0-4.3,-ey);gb.rotation.y=m.rotation.y;scene.add(gb)}
    // rounded glass ends like the real tower
    for(const sd of [1,-1]){const ex=mx+tgx*sd*L/2,ey=my+tgy*sd*L/2;const cy2=new THREE.Mesh(new THREE.CylinderGeometry(8.5,8.5,ht,24,1,false,0,Math.PI),new THREE.MeshLambertMaterial({map:tt}));cy2.position.set(ex,gr+ht/2,-ey);cy2.rotation.y=m.rotation.y+(sd>0?Math.PI/2:-Math.PI/2);cy2.castShadow=true;scene.add(cy2);const cc=new THREE.Mesh(new THREE.CylinderGeometry(9.4,9.4,.8,24),cap.material);cc.position.set(ex,top+.4,-ey);scene.add(cc)}
    // the press box across the field, on top of the east stands
    {const ae=aw+Math.PI,h0=BZ+31,h2=BZ+58.5,hh=h2-h0,g3=new THREE.BoxGeometry(L,hh,17),u3=g3.attributes.uv;for(let i=0;i<u3.count;i++)u3.setXY(i,u3.getX(i)*L/28,u3.getY(i)*hh/28);const [x3,y3]=W2(ae,94.2),qx=x3+ca,qy=y3+sa;const e=new THREE.Mesh(g3,m.material);e.position.set(qx,(h0+h2)/2,-qy);e.rotation.y=m.rotation.y;e.castShadow=e.receiveShadow=true;scene.add(e);const c3=new THREE.Mesh(new THREE.BoxGeometry(L+1.6,.8,18.4),cap.material);c3.position.set(qx,h2+.4,-qy);c3.rotation.y=m.rotation.y;scene.add(c3);
      // plant rooms and light racks on both roofs
      const lm=new THREE.MeshLambertMaterial({color:col('#d9d4c6')}),pm=new THREE.MeshLambertMaterial({color:col('#8b8f92')}),lp=new THREE.MeshLambertMaterial({color:col('#eef0ee')});for(const [bx0,by0,tp,sg2] of [[mx,my,top,1],[qx,qy,h2,-1]])for(const f of [-.32,0,.32]){const rm=new THREE.Mesh(new THREE.BoxGeometry(17,4,7),lm);rm.position.set(bx0+tgx*L*f+rx*sg2*2.5,tp+2.6,-(by0+tgy*L*f+ry*sg2*2.5));rm.rotation.y=m.rotation.y;rm.castShadow=true;scene.add(rm);
        const G2=new THREE.Group();G2.position.set(bx0+tgx*L*f-rx*sg2*6.5,tp+.8,-(by0+tgy*L*f-ry*sg2*6.5));G2.rotation.y=m.rotation.y;for(const z of [-6,6]){const po=new THREE.Mesh(new THREE.CylinderGeometry(.18,.22,6,6),pm);po.position.set(z,3,0);G2.add(po)}for(const y of [4.6,5.9]){const ba=new THREE.Mesh(new THREE.BoxGeometry(15,.9,.5),lp);ba.position.set(0,y,0);G2.add(ba)}G2.traverse(o=>o.castShadow=true);scene.add(G2)}}}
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
let FENCE=null;function fenceTex(){return FENCE=FENCE||tex(128,128,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#26282a';g.fillRect(0,14,w,6);g.fillRect(0,96,w,6);for(let x=5;x<w;x+=16)g.fillRect(x,6,4,h-6);g.fillRect(0,0,8,h)})}
/* low stone walls, retaining walls and clipped hedges */
function buildLowWalls(Pp){const W=Object.assign(new Bag(),{W:[],F:[],G:[],X:[]}),T=new Bag(),Hd=new Bag(),HU=[];
  const run=(a,b,ya,yb,ta,tb,th,col,st)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);if(l<.05)return;const nx=dy/l,ny=-dx/l,sd=1.3;for(const s of [1,-1]){const o=th/2*s,p=s>0?a:b,q=s>0?b:a,pa=s>0?[ya,ta]:[yb,tb],qa=s>0?[yb,tb]:[ya,ta],i=W.P.length/3,n=[nx*s,0,-ny*s];
      for(const [e,y,u] of [[p,pa[0],0],[q,qa[0],l],[q,qa[1],l],[p,pa[1],0]]){W.v([e[0]+nx*o,y,-(e[1]+ny*o)],n,col);W.W.push(u+hash(a[0],a[1])*9,y,200,99);W.F.push(0,4,WSI[st],sd);W.G.push(-9,-9,Math.min(pa[0],qa[0])+.6,Math.min(pa[0],qa[0])+.6);W.X.push(0,4,-99,99)}W.I.push(i,i+1,i+2,i,i+2,i+3)}
    const c=K3(COL.stone,.92),o=th/2+.05,P=(e,s,y)=>[e[0]+nx*o*s,y,-(e[1]+ny*o*s)];T.quad(P(a,1,ta),P(b,1,tb),P(b,1,tb+.12),P(a,1,ta+.12),c);T.quad(P(b,-1,tb),P(a,-1,ta),P(a,-1,ta+.12),P(b,-1,tb+.12),c);T.quad(P(a,1,ta+.12),P(b,1,tb+.12),P(b,-1,tb+.12),P(a,-1,ta+.12),c)};
  for(const [k,f0] of Pp.walls){if(!k)continue;const f=densify(f0,4);for(let i=2;i<f.length;i+=2){const a=[f[i-2],f[i-1]],b=[f[i],f[i+1]],ga=H(a[0],a[1]),gb=H(b[0],b[1]);if(k<3){const h=k===1?1.0:1.3;run(a,b,ga-.5,gb-.5,ga+h,gb+h,.34,k===1?L3('#a99c86'):L3('#9a9284'),'stone')}
      else{const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,nx=dy/l,ny=-dx/l,c=L3('#4a6034'),P=(e,s,y)=>[e[0]+nx*.42*s,y,-(e[1]+ny*.42*s)];const q=(p1,p2,p3,p4,u,v)=>{Hd.quad(p1,p2,p3,p4,c);HU.push(0,0,u,0,u,v,0,v)};q(P(a,1,ga-.1),P(b,1,gb-.1),P(b,1,gb+1.2),P(a,1,ga+1.2),l,1.3);q(P(b,-1,gb-.1),P(a,-1,ga-.1),P(a,-1,ga+1.2),P(b,-1,gb+1.2),l,1.3);q(P(a,1,ga+1.2),P(b,1,gb+1.2),P(b,-1,gb+1.2),P(a,-1,ga+1.2),l,.84)}}}
  for(const [pts,hs] of Pp.rwalls||[])for(let i=2;i<pts.length;i+=2){const k=i/2,a=[pts[i-2],pts[i-1]],b=[pts[i],pts[i+1]];run(a,b,Math.min(hs[2*k-2],H(a[0],a[1]))-.6,Math.min(hs[2*k],H(b[0],b[1]))-.6,Math.max(hs[2*k-1],H(a[0],a[1]))+.3,Math.max(hs[2*k+1],H(b[0],b[1]))+.3,.36,L3('#a0988a'),'stone')}
  const mk=(G,mat,ex,sh)=>{if(!G.P.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(G.P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(G.N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(G.C,3));for(const [k,a,n] of ex)g.setAttribute(k,new THREE.Float32BufferAttribute(a,n));g.setIndex(G.I);const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m)};
  mk(W,WALLMAT,[['aW',W.W,4],['aF',W.F,4],['aG',W.G,4],['aX',W.X,4]]);mk(T,TRIMMAT,[]);
  if(Hd.P.length){const t=tex(256,256,(g,w,h)=>{g.fillStyle='#4b4b45';g.fillRect(0,0,w,h);const r=rand(8);for(let i=0;i<5200;i++){const v=60+r()*170|0;g.fillStyle=`rgb(${v},${v},${v*.9|0})`;g.save();g.translate(r()*w,r()*h);g.rotate(r()*6.28);g.beginPath();g.ellipse(0,0,4+r()*3,2+r()*1.6,0,0,7);g.fill();g.restore()}});mk(Hd,new THREE.MeshLambertMaterial({map:t,vertexColors:true}),[['uv',HU,2]])}}
function buildProps(){
  const Pp=D.props;if(!Pp)return;
  const zp=[],zb=[],zl=[];for(let i=0;i<Pp.cross.length;i+=4){const x=Pp.cross[i],y=Pp.cross[i+1],a=Pp.cross[i+2],w=Pp.cross[i+3];const ux=Math.cos(a),uy=Math.sin(a),vx=-uy,vy=ux;
    const [cd,cw]=cumbDist(x,y);if(cd<cw/2+3){const Q=(arr,p0,p1,q0,q1)=>{const c=[[p0,q0],[p0,q1],[p1,q1],[p1,q0]].map(([p,q])=>{const X=x+ux*p+vx*q,Y=y+uy*p+vy*q;return [X,H(X,Y)+0.3,-Y]});arr.push(...c[0],...c[1],...c[2],...c[0],...c[2],...c[3])};
      Q(zb,-1.6,1.6,-w/2,w/2);Q(zl,1.6,1.85,-w/2,w/2);Q(zl,-1.85,-1.6,-w/2,w/2);continue}
    for(let s2=-w/2+0.5;s2<=w/2-0.4;s2+=1.1){const cx=x+vx*s2,cy=y+vy*s2;const c=[[1.5,-.27],[1.5,.27],[-1.5,.27],[-1.5,-.27]].map(([p,q])=>{const X=cx+ux*p+vx*q,Y=cy+uy*p+vy*q;return [X,H(X,Y)+0.3,-Y]});zp.push(...c[0],...c[1],...c[2],...c[0],...c[2],...c[3])}}
  addFlat(zp,flatMat('#f1f0ea',45),45);
  {const bt=tex(128,128,(g,W,Hh)=>{g.fillStyle='#6d5a50';g.fillRect(0,0,W,Hh);for(let y=0,r=0;y<Hh;y+=16,r++)for(let x=-(r%2)*16;x<W;x+=32){g.fillStyle=`hsl(${13+((x*7+y*3)%9)},${24+((x+y)%7)}%,${33+((x*3+y)%8)}%)`;g.fillRect(x+1,y+1,30,14)}});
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
  const LV=(a,n)=>new THREE.LatheGeometry(a.map(p=>new THREE.Vector2(p[0],p[1])),n);const pole=LV([[.20,0],[.20,.025],[.15,.035],[.14,.10],[.062,.17],[.055,.92],[.09,.935],[.05,.95],[.05,1]],6),spole=new THREE.CylinderGeometry(.09,.15,1,6).translate(0,.5,0);
  const pp=inst(pole,steel,Math.max(ped.length,1)),pg=inst(LV([[.12,-.20],[.17,-.13],[.245,.05],[.235,.17],[.15,.30],[.055,.38],[.001,.47]],8),headM,Math.max(ped.length,1),false);
  const sp=inst(spole,new THREE.MeshLambertMaterial({color:col('#ffffff')}),Math.max(str.length,1)),arm=inst(new THREE.BoxGeometry(.08,.08,1).translate(0,0,.5),new THREE.MeshLambertMaterial({color:col('#ffffff')}),Math.max(str.length,1));const GRY=col('#7d8389'),BLK=col('#232629');str.forEach((q,i)=>{const c=cumbDist(q[0],q[1])[0]<22?BLK:GRY;sp.setColorAt(i,c);arm.setColorAt(i,c)}),sh=inst(new THREE.BoxGeometry(.32,.14,.75),headM,Math.max(str.length,1),false);
  const gp=new Float32Array(nL*3);LAMPS=[];let k=0;
  // street poles lean their arm toward the nearest road
  const AR={};D.roads.forEach((r,ri)=>{if(r[0]>=14)return;for(let i=0;i<r[1].length;i+=2){const kk=Math.floor(r[1][i]/CELL)+','+Math.floor(r[1][i+1]/CELL);(AR[kk]=AR[kk]||new Set()).add(ri)}});
  const roadDir=(x,y)=>{let best=null,bd=40;const cs=[];for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const ri of AR[(Math.floor(x/CELL)+dx)+','+(Math.floor(y/CELL)+dy)]||[])cs.push(ri);for(const ri of new Set(cs)){const f=D.roads[ri][1];for(let i=2;i<f.length;i+=2){const ax=f[i-2],ay=f[i-1],dx=f[i]-ax,dy=f[i+1]-ay,l=dx*dx+dy*dy||1;let t=((x-ax)*dx+(y-ay)*dy)/l;t=clamp(t,0,1);const qx=ax+t*dx,qy=ay+t*dy,d=Math.hypot(qx-x,qy-y);if(d<bd){bd=d;best=[qx-x,qy-y]}}}return best?Math.atan2(best[0],-best[1]):hash(x,y)*6.28};
  ped.forEach((q,i)=>{const [x,y,h]=q,g=H(x,y);setM(pp,i,x,g,-y,0,1,h-.2,1);setM(pg,i,x,g+h,-y);gp.set([x,g+h,-y],3*k++);LAMPS.push([x,y,g+h-.1])});
  const bnT=tex(64,256,(c,w,h)=>{c.fillStyle='#ff8200';c.fillRect(0,0,w,h);c.fillStyle='#ffffff';c.fillRect(0,0,w,10);c.fillRect(0,h-10,w,10);c.font='800 44px "Barlow Condensed",sans-serif';c.textAlign='center';c.textBaseline='middle';c.save();c.translate(w/2,h/2);c.rotate(Math.PI/2);c.font='800 30px "Barlow Condensed",sans-serif';c.fillText('KNOXVILLE',0,0);c.restore()},false);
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
  const wood=new THREE.MeshLambertMaterial({color:col('#8a6a48')});const SL=(n,w,d,st,ax)=>{const L=[];for(let i=0;i<n;i++){const g=new THREE.BoxGeometry(1.7,ax?w:.045,ax?.04:w);g.translate(0,ax?(i-(n-1)/2)*st:0,ax?0:(i-(n-1)/2)*st);L.push(g)}return mergeGeos(L)};const seat=SL(4,.10,.5,.13,0),back=SL(3,.11,.45,.15,1),leg=new THREE.BoxGeometry(.08,.45,.5);
  for(let i=0;i<Pp.benches.length;i+=2){const x=Pp.benches[i],y=Pp.benches[i+1],g=new THREE.Group();g.position.set(x,H(x,y),-y);g.rotation.y=(hash(x,y)*4|0)*Math.PI/2;
    const a=new THREE.Mesh(seat,wood);a.position.y=.45;const b=new THREE.Mesh(back,wood);b.position.set(0,.75,-.24);const l1=new THREE.Mesh(leg,steel);l1.position.set(-.75,.22,0);const l2=l1.clone();l2.position.x=.75;g.add(a,b,l1,l2);g.traverse(o=>o.castShadow=true);scene.add(g)}
  // bins
  const nb=(Pp.bins||[]).length/2;if(nb){const bins=inst(new THREE.CylinderGeometry(.3,.27,.95,10),new THREE.MeshLambertMaterial({color:col('#2f4a35')}),nb);for(let i=0;i<nb;i++){const vg=toVerge(Pp.bins[2*i],Pp.bins[2*i+1],.45);if(!vg){bins.setMatrixAt(i,ZERO);continue}setM(bins,i,vg[0],H(vg[0],vg[1])+.47,-vg[1])}}
  // bike racks: three hoops each
  const nr=(Pp.racks||[]).length/3;if(nr){const hoop=new THREE.TorusGeometry(.42,.035,5,12,Math.PI);const racks=inst(hoop,new THREE.MeshLambertMaterial({color:col('#8b9196')}),nr*4);
    for(let i=0;i<nr;i++){const x=Pp.racks[3*i],y=Pp.racks[3*i+1],a=Pp.racks[3*i+2];for(let k=0;k<4;k++){const o=(k-1.5)*0.9;const px=x+Math.cos(a)*o,py=y+Math.sin(a)*o;setM(racks,i*4+k,px,H(px,py),-py,a+Math.PI/2)}}}
  // bus shelters
  const glass=new THREE.MeshPhongMaterial({color:col('#6f8286'),specular:col('#ffffff'),shininess:140,transparent:true,opacity:.20,side:THREE.DoubleSide,depthWrite:false}),shm=new THREE.MeshLambertMaterial({color:col('#3c4044')}),sign=new THREE.MeshLambertMaterial({color:col('#ff8200')});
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
  buildLowWalls(Pp);
  wp.forEach((p,k)=>{if(!p.length||k)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshLambertMaterial({map:fenceTex(),alphaTest:.35,side:THREE.DoubleSide}));{const u=[];let a=0;for(let i=0;i<p.length;i+=18){const l=Math.hypot(p[i+3]-p[i],p[i+5]-p[i+2])/1.2;u.push(a,0,a+l,0,a+l,1,a,0,a+l,1,a,1);a+=l}g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2))}m.customDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:m.material.map,alphaTest:.35});m.castShadow=true;m.receiveShadow=true;scene.add(m)});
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

/* ---------- trees: leafy models close by, pictures of the same trees far away ---------- */
const TREES={list:[],near:[],used:new Set(),t:0,cap:0,far:null,saved:null};
function cutout(w,h,draw,rgb){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});draw(g,w,h);const d=g.getImageData(0,0,w,h).data,o=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((h-1-y)*w+x)*4,j=(y*w+x)*4,a=d[i+3];for(let k=0;k<3;k++)o[j+k]=a>24?d[i+k]:rgb[k];o[j+3]=a}
  const t=new THREE.DataTexture(o,w,h,THREE.RGBAFormat);t.encoding=THREE.sRGBEncoding;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipMapLinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;return t}
function leafTex(kind){return cutout(512,512,(g,w,h)=>{g.clearRect(0,0,w,h);const r=rand(kind?77:31);
  if(kind===0){ // twigs with many small leaves
    const tw=[];for(let i=0;i<44;i++){const a=r()*6.28,d=Math.sqrt(r())*196;tw.push([256+Math.cos(a)*d,256+Math.sin(a)*d,r()*6.28])}
    for(let ps=0;ps<2;ps++)for(const [tx,ty,ta] of tw){for(let k=0;k<52;k++){const u=(r()-.5)*100,s=(r()-.5)*(52-Math.abs(u)*.5),x=tx+Math.cos(ta)*u-Math.sin(ta)*s,y=ty+Math.sin(ta)*u+Math.cos(ta)*s,L=7+r()*7,a=ta+(s>0?.9:-.9)+(r()-.5)*.8,v=(ps?168:112)+r()*(ps?87:70)|0;g.fillStyle=`rgb(${v},${v},${Math.round(v*.9)})`;g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.moveTo(-L,0);g.quadraticCurveTo(-L*.2,-L*.62,L,0);g.quadraticCurveTo(-L*.2,L*.62,-L,0);g.fill();g.restore()}}}
  else{ // boughs hanging from the top edge, dark inside and lighter at the tips
    const bough=(x0,y0,x1,y1,w,lt)=>{const dx=x1-x0,dy=y1-y0,N=24,a0=Math.atan2(dy,dx);for(let k=0;k<N;k++){const u=k/N,px=x0+dx*u+Math.sin(u*3+x0)*7,py=y0+dy*u,tl=w*(1-u*.74)*(.7+r()*.5);
        for(const sg of [-1,1]){const a=a0+sg*(.60+r()*.28),ex=Math.cos(a)*tl,ey=Math.sin(a)*tl,m=Math.max(5,tl/3.4|0);for(let q=0;q<m;q++){const f=q/m,nx=px+ex*f,ny=py+ey*f,v=lt+u*70+f*42+r()*44|0;g.strokeStyle=`rgb(${v},${v},${v*.95|0})`;g.lineWidth=2.4;g.beginPath();for(const s2 of [-1,1]){const b=a+s2*(.5+r()*.35),nl=9+r()*8;g.moveTo(nx,ny);g.lineTo(nx+Math.cos(b)*nl,ny+Math.sin(b)*nl)}g.stroke()}}}};
    g.fillStyle='rgb(58,58,54)';g.beginPath();g.moveTo(0,0);g.lineTo(512,0);g.lineTo(512,120);for(let x=512;x>=0;x-=16)g.lineTo(x,130+r()*70);g.closePath();g.fill();
    for(let k=0;k<9;k++){const x=28+k*57;bough(x,-20,x+(r()-.5)*70,330+r()*90,84,48)}for(let k=0;k<7;k++){const x=52+k*68+(r()-.5)*24;bough(x,-10,x+(r()-.5)*60,400+r()*92,72,78)}}},[150,150,138])}
function barkTex(){return tex(128,512,(g,w,h)=>{g.fillStyle='#6b5a4a';g.fillRect(0,0,w,h);const r=rand(4);for(let i=0;i<1500;i++){const x=r()*w,y=r()*h,L=8+r()*46;g.strokeStyle=r()<.55?`rgba(34,24,16,${.15+r()*.35})`:`rgba(182,164,144,${.08+r()*.2})`;g.lineWidth=.8+r()*2.4;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+(r()-.5)*7,y+L*.5,x+(r()-.5)*5,y+L);g.stroke()}})}
function genTree(seed,st){const LC=[],AC=[],r=rand(seed),W=[],WN=[],WU=[],L=[],LU=[];const V=THREE.Vector3;
  const tube=(pts,rs,N)=>{const m=pts.length,D_=[];for(let i=0;i<m;i++){const d=new V();if(i>0)d.add(new V().subVectors(pts[i],pts[i-1]).normalize());if(i<m-1)d.add(new V().subVectors(pts[i+1],pts[i]).normalize());D_.push(d.normalize())}
    let p=new V().crossVectors(D_[0],Math.abs(D_[0].x)<.8?new V(1,0,0):new V(0,0,1)).normalize();const rings=[];let acc=0;for(let i=0;i<m;i++){p=p.clone().addScaledVector(D_[i],-p.dot(D_[i])).normalize();const q=new V().crossVectors(D_[i],p);if(i)acc+=pts[i].distanceTo(pts[i-1]);const R=[];for(let k=0;k<=N;k++){const a=k/N*6.2832,n=p.clone().multiplyScalar(Math.cos(a)).addScaledVector(q,Math.sin(a));R.push([pts[i].clone().addScaledVector(n,rs[i]),n,k/N,acc])}rings.push(R)}
    for(let i=0;i<m-1;i++)for(let k=0;k<N;k++)for(const [v,n,uu,vv] of [rings[i][k],rings[i][k+1],rings[i+1][k+1],rings[i][k],rings[i+1][k+1],rings[i+1][k]]){W.push(v.x,v.y,v.z);WN.push(n.x,n.y,n.z);WU.push(uu,vv*.22)}};
  const seg=(a,b,ra,rb,N)=>tube([a,b],[ra,rb],N);
  const card=(c,s,dir)=>{let ax=dir?dir.clone():new V(r()-.5,r()-.5,r()-.5).normalize();let t1=new V().crossVectors(ax,new V(0,1,0));if(t1.lengthSq()<1e-3)t1.set(1,0,0);t1.normalize();const t2=new V().crossVectors(ax,t1).normalize();
    const P=[[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,-1,0,0],[1,1,1,1],[-1,1,0,1]];for(const [a,b2,uu,vv] of P){const v=c.clone().addScaledVector(t1,a*s/2).addScaledVector(t2,b2*s/2);L.push(v.x,v.y,v.z);AC.push(c.x,c.y,c.z);LU.push(uu,vv)}};
  if(st.conifer){const Ht=10;seg(new V(0,0,0),new V(0,Ht*.55,0),.28,.16,6);seg(new V(0,Ht*.55,0),new V(0,Ht,0),.16,.03,5);
    const quad=(a,b,c,d)=>{const m=[0,1,2].map(q=>(a[q]+b[q]+c[q]+d[q])/4);for(const [p,uu,vv] of [[a,0,1],[d,0,0],[c,1,0],[a,0,1],[c,1,0],[b,1,1]]){L.push(p[0],p[1],p[2]);AC.push(m[0],m[1],m[2]);LU.push(uu,vv)}},at=(a,q,y)=>[Math.cos(a)*q,y,Math.sin(a)*q];
    // each tier is a skirt of hanging boughs, with some boughs seen from the side to break up the outline
    const lv=st.levels;for(let i=0;i<lv;i++){const t=i/(lv-1),R=st.rad*Math.pow(1-t*.955,.92)*(.92+r()*.16),y=Ht*(st.base+(.945-st.base)*t),drop=st.droop*R+.42,n=Math.round(8-t*3),of=r()*6.283;
      for(let k=0;k<n;k++){const a=of+k/n*6.283+(r()-.5)*.3,hw=Math.PI/n*1.30,r1=R*(.84+r()*.28),yb=y-drop*(.85+r()*.35),yt=y+.42;quad(at(a-hw*.5,R*.10,yt),at(a+hw*.5,R*.10,yt),at(a+hw,r1,yb),at(a-hw,r1,yb))}
      const m=t<.75?5:3;for(let k=0;k<m;k++){const a=of+.5+k/m*6.283+(r()-.5)*.5,r1=R*(1.0+r()*.16),yb=y-drop*(.75+r()*.35),th=.34+.20*R;quad(at(a,0,y+.45),at(a,0,y-.55*th-.2),at(a,r1,yb-th*.55),at(a,r1,yb+th*.45))}}
    for(const a of [.3,1.87]){const w=.34,q=[Math.cos(a)*w,Math.sin(a)*w];quad([-q[0],Ht*.905,-q[1]],[q[0],Ht*.905,q[1]],[q[0]*.12,Ht*1.012,q[1]*.12],[-q[0]*.12,Ht*1.012,-q[1]*.12])}}
  else{const grow=(a,dir,len,rad,depth)=>{const b=a.clone().addScaledVector(dir,len);const mid=a.clone().lerp(b,.5).add(new V((r()-.5)*len*.18,0,(r()-.5)*len*.18));
      if(depth===0)tube([a.clone().add(new V(0,-.25,0)),a.clone().lerp(mid,.10),a.clone().lerp(mid,.32),mid,b],[rad*1.75,rad*1.22,rad,rad*.88,rad*.66],8);else if(depth<3)tube([a,mid,depth===2?mid.clone().lerp(b,.55):b],[rad,rad*.82,rad*.60],depth<2?5:4)
      if(depth>=st.depth){return}
      const n=st.split[0]+(r()*st.split[1]|0);for(let i=0;i<n;i++){const ang=i/n*6.283+r()*1.3,tilt=st.tilt*(.7+r()*.6);const nd=new V(Math.cos(ang)*Math.sin(tilt),Math.cos(tilt),Math.sin(ang)*Math.sin(tilt));nd.lerp(dir,.3).normalize();nd.y+=st.up;nd.normalize();
        grow(depth===0?a.clone().lerp(b,.85+r()*.15):b,nd,len*st.shrink*(.85+r()*.3),rad*.62,depth+1)}};
    grow(new V(0,0,0),new V((r()-.5)*.1,1,(r()-.5)*.1).normalize(),st.trunk,.215,0);
    const [cy,hy,cr]=st.crown,M=[[0,cy+hy*.48,0,cr*.56]];for(let i=1;i<st.n;i++){const a=i*2.39996+r()*.5,lv=(i%3)/2,y=cy-hy*.46+lv*hy*.66+(r()-.5)*.5,d=cr*(.62-.14*lv+(r()-.5)*.12);M.push([Math.cos(a)*d,y,Math.sin(a)*d,cr*(.50+r()*.10)])}
    M.forEach(([mx,my,mz,mr],k)=>{const n=26;for(let i=0;i<n;i++){const y=1-1.72*(i+.5)/n,q=Math.sqrt(Math.max(0,1-y*y)),a=i*2.39996+k,d=new V(Math.cos(a)*q,y,Math.sin(a)*q),p=new V(mx,my,mz).addScaledVector(d,mr*.80);if(M.some(([x2,y2,z2,r2],j)=>j!==k&&Math.hypot(p.x-x2,(p.y-y2)*1.05,p.z-z2)<r2*.70))continue;const n0=L.length;card(p,cr*(.40+r()*.10),d.clone().add(new V((r()-.5)*.95,(r()-.5)*.95,(r()-.5)*.95)).normalize());for(let q2=n0;q2<L.length;q2+=3)LC.push(mx,my,mz)}})}
  // normalise: base at 0, height 1, crown radius 1
  let maxY=0,maxR=0;for(let i=0;i<L.length;i+=3){maxY=Math.max(maxY,L[i+1]);maxR=Math.max(maxR,Math.hypot(L[i],L[i+2]))}
  const fix=(A)=>{for(let i=0;i<A.length;i+=3){A[i]/=maxR;A[i+1]/=maxY;A[i+2]/=maxR}};fix(W);fix(L);fix(AC);
  let cx=0,cy=0,cz=0;const nL=L.length/3;for(let i=0;i<L.length;i+=3){cx+=L[i];cy+=L[i+1];cz+=L[i+2]}cx/=nL;cy/=nL;cz/=nL;
  const LN=[];for(let i=0;i<L.length;i+=3){const n=new V(L[i]-cx,(L[i+1]-cy)*1.4+.30,L[i+2]-cz).normalize();if(st.conifer)n.set(L[i]*1.25,.50,L[i+2]*1.25).normalize();if(LC.length){const m=new V(L[i]-LC[i]/maxR,(L[i+1]-LC[i+1]/maxY)*2.2,L[i+2]-LC[i+2]/maxR).normalize();n.multiplyScalar(.75).addScaledVector(m,.85).normalize()}LN.push(n.x,n.y,n.z)}
  const gw=new THREE.BufferGeometry();gw.setAttribute('position',new THREE.Float32BufferAttribute(W,3));gw.setAttribute('normal',new THREE.Float32BufferAttribute(WN,3));gw.setAttribute('uv',new THREE.Float32BufferAttribute(WU,2));
  const gl=new THREE.BufferGeometry();gl.setAttribute('position',new THREE.Float32BufferAttribute(L,3));gl.setAttribute('normal',new THREE.Float32BufferAttribute(LN,3));gl.setAttribute('uv',new THREE.Float32BufferAttribute(LU,2));
  gl.setAttribute('aC',new THREE.Float32BufferAttribute(AC,3));return {gw,gl,conifer:!!st.conifer,raw:!!st.conifer,mx:new THREE.Vector2(maxR,maxY)}}
function genBush(seed){const r=rand(seed),V=THREE.Vector3,L=[],LU=[],LN=[],AC=[];const card=(c,s,ax)=>{let t1=new V().crossVectors(ax,new V(0,1,0));if(t1.lengthSq()<1e-3)t1.set(1,0,0);t1.normalize();const t2=new V().crossVectors(ax,t1).normalize();for(const [a,b,u,v] of [[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,-1,0,0],[1,1,1,1],[-1,1,0,1]]){const p=c.clone().addScaledVector(t1,a*s/2).addScaledVector(t2,b*s/2);L.push(p.x,Math.max(0,p.y),p.z);AC.push(c.x,c.y,c.z);LU.push(u,v);const n=new V(p.x,(p.y-.35)*1.1+.25,p.z).normalize();LN.push(n.x,n.y,n.z)}};
  for(let i=0;i<30;i++){const y=.12+.86*(i+.5)/30,rr=Math.sqrt(Math.max(0,1-Math.pow(y*1.02,2.6))),a=i*2.39996+r()*.5,d=new V(Math.cos(a)*rr*.72,y*.86,Math.sin(a)*rr*.72);card(d,.80+r()*.25,new V(d.x+(r()-.5)*.5,d.y*.7+(r()-.5)*.4,d.z+(r()-.5)*.5).normalize())}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(L,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(LN,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(LU,2));g.setAttribute('aC',new THREE.Float32BufferAttribute(AC,3));
  const w=new THREE.IcosahedronGeometry(.62,1);w.scale(1,.72,1);w.translate(0,.42,0);const gw=new THREE.BufferGeometry();gw.setAttribute('position',w.attributes.position.clone());gw.setAttribute('normal',w.attributes.normal.clone());gw.setAttribute('uv',w.attributes.uv.clone());return {gw,gl:g,bush:true,mx:new THREE.Vector2(1,1)}}
const SPECIES=[ // crown: [height of its middle, half height, radius], number of leafy masses
  {trunk:3.0,depth:3,split:[3,2],tilt:.95,shrink:.66,up:.05,crown:[6.3,3.3,4.3],n:10},   // oak
  {trunk:3.2,depth:3,split:[3,2],tilt:.62,shrink:.72,up:.20,crown:[6.6,3.9,3.5],n:9},    // maple
  {trunk:3.8,depth:3,split:[3,2],tilt:.75,shrink:.68,up:.15,crown:[7.2,3.9,3.9],n:9},    // sycamore
  {trunk:1.6,depth:3,split:[3,2],tilt:1.0,shrink:.6,up:.02,crown:[4.6,3.6,3.2],n:8},     // magnolia / round
  {conifer:true,levels:12,base:.25,rad:3.1,droop:.34},                      // pine
  {conifer:true,levels:14,base:.13,rad:2.5,droop:.62}];                    // spruce / cedar
/* leaves: rounded crown lighting, light shining through, a little wind, soft edges */
const CARDV=`#ifdef USE_INSTANCING
    {vec2 ks=vec2(length(instanceMatrix[0].xyz)/uMx.x,length(instanceMatrix[1].xyz)/uMx.y);float ku=pow(ks.x*ks.x*ks.y,.3333);transformed=aC+(position-aC)*vec3(ku/ks.x,ku/ks.y,ku/ks.x);}
    #endif
`; // leaves keep their true shape however tall or wide the tree is
function leafDepth(map,mx,raw){const m=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map,alphaTest:.42});m.onBeforeCompile=sh=>{sh.uniforms.uMx={value:mx};sh.vertexShader='uniform vec2 uMx;attribute vec3 aC;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+(raw?'':CARDV))};return m}
function foliage(m,o){m.extensions={derivatives:true};m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU,{uMx:{value:o.mx}});
  sh.vertexShader='uniform float uT;uniform vec2 uMx;attribute vec3 aC;varying vec3 vLN;varying float vHy;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    vHy=position.y;
    ${o.raw?'':CARDV}#ifdef USE_INSTANCING
    {vec4 w0=instanceMatrix*vec4(position,1.);float k=${o.sway||'.05'}*position.y;transformed.x+=sin(uT*1.3+w0.x*.35+w0.y*.6)*k/length(instanceMatrix[0].xyz);transformed.z+=cos(uT*1.1+w0.z*.33+w0.y*.5)*k/length(instanceMatrix[2].xyz);
    vLN=normalize(mat3(instanceMatrix)*normal);}
    #else
    vLN=normal;
    #endif`);
  sh.fragmentShader='#define CHEAPSH\nvarying vec3 vLN;varying float vHy;\n'+sh.fragmentShader.replace('#include <alphatest_fragment>',`{vec2 dx=dFdx(vUv)*512.,dy=dFdy(vUv)*512.;float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));float ed=abs(dot(fn,normalize(vViewPosition)));float a=diffuseColor.a*(1.+lod*.20)*smoothstep(.04,.38,ed)*smoothstep(1.1,3.0,length(vViewPosition));a=(a-.45)/max(fwidth(a),.02)+.5;if(a<.06)discard;diffuseColor.a=clamp(a,0.,1.);diffuseColor.rgb*=mix(.62,1.12,smoothstep(.15,.95,vHy));}`)
    .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(normalize(vLN)+vec3(0.,.18,0.),0.)).xyz);')
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(.62,.70,.26)*(.30+.45*max(0.,-dot(normal,directLight.direction)));`)};return m}
/* photograph each tree once from three sides, for use far away */
let TREEPIC=null;
function treeAtlas(models,maps,bark){const V=3,K=models.length,C=LITE?192:256;const rt=new THREE.WebGLRenderTarget(V*C,K*C,{format:THREE.RGBAFormat,generateMipmaps:true,minFilter:THREE.LinearMipMapLinearFilter,magFilter:THREE.LinearFilter});rt.texture.anisotropy=4;
  const sc=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1.05,1.05,1.05,0,.1,10);cam.position.set(0,0,5);cam.lookAt(0,0,0);
  const mk=(map,wood)=>new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{map:{value:map}},vertexShader:'varying vec2 u;varying vec3 n,p;void main(){u=uv;n=mat3(modelMatrix)*normal;p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
    fragmentShader:'uniform sampler2D map;varying vec2 u;varying vec3 n,p;void main(){vec4 t=texture2D(map,u);'+(wood?'float s=.75+.35*normalize(n).z;gl_FragColor=vec4(t.r*s,1.,.5,1.);':'if(t.a<.42)discard;float s=mix(.50,1.10,smoothstep(-.75,.8,p.z))*mix(.72,1.06,p.y);gl_FragColor=vec4(t.r*s,0.,.5,1.);')+'}'});
  const lm=maps.map(m=>mk(m,false)),wm=mk(bark,true),oc=renderer.getClearColor(new THREE.Color()).clone(),oa=renderer.getClearAlpha(),au=renderer.autoClear,sa=renderer.shadowMap.enabled;renderer.shadowMap.enabled=false;renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,0);renderer.autoClear=false;renderer.clear();
  models.forEach((M,k)=>{for(let v=0;v<V;v++){const G=new THREE.Group();G.add(new THREE.Mesh(M.gw,M.bush?lm[0]:wm),new THREE.Mesh(M.gl,lm[M.conifer?1:0]));if(M.bush)G.children[0].visible=false;G.rotation.y=v*2.1;sc.add(G);rt.viewport.set(v*C,k*C,C,C);rt.scissor.set(v*C,k*C,C,C);rt.scissorTest=true;renderer.setRenderTarget(rt);renderer.clearDepth();renderer.render(sc,cam);sc.remove(G)}});
  rt.scissorTest=false;rt.viewport.set(0,0,V*C,K*C);renderer.setRenderTarget(null);renderer.setClearColor(oc,oa);renderer.autoClear=au;renderer.shadowMap.enabled=sa;TREEPIC={tex:rt.texture,V,K}}
function boardGeo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));g.setAttribute('normal',new THREE.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);return g}
const BOARDV=`attribute vec2 aK;varying vec2 vBu,vBc;varying float vWd;\n`,BOARDP=(shadow)=>`
    vec3 c0=instanceMatrix[3].xyz;float sx=length(instanceMatrix[0].xyz),sy=length(instanceMatrix[1].xyz);
    ${shadow?'vec3 rt=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])),up=normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]));':'vec3 tc=cameraPosition-(c0+vec3(0.,sy*.5,0.));vec3 rt=normalize(vec3(tc.z,0.,-tc.x)),up=normalize(cross(normalize(tc),rt));'}
    up=normalize(mix(vec3(0.,1.,0.),up,.75));float fl=aK.y<0.?-1.:1.;vec3 bb=c0+vec3(0.,sy*.5,0.)+rt*position.x*1.05*sx+up*(position.y*1.05-.5)*sy;
    vBu=vec2((uv.x-.5)*fl+.5,uv.y);vBc=vec2(mod(floor(abs(aK.y)),${3}.),aK.x);`;
function boardMat(){const K=TREEPIC.K,m=new THREE.MeshPhongMaterial({color:0xffffff,specular:0,shininess:1,alphaToCoverage:true});m.extensions={derivatives:true};
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,GU,{tT:{value:TREEPIC.tex}});sh.vertexShader='uniform vec3 sunDir;varying vec3 vBN;\n'+BOARDV+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>${BOARDP(false)}vBN=normalize(rt*position.x*.9+up*(position.y-.45)*1.5+normalize(tc)*.62+vec3(0.,.22,0.));`)
      .replace('#include <project_vertex>','vec4 mvPosition=viewMatrix*vec4(bb,1.);gl_Position=projectionMatrix*mvPosition;').replace('#include <worldpos_vertex>','vec4 worldPosition=vec4(bb+sunDir*sx*1.25,1.);');
    sh.fragmentShader='#define CHEAPSH\nuniform sampler2D tT;varying vec2 vBu,vBc;varying vec3 vBN;\n'+sh.fragmentShader.replace('#include <color_fragment>',`vec2 bu=(vBc+clamp(vBu,.004,.996))/vec2(3.,${K}.);vec4 bt=texture2D(tT,bu);float bl=0.;{vec2 q=fwidth(vBu)*256.;bl=max(0.,log2(max(q.x,q.y)));}float ba=bt.a*(1.+bl*.16);ba=(ba-.42)/max(fwidth(ba),.02)+.5;if(ba<.06)discard;diffuseColor.a=clamp(ba,0.,1.);
      diffuseColor.rgb=mix(vColor*pow(bt.r/max(bt.a,.2),1.5)*1.45,vec3(.105,.080,.058)*bt.r*1.6,smoothstep(.3,.8,bt.g/max(bt.a,.2)));`)
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(vBN,0.)).xyz);')
      .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(.62,.70,.26)*(.26+.4*max(0.,-dot(normal,directLight.direction)));')};
  m.vertexColors=false;return m}
function boardDepth(){const m=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});m.onBeforeCompile=sh=>{sh.uniforms.tT={value:TREEPIC.tex};sh.vertexShader=BOARDV+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+BOARDP(true)).replace('#include <project_vertex>','vec4 mvPosition=viewMatrix*vec4(bb,1.);gl_Position=projectionMatrix*mvPosition;');
    sh.fragmentShader='uniform sampler2D tT;varying vec2 vBu,vBc;\n'+sh.fragmentShader.replace('#include <alphatest_fragment>',`if(texture2D(tT,(vBc+vBu)/vec2(3.,${TREEPIC.K}.)).a<.4)discard;`)};return m}
/* things measured from the air can land on a street or a path: slide them to the verge, or leave them out */
function toVerge(x,y,gap){padLift(x,y);for(let it=0;it<4;it++){let w=null,wd=0;for(const s of PVG[Math.floor(x/20)+','+Math.floor(y/20)]||[]){const dx=s[2]-s[0],dy=s[3]-s[1],l=dx*dx+dy*dy||1,t=clamp(((x-s[0])*dx+(y-s[1])*dy)/l,0,1),qx=s[0]+dx*t-x,qy=s[1]+dy*t-y,d=Math.hypot(qx,qy),need=s[4]+gap-d;if(need>wd){wd=need;w=[qx,qy,d,dx,dy,l]}}if(!w)break;if(it===3)return null;if(w[2]>.05){x-=w[0]/w[2]*(wd+.05);y-=w[1]/w[2]*(wd+.05)}else{const l=Math.sqrt(w[5]);x+=-w[4]/l*(wd+.05);y+=w[3]/l*(wd+.05)}}
  for(const i of near(x,y))if(pip(x,y,solids[i].f))return null;return [x,y]}
let DZ=null;function byDoor(x,y,small){if(!DZ){DZ={};for(const b of D.buildings)for(const d of b.dr||[]){const p=d[4]==='P'||d[4]==='T',k=Math.floor(d[0]/16)+','+Math.floor(d[1]/16);(DZ[k]=DZ[k]||[]).push([d[0],d[1],d[2],d[3],p?d[5]/2+.5:d[4]==='G'?3.9:d[5]/2+.55,p?3.4:0,d[4]==='G'?6:p?6.5:4.2])}}
  const a=Math.floor(x/16),c=Math.floor(y/16);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)for(const d of DZ[(a+i)+','+(c+j)]||[]){const dx=x-d[0],dy=y-d[1],o=dx*d[2]+dy*d[3],s=Math.abs(-dx*d[3]+dy*d[2]);if(o>-1.5&&((o<d[5]&&s<d[4]+.6)||(small&&o<d[6]&&s<Math.min(d[4],2.6))))return true}return false}
function buildTrees(){
  const t=D.ltrees||[],n=t.length/4,r=rand(5),c=new THREE.Color();
  const GREEN=['#5a7038','#647a3c','#4f6735','#6e8141','#5c6d3a'],FALL=['#a5682f','#92502d','#b0903f','#9a6032','#a87a35'],PINE=['#3f5a3a','#38523a','#4a6340'];
  for(let i=0;i<n;i++){let x=t[4*i],y=t[4*i+1];const ht=t[4*i+2],rad=t[4*i+3],h=hash(x,y),hh=hash(y,x),vg=toVerge(x,y,h>=.7||rad<ht*.17?Math.min(2.6,rad*.5):.7);if(!vg)continue;[x,y]=vg;if(byDoor(x,y,ht<7))continue;const kd=rad<ht*0.17&&h<.5?2:h<.7?0:1,sp=kd===0?(hh<.4?0:hh<.7?1:2):kd===1?(hh<.45?3:hh<.7?1:5):(hh<.6?4:5);
    const fall=sp<3&&r()<.22,pal=sp>=4?PINE:fall?FALL:GREEN,tint=col(pal[(r()*pal.length)|0]);tint.multiplyScalar(.85+r()*.32);TREES.list.push({x,y,gy:H(x,y)-.15,ht,rad:sp>=4?clamp(rad,ht*.15,ht*.29):rad,ry:r()*6.28,sp,c:tint,v:(r()*3|0)+.5,f:r()<.5?-1:1})}
  const sh=D.props&&D.props.shrubs||[];for(let i=0;i<sh.length;i+=2){const s=.7+r()*.55,vg=toVerge(sh[i],sh[i+1],.55);if(!vg)continue;const [x,y]=vg;if(byDoor(x,y,true))continue;TREES.list.push({x,y,gy:H(x,y)-.05,ht:s*1.18,rad:s*.95,ry:r()*6.28,sp:6,c:col(['#4d6335','#455b31','#566c3a','#61713d'][(r()*4)|0]).multiplyScalar(.9+r()*.25),v:(r()*3|0)+.5,f:r()<.5?-1:1,sm:1})}
  const cap=LITE?220:650;TREES.cap=cap;const lt=[leafTex(0),leafTex(1)],bark=barkTex(),models=SPECIES.map((st,k)=>genTree(77+k*13,st));models.push(genBush(5));
  treeAtlas(models,lt,bark);
  const woodM=new THREE.MeshLambertMaterial({map:bark}),coreM=new THREE.MeshLambertMaterial({color:col('#2c3a20')});
  models.forEach(g=>{const cp=g.bush?(LITE?120:420):cap,lm=foliage(new THREE.MeshPhongMaterial({map:lt[g.conifer?1:0],specular:0,shininess:1,side:THREE.DoubleSide,alphaToCoverage:true}),{sway:g.bush?'.015':g.conifer?'.05':'.09',mx:g.mx,raw:g.raw});
    const w=inst(g.gw,g.bush?coreM:woodM,cp),l=inst(g.gl,lm,cp);l.customDepthMaterial=leafDepth(lm.map,g.mx,g.raw);
    l.setColorAt(0,c.set(0xffffff));const N={w,l,cap:cp,n:0,b:0};for(const m of [w,l]){m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);Object.defineProperty(m,'count',{configurable:true,get:()=>SHP?N.b:N.n,set(){}});m.visible=false;NOFAR.push(m)}TREES.near.push(N)});
  // woods beyond the edge of the map, so the campus does not end in a bare plane
  const L=TREES.list.slice(),N0=L.length;{const q=rand(91),[x0,y0,x1,y1]=B;let k=0,want=LITE?1800:5200,tr=0;while(k<want&&tr++<60000){const e=35+Math.pow(q(),1.7)*1900,a=q()*6.283,bx=Math.cos(a)*(((x1-x0)/2)+e)*1.12,by=Math.sin(a)*(((y1-y0)/2)+e)*1.12,x=(x0+x1)/2+bx,y=(y0+y1)/2+by;if(x>x0-20&&x<x1+20&&y>y0-20&&y<y1+20)continue;if(hash(Math.floor(x/70),Math.floor(y/70))<.42)continue;const g=Hfar(x,y);if(g<1.2)continue;const big=1+Math.min(1.1,e/1500),ht=(10+q()*9)*big,sp=q()<.2?4+(q()*2|0):(q()*4)|0,pal=sp>=4?PINE:q()<.16?FALL:GREEN;L.push({x,y,gy:g-.3,ht,rad:ht*(.38+q()*.2)*(sp>=4?.62:1.1),sp,c:col(pal[(q()*pal.length)|0]).multiplyScalar(.8+q()*.3),v:(q()*3|0)+.5,f:1});k++}}
  const geo=()=>{const g=boardGeo(),K=new Float32Array(L.length*2);L.forEach((o,i)=>{K[2*i]=o.sp;K[2*i+1]=o.v*o.f});g.setAttribute('aK',new THREE.InstancedBufferAttribute(K,2));return g};
  const F=new THREE.InstancedMesh(geo(),boardMat(),L.length);F.receiveShadow=true;F.castShadow=false;F.frustumCulled=false;L.forEach((o,i)=>{setM(F,i,o.x,o.gy,-o.y,0,o.rad,o.ht,o.rad);F.setColorAt(i,o.c)});F.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(F);TREES.far=F;TREES.saved=F.instanceMatrix.array.slice(0,N0*16);TREES.list.forEach((o,i)=>o.i=i);
  // the same pictures throw the campus-wide shadows
  const Cc=new THREE.InstancedMesh(geo(),new THREE.MeshBasicMaterial(),N0);Cc.castShadow=true;Cc.frustumCulled=false;Cc.customDepthMaterial=boardDepth();Cc.instanceMatrix.array.set(TREES.saved);Cc.visible=false;scene.add(Cc);FARCAST.push(Cc)}
function updateTreeLOD(fx,fy){
  if(!TREES.far)return;const R=LITE?70:88,R2=R*R,Rs=LITE?1600:3600;
  const cand=[];for(const tr of TREES.list){const d=(tr.x-fx)**2+(tr.y-fy)**2;if(d<(tr.sm?Rs:R2))cand.push([d,tr])}
  cand.sort((a,b)=>a[0]-b[0]);const pick=new Set(),k=TREES.near.map(()=>0);let big=0;
  for(const [,tr] of cand){const N=TREES.near[tr.sp];if(k[tr.sp]>=N.cap||(!tr.sm&&big>=TREES.cap))continue;k[tr.sp]++;if(!tr.sm)big++;tr.d2=(tr.x-fx)**2+(tr.y-fy)**2;pick.add(tr)}
  const F=TREES.far;let dirty=false;for(const tr of TREES.used)if(!pick.has(tr)){F.instanceMatrix.array.set(TREES.saved.subarray(tr.i*16,tr.i*16+16),tr.i*16);dirty=true}
  for(const tr of pick)if(!TREES.used.has(tr)){F.setMatrixAt(tr.i,ZERO);dirty=true}
  if(!dirty&&pick.size===TREES.used.size)return;F.instanceMatrix.needsUpdate=true;TREES.used=pick;k.fill(0);const kb=k.map(()=>0);
  for(const tr of pick){const N=TREES.near[tr.sp],q=k[tr.sp]++;if(tr.d2<SHR*SHR)kb[tr.sp]=q+1;setM(N.w,q,tr.x,tr.gy,-tr.y,tr.ry,tr.rad,tr.ht,tr.rad);setM(N.l,q,tr.x,tr.gy,-tr.y,tr.ry,tr.rad,tr.ht,tr.rad);N.l.setColorAt(q,_tc.copy(tr.c).multiplyScalar(1.45))}
  TREES.near.forEach((N,s2)=>{N.n=k[s2];N.b=kb[s2];N.w.visible=N.l.visible=N.n>0;N.w.castShadow=N.l.castShadow=N.b>0;N.w.instanceMatrix.updateRange.count=N.l.instanceMatrix.updateRange.count=N.n*16;N.w.instanceMatrix.needsUpdate=N.l.instanceMatrix.needsUpdate=N.n>0;if(N.l.instanceColor)N.l.instanceColor.needsUpdate=true})}
const _tc=new THREE.Color();
let beacons=[];
function buildBeacons(){const geo=new THREE.CylinderGeometry(1.4,3.2,140,16,1,true);const bc=document.createElement('canvas');bc.width=4;bc.height=128;const bg=bc.getContext('2d'),gr=bg.createLinearGradient(0,0,0,128);gr.addColorStop(0,'#000');gr.addColorStop(.55,'#595959');gr.addColorStop(1,'#fff');bg.fillStyle=gr;bg.fillRect(0,0,4,128);const bt=new THREE.CanvasTexture(bc);
  D.landmarks.forEach(l=>{const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:col('#ff8200'),alphaMap:bt,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide,fog:false}));m.position.set(l.x,H(l.x,l.y)+70,-l.y);m.renderOrder=90;scene.add(m);beacons.push(m)});refreshBeacons()}
function refreshBeacons(){if(!D)return;D.landmarks.forEach((l,i)=>{beacons[i].visible=!document.body.classList.contains('photo')&&(!visited.has(l.n)||target===i)})}

/* ---------- people, traffic, boats, game day ---------- */
const routeCache={};
function route(ri){if(routeCache[ri])return routeCache[ri];const f=densify(D.roads[ri][1],4),n=f.length/2,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(f[2*i]-f[2*i-2],f[2*i+1]-f[2*i-1]));return routeCache[ri]={f,cum,len:cum[n-1],w:D.rw[D.roads[ri][0]]}}
function along(R,s,st){let k=st.k||0;const c=R.cum;while(k<c.length-2&&c[k+1]<s)k++;while(k>0&&c[k]>s)k--;st.k=k;const t=(s-c[k])/((c[k+1]-c[k])||1);const f=R.f;const ax=f[2*k],ay=f[2*k+1],bx=f[2*k+2],by=f[2*k+3];return [ax+(bx-ax)*t,ay+(by-ay)*t,bx-ax,by-ay]}
/* rounded shapes for people, cars and buses */
function rgeo(w,h,d,r,s){r=Math.min(r,w/2-1e-4,h/2-1e-4,d/2-1e-4);s=s||2;const g=new THREE.BoxGeometry(w,h,d,s,s,s),P=g.attributes.position,N=g.attributes.normal,ix=w/2-r,iy=h/2-r,iz=d/2-r,mp=(v,H0,i)=>{const t=v/H0;return Math.abs(t)>.999?Math.sign(t)*H0:Math.sign(t)*(i+(Math.abs(t)*(H0)>i?(Math.abs(t)*H0-i):0))*(Math.abs(t)*H0>i?1:Math.abs(t)*H0/Math.max(i,1e-6))};
  for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i),cx=clamp(x,-ix,ix),cy=clamp(y,-iy,iy),cz=clamp(z,-iz,iz);let nx=x-cx,ny=y-cy,nz=z-cz;const l=Math.hypot(nx,ny,nz);if(l<1e-6)continue;nx/=l;ny/=l;nz/=l;P.setXYZ(i,cx+nx*r,cy+ny*r,cz+nz*r);N.setXYZ(i,nx,ny,nz)}return g}
function mergeC(list){let n=0;const gs=list.map(([g,c])=>{const x=g.index?g.toNonIndexed():g;n+=x.attributes.position.count;return [x,c]}),P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3);let o=0;for(const [g,c] of gs){const k=g.attributes.position.count;P.set(g.attributes.position.array,o*3);N.set(g.attributes.normal.array,o*3);for(let i=0;i<k;i++){C[3*(o+i)]=c[0];C[3*(o+i)+1]=c[1];C[3*(o+i)+2]=c[2]}o+=k}const r=new THREE.BufferGeometry();r.setAttribute('position',new THREE.BufferAttribute(P,3));r.setAttribute('normal',new THREE.BufferAttribute(N,3));r.setAttribute('color',new THREE.BufferAttribute(C,3));return r}
const warp=(g,f)=>{const P=g.attributes.position;for(let i=0;i<P.count;i++){const v=f(P.getX(i),P.getY(i),P.getZ(i));P.setXYZ(i,v[0],v[1],v[2])}return g},WHT=[1,1,1];
/* side outline pulled across the width with softened edges; z runs forward */
function sideShape(pts,w,bev,tum){const s=new THREE.Shape();pts.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:w-2*bev,bevelEnabled:bev>0,bevelSize:bev,bevelThickness:bev,bevelSegments:2,curveSegments:4});g.translate(0,0,-(w-2*bev)/2);const P=g.attributes.position,N=g.attributes.normal;for(let i=0;i<P.count;i++){const z=P.getX(i),y=P.getY(i),x=-P.getZ(i),k=tum?1-Math.max(0,y-tum[0])*tum[1]:1;P.setXYZ(i,x*k,y,z);const nz=N.getX(i),ny=N.getY(i),nx=-N.getZ(i);N.setXYZ(i,nx,ny,nz)}return g}
function carGeos(){const arch=(z)=>new THREE.CylinderGeometry(.43,.43,1.865,16).rotateZ(Math.PI/2).translate(0,.36,z);
  const body=sideShape([[-2.12,.27],[-2.2,.52],[-2.17,.84],[-1.95,.95],[-1.2,.99],[.8,1.0],[1.25,.95],[2.0,.83],[2.2,.66],[2.2,.36],[2.08,.25]],1.84,.07,[.6,.10]);
  const b=mergeC([[body,WHT],[arch(1.35),[.03,.03,.03]],[arch(-1.35),[.03,.03,.03]],[new THREE.BoxGeometry(1.70,.12,4.36).translate(0,.30,0),[.05,.05,.05]],[new THREE.BoxGeometry(1.1,.14,.05).translate(0,.52,2.255),[.04,.04,.04]],[new THREE.BoxGeometry(.5,.13,.03).translate(0,.62,-2.255),[.7,.7,.7]],[new THREE.BoxGeometry(.17,.12,.10).translate(.98,1.02,.62),WHT],[new THREE.BoxGeometry(.17,.12,.10).translate(-.98,1.02,.62),WHT]]).translate(0,-.72,0);
  const cab=sideShape([[-1.68,.95],[-1.15,1.41],[.02,1.43],[.92,.97]],1.66,.05,[.95,.34]).translate(0,-1.36,0);
  const roof=mergeC([[sideShape([[-1.2,1.385],[-1.08,1.455],[-.02,1.475],[.12,1.40]],1.43,.03,null),WHT],[new THREE.BoxGeometry(1.60,.44,.09).translate(0,1.17,-.42),WHT],...[-1,1].map(q=>[new THREE.BoxGeometry(.06,.58,.06).rotateX(-1.06).translate(q*.70,1.19,.50),WHT]),...[-1,1].map(q=>[new THREE.BoxGeometry(.06,.62,.11).rotateX(.86).translate(q*.70,1.18,-1.42),WHT])]);
  const wh=mergeC([[new THREE.CylinderGeometry(.35,.35,.23,18).rotateZ(Math.PI/2),[.035,.035,.035]],[new THREE.CylinderGeometry(.21,.21,.25,12).rotateZ(Math.PI/2),[.42,.43,.45]],[new THREE.CylinderGeometry(.06,.06,.27,8).rotateZ(Math.PI/2),[.1,.1,.1]]]);return {body:b,cab,roof,wh}}
const PEOPLE=[],PM={},MAXP=520;
function buildPeople(){
  const mk=(g,n)=>{const m=inst(g,new THREE.MeshLambertMaterial({color:0xffffff,vertexColors:!!g.attributes.color}),n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return m};
  const legG=mergeC([[warp(rgeo(.17,.84,.19,.08),(x,y,z)=>[x*(1.02+y*.32),y-.41,z*(1.0+y*.34)]),WHT],[rgeo(.115,.10,.27,.045).translate(0,-.85,.045),[.06,.06,.065]]]),armG=warp(rgeo(.125,.36,.14,.06),(x,y,z)=>[x,y-.16,z]),foreG=mergeC([[warp(rgeo(.085,.30,.095,.04),(x,y,z)=>[x,y-.44,z+.02]),WHT],[rgeo(.085,.11,.10,.04).translate(0,-.62,.035),WHT]]);
  PM.torso=mk(warp(rgeo(.46,.66,.25,.10,3),(x,y,z)=>[x*(.90+y*.30),y-.01,z*(.98+y*.16)]),MAXP);
  PM.head=mk(mergeC([[new THREE.SphereGeometry(.128,9,7).scale(.94,1.18,1.04).translate(0,.02,0),WHT],[new THREE.CylinderGeometry(.052,.062,.12,6).translate(0,-.16,-.01),WHT],[new THREE.BoxGeometry(.03,.05,.03).translate(0,.0,.134),WHT]]),MAXP);PM.hair=mk(warp(new THREE.SphereGeometry(.145,9,5,0,6.2832,0,1.75).scale(.97,1.1,1.06),(x,y,z)=>[x,y-.155+(z>.06?.045:0),z-.012]),MAXP);
  PM.foreL=mk(foreG,MAXP);PM.foreR=mk(foreG,MAXP);PM.pack=mk(mergeC([[rgeo(.30,.44,.16,.07).translate(0,0,-.20),WHT],[rgeo(.22,.17,.07,.03).translate(0,-.08,-.29),[.8,.8,.8]],[new THREE.BoxGeometry(.04,.44,.28).translate(-.13,.02,-.01),[.7,.7,.7]],[new THREE.BoxGeometry(.04,.44,.28).translate(.13,.02,-.01),[.7,.7,.7]]]),MAXP);
  PM.legL=mk(legG,MAXP);PM.legR=mk(legG,MAXP);PM.armL=mk(armG,MAXP);PM.armR=mk(armG,MAXP);
  const r=rand(41),SH=['#ff8200','#ff8200','#ff8200','#f4f4f4','#58595b','#1f2a44','#7a2e2e','#3a6b8c','#2e6b3a','#e0c060'],PA=['#2f3e5c','#3d5a80','#2a2a2a','#c8b58e','#6b6f74','#9aa2ab'],SK=['#f3d5bd','#e0b48f','#c68e62','#8d5a3b','#5c3a24'],HA=['#1d1a18','#5a3a22','#d8b46a','#a8482a','#2b2420'];
  const c=new THREE.Color();
  for(let i=0;i<MAXP;i++){const p={i,ri:-1,s:0,dir:1,sp:1.1+r()*0.6,off:(r()-.5)*1.1,ph:r()*6,st:{},on:false,x:0,y:0,h:0,stat:false};PEOPLE.push(p);
    const sh=col(SH[(r()*SH.length)|0]),pa=col(PA[(r()*PA.length)|0]),sk=col(SK[(r()*SK.length)|0]),ha=col(HA[(r()*HA.length)|0]);
    PM.torso.setColorAt(i,sh);PM.armL.setColorAt(i,sh);PM.armR.setColorAt(i,sh);PM.legL.setColorAt(i,pa);PM.legR.setColorAt(i,pa);PM.head.setColorAt(i,sk);PM.foreL.setColorAt(i,sk);PM.foreR.setColorAt(i,sk);PM.hair.setColorAt(i,ha);p.pk=hash(i,3)<.45;PM.pack.setColorAt(i,col(['#2f3a46','#3a3a3a','#7a2e2e','#FF8200','#4b5a3a','#2a4365'][i%6]));for(const k in PM)PM[k].setMatrixAt(i,ZERO)}
  for(const k in PM)PM[k].instanceColor.needsUpdate=true;
}
let tents=null,TENTS=[];
function buildTents(){if(!NEY)return;const fc=D.special.neyland.field,r=rand(17),T2=[];const tr=D.ltrees||[];
  for(let i=0;i<tr.length&&T2.length<80;i+=4){const d=Math.hypot(tr[i]-fc[0],tr[i+1]-fc[1]);if(d<150||d>720||r()>.5)continue;const a=r()*6.28,x=tr[i]+Math.cos(a)*5,y=tr[i+1]+Math.sin(a)*5;if(blocked(x,y,2.4)||H(x,y)<0.8)continue;if(T2.some(t=>Math.hypot(t[0]-x,t[1]-y)<7))continue;T2.push([x,y,r()*1.5])}
  TENTS=T2;const n=T2.length;const canopy=inst(new THREE.ConeGeometry(2.6,1.1,4),new THREE.MeshLambertMaterial({color:0xffffff}),n),legs=inst(new THREE.CylinderGeometry(.04,.04,2.2,4),new THREE.MeshLambertMaterial({color:col('#d8d8d8')}),n*4);
  T2.forEach(([x,y,a],i)=>{const g=H(x,y);setM(canopy,i,x,g+2.75,-y,a+Math.PI/4);canopy.setColorAt(i,col(i%2?'#ff8200':'#f4f4f4'));for(let k=0;k<4;k++){const b=a+k*Math.PI/2+Math.PI/4,lx=x+Math.cos(b)*1.75,ly=y+Math.sin(b)*1.75;setM(legs,i*4+k,lx,H(lx,ly)+1.1,-ly)}});
  canopy.instanceColor.needsUpdate=true;tents=[canopy,legs];tents.forEach(m=>m.visible=false)}
const _b=new THREE.Matrix4(),_l=new THREE.Matrix4(),_r=new THREE.Matrix4();
function partM(mesh,i,tx,ty,rx){_l.makeRotationX(rx);_l.setPosition(tx,ty,0);_r.multiplyMatrices(_b,_l);mesh.setMatrixAt(i,_r)}
/* ---------- streets and footpaths as connected networks: cars and walkers follow them from piece to piece ---------- */
const NETS={},_ey=new THREE.Euler(0,0,0,'YXZ');
function netOf(kind){if(NETS[kind])return NETS[kind];const E=(D.props.net||{})[kind]||[],adj=[],pick=[];let tot=0;
  E.forEach((e,i)=>{(adj[e[0]]=adj[e[0]]||[]).push(i);if(e[1]!==e[0])(adj[e[1]]=adj[e[1]]||[]).push(i);const f=e[4];let L=0;for(let k=2;k<f.length;k+=2)L+=Math.hypot(f[k]-f[k-2],f[k+1]-f[k-1]);e.len=L;tot+=L;pick.push(tot)});
  return NETS[kind]={E,adj,pick,tot,kind}}
/* one piece as a line of points in travel order, moved to the right by off */
function laneLine(e,dir,off){const f=e[4],n=f.length/2,o=[];let px=0,py=0;for(let i=0;i<n;i++){const k=dir>0?i:n-1-i;o.push([f[2*k],f[2*k+1]])}
  const r=[];for(let i=0;i<n;i++){const a=o[Math.max(0,i-1)],b=o[i],c=o[Math.min(n-1,i+1)];let ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1];const lu=Math.hypot(ux,uy)||1,lv=Math.hypot(vx,vy)||1;ux/=lu;uy/=lu;vx/=lv;vy/=lv;if(i===0){ux=vx;uy=vy}if(i===n-1){vx=ux;vy=uy}
    const mx=ux+vx,my=uy+vy,m=Math.hypot(mx,my);if(m<.2){r.push([b[0]+uy*off,b[1]-ux*off],[b[0]+vy*off,b[1]-vx*off]);continue}const k=off/Math.max(.5,m/2);r.push([b[0]+my/m*k,b[1]-mx/m*k])}
  return r}
function lineLen(p){let L=0;for(let i=1;i<p.length;i++)L+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return L}
function trimEnd(p,d){p=p.slice();while(p.length>2){const a=p[p.length-2],b=p[p.length-1],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l>d)break;d-=l;p.pop()}const a=p[p.length-2],b=p[p.length-1],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,t=Math.max(.02,1-d/l);p[p.length-1]=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];return p}
const trimStart=(p,d)=>trimEnd(p.slice().reverse(),d).reverse();
const endDir=p=>{const b=p[p.length-1];let i=p.length-2;while(i>0&&Math.hypot(b[0]-p[i][0],b[1]-p[i][1])<4)i--;const a=p[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/l,(b[1]-a[1])/l]};
const startDir=p=>{const d=endDir(p.slice().reverse());return [-d[0],-d[1]]};
const laneOff=(N,m,e)=>N.kind==='foot'?m.off*Math.min(1,e[2]/2.4):e[3]?(e[2]>=10?(m.i%2?1:-1)*e[2]/4:0):e[2]/4;
function push(m,x,y,br){const n=m.P.length;if(n){const q=m.P[n-1],l=Math.hypot(x-q[0],y-q[1]);if(l<.05)return;m.P.push([x,y,q[2]+l,br])}else m.P.push([x,y,0,br])}
/* pick the next piece at the end of this one and join the two with a round turn */
function goOn(N,m){const e=N.E[m.e],node=m.d>0?e[1]:e[0],A=m.cur,da=endDir(A);let best=null,W=0;const foot=N.kind==='foot';
  for(const pass of [0,1]){for(const i of N.adj[node]||[]){const q=N.E[i];if(i===m.e&&q[0]!==q[1])continue;for(const d of q[0]===q[1]?[1,-1]:[q[0]===node?1:-1]){if(!foot&&q[3]&&q[3]!==d)continue;const L=laneLine(q,d,laneOff(N,m,q)),s=startDir(L),dot=da[0]*s[0]+da[1]*s[1];if(!pass&&dot<(foot?-.9:-.6))continue;
      const w=Math.exp((dot-1)*(foot?1:1.9))*(foot?1:q[2]/8);W+=w;if(Math.random()*W<w)best={i,d,L,s,dot,w:q[2]}}}if(best)break}
  if(!best){if(!foot){for(const p of A)push(m,p[0],p[1],e[5]);m.end=true;return}const q=e,L=laneLine(q,-m.d,laneOff(N,m,q));best={i:m.e,d:-m.d,L,s:startDir(L),dot:-1,w:q[2]}}
  const turn=1-best.dot,la=lineLen(A),lb=lineLen(best.L);let T=foot?.35+Math.min(1,turn)*.8:turn<.06?1.5:2.5+Math.max(e[2],best.w)/2*Math.min(1,turn*1.6);const ta=Math.min(T,la*.45),tb=Math.min(T,lb*.45);
  const a=trimEnd(A,ta),b=trimStart(best.L,tb);for(const p of a)push(m,p[0],p[1],e[5]);const br=e[5]||N.E[best.i][5];
  const p=a[a.length-1],q=b[0],u=endDir(a),v=startDir(b),g=Math.hypot(q[0]-p[0],q[1]-p[1]),h=g*(best.dot<-.6?.9:.38+.12*Math.min(1,turn)),n=Math.max(3,Math.min(14,Math.ceil(g/(foot?.25:1))));
  for(let k=1;k<=n;k++){const t=k/n,z=1-t,c0=z*z*z,c1=3*z*z*t,c2=3*z*t*t,c3=t*t*t;push(m,c0*p[0]+c1*(p[0]+u[0]*h)+c2*(q[0]-v[0]*h)+c3*q[0],c0*p[1]+c1*(p[1]+u[1]*h)+c2*(q[1]-v[1]*h)+c3*q[1],br)}
  m.e=best.i;m.d=best.d;m.cur=b}
function follow(N,m,ahead){let g=0;while(!m.end&&(m.P.length<2||m.P[m.P.length-1][2]<m.s+ahead)&&g++<40)goOn(N,m);
  if(m.P.length>60&&m.h>40){m.P.splice(0,m.h-4);m.h=4}}
function at(m,s,o){const P=m.P,n=P.length;let k=clamp(m.h,0,n-2);while(k<n-2&&P[k+1][2]<s)k++;while(k>0&&P[k][2]>s)k--;const a=P[k],b=P[k+1],t=clamp((s-a[2])/((b[2]-a[2])||1),0,1);o[0]=a[0]+(b[0]-a[0])*t;o[1]=a[1]+(b[1]-a[1])*t;o[2]=k;o[3]=a[3]||b[3];return o}
const _a0=[0,0,0],_a1=[0,0,0];
/* put a mover on a random piece between r0 and r1 metres from the viewer */
function dropOn(N,m,r0,r1,rnd){const c=mode==='title'?camT:camera.position;let e=0,x=0,y=0,u=.5;for(let k=0;k<40;k++){const v=rnd()*N.tot;let a=0,b=N.pick.length-1;while(a<b){const q=(a+b)>>1;if(N.pick[q]<v)a=q+1;else b=q}e=a;const f=N.E[e][4];u=rnd();const i=2*Math.min(f.length/2-2,Math.floor(u*(f.length/2-1)));x=(f[i]+f[i+2])/2;y=(f[i+1]+f[i+3])/2;const d=Math.hypot(x-c.x,y+c.z);if(N.E[e][5]||N.E[e].len<8)continue;if(d>r0&&d<r1)break}
  const q=N.E[e];m.e=e;m.d=q[3]||(rnd()<.5?1:-1);m.cur=laneLine(q,m.d,laneOff(N,m,q));m.P=[];m.h=0;m.end=false;m.s=0;goOn(N,m);if(m.P.length<2){m.end=true;m.P.push([m.P[0][0]+.1,m.P[0][1],.1])}m.s=Math.min(rnd()*q.len*.8,m.P[m.P.length-1][2]*.8);follow(N,m,30);at(m,m.s,_a0);m.h=_a0[2];m.x=_a0[0];m.y=_a0[1];m.gy=H(m.x,m.y);m.hd=null;m.stuck=0}
const farOff=(m,R)=>{const c=mode==='title'?camT:camera.position;return Math.hypot(m.x-c.x,m.y+c.z)>R};
let OBS=[];
/* everything on the road that a driver has to wait for */
function gather(){OBS.length=0;for(const c of CARS)if(c.on)OBS.push(c);for(const b of BUSES)if(b.on)OBS.push(b)}
function roadClear(m,x,y,fx,fy,front,half){m.tick=((m.tick===undefined?m.i:m.tick)+1)%4;if(m.tick&&m.rc!==undefined)return m.rc;return m.rc=lookAhead(m,x,y,fx,fy,front,half)}
function lookAhead(m,x,y,fx,fy,front,half){let want=1e9;m.blk=null;if(!(m.free>0))for(const o of OBS){if(o===m)continue;const dx=o.x-x,dy=o.y-y;if(dx*dx+dy*dy>1200)continue;const dot=(o.fx||0)*fx+(o.fy||0)*fy,ah=dx*fx+dy*fy,sd=Math.abs(dx*fy-dy*fx),ol=o.half||2.3;
      if(dot>.35){if(ah>0&&sd<1.7){const g=ah-ol-front,w=g<2?0:(g-2)*.9+(o.v||0)*.6;if(w<want){want=w;m.blk=o}}}
      else if(dot>-.6&&ah>0&&ah<front+9&&sd<ol+1.2&&(o.i+(o.half?100:0))>(m.i+(m.half?100:0)))want=Math.min(want,ah<front+6?0:3)}
  for(const p of PEOPLE){if(!p.on||p.k===undefined||p.k<0)continue;const dx=p.x-x,dy=p.y-y,ah=dx*fx+dy*fy;if(ah<front-.5||ah>front+11)continue;const sd=Math.abs(dx*fy-dy*fx);if(sd<half+.7)want=Math.min(want,Math.max(0,(ah-front-2.5)*1.1))}
  const dx=pl.x-x,dy=pl.y-y,ah=dx*fx+dy*fy,sd=Math.abs(dx*fy-dy*fx);if(ah>0&&ah<front+8&&sd<half+1.2)want=0;
  return want}
function assignPeople(){const N=netOf('foot'),n=!S.life||!N.E.length?0:S.quality==='high'?95:50,r=rand(77);
  PEOPLE.forEach((p,i)=>{p.on=i<n;if(!p.on)return;p.off=.18+hash(i,9)*.55;p.v=p.sp;dropOn(N,p,4,250,r)});
  for(const k in PM){for(let i=0;i<MAXP;i++)PM[k].setMatrixAt(i,ZERO);PM[k].instanceMatrix.needsUpdate=true}
  if(CRP)CRP.t=0}
const turnTo=(a,b,k)=>{let d=(b-a)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return a+d*k};
function updatePeople(dt){
  if(!PM.torso)return;const N=netOf('foot');CRP=CRP||crew(PM,MAXP,['pack','foreL','foreR']);
  for(const p of PEOPLE){if(!p.on)continue;if(farOff(p,285)){dropOn(N,p,130,265,Math.random);if(CRP)p.k=-1}}
  muster(CRP,PEOPLE,260,95,dt);
  for(const p of PEOPLE){if(!p.on)continue;
    follow(N,p,3);at(p,p.s+.9,_a1);const dx=pl.x-p.x,dy=pl.y-p.y,near=dx*dx+dy*dy<1.7&&dx*(_a1[0]-p.x)+dy*(_a1[1]-p.y)>0;
    p.v+=((near?0:p.sp)-p.v)*Math.min(1,dt*7);p.s+=p.v*dt;at(p,p.s,_a0);p.h2=p.h=_a0[2];p.x=_a0[0];p.y=_a0[1];
    at(p,p.s+.45,_a1);let hx=_a1[0]-p.x,hy=_a1[1]-p.y;const want=Math.hypot(hx,hy)>.05?Math.atan2(hx,-hy):p.hd||0;p.hd=p.hd===null?want:turnTo(p.hd,want,Math.min(1,dt*7));
    if(!(p.k>=0))continue;
    const go=Math.min(1,p.v/p.sp);p.ph+=dt*p.v*4.4;const sw=Math.sin(p.ph)*.55*go+Math.sin(t*1.3+p.i)*.04*(1-go);
    const x=p.x,y=p.y,g=H(x,y);p.gy=Math.abs(g-p.gy)>1.2?g:p.gy+(g-p.gy)*Math.min(1,dt*12);_p.set(x,p.gy+.2,-y);_q.setFromEuler(_e.set(0,p.hd,0));_s.set(1,1,1);_b.compose(_p,_q,_s);
    partM(PM.torso,p.k,0,1.22,0);partM(PM.head,p.k,0,1.7,0);partM(PM.hair,p.k,0,1.88,0);partM(PM.legL,p.k,-.11,.9,sw);partM(PM.legR,p.k,.11,.9,-sw);partM(PM.armL,p.k,-.265,1.49,-sw*.8);partM(PM.armR,p.k,.265,1.49,sw*.8);if(p.k<CRP.m){partM(PM.foreL,p.k,-.265,1.49,-sw*.8);partM(PM.foreR,p.k,.265,1.49,sw*.8);if(p.pk)partM(PM.pack,p.k,0,1.24,0);else PM.pack.setMatrixAt(p.k,ZERO)}}
  sendCrew(CRP);
}
const CARS=[],CM={},MAXC=48;
function buildCars(){const mk=(g,n,m)=>{const x=inst(g,m||new THREE.MeshLambertMaterial({color:0xffffff}),n);x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return x};
  const cg=carGeos(),paint=new THREE.MeshPhongMaterial({color:0xffffff,vertexColors:true,specular:col('#8a8f94'),shininess:70});CM.body=mk(cg.body,MAXC,paint);CM.roof=mk(cg.roof,MAXC,paint);CM.cab=mk(cg.cab,MAXC,new THREE.MeshPhongMaterial({color:col('#1b2127'),specular:col('#c4d2dc'),shininess:120}));
  CM.wheel=mk(cg.wh,MAXC*4,new THREE.MeshLambertMaterial({color:0xffffff,vertexColors:true}));
  const hl=new THREE.MeshLambertMaterial({color:col('#e8e6dc'),emissive:0}),tl=new THREE.MeshLambertMaterial({color:col('#7a1a1a'),emissive:0});NIGHTMATS.push([hl,col('#fff3d0'),3],[tl,col('#ff2a1a'),2.2]);
  CM.hl=mk(new THREE.BoxGeometry(.32,.16,.06),MAXC*2,hl);CM.tl=mk(new THREE.BoxGeometry(.32,.14,.06),MAXC*2,tl);CM.hl.castShadow=CM.tl.castShadow=false;
  const r=rand(55),PAL=['#c9ccd1','#1d1f22','#f2f2f2','#8a1f1f','#2b4a7a','#6f7378','#ff8200','#3b5d3a','#d6c7a1','#4b4f56'];
  for(let i=0;i<MAXC;i++){CARS.push({i,ri:-1,s:0,dir:1,sp:9+r()*5,st:{},on:false,gy:0,v:0});const pc=col(PAL[(r()*PAL.length)|0]);CM.body.setColorAt(i,pc);CM.roof.setColorAt(i,pc)}CM.body.instanceColor.needsUpdate=CM.roof.instanceColor.needsUpdate=true;
  for(const k in CM){const m=CM[k];for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO)}}
function assignCars(){const N=netOf('car'),n=!S.life||!N.E.length?0:S.quality==='high'?MAXC:22,r=rand(13);
  CARS.forEach((c,i)=>{c.on=i<n;c.half=0;if(!c.on)return;c.v=c.sp*.7;dropOn(N,c,10,620,r);c.fx=c.fy=0});
  if(CRC)CRC.t=0}
let carNear=1e9;
let SGRID=null;function redAhead(x,y,fx,fy){const L=D.props.signals;if(!L||!SIG.r)return false;if(!SGRID){SGRID={};L.forEach((q,i)=>{const k=Math.floor(q[0]/30)+','+Math.floor(q[1]/30);(SGRID[k]=SGRID[k]||[]).push(i)})}
  const st=SIG.phase,gx=Math.floor(x/30),gy=Math.floor(y/30);let bs=-9,hit=false;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const i of SGRID[(gx+a)+','+(gy+b)]||[]){const q=L[i];if(q[4]*fx+q[5]*fy>-0.75)continue;const dx=q[0]-x,dy=q[1]-y,ah=dx*fx+dy*fy,sd=Math.abs(dx*fy-dy*fx);if(ah<3||ah>20||sd>q[6]+4)continue;
    const mine=q[7]===0?(st<2?st:2):(st>=2?st-2:2);const sc=-(q[4]*fx+q[5]*fy)-sd*.03-ah*.004;if(sc>bs){bs=sc;hit=mine===2||(mine===1&&ah>9)}}return hit}
/* stand a vehicle on its two axles: place, direction and slope all come from the road under them */
function axles(m,line,s,wb,dt){at(line,s+wb,_a1);const ax=_a1[0],ay=_a1[1];at(line,s-wb,_a0);const bx=_a0[0],by=_a0[1],dx=ax-bx,dy=ay-by,l=Math.hypot(dx,dy);if(l>.2){m.fx=dx/l;m.fy=dy/l}m.x=(ax+bx)/2;m.y=(ay+by)/2;const up=_a1[3]||_a0[3]?groundAt:H;
  const hf=up(m.x+m.fx*wb,m.y+m.fy*wb,m.gy),hb=up(m.x-m.fx*wb,m.y-m.fy*wb,m.gy),g=(hf+hb)/2,k=Math.min(1,dt*10);m.gy+=(g-m.gy)*k;m.tilt=(m.tilt||0)+(clamp(Math.atan2(hf-hb,2*wb),-.25,.25)-(m.tilt||0))*k}
function stand(m,up){_p.set(m.x,m.gy+up,-m.y);_q.setFromEuler(_ey.set(-m.tilt,Math.atan2(m.fx,-m.fy),0));_s.set(1,1,1);_b.compose(_p,_q,_s)}
function updateCars(dt){if(!CM.body)return;const N=netOf('car');CRC=CRC||crew(CM,MAXC,['hl','tl']);
  for(const c of CARS){if(!c.on)continue;if(farOff(c,700)||(c.end&&c.s>c.P[c.P.length-1][2]-2)){dropOn(N,c,430,680,Math.random);c.fx=c.fy=0;c.v=c.sp*.7;c.k=-1}}
  muster(CRC,CARS,430,190,dt);carNear=1e9;gather();
  for(const c of CARS){if(!c.on)continue;follow(N,c,26);if(!(c.fx||c.fy)){axles(c,c,c.s,1.35,1)}
    const dist=Math.hypot(pl.x-c.x,pl.y-c.y);carNear=Math.min(carNear,dist);
    at(c,c.s+9,_a1);const ux=_a1[0]-c.x,uy=_a1[1]-c.y,ul=Math.hypot(ux,uy)||1,bend=clamp(1-(ux*c.fx+uy*c.fy)/ul,0,1);
    let want=c.sp*(1-.68*Math.min(1,bend*4.5));const red=redAhead(c.x,c.y,c.fx,c.fy);if(red)want=0;else want=Math.min(want,roadClear(c,c.x,c.y,c.fx,c.fy,2.2,.95));
    if(c.free>0)c.free-=dt;c.red=red||(want<.4&&!!c.blk&&!!c.blk.red);c.stuck=want<.4&&!c.red?c.stuck+dt:0;if(c.stuck>9&&dist>12){c.free=3;c.stuck=0}
    c.v+=(want-c.v)*Math.min(1,dt*(want<c.v?4.5:.9));if(c.v<.03)c.v=0;c.s+=c.v*dt;at(c,c.s,_a0);c.h=_a0[2];axles(c,c,c.s,1.35,dt);
    if(!(c.k>=0))continue;stand(c,.17);
    partM(CM.body,c.k,0,.72,0);partM(CM.cab,c.k,0,1.36,0);partM(CM.roof,c.k,0,0,0);
    const W4=[[-.9,.36,1.35],[.9,.36,1.35],[-.9,.36,-1.35],[.9,.36,-1.35]];W4.forEach(([wx,wy,wz],k)=>{_l.makeTranslation(wx,wy,wz);_r.multiplyMatrices(_b,_l);CM.wheel.setMatrixAt(c.k*4+k,_r)});
    if(c.k<CRC.m)for(const [k,z] of [['hl',2.21],['tl',-2.21]])for(const s of [-1,1]){_l.makeTranslation(s*.66,z>0?.70:.80,z);_r.multiplyMatrices(_b,_l);CM[k].setMatrixAt(c.k*2+(s>0?1:0),_r)}}
  sendCrew(CRC)}
/* ---------- KAT buses (real GTFS routes and stops) ---------- */
const BUSES=[],BM={},MAXB=40;let BUSL=[];
function busLine(o){if(o.R)return o.R;const f=densify(o.f,4),n=f.length/2,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+Math.hypot(f[2*i]-f[2*i-2],f[2*i+1]-f[2*i-1]));return o.R={f,cum,len:cum[n-1],P:cum.map((c,i)=>[f[2*i],f[2*i+1],c,(o.br||[]).some(q=>c>=q[0]&&c<=q[1])])}}
function buildBuses(){if(!D.bus)return;BUSL=D.bus.lines;const mk=(g,n,m)=>{const x=inst(g,m||new THREE.MeshLambertMaterial({color:0xffffff}),n);x.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return x};
  BM.body=mk(mergeC([[rgeo(2.55,2.62,12,.16),[.80,.82,.84]],...[3.9,-3.4].map(z=>[new THREE.CylinderGeometry(.60,.60,2.565,18).rotateZ(Math.PI/2).translate(0,-1.25,z),[.03,.03,.03]])]),MAXB,new THREE.MeshPhongMaterial({color:0xffffff,vertexColors:true,specular:col('#777777'),shininess:60}));
  BM.band=mk(new THREE.BoxGeometry(2.6,.55,11.4),MAXB);
  BM.win=mk(new THREE.BoxGeometry(2.6,.95,10.2),MAXB,new THREE.MeshPhongMaterial({color:col('#1d262f'),specular:col('#9aaabb'),shininess:90}));
  BM.wind=mk(new THREE.BoxGeometry(2.3,1.35,.06),MAXB,BM.win.material);
  BM.roof=mk(new THREE.BoxGeometry(1.9,.32,5),MAXB,new THREE.MeshLambertMaterial({color:col('#c9cdd1')}));
  const dm=new THREE.MeshLambertMaterial({color:col('#3a2a10'),emissive:col('#ff9a1a'),emissiveIntensity:.9});BM.dest=mk(new THREE.BoxGeometry(1.9,.3,.05),MAXB,dm);BM.dest.castShadow=false;
  BM.wheel=mk(mergeC([[new THREE.CylinderGeometry(.5,.5,.32,18).rotateZ(Math.PI/2),[.035,.035,.035]],[new THREE.CylinderGeometry(.29,.29,.36,12).rotateZ(Math.PI/2),[.45,.46,.47]]]),MAXB*4,new THREE.MeshLambertMaterial({color:0xffffff,vertexColors:true}));
  for(let i=0;i<MAXB;i++)BUSES.push({i,on:false,li:0,s:0,v:0,st:{},wait:0,next:0,gy:0});
  for(const k in BM){const m=BM[k];for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO)}
  buildBusStops()}
function assignBuses(){if(!BM.body)return;if(!CRB){BM.band.setColorAt(0,_tc.set(0xffffff));CRB=crew(BM,MAXB,[])}CRB.t=0;CRB.ids=[];const want=[];
  BUSL.forEach((o,li)=>{if(o.g&&!S.gameday)return;if(!S.life)return;const per=o.g?2:Math.max(1,Math.min(3,Math.round(o.L/1300*o.tr/30)));for(let k=0;k<per;k++)want.push([li,(k+.5)/per])});
  BUSES.forEach((b,i)=>{b.on=i<want.length&&i<MAXB;b.st={};b.wait=0;if(!b.on)return;b.li=want[i][0];const o=BUSL[b.li],R=busLine(o);b.s=R.len*want[i][1];b.v=8;b.next=nextStop(o,b.s);const a=along(R,b.s,b.st);b.gy=H(a[0],a[1]);b.x=a[0];b.y=a[1];b.L={P:R.P,h:0};b.half=6;b.sp=10.5;b.fx=b.fy=0;b.stuck=0;b.free=0;for(let q=0;q<12&&BUSES.some(z=>z.i<b.i&&z.on&&Math.hypot(z.x-b.x,z.y-b.y)<17);q++){b.s=(b.s+19)%R.len;at(b.L,b.s,_a0);b.x=_a0[0];b.y=_a0[1]}b.next=nextStop(o,b.s);b.gy=H(b.x,b.y);axles(b,b.L,b.s,3.6,1);col(o.c).toArray(CRB.C.band,i*3)})}
function nextStop(o,s){for(let k=0;k<o.st.length;k++)if(o.st[k][0]>s+1)return k;return o.st.length}
function updateBuses(dt){if(!BM.body)return;muster(CRB,BUSES,470,1e4,dt);
  for(const b of BUSES){if(!b.on)continue;const o=BUSL[b.li],R=busLine(o);
    const ns=b.next<o.st.length?o.st[b.next][0]:1e9;const toStop=ns-b.s;
    at(b.L,b.s+11,_a1);const ux=_a1[0]-b.x,uy=_a1[1]-b.y,ul=Math.hypot(ux,uy)||1,bend=clamp(1-(ux*b.fx+uy*b.fy)/ul,0,1),dist=Math.hypot(pl.x-b.x,pl.y-b.y),red=redAhead(b.x+b.fx*4,b.y+b.fy*4,b.fx,b.fy);
    let want=b.sp*(1-.7*Math.min(1,bend*4));if(b.wait>0){b.wait-=dt;want=0;if(b.wait<=0)b.next++}else if(toStop<22)want=Math.min(want,Math.max(1.2,toStop*.5));
    if(b.wait<=0){if(red)want=0;else want=Math.min(want,roadClear(b,b.x,b.y,b.fx,b.fy,6,1.25))}
    if(b.free>0)b.free-=dt;b.red=red||b.wait>0||(want<.4&&!!b.blk&&!!b.blk.red);b.stuck=want<.4&&!b.red?b.stuck+dt:0;if(b.stuck>9&&dist>16){b.free=4;b.stuck=0}
    b.v+=(want-b.v)*Math.min(1,dt*(want<b.v?3.2:.7));if(b.v<.03)b.v=0;b.s+=b.v*dt;
    if(b.wait<=0&&toStop<1.2&&b.next<o.st.length){b.wait=8+Math.random()*6;b.s=ns}
    if(b.s>=R.len-3.7){if(dist<200){b.s=R.len-3.7;b.v=0}else{b.s=3.7;b.L.h=0;b.next=nextStop(o,0);b.fx=b.fy=0;axles(b,b.L,b.s,3.6,1)}}
    at(b.L,b.s,_a0);b.L.h=_a0[2];axles(b,b.L,b.s,3.6,dt);
    if(!(b.k>=0))continue;stand(b,.17);
    const pz=(m,x,y,z)=>{_l.makeTranslation(x,y,z);_r.multiplyMatrices(_b,_l);m.setMatrixAt(b.k,_r)};pz(BM.body,0,1.75,0);pz(BM.band,0,.95,0);pz(BM.win,0,2.05,-.4);pz(BM.wind,0,2.0,6.0);pz(BM.roof,0,3.13,-1);pz(BM.dest,0,2.86,6.04);
    [[-1.1,.5,3.9],[1.1,.5,3.9],[-1.1,.5,-3.4],[1.1,.5,-3.4]].forEach(([wx,wy,wz],k)=>{_l.makeTranslation(wx,wy,wz);_r.multiplyMatrices(_b,_l);BM.wheel.setMatrixAt(b.k*4+k,_r)})}
  sendCrew(CRB)}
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
    _s.setScalar(go?0.001:1);_m.compose(_p,_q,_s);putM(PED.hand,k,_m);_s.setScalar(go?1:0.001);_m.compose(_p,_q,_s);putM(PED.walk,k,_m)}
  PED.hand.instanceMatrix.needsUpdate=PED.walk.instanceMatrix.needsUpdate=true}
const CHAIN={"McDonald's":['#da291c','#ffc72c'],"Chick-fil-A":['#dd0031','#ffffff'],"Taco Bell":['#702082','#ffffff'],"Chipotle":['#a81612','#ffffff'],"Starbucks":['#00704a','#ffffff'],"Subway":['#008938','#ffc600'],"Zaxby's":['#c8102e','#ffffff'],"Cook Out":['#c8102e','#ffffff'],"Raising Cane's":['#c8102e','#ffd100'],"Panda Express":['#d1222b','#ffffff'],"Whataburger":['#ff7f00','#ffffff'],"Domino's":['#006491','#ffffff'],"Papa John's":['#2d7b3f','#ffffff'],"Little Caesars":['#ff6a13','#ffffff'],"Jimmy John's":['#c8102e','#ffffff'],"Jersey Mike's Subs":['#003da5','#ffffff'],"Walgreens":['#e31837','#ffffff'],"Publix":['#3b8d36','#ffffff'],"Regions Bank":['#5b8f22','#ffffff'],"First Horizon Bank":['#004b8d','#ffffff'],"Tropical Smoothie Cafe":['#84bd00','#ffffff'],"Casey's General Store":['#c8102e','#ffd100'],"Moe's Southwest Grill":['#1d1d1d','#ffcc00'],"Jason's Deli":['#c8102e','#ffffff'],"CAVA":['#e2582c','#ffffff'],"Playa Bowls":['#00a3ad','#ffffff']};
const SIG={heads:null,lamps:[]};
function buildSignals(){const L=D.props.signals||[];if(!L.length)return;const metal=new THREE.MeshLambertMaterial({color:col('#ffffff')});const MG=col('#4a4e52'),MB=col('#1f2225'),HY=col('#d8b02a'),HB=col('#1d1f21');
  const pole=inst(new THREE.CylinderGeometry(.14,.18,6.4,8).translate(0,3.2,0),metal,L.length),arm=inst(new THREE.BoxGeometry(1,.16,.16).translate(.5,0,0),metal,L.length);
  let nh=0;L.forEach(s=>{nh+=Math.max(1,Math.min(3,Math.round(s[6]/3.6)))});
  const head=inst(new THREE.BoxGeometry(.36,1.05,.3),new THREE.MeshLambertMaterial({color:col('#ffffff')}),nh),visor=inst(new THREE.BoxGeometry(.4,1.1,.04),new THREE.MeshLambertMaterial({color:col('#1d1f21')}),nh);
  const lampG=new THREE.CircleGeometry(.125,10).translate(0,0,.015);const R=new THREE.MeshBasicMaterial({color:col('#ff2a1a')}),G=new THREE.MeshBasicMaterial({color:col('#27e06a')}),Y=new THREE.MeshBasicMaterial({color:col('#ffb81c')});
  const lr=inst(lampG,R,nh),ly=inst(lampG,Y,nh),lg=inst(lampG,G,nh);let hi=0;
  L.forEach(([x,y,ax,ay,fx,fy,len,ph],k)=>{const gy=H(x,y),onS=cumbDist(x,y)[0]<30;pole.setColorAt(k,onS?MB:MG);arm.setColorAt(k,onS?MB:MG);_p.set(x,gy,-y);_q.identity();_s.set(1,1,1);_m.compose(_p,_q,_s);pole.setMatrixAt(k,_m);
    const ang=Math.atan2(ay,ax);_p.set(x,gy+6.1,-y);_q.setFromEuler(_e.set(0,ang,0));_s.set(len,1,1);_m.compose(_p,_q,_s);arm.setMatrixAt(k,_m);
    const n=Math.max(1,Math.min(3,Math.round(len/3.6))),fa=Math.atan2(fx,-fy);
    for(let j=0;j<n;j++){const d=len*(j+1)/(n+0.4);const hx=x+ax*d,hy=y+ay*d;_q.setFromEuler(_e.set(0,fa,0));_s.set(1,1,1);
      _p.set(hx,gy+5.45,-hy);_m.compose(_p,_q,_s);head.setMatrixAt(hi,_m);head.setColorAt(hi,onS?HB:HY);_p.set(hx-fx*.17,gy+5.45,-(hy-fy*.17));_m.compose(_p,_q,_s);visor.setMatrixAt(hi,_m);
      const lamp=(m,dy,on)=>{_p.set(hx+fx*.17,gy+5.45+dy,-(hy+fy*.17));_s.setScalar(on?1:0.001);_m.compose(_p,_q,_s);m.setMatrixAt(hi,_m)};SIG.lamps.push([hi,hx+fx*.17,gy+5.45,hy+fy*.17,ph]);
      lamp(lr,.33,ph===0);lamp(ly,0,false);lamp(lg,-.33,ph===1);hi++}});
  for(const m of [lr,ly,lg])m.castShadow=false;for(const m of [pole,arm,head,visor,lr,ly,lg])m.instanceMatrix.needsUpdate=true;SIG.r=lr;SIG.y=ly;SIG.g=lg;SIG.t=0;SIG.phase=-1}
function updateSignals(dt){if(!SIG.r)return;SIG.t+=dt;const T=SIG.t%40;const st=T<17?0:T<20?1:T<37?2:3;if(st===SIG.phase)return;SIG.phase=st;
  // st 0: phase-0 green; 1: phase-0 yellow; 2: phase-1 green; 3: phase-1 yellow
  for(const [i,x,y,z,ph] of SIG.lamps){const mine=ph===0?(st<2?st:2):(st>=2?st-2:2);const on={r:mine===2,y:mine===1,g:mine===0};
    for(const [m,dy,k] of [[SIG.r,.33,'r'],[SIG.y,0,'y'],[SIG.g,-.33,'g']]){getM(m,i,_m);_m.decompose(_p,_q,_s);_s.setScalar(on[k]?1:0.001);_m.compose(_p,_q,_s);putM(m,i,_m)}}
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
  const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map:t,transparent:true,alphaTest:0.4,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.receiveShadow=true;m.renderOrder=1;scene.add(m);tileMesh(m,230,340)}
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
    let gy=H(x,y),cy=gy+(free?4.2:clamp(hgt-.25,3.4,4.45));if(free){poles.push([x,y,gy]);a=0}
    const nx=Math.sin(a),ny=Math.cos(a),ex=-ny*w/2,ey=nx*w/2;  // right-hand along facade when facing outward
    const sides=free?[1,-1]:[1];
    for(const sd of sides){const ux0=sd>0?ucx-uw:ucx+uw,ux1=sd>0?ucx+uw:ucx-uw;const ox=nx*(free?.03:.21)*sd,oy=ny*(free?.03:.21)*sd;const A=[x+ox-ex,y+oy-ey],Bq=[x+ox+ex,y+oy+ey];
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
function box(w,h,d,c){const q=[w,h,d].sort((a,b)=>a-b),m=new THREE.Mesh(Array.isArray(c)?new THREE.BoxGeometry(w,h,d):rgeo(w,h,d,Math.min(q[0]*.46,.13),q[0]<.09?2:4),Array.isArray(c)?c:new THREE.MeshLambertMaterial({color:col(c)}));m.castShadow=true;return m}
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
  packChar(G);bk.visible=G===charG?pl.bike:false;if(G===charG)parts=P;return P;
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
  if(farWant&&performance.now()-farT>450){updateFarShadow();farT=performance.now()}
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
  const tg=groundAt(pl.x,pl.y,pl.gy);pl.gy+=(tg-pl.gy)*Math.min(1,dt*18);const GY=pl.gy;{const w=bridgeH(pl.x,pl.y,pl.gy)!==null&&pl.gy>H(pl.x,pl.y)+.4?.05:padLift(pl.x,pl.y);pl.lift=(pl.lift||0)+(w-(pl.lift||0))*Math.min(1,dt*14)}charG.position.set(pl.x,GY+pl.h+pl.lift,-pl.y);charG.rotation.y=heading;
  charG.visible=!(mode==='play'&&S.view==='first');
  mpUpdate(dt,moving,speed);
  if(mode==='title'){const ay=D.special.ayres;const cx=ay[0]-40,cy=ay[1]-170;const a=t*0.05+2.2;const ty0=H(cx,cy);camT.set(cx,ty0,-cy);camera.position.set(cx+Math.sin(a)*380,ty0+115,-cy+Math.cos(a)*380);camera.lookAt(camT)}
  else if(mode==='custom'){camT.set(pl.x,GY+1.1+pl.h,-pl.y);const a=heading+Math.sin(t*.6)*.6;camera.position.set(pl.x+Math.sin(a)*4.2,GY+1.9,-pl.y+Math.cos(a)*4.2);camera.lookAt(camT)}
  else if(S.view==='first'){const lp=pitch-0.32;camera.position.set(pl.x,GY+1.66+pl.h+(pl.bike?.15:0),-pl.y);camDir.set(-Math.sin(yaw)*Math.cos(lp),-Math.sin(lp),-Math.cos(yaw)*Math.cos(lp));camera.lookAt(camera.position.x+camDir.x,camera.position.y+camDir.y,camera.position.z+camDir.z)}
  else{camT.set(pl.x,GY+1.6+pl.h,-pl.y);camDir.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));const hit=camHit(camT.x,camT.y,camT.z,camDir.x,camDir.y,camDir.z,dist);camDist=hit<camDist?hit:camDist+(hit-camDist)*Math.min(1,dt*3);
    camera.position.copy(camT).addScaledVector(camDir,camDist);{const cg=Math.max(0.35,H(camera.position.x,-camera.position.z))+0.7;if(camera.position.y<cg)camera.position.y=cg}camera.lookAt(camT)}
  GU.uT.value=t;sky.material.uniforms.uCl.value.set(t*.00022,t*.00013);
  sky.position.copy(camera.position);fill.position.set(camera.position.x,camera.position.y+1.5,camera.position.z);stars.position.copy(camera.position);
  const focus=mode==='title'?camT:charG.position;const sd=sun.userData.dir||SUNDIR;sun.position.copy(focus).addScaledVector(sd,250);sun.target.position.copy(focus);
  const sc=sun.shadow.camera;const want=mode==='title'?3:90;if(sc.right!==want){Object.assign(sc,{left:-want,right:want,top:want,bottom:-want,far:mode==='title'?1200:600});sc.updateProjectionMatrix()}
  for(const c of clouds){c.position.x+=c.userData.v*dt;if(c.position.x>3200)c.position.x=-3200}
  if(waterMat)waterMat.normalMap.offset.set(t*0.004,t*0.0025);
  lampT-=dt;if(lampT<=0&&LAMPS.length){lampT=0.6;const px=pl.x,py=pl.y;const near4=LAMPS.map(l=>[l,(l[0]-px)**2+(l[1]-py)**2]).sort((a,b)=>a[1]-b[1]).slice(0,4);near4.forEach(([l],k)=>lampLights[k].position.set(l[0],l[2]-0.3,-l[1]))}
  if(targetPt&&mode==='play'){const dx=targetPt.x-pl.x,dy=targetPt.y-pl.y;const d=Math.hypot(dx,dy);$('arrow').style.transform=`rotate(${Math.atan2(dx,dy)+yaw}rad)`;$('wt').textContent=`${targetPt.n} · ${d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km'}`;if(target<0&&d<12)setTarget(-1)}
  for(const b of beacons){const d=Math.hypot(b.position.x-camera.position.x,b.position.z-camera.position.z);b.material.opacity=(.20+Math.sin(t*2)*.05)*smooth(10,55,d)}
  cullTick();
  TREES.t-=dt;if(TREES.t<=0){TREES.t=0.35;if(mode==='title')updateTreeLOD(1e6,1e6);else updateTreeLOD(charG.position.x,-charG.position.z)}if(mode!=='title')updateTufts(pl.x,pl.y);
  updatePeople(dt);updateCars(dt);updateBuses(dt);updateSignals(dt);updateCranes(dt,t);updateBoats(dt);updateAudio(dt,moving,speed);
}
let miniF=0;
function loop(){const raw=clock.getDelta(),dt=Math.min(raw,.05);if(D)autoRes(raw);if(D){frame(dt);if((mode==='play'&&miniF%3===0)||mode==='map')drawMini();miniF++;sun.shadow.autoUpdate=mode!=='play'||raw>.026||(miniF&1)===1}renderer.render(scene,camera);requestAnimationFrame(loop)}

function bakeStatic(from){const add=scene.children.slice(from),G=new Map(),mt=new THREE.Matrix3(),v=new THREE.Vector3();
  for(const o of add){if(o.isLight||o.isPoints||o.isLine||o.isLineSegments||o.isSprite)continue;o.updateMatrixWorld(true);let ok=true;o.traverse(m=>{if(m.isLight||m.isInstancedMesh||m.isPoints||m.isLine||m.isSprite||(m.isMesh&&(Array.isArray(m.material)||m.customDepthMaterial||m.userData.keep||!m.visible)))ok=false});if(!ok)continue;
    o.traverse(m=>{if(!m.isMesh)return;const M=m.material,pln=M.isMeshLambertMaterial&&!M.map&&!M.alphaMap&&!M.transparent&&!M.vertexColors&&!M.polygonOffset&&M.emissive.getHex()===0&&!NIGHTMATS.some(q=>q[0]===M),k=(pln?'c'+M.color.getHex()+'s'+M.side:M.uuid)+'|'+(m.castShadow?1:0)+(m.receiveShadow?1:0)+'|'+m.renderOrder;if(!G.has(k))G.set(k,{m,L:[]});G.get(k).L.push(m)});scene.remove(o)}
  for(const {m,L} of G.values()){let n=0;const gs=L.map(q=>{const g=q.geometry.index?q.geometry.toNonIndexed():q.geometry;n+=g.attributes.position.count;return g}),P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),C=m.material.vertexColors?new Float32Array(n*3).fill(1):null;let o=0;
    L.forEach((q,i)=>{const g=gs[i],a=g.attributes,W=q.matrixWorld;mt.getNormalMatrix(W);const c=a.position.count,fl=W.determinant()<0;if(!a.normal)g.computeVertexNormals();for(let k=0;k<c;k++){const j=fl?(k%3===1?k+1:k%3===2?k-1:k):k;v.fromBufferAttribute(a.position,j).applyMatrix4(W);P[3*(o+k)]=v.x;P[3*(o+k)+1]=v.y;P[3*(o+k)+2]=v.z;v.fromBufferAttribute(g.attributes.normal,j).applyMatrix3(mt).normalize();N[3*(o+k)]=v.x;N[3*(o+k)+1]=v.y;N[3*(o+k)+2]=v.z;if(a.uv){U[2*(o+k)]=a.uv.getX(j);U[2*(o+k)+1]=a.uv.getY(j)}if(C&&a.color){C[3*(o+k)]=a.color.getX(j);C[3*(o+k)+1]=a.color.getY(j);C[3*(o+k)+2]=a.color.getZ(j)}}o+=c});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('uv',new THREE.BufferAttribute(U,2));if(C)g.setAttribute('color',new THREE.BufferAttribute(C,3));const r=new THREE.Mesh(g,m.material);r.castShadow=m.castShadow;r.receiveShadow=m.receiveShadow;r.renderOrder=m.renderOrder;r.frustumCulled=L.length<40;scene.add(r)}}
function build(data){
  D=data;B=D.bounds;
  buildTerrain();buildRoads();buildCurbs();
  if(D.props)D.trees=D.trees.concat(D.props.trees);
  buildAO();buildBuildings();buildNeyland();buildScans();{const n0=scene.children.length;buildSpecials();buildProps();bakeStatic(n0);cullFrom(n0,270)}buildTrees();buildBeacons();buildMapCanvas();
  buildPeople();buildCars();buildBuses();buildShopSigns();buildWalkwaySign();buildLetters();{let q=scene.children.length;buildSignals();cullFrom(q,400);q=scene.children.length;buildPedSignals();cullFrom(q,230);q=scene.children.length;buildUtilityPoles();cullFrom(q,700)}{const n0=scene.children.length;buildPylons();buildViaducts();buildPatSummitt();buildCourts();bakeStatic(n0)}buildParkingLines();buildBoats();buildTents();
}
fetch('campus.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(data=>{
  build(data);const sp=D.special.spawn||[0,0];[pl.x,pl.y]=freeSpot(sp[0],sp[1]);
  if(D.special.ayres){heading=Math.atan2(D.special.ayres[0]-pl.x,-(D.special.ayres[1]-pl.y));yaw=heading+Math.PI}
  scene.add(sunFar,sunFar.target);buildTufts();stillMats();AR0.on=true;AR0();pl.gy=H(pl.x,pl.y);makeChar();NOFAR.push(charG);renderTour();assignPeople();assignCars();assignBuses();updateSky();updateFarShadow(true);renderSettings();
  $('load').textContent=`${D.buildings.length} buildings, ${D.roads.length} roads and paths, ${D.landmarks.length} tour stops.`;$('play').disabled=false;
}).catch(e=>{$('load').textContent='Could not load the campus data. Try reloading the page.';console.error(e)});
loop();
}
