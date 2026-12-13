import * as THREE from 'three';
import {segmentProjection,pointInPolygon} from './street-geometry.mjs';
import {streetFurniture,geographicSignalColor} from './street-furniture.mjs';
import {createCityTextures} from './city-textures.mjs';
import {shopFor,buildingFrontage,signUv,SIGN_INDEX,hashId} from './street-shops.mjs';

// The city is cut into fixed 100 m chunks. Each chunk is built once and kept while it stays in view,
// and only a few milliseconds of chunk building happen per frame, so driving never stalls on a rebuild.
export const CHUNK=100;
const NEAR_DETAIL=240,FRAME_BUDGET_MS=4;
const PAVING=0,ASPHALT=1,FACADE=2,ROOF=3,SOLID=4,FOLIAGE=5,PAINT=6,SIGNS=7,WATER=8,GLASS=9;
const AWNINGS=['#2f6db3','#d8463a','#2f8f5b','#e0a62a','#7a4aa0','#e86f2c'];
const PALETTE=['#e8d5ba','#d3dece','#f1d5bf','#ceded9','#eee5ce','#c5d8d0','#f0e0a8','#d9e7f0','#f2c9b5','#e3e9c8'];

// Liang–Barsky: the part of segment a→b that lies in the chunk box.
function clipRange(a,b,x0,z0,x1,z1){let lo=0,hi=1;const dx=b.x-a.x,dz=b.z-a.z,p=[-dx,dx,-dz,dz],q=[a.x-x0,x1-a.x,a.z-z0,z1-a.z];
 for(let i=0;i<4;i++){if(Math.abs(p[i])<1e-12){if(q[i]<0)return null;continue;}const t=q[i]/p[i];if(p[i]<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null;}return hi-lo>1e-9?[lo,hi]:null;}

export function createStreetRenderer(world,road){
 const root=new THREE.Group();root.name='osm-neighbourhood-hd';world.add(root);
 const textures=createCityTextures();
 const materials=[
  new THREE.MeshStandardMaterial({color:'#e3e0d1',map:textures.paving,roughness:.95,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({color:'#727b80',map:textures.asphalt,roughness:.97,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({vertexColors:true,map:textures.facade,roughness:.86,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({vertexColors:true,map:textures.roof,roughness:.86,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({vertexColors:true,roughness:.76,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide}),
  new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({map:textures.signs,emissiveMap:textures.signs,emissive:'#ffffff',emissiveIntensity:0,roughness:.55,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({color:'#4f7f7c',roughness:.12,metalness:.15,side:THREE.DoubleSide}),
  new THREE.MeshStandardMaterial({vertexColors:true,roughness:.08,metalness:.45,side:THREE.DoubleSide}),
 ];
 const cableMaterial=new THREE.LineBasicMaterial({color:'#1d2022'});
 const signalMaterials=new Map();for(const axis of ['x','z'])for(const color of ['red','amber','green'])signalMaterials.set(`${axis}:${color}`,new THREE.MeshStandardMaterial({color:'#24352f',emissive:{red:'#ff4931',amber:'#ffc246',green:'#39df84'}[color],emissiveIntensity:0,side:THREE.DoubleSide}));
 const chunks=new Map();let revision=-1,summary={chunks:0,roads:0,buildings:0,lamps:0,trees:0,crossings:0,signals:0,shops:0,poles:0,structures:0},lastTime=0,nightGlow=0;

 function disposeChunk(chunk){for(const child of chunk.group.children)child.geometry.dispose();root.remove(chunk.group);}
 function clear(){for(const chunk of chunks.values())disposeChunk(chunk);chunks.clear();}
 function updateSignals(time){for(const [key,material] of signalMaterials){const [axis,color]=key.split(':'),on=geographicSignalColor(time,axis)===color;material.color.set(on?{red:'#ff4931',amber:'#ffc246',green:'#39df84'}[color]:'#24352f');material.emissiveIntensity=on?1.6:0;}}

 function buildChunk(network,cx,cz,detail){
  const x0=cx*CHUNK,z0=cz*CHUNK,x1=x0+CHUNK,z1=z0+CHUNK,center={x:x0+CHUNK/2,z:z0+CHUNK/2},near=detail==='near';
  const inside=p=>p.x>=x0&&p.x<x1&&p.z>=z0&&p.z<z1;
  const batches=Array.from({length:10},()=>({positions:[],colors:[],uv:[]})),cables=[],signalQuads=new Map(),stats={roads:0,buildings:0,lamps:0,trees:0,crossings:0,signals:0,shops:0,poles:0,structures:0};
  const V=(p,y)=>[p.x-x0,y,p.z-z0],white=new THREE.Color('#ffffff'),colorCache=new Map();
  const C=c=>{if(typeof c!=='string')return c;let v=colorCache.get(c);if(!v){v=new THREE.Color(c);colorCache.set(c,v);}return v;};
  function triangle(index,points,color=white,uv){const b=batches[index],c=C(color);for(let i=0;i<3;i++){const p=points[i];b.positions.push(p[0],p[1],p[2]);b.colors.push(c.r,c.g,c.b);if(uv)b.uv.push(uv[i][0],uv[i][1]);else b.uv.push(p[0]/3,p[2]/3);}}
  function quad(index,a,b,c,d,color=white,uv){triangle(index,[a,b,c],color,uv&&[uv[0],uv[1],uv[2]]);triangle(index,[a,c,d],color,uv&&[uv[0],uv[2],uv[3]]);}
  function box(index,p,y,w,h,l,color,heading=0){const co=Math.cos(heading),si=Math.sin(heading),v=(x,dy,z)=>[p.x-x0+x*co+z*si,y+dy,p.z-z0-x*si+z*co],a=v(-w/2,0,-l/2),b=v(w/2,0,-l/2),c=v(w/2,0,l/2),d=v(-w/2,0,l/2),e=v(-w/2,h,-l/2),f=v(w/2,h,-l/2),g=v(w/2,h,l/2),q=v(-w/2,h,l/2);for(const points of [[a,b,f,e],[b,c,g,f],[c,d,q,g],[d,a,e,q],[e,f,g,q]])quad(index,...points,color);}
  function disk(index,p,r,y,color=white){for(let i=0;i<12;i++)triangle(index,[V(p,y),V({x:p.x+Math.cos(i*Math.PI/6)*r,z:p.z+Math.sin(i*Math.PI/6)*r},y),V({x:p.x+Math.cos((i+1)*Math.PI/6)*r,z:p.z+Math.sin((i+1)*Math.PI/6)*r},y)],color);}
  function ball(p,y,rx,ry,rz,color,index=FOLIAGE,half=false){const rows=half?3:6;for(let j=0;j<rows;j++)for(let i=0;i<10;i++){const point=(a,b)=>[p.x-x0+Math.sin(a)*Math.cos(b)*rx,y+Math.cos(a)*ry,p.z-z0+Math.sin(a)*Math.sin(b)*rz];quad(index,point(j*Math.PI/6,i*Math.PI/5),point((j+1)*Math.PI/6,i*Math.PI/5),point((j+1)*Math.PI/6,(i+1)*Math.PI/5),point(j*Math.PI/6,(i+1)*Math.PI/5),color);}}
  function cable(a,ay,b,by,sag){const steps=8;let prev=null;for(let i=0;i<=steps;i++){const t=i/steps,p=[a.x+(b.x-a.x)*t-x0,ay+(by-ay)*t-sag*4*t*(1-t),a.z+(b.z-a.z)*t-z0];if(prev)cables.push(...prev,...p);prev=p;}}
  const clearWalk=p=>{const s=network.surfaceAt(p);return !s||s.distance>=s.width/2+.06;};
  const surfaceClear=(p,r=.2)=>{const s=network.surfaceAt(p);return !s||s.distance>s.width/2+r;};
  const buildingClear=(p,r=.4)=>network.obstacles(p,8).every(b=>!pointInPolygon(p,b.polygon)&&b.polygon.every((a,i)=>segmentProjection(p,a,b.polygon[(i+1)%b.polygon.length]).distance>r));

  // Streets, sidewalks, centre lines and bridge parapets.
  const segments=network.segmentsNear(center,CHUNK*.75+20),roadsHere=new Set();
  for(const s of segments){
   const a=s.a,b=s.b,street=s.road,range=clipRange(a,b,x0,z0,x1,z1);if(!range)continue;roadsHere.add(street);
   const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.01)continue;const nx=dz/len,nz=-dx/len,r=street.width/2,heading=Math.atan2(dx,dz),[t0,t1]=range;
   const p=(t,o)=>({x:a.x+dx*t+nx*o,z:a.z+dz*t+nz*o}),inRange=t=>t>=t0&&t<t1;
   quad(ASPHALT,V(p(t0,-r),.09),V(p(t1,-r),.09),V(p(t1,r),.09),V(p(t0,r),.09));if(inside(a))disk(ASPHALT,a,r,.09);if(inside(b))disk(ASPHALT,b,r,.09);
   const count=Math.ceil(len/3);
   for(let n=0;n<count;n++){const t=n/count,u=(n+1)/count;if(!inRange((t+u)/2))continue;for(const side of [-1,1]){
    if(street.bridge){if(near){box(SOLID,p((t+u)/2,side*(r+.2)),.09,.28,.95,len/count,'#d8d6cc',heading);box(SOLID,p((t+u)/2,side*(r+.2)),1.04,.36,.12,len/count,'#a9aba3',heading);}continue;}
    const walk=[p(t,side*(r+.22)),p(u,side*(r+.22)),p(u,side*(r+1.6)),p(t,side*(r+1.6))];if(!walk.every(clearWalk))continue;
    quad(PAVING,...walk.map(q=>V(q,.17)));if(near){const middle=p((t+u)/2,side*(r+.14));box(SOLID,middle,.08,.18,.19,len/count-.025,(n+Math.floor(a.x+a.z))%3===0?'#e6e2d4':'#687471',heading);}
   }}
   if(street.width>=6.5)for(let d=3;d<len;d+=9){if(!inRange(d/len))continue;const middle=p(d/len,0),other=network.segmentsNear(middle,12).some(q=>q.road.osmId!==street.osmId&&segmentProjection(middle,q.a,q.b).distance<q.width/2+5);if(!other)box(PAINT,middle,.109,.1,.009,3.8,'#f0e8cd',heading);}
  }
  stats.roads=roadsHere.size;

  // Rivers and canals under short street bridges.
  for(const s of network.watersNear?.(center,CHUNK*.75+30)||[]){
   const a=s.a,b=s.b,range=clipRange(a,b,x0,z0,x1,z1);if(!range)continue;const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.01)continue;
   const nx=dz/len,nz=-dx/len,r=s.width/2,[t0,t1]=range,p=(t,o)=>({x:a.x+dx*t+nx*o,z:a.z+dz*t+nz*o});
   quad(WATER,V(p(t0,-r),.03),V(p(t1,-r),.03),V(p(t1,r),.03),V(p(t0,r),.03));if(inside(a))disk(WATER,a,r,.03);
   for(const side of [-1,1])quad(SOLID,V(p(t0,side*r),.035),V(p(t1,side*r),.035),V(p(t1,side*(r+1.4)),.06),V(p(t0,side*(r+1.4)),.06),'#7d7f6d');
  }

  // Toll roads at grade and elevated decks (toll viaducts, flyovers) on pillars.
  for(const s of network.structuresNear?.(center,CHUNK*.75+40)||[]){
   const a=s.a,b=s.b,st=s.structure,range=clipRange(a,b,x0,z0,x1,z1);if(!range)continue;stats.structures++;
   const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.01)continue;const nx=dz/len,nz=-dx/len,r=st.width/2,heading=Math.atan2(dx,dz),[t0,t1]=range;
   const p=(t,o)=>({x:a.x+dx*t+nx*o,z:a.z+dz*t+nz*o}),elevated=st.kind==='elevated',H=elevated?6.4*st.layer+.4:.13;
   quad(ASPHALT,V(p(t0,-r),H),V(p(t1,-r),H),V(p(t1,r),H),V(p(t0,r),H));
   if(elevated){quad(SOLID,V(p(t0,-r),H-1.15),V(p(t1,-r),H-1.15),V(p(t1,r),H-1.15),V(p(t0,r),H-1.15),'#8f918b');for(const side of [-1,1])quad(SOLID,V(p(t0,side*r),H-1.15),V(p(t1,side*r),H-1.15),V(p(t1,side*r),H),V(p(t0,side*r),H),'#c3c3ba');}
   const step=3;for(let d=Math.ceil(t0*len/step)*step;d<t1*len;d+=step){const t=d/len,q=Math.min(step,len-d);
    for(const side of [-1,1]){if(elevated||st.toll)box(SOLID,p(t+q/len/2,side*(r-.2)),H,.38,elevated?.95:.8,q,'#dad9cf',heading);if(!elevated&&near&&d%6===0)box(SOLID,p(t,side*(r+.9)),.1,.07,1.9,.07,'#5b6660',heading);}
    if(st.toll&&r>5)box(SOLID,p(t+q/len/2,0),H,.5,.85,q,'#d0cfc6',heading);
    if(d%9===0)for(const lane of st.toll&&r>5?[-r/2,r/2]:[0])box(PAINT,p(t,lane),H+.012,.12,.01,3.2,'#f3efe2',heading);}
   if(!elevated&&near){for(const side of [-1,1])for(const y of [.8,1.75])box(SOLID,p((t0+t1)/2,side*(r+.9)),y,.05,.05,(t1-t0)*len,'#6f7a73',heading);}
   if(elevated)for(let d=Math.ceil(t0*len/30)*30;d<t1*len;d+=30){const pillar=p(d/len,0),surface=network.surfaceAt(pillar);if(surface?.drivable)continue;box(SOLID,pillar,0,1.5,H-1.15,1.5,'#b7b7ae',heading);box(SOLID,pillar,H-1.9,st.width*.8,.75,1.7,'#a9a9a0',heading);}
   if(elevated&&near&&st.toll&&inside(a)&&hashId(st.osmId)%3===0){const gantry=p(t0,0);for(const side of [-1,1])box(SOLID,p(t0,side*(r-.1)),H,.25,5.2,.25,'#5c6662',heading);box(SOLID,gantry,H+4.4,st.width,.18,.18,'#5c6662',heading);box(SOLID,gantry,H+3.4,Math.min(6,st.width*.5),1,.12,'#1f6b45',heading);}
  }

  // Buildings, with shop fronts, minimarkets, workshops, food stalls and mosques.
  const buildings=network.nearby(center,CHUNK*.75).buildings.filter(b=>inside(b));
  for(const building of buildings){const parts=building.parts;if(!parts.length)continue;stats.buildings++;
   const frontage=parts[0]?buildingFrontage(parts[0].polygon,network.surfaceAt):null,use=shopFor(building,frontage);if(use)stats.shops++;
   const baseHeight=building.height===6?([3.8,5.8,6.5][building.osmId%3]):building.height;
   for(const [partIndex,part] of parts.entries()){
    const poly=part.polygon,holes=part.holes||[],height=use?.type==='masjid'?Math.max(baseHeight,6):use?.type==='warung'?Math.min(baseHeight,3.6):baseHeight;
    const shape=poly.map(p=>new THREE.Vector2(p.x-x0,p.z-z0)),holeShapes=holes.map(r=>r.map(p=>new THREE.Vector2(p.x-x0,p.z-z0))),all=[...poly,...holes.flat()],faces=THREE.ShapeUtils.triangulateShape(shape,holeShapes);
    const color=C(use?.type==='masjid'?'#f4f0e3':use?.type==='minimarket'?'#f3f3ee':PALETTE[hashId(building.osmId)%PALETTE.length]),roofColor=C(use?.type==='masjid'?'#3c8a62':['#b67752','#bf8460','#a9876b','#a7684b','#8f5d45'][building.osmId%5]);
    const roofIsPitched=!use&&!holes.length&&poly.length===4&&part.width<20&&part.length<20&&poly.every((p,i)=>{const a=poly[(i+1)%4],b=poly[(i+2)%4];return (a.x-p.x)*(b.z-a.z)-(a.z-p.z)*(b.x-a.x)>0;});
    if(roofIsPitched){const c={x:poly.reduce((a,p)=>a+p.x,0)/4,z:poly.reduce((a,p)=>a+p.z,0)/4};for(let i=0;i<4;i++)triangle(ROOF,[V(poly[i],height),V(poly[(i+1)%4],height),V(c,height+Math.min(1.8,Math.min(part.width,part.length)*.18))],roofColor);}
    else for(const [a,b,c] of faces)triangle(ROOF,[V(all[a],height),V(all[b],height),V(all[c],height)],roofColor);
    for(const ring of [poly,...holes])for(let i=0;i<ring.length;i++){
     const a=ring[i],b=ring[(i+1)%ring.length],length=Math.hypot(b.x-a.x,b.z-a.z);if(length<.01)continue;
     if(use?.type==='masjid'){quad(SOLID,V(a,.12),V(b,.12),V(b,height),V(a,height),color);const heading=Math.atan2(b.x-a.x,b.z-a.z);if(near&&ring===poly)for(let w=1.6;w<length-1.2;w+=2.6){const q={x:a.x+(b.x-a.x)*w/length,z:a.z+(b.z-a.z)*w/length};box(GLASS,q,1.05,1,1.75,.1,'#26453a',heading+Math.PI/2);box(SOLID,q,2.8,1.15,.18,.14,'#3c8a62',heading+Math.PI/2);}}
     else quad(FACADE,V(a,.12),V(b,.12),V(b,height),V(a,height),color,[[0,0],[length/4,0],[length/4,height/3],[0,height/3]]);
     if(near){const heading=Math.atan2(b.x-a.x,b.z-a.z),middle={x:(a.x+b.x)/2,z:(a.z+b.z)/2};box(SOLID,middle,.12,.1,.28,length,'#b8b09c',heading);box(SOLID,middle,height-.16,.14,.16,length,'#f5ead9',heading);
      if(i===0&&length>4&&!use){const door={x:a.x+(b.x-a.x)*.48,z:a.z+(b.z-a.z)*.48};box(SOLID,door,.19,.13,2.1,1.15,'#79614b',heading);}}
    }
    if(partIndex===0&&use?.type==='masjid'){
     const c={x:poly.reduce((s,p)=>s+p.x,0)/poly.length,z:poly.reduce((s,p)=>s+p.z,0)/poly.length};
     // Orient the roof to the longest wall.
     let ux=1,uz=0,longest=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],l=Math.hypot(b.x-a.x,b.z-a.z);if(l>longest){longest=l;ux=(b.x-a.x)/l;uz=(b.z-a.z)/l;}}
     let hu=0,hv=0;for(const p of poly){hu=Math.max(hu,Math.abs((p.x-c.x)*ux+(p.z-c.z)*uz));hv=Math.max(hv,Math.abs(-(p.x-c.x)*uz+(p.z-c.z)*ux));}
     const corner=(su,sv,k)=>({x:c.x+ux*su*hu*k-uz*sv*hv*k,z:c.z+uz*su*hu*k+ux*sv*hv*k});
     const pyramid=(k0,k1,y0,y1,color)=>{const lo=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>corner(u,v,k0)),hi=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>corner(u,v,k1));for(let i=0;i<4;i++)quad(SOLID,V(lo[i],y0),V(lo[(i+1)%4],y0),V(hi[(i+1)%4],y1),V(hi[i],y1),color);};
     if(Math.max(hu,hv)/Math.max(1,Math.min(hu,hv))<1.7){
      // Javanese tajug roof in three tiers (tumpang tiga), as on Masjid Agung Demak and many kampung mosques.
      const r=Math.min(hu,hv),t=Math.max(1.4,r*.55);pyramid(1.12,.62,height,height+t,'#46604f');pyramid(.62,.62,height+t,height+t+.9,'#ece6d4');pyramid(.66,.32,height+t+.9,height+2*t+.5,'#46604f');pyramid(.32,.32,height+2*t+.5,height+2*t+1.1,'#ece6d4');pyramid(.36,0,height+2*t+1.1,height+3*t+.6,'#46604f');
      box(SOLID,c,height+3*t+.6,.14,1,.14,'#d9b54a');ball(c,height+3*t+1.7,.25,.3,.25,'#d9b54a',SOLID);
     }else{
      const radius=Math.max(2.2,Math.min(7,Math.min(hu,hv)*.65));box(SOLID,c,height,radius*2.1,.9,radius*2.1,'#e9e4d4');ball(c,height+.9,radius,radius*.95,radius,'#2f8a5a',FOLIAGE,true);box(SOLID,c,height+.9+radius*.95,.12,1.4,.12,'#d9b54a');ball(c,height+2.4+radius*.95,.22,.22,.22,'#d9b54a',SOLID);
     }
     if(hu*hv*4>260){const m=corner(1,1,.82),tower=height+9;
      box(SOLID,m,0,1.5,tower,1.5,'#f1ede0');box(SOLID,m,tower*.72,2.1,.35,2.1,'#d9d2bd');box(SOLID,m,tower,1.7,.5,1.7,'#e2dccb');ball(m,tower+.5,.9,1.3,.9,'#2f8a5a',FOLIAGE,true);box(SOLID,m,tower+1.7,.08,.9,.08,'#d9b54a');}
    }
   }
   if(!use||!frontage||!near)continue;
   // Shop front on the wall that faces the street.
   const f=frontage,heading=Math.atan2(f.b.x-f.a.x,f.b.z-f.a.z),wallHeight=use.type==='masjid'?Math.max(baseHeight,6):use.type==='warung'?Math.min(baseHeight,3.6):baseHeight;
   const out=(d,along=0)=>({x:f.mid.x+f.nx*d+(f.b.x-f.a.x)/f.length*along,z:f.mid.z+f.nz*d+(f.b.z-f.a.z)/f.length*along});
   const sw=Math.max(2.2,Math.min(6.5,f.length*.8)),sh=Math.max(.6,Math.min(1.4,sw/4)),bottom=Math.max(2.25,Math.min(wallHeight-sh-.25,3.1));
   // Text runs left-to-right for a viewer standing in the street looking at the wall.
   const rx=-f.nz,rz=f.nx,l={x:f.mid.x+f.nx*.14-rx*sw/2,z:f.mid.z+f.nz*.14-rz*sw/2},rr={x:f.mid.x+f.nx*.14+rx*sw/2,z:f.mid.z+f.nz*.14+rz*sw/2},uv=signUv(SIGN_INDEX[use.sign]??0);
   quad(SIGNS,V(l,bottom),V(rr,bottom),V(rr,bottom+sh),V(l,bottom+sh),white,[[uv.u0,uv.v0],[uv.u1,uv.v0],[uv.u1,uv.v1],[uv.u0,uv.v1]]);
   box(SOLID,out(.06),bottom-.08,sw+.2,.08,.12,'#3b3d3a',heading+Math.PI/2);
   const h=hashId(building.osmId);
   if(use.type==='minimarket'){const gw=Math.min(f.length*.75,8);quad(GLASS,V(out(.1,-gw/2),.25),V(out(.1,gw/2),.25),V(out(.1,gw/2),2.15),V(out(.1,-gw/2),2.15),'#2e4a5a');for(const [y,c] of [[2.2,'#e5322d'],[2.38,'#f6c42b']])box(SOLID,out(.12),y,f.length*.95,.16,.1,c,heading+Math.PI/2);box(SOLID,out(1.4),.12,Math.min(f.length,9),.06,2.6,'#c9c9c2',heading+Math.PI/2);}
   if(use.type==='bengkel'){const gw=Math.min(f.length*.65,5);quad(SOLID,V(out(.1,-gw/2),.15),V(out(.1,gw/2),.15),V(out(.1,gw/2),2.5),V(out(.1,-gw/2),2.5),'#2a2b2c');for(let k=0;k<4;k++)box(SOLID,out(.9,gw/2+.7),.15+k*.22,.62,.2,.62,'#1b1c1d');box(SOLID,out(1.2,-gw/2-.4),.15,.5,.9,.5,'#c43d2f');}
   if(use.type==='warung'||use.awning||use.type==='bengkel'){const c=AWNINGS[h%AWNINGS.length],d=use.type==='warung'?2.2:1.5,o=out(d/2+.05);box(SOLID,o,bottom-.32,sw+.4,.07,d,c,heading+Math.PI/2);if(use.type==='warung'){for(const s of [-1,1])box(SOLID,out(d,s*(sw/2+.1)),.1,.07,bottom-.35,.07,'#6b5a45',heading);box(SOLID,out(1.25),.1,Math.min(sw,3),.45,.5,'#8a6744',heading+Math.PI/2);box(SOLID,out(.55),.1,Math.min(sw,2.6),.85,.6,'#b98d5e',heading+Math.PI/2);}}
   if(use.type==='masjid'){const gw=Math.min(f.length*.4,4);quad(SOLID,V(out(.1,-gw/2),.15),V(out(.1,gw/2),.15),V(out(.1,gw/2),2.6),V(out(.1,-gw/2),2.6),'#5b4632');box(SOLID,out(1.6),.1,Math.min(f.length,12),.08,2.6,'#d8d3c5',heading+Math.PI/2);}
  }

  if(near){
   // Street lamps, trees, benches, signals: the existing furniture plan, kept to this chunk.
   const furniture=streetFurniture(network,center,CHUNK*.75+2),here=list=>list.filter(inside);
   const lamps=here(furniture.lamps),trees=here(furniture.trees),benches=here(furniture.benches),crossings=here(furniture.crossings),signals=here(furniture.signals);
   for(const lamp of lamps){box(SOLID,lamp,.15,.13,5.9,.13,'#4b5a57');const light={x:lamp.x-Math.cos(lamp.heading)*lamp.side*.55,z:lamp.z+Math.sin(lamp.heading)*lamp.side*.55};box(SOLID,light,5.95,1.25,.11,.14,'#65716a',lamp.heading);box(PAINT,light,5.9,.65,.05,.25,'#ffedb3',lamp.heading);}
   for(const tree of trees){box(SOLID,tree,.18,.26,3,.26,'#876b48');box(SOLID,tree,.16,1.3,.22,1.3,'#b7b3a1');ball(tree,3.6,1.5,1.7,1.4,'#4e8053');ball({x:tree.x+.45,z:tree.z+.2},4.25,1.05,1.3,1,'#67945d');}
   for(const bench of benches){box(SOLID,bench,.65,.55,.13,1.7,'#9b7955',bench.heading);const back={x:bench.x+.2*Math.cos(bench.heading),z:bench.z-.2*Math.sin(bench.heading)};box(SOLID,back,.72,.1,.62,1.7,'#9b7955',bench.heading);for(const t of [-.6,.6])box(SOLID,{x:bench.x+Math.sin(bench.heading)*t,z:bench.z+Math.cos(bench.heading)*t},.16,.45,.55,.09,'#4a5b55',bench.heading);}
   for(const crossing of crossings){for(let x=-crossing.width/2+.5;x<crossing.width/2-.25;x+=.85){const q={x:crossing.x+Math.cos(crossing.heading)*x,z:crossing.z-Math.sin(crossing.heading)*x};box(PAINT,q,.112,.45,.008,2.3,'#f6f0dc',crossing.heading);}}
   for(const signal of signals){box(SOLID,signal,.15,.13,4.9,.13,'#4c5a56');box(SOLID,signal,3.8,.55,1.45,.35,'#233c33',signal.heading);
    for(const [index,color] of ['red','amber','green'].entries()){const key=`${signal.axis}:${color}`,y=4.96-index*.43,p={x:signal.x+Math.sin(signal.heading)*.2,z:signal.z+Math.cos(signal.heading)*.2},co=Math.cos(signal.heading)*.16,si=-Math.sin(signal.heading)*.16;if(!signalQuads.has(key))signalQuads.set(key,[]);signalQuads.get(key).push(...V({x:p.x-co,z:p.z-si},y-.15),...V({x:p.x+co,z:p.z+si},y-.15),...V({x:p.x+co,z:p.z+si},y+.15),...V({x:p.x-co,z:p.z-si},y-.15),...V({x:p.x+co,z:p.z+si},y+.15),...V({x:p.x-co,z:p.z-si},y+.15));}}
   Object.assign(stats,{lamps:lamps.length,trees:trees.length,crossings:crossings.length,signals:signals.length});

   // Concrete electricity poles with power lines and the usual bundle of telecom cables.
   for(const street of network.nearby(center,CHUNK*.75+40).roads){
    if(street.width<4||street.bridge)continue;const side=hashId(street.osmId)%2?1:-1,offset=street.width/2+1.45,poles=[];let travel=0,next=10+hashId(street.osmId)%12,k=0;
    for(let i=1;i<street.points.length;i++){const a=street.points[i-1],b=street.points[i],length=Math.hypot(b.x-a.x,b.z-a.z);if(length<.01)continue;const heading=Math.atan2(b.x-a.x,b.z-a.z);
     while(next<=travel+length){const t=(next-travel)/length,c={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},q={x:c.x+Math.cos(heading)*offset*side,z:c.z-Math.sin(heading)*offset*side,heading,k};next+=34;k++;
      if(Math.abs(q.x-center.x)<CHUNK/2+45&&Math.abs(q.z-center.z)<CHUNK/2+45)poles.push(q);}
     travel+=length;}
    const valid=poles.filter(q=>surfaceClear(q,.35)&&buildingClear(q,.35));
    for(let i=0;i<valid.length;i++){const q=valid[i];if(!inside(q))continue;stats.poles++;
     const nxp=Math.cos(q.heading),nzp=-Math.sin(q.heading),at=(o,a=0)=>({x:q.x+nxp*o+Math.sin(q.heading)*a,z:q.z+nzp*o+Math.cos(q.heading)*a});
     box(SOLID,q,0,.26,9.2,.26,'#a4a59f',q.heading);box(SOLID,q,8.55,.12,.12,1.9,'#6c706b',q.heading+Math.PI/2);for(const o of [-.8,0,.8])box(SOLID,at(o),8.67,.08,.16,.08,'#e9e4da');
     if((q.k+street.osmId)%4===0){box(SOLID,at(-side*.45),6.3,.75,1.1,.6,'#8d918b',q.heading);box(SOLID,at(-side*.45),7.4,.5,.25,.4,'#6c706b',q.heading);}
     box(SOLID,at(-side*.2),6.35,.16,.32,.16,'#2f3436',q.heading);
     const n=valid[i+1];if(n&&n.k===q.k+1){const nat=(o)=>({x:n.x+Math.cos(n.heading)*o,z:n.z-Math.sin(n.heading)*o});
      for(const o of [-.8,0,.8])cable(at(o),8.8,nat(o),8.8,.32);
      const h=hashId(street.osmId+q.k);for(const [o,y,sag] of [[-.15,6.6,.75],[-.05,6.45,.95],[.05,6.3,.6+(h%5)*.12],[-.25,6.15,1.1]])cable(at(o*side),y,nat(o*side),y,sag);}
    }
   }
  }

  const group=new THREE.Group();group.position.set(x0,0,z0);group.name=`chunk-${cx}:${cz}`;
  for(const [i,batch] of batches.entries()){if(!batch.positions.length)continue;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(batch.positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(batch.uv,2));if([FACADE,ROOF,SOLID,FOLIAGE,PAINT,GLASS].includes(i))geometry.setAttribute('color',new THREE.Float32BufferAttribute(batch.colors,3));geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,materials[i]);mesh.receiveShadow=i!==PAINT&&i!==SIGNS;mesh.castShadow=i===FACADE||i===ROOF||i===SOLID||i===FOLIAGE;group.add(mesh);}
  if(cables.length){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(cables,3));const lines=new THREE.LineSegments(geometry,cableMaterial);group.add(lines);}
  for(const [key,positions] of signalQuads){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();group.add(new THREE.Mesh(geometry,signalMaterials.get(key)));}
  return {group,stats};
 }

 function update(player,viewDistance,time=0,options={}){
  lastTime=time;const network=road.streetWorld;if(!network?.ready){if(chunks.size){clear();revision=-1;}return;}
  if(revision!==network.revision)revision=network.revision;
  const reach=viewDistance+45+CHUNK*.71,keep=reach+CHUNK,pcx=Math.floor(player.x/CHUNK),pcz=Math.floor(player.z/CHUNK),span=Math.ceil(keep/CHUNK),queue=[];
  for(const [key,chunk] of chunks){const d=Math.hypot(chunk.cx*CHUNK+CHUNK/2-player.x,chunk.cz*CHUNK+CHUNK/2-player.z);if(d>keep){disposeChunk(chunk);chunks.delete(key);}}
  for(let cx=pcx-span;cx<=pcx+span;cx++)for(let cz=pcz-span;cz<=pcz+span;cz++){
   const d=Math.hypot(cx*CHUNK+CHUNK/2-player.x,cz*CHUNK+CHUNK/2-player.z);if(d>reach)continue;
   const key=`${cx}:${cz}`,chunk=chunks.get(key),detail=d<NEAR_DETAIL?'near':'far';
   // Behind the rider matters less than ahead of it.
   const ahead=(cx*CHUNK+CHUNK/2-player.x)*Math.sin(player.heading||0)+(cz*CHUNK+CHUNK/2-player.z)*Math.cos(player.heading||0),priority=d-Math.max(0,ahead)*.35;
   if(!chunk||chunk.revision!==revision||(detail==='near'&&chunk.detail==='far'))queue.push({key,cx,cz,detail,priority,missing:!chunk});
  }
  queue.sort((a,b)=>(b.missing-a.missing)||(a.priority-b.priority));
  const start=performance.now(),budget=options.budgetMs??(chunks.size===0?250:FRAME_BUDGET_MS);
  let built=0;for(const item of queue){if(performance.now()-start>budget&&built>0)break;built++;
   const made=buildChunk(network,item.cx,item.cz,item.detail),old=chunks.get(item.key);if(old)disposeChunk(old);
   root.add(made.group);chunks.set(item.key,{...item,group:made.group,stats:made.stats,revision});}
  updateSignals(time);
  const totals={chunks:chunks.size,pending:queue.length-built,roads:0,buildings:0,lamps:0,trees:0,crossings:0,signals:0,shops:0,poles:0,structures:0};for(const c of chunks.values())for(const k of Object.keys(c.stats))totals[k]+=c.stats[k];summary=totals;
 }
 function setNight(amount){nightGlow=Math.max(0,Math.min(1,amount));materials[SIGNS].emissiveIntensity=.08+nightGlow*.55;}
 function dispose(){clear();materials.forEach(m=>m.dispose());cableMaterial.dispose();for(const m of signalMaterials.values())m.dispose();textures.dispose();world.remove(root);}
 return {update,dispose,setNight,get summary(){return summary;},get time(){return lastTime;}};
}
