import * as THREE from 'three';
import {pointInPolygon} from './street-geometry.mjs';
// People walking on the sidewalks near the rider: men in batik or koko shirts with peci, women in gamis with hijab,
// children in school uniform. Drawn with a few instanced meshes, so 40 walkers cost only six draw calls.
const SHIRTS=['#f1ead8','#6b8f71','#b9533f','#3f5f86','#d8b86a','#ffffff','#8c5a3c','#4d7d8c'];
const DRESSES=['#6d9c81','#b67758','#c9b48d','#7a5c8f','#3f6f73','#d6a6a0','#5b7a4a'];
const HIJABS=['#e8dcc4','#2f5f52','#c98b7b','#f0e6d2','#6c8fb3','#3c3c46','#d9b8a0'];
const PANTS=['#3b3f45','#5a4c3e','#2d3b4f','#6b5b4a'];
const SKIN=['#d9a882','#c48f6a','#b07c58','#e0b48f'];

export function pedestrianLook(seed){
 const r=n=>(Math.imul(seed+n,2654435761)>>>0)%1000/1000,kind=r(1)<.45?'woman':r(1)<.85?'man':'child';
 return {kind,skin:SKIN[Math.floor(r(2)*SKIN.length)],shirt:kind==='child'?'#ffffff':kind==='woman'?DRESSES[Math.floor(r(3)*DRESSES.length)]:SHIRTS[Math.floor(r(3)*SHIRTS.length)],
  legs:kind==='child'?'#b23a35':kind==='woman'?null:PANTS[Math.floor(r(4)*PANTS.length)],head:kind==='woman'?HIJABS[Math.floor(r(5)*HIJABS.length)]:r(5)<.55||kind==='child'?'#1c1c1f':null,
  scale:kind==='child'?.72:.93+r(6)*.14,speed:kind==='child'?1.25+r(7)*.4:1+r(7)*.55,idle:r(8)<.18};
}

// Sidewalk spot beside a street at the given offset, or null if it lies on another road or in a building.
function sidewalkSpot(network,segment,t,side){
 const a=segment.a,b=segment.b,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<4)return null;
 const off=segment.width/2+.9,p={x:a.x+dx*t+dz/len*off*side,z:a.z+dz*t-dx/len*off*side};
 const s=network.surfaceAt(p);if(s&&s.distance<s.width/2+.4)return null;
 if(network.obstacles(p,6).some(o=>pointInPolygon(p,o.polygon)))return null;return p;
}

export function createPedestrians(world,{count=40}={}){
 const parts={
  torso:new THREE.BoxGeometry(.4,.58,.24),hips:new THREE.BoxGeometry(.38,.22,.24),leg:new THREE.BoxGeometry(.14,.78,.16),arm:new THREE.BoxGeometry(.1,.58,.11),
  head:new THREE.SphereGeometry(.13,10,8),hat:new THREE.CylinderGeometry(.125,.125,.1,10),hijab:new THREE.SphereGeometry(.165,10,8,0,Math.PI*2,0,Math.PI*.72),skirt:new THREE.CylinderGeometry(.2,.29,.82,8),
 };
 for(const g of [parts.leg,parts.arm])g.translate(0,-g.parameters.height/2,0);
 const material=new THREE.MeshStandardMaterial({roughness:.85});
 const meshes={};
 for(const [key,n] of [['torso',1],['hips',1],['leg',2],['arm',2],['head',1],['hat',1],['hijab',1],['skirt',1]]){const m=new THREE.InstancedMesh(parts[key],material,count*n);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.castShadow=key==='torso'||key==='skirt';m.frustumCulled=false;m.count=0;world.add(m);meshes[key]=m;}
 const people=[],dummy=new THREE.Object3D(),local=new THREE.Matrix4(),base=new THREE.Matrix4(),color=new THREE.Color();let seed=1,cooldown=0;
 function spawn(network,player,ahead=true){
  const near=network.segmentsNear({x:player.x+Math.sin(player.heading||0)*(ahead?45:0),z:player.z+Math.cos(player.heading||0)*(ahead?45:0)},70).filter(s=>s.width>=3.2&&!s.road.bridge);if(!near.length)return null;
  for(let attempt=0;attempt<6;attempt++){const segment=near[(seed*7919+attempt*31)%near.length],t=((seed*0.6180339)%1),side=seed%2?1:-1;seed++;
   const p=sidewalkSpot(network,segment,t,side);if(!p)continue;const d=Math.hypot(p.x-player.x,p.z-player.z);if(d<14||d>110)continue;
   const look=pedestrianLook(seed*13);return {segment,t,side,dir:seed%3?1:-1,x:p.x,z:p.z,heading:0,phase:seed*1.7,look,pause:0,id:seed};}
  return null;
 }
 function update(network,player,dt,time,{limit=count}={}){
  if(!network?.ready){for(const m of Object.values(meshes))m.count=0;people.length=0;return;}
  for(let i=people.length-1;i>=0;i--){const p=people[i];if(Math.hypot(p.x-player.x,p.z-player.z)>140)people.splice(i,1);}
  cooldown-=dt;if(people.length<limit&&cooldown<=0){const person=spawn(network,player,people.length%3!==0);if(person)people.push(person);cooldown=.05;}
  for(const p of people){
   const s=p.segment,dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,len=Math.hypot(dx,dz)||1,close=Math.hypot(p.x-player.x,p.z-player.z);
   // Step aside: stop when the scooter comes close, then carry on.
   const waiting=p.look.idle||(close<4&&Math.abs(player.speed||0)>.5);
   if(!waiting){const nt=p.t+p.dir*p.look.speed*dt/len;if(nt<0||nt>1){p.dir*=-1;}else{const spot=sidewalkSpot(network,s,nt,p.side);if(spot){p.t=nt;p.x=spot.x;p.z=spot.z;}else p.dir*=-1;}p.phase+=dt*p.look.speed*5.2;}
   p.heading=Math.atan2(dx*p.dir,dz*p.dir);p.moving=!waiting;
  }
  const counts={torso:0,hips:0,leg:0,arm:0,head:0,hat:0,hijab:0,skirt:0};
  const put=(key,x,y,z,rx=0,sx=1,sy=1,sz=1,c)=>{dummy.position.set(x,y,z);dummy.rotation.set(rx,0,0);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();local.multiplyMatrices(base,dummy.matrix);const m=meshes[key],i=counts[key]++;m.setMatrixAt(i,local);m.setColorAt(i,color.set(c));};
  for(const p of people){
   const L=p.look,k=L.scale,swing=p.moving?Math.sin(p.phase)*.5:0,bob=p.moving?Math.abs(Math.cos(p.phase))*.03:0;
   dummy.position.set(p.x,0,p.z);dummy.rotation.set(0,p.heading,0);dummy.scale.set(k,k,k);dummy.updateMatrix();base.copy(dummy.matrix);
   const hip=.82+bob;
   if(L.kind==='woman'){put('skirt',0,hip-.38,0,0,1,1,1,L.shirt);}else{put('leg',-.09,hip,0,swing,1,1,1,L.legs);put('leg',.09,hip,0,-swing,1,1,1,L.legs);put('hips',0,hip,0,0,1,1,1,L.legs);}
   put('torso',0,hip+.36,0,0,1,1,1,L.shirt);put('arm',-.26,hip+.62,0,-swing*.8,1,1,1,L.kind==='woman'?L.shirt:L.shirt);put('arm',.26,hip+.62,0,swing*.8,1,1,1,L.shirt);
   put('head',0,hip+.82,0,0,1,1,1,L.skin);
   if(L.kind==='woman')put('hijab',0,hip+.8,-.01,0,1,1.05,1,L.head);else if(L.head)put('hat',0,hip+.95,0,0,1,1,1,L.head);
  }
  for(const [key,m] of Object.entries(meshes)){m.count=counts[key];m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
 }
 function dispose(){for(const m of Object.values(meshes)){world.remove(m);m.dispose();}for(const g of Object.values(parts))g.dispose();material.dispose();}
 return {update,dispose,get count(){return people.length;},get people(){return people;}};
}
