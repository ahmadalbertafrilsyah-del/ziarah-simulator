import {clearBuildingFootprint} from './street-clearance.mjs';
import {validateStreetTile,inGeoBounds} from './street-data.mjs';
import {segmentProjection,polygonBounds} from './street-geometry.mjs';
export function nearestRoutePoint(road,p){let best={distance:Infinity,progress:p.progress||0};for(let i=1;i<road.points.length;i++){const q=segmentProjection(p,road.points[i-1],road.points[i]),progress=road.cumulative[i-1]+q.t*(road.cumulative[i]-road.cumulative[i-1]);if(q.distance<best.distance-.05||(Math.abs(q.distance-best.distance)<.05&&Math.abs(progress-(p.progress||0))<Math.abs(best.progress-(p.progress||0))))best={...q,progress};}return best;}
export function createStreetWorld(road){
 const tiles=new Map(),footprintCache=new Map();let sourceBuildingCount=0;let revision=0,roads=[],buildings=[],segments=[],roadGrid=new Map(),buildingGrid=new Map(),structures=[],structureGrid=new Map(),waters=[],waterGrid=new Map();
 const key=(x,z)=>`${Math.floor(x/50)}:${Math.floor(z/50)}`;
 function index(grid,item,minX,minZ,maxX,maxZ){for(let x=Math.floor(minX/50);x<=Math.floor(maxX/50);x++)for(let z=Math.floor(minZ/50);z<=Math.floor(maxZ/50);z++){const k=`${x}:${z}`;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(item);}}
 function query(grid,p,radius){const out=new Set();for(let x=Math.floor((p.x-radius)/50);x<=Math.floor((p.x+radius)/50);x++)for(let z=Math.floor((p.z-radius)/50);z<=Math.floor((p.z+radius)/50);z++)for(const item of grid.get(`${x}:${z}`)||[])out.add(item);return [...out];}
 function rebuild(){const roadMap=new Map(),buildingMap=new Map(),structureMap=new Map(),waterMap=new Map();for(const tile of tiles.values()){
  for(const r of tile.structures||[]){const key=r.id+':'+r.coordinates[0].join(',');structureMap.set(key,{...r,id:key,points:r.coordinates.map(road.fromGeo)});}
  for(const w of tile.waters||[]){const key=w.id+':'+w.coordinates[0].join(',');waterMap.set(key,{...w,id:key,points:w.coordinates.map(road.fromGeo)});}
  for(const r of tile.roads){const key=r.id+':'+r.coordinates[0].join(',')+':'+r.coordinates.at(-1).join(',');roadMap.set(key,{...r,id:key,points:r.coordinates.map(road.fromGeo)});}
  for(const b of tile.buildings){const polygon=b.coordinates.map(road.fromGeo),bounds=polygonBounds(polygon);if(bounds.width<.5||bounds.length<.5||bounds.width>350||bounds.length>350)continue;buildingMap.set(b.id,{...b,...bounds,polygon,kind:'scenery'});}
 }roads=[...roadMap.values()];sourceBuildingCount=buildingMap.size;buildings=[];segments=[];roadGrid=new Map();buildingGrid=new Map();
 for(const r of roads)for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],segment={id:`${r.id}:${i}`,a,b,width:r.width,road:r};segments.push(segment);index(roadGrid,segment,Math.min(a.x,b.x)-r.width,Math.min(a.z,b.z)-r.width,Math.max(a.x,b.x)+r.width,Math.max(a.z,b.z)+r.width);}
 // Clipping footprints against streets is the costly step of loading a tile, so it runs lazily:
 // only buildings that are rendered or collided with pay for it, spread over many frames.
 for(const b of buildingMap.values()){
  const building={...b};let parts=null;
  const resolve=()=>{if(parts)return parts;const nearby=query(roadGrid,b,Math.hypot(b.width,b.length)/2+22),signature=b.id+':'+b.polygon.map(p=>`${p.x.toFixed(3)},${p.z.toFixed(3)}`).join(';')+':'+nearby.map(s=>s.id+':'+s.width).join('|');parts=footprintCache.get(signature);if(!parts){parts=clearBuildingFootprint(b,nearby);footprintCache.set(signature,parts);}return parts;};
  Object.defineProperty(building,'parts',{get:resolve,enumerable:true});Object.defineProperty(building,'polygon',{get:()=>resolve()[0]?.polygon||[],enumerable:true});
  buildings.push(building);index(buildingGrid,building,b.x-b.width/2,b.z-b.length/2,b.x+b.width/2,b.z+b.length/2);
 }
 structures=[...structureMap.values()];structureGrid=new Map();for(const r of structures)for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],segment={id:`${r.id}:${i}`,a,b,width:r.width,structure:r};index(structureGrid,segment,Math.min(a.x,b.x)-r.width,Math.min(a.z,b.z)-r.width,Math.max(a.x,b.x)+r.width,Math.max(a.z,b.z)+r.width);}
 waters=[...waterMap.values()];waterGrid=new Map();for(const r of waters)for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i],segment={id:`${r.id}:${i}`,a,b,width:r.width,water:r};index(waterGrid,segment,Math.min(a.x,b.x)-r.width,Math.min(a.z,b.z)-r.width,Math.max(a.x,b.x)+r.width,Math.max(a.z,b.z)+r.width);}
 while(footprintCache.size>22000)footprintCache.delete(footprintCache.keys().next().value);revision++;
 }
 function add(data){validateStreetTile(data);tiles.delete(data.id);tiles.set(data.id,data);while(tiles.size>5)tiles.delete(tiles.keys().next().value);rebuild();return snapshot();}
 function covers(p,margin=0){const geo=road.toGeo(p),pad=margin/111320;return [...tiles.values()].some(t=>inGeoBounds(geo,[t.bounds[0]+pad,t.bounds[1]+pad,t.bounds[2]-pad,t.bounds[3]-pad]));}
 // Hot path (sidewalks, poles, collisions): scan grid cells directly, without temporary sets or copies.
 function surfaceAt(p){let best=null,bestGap=Infinity;const r=25,cx0=Math.floor((p.x-r)/50),cx1=Math.floor((p.x+r)/50),cz0=Math.floor((p.z-r)/50),cz1=Math.floor((p.z+r)/50);
  for(let x=cx0;x<=cx1;x++)for(let z=cz0;z<=cz1;z++){const cell=roadGrid.get(`${x}:${z}`);if(!cell)continue;for(const s of cell){
   const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z,l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p.x-s.a.x)*dx+(p.z-s.a.z)*dz)/l)):0,px=s.a.x+t*dx,pz=s.a.z+t*dz,distance=Math.hypot(p.x-px,p.z-pz),gap=distance-s.width/2;
   if(gap<bestGap){bestGap=gap;best={x:px,z:pz,t,distance,width:s.width,road:s.road,segment:s};}}}
  if(!best)return null;best.name=best.road.name;best.drivable=best.distance<=best.width/2+.65;return best;}
 function laneOffset(p){const s=surfaceAt(p);return s?.drivable?-Math.min(1.9,Math.max(.45,s.width*.23)):-1.9;}
 function nearby(p,range=420){return {roads:[...new Set(query(roadGrid,p,range).filter(s=>segmentProjection(p,s.a,s.b).distance<range+s.width).map(s=>s.road))],buildings:query(buildingGrid,p,range).filter(b=>Math.hypot(b.x-p.x,b.z-p.z)<range+Math.hypot(b.width,b.length)/2).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))};}
 function snapshot(){const result={revision,tiles:tiles.size,roads:roads.length,buildings:sourceBuildingCount};Object.defineProperty(result,'renderBuildings',{get:()=>buildings.filter(b=>b.parts.length).length,enumerable:false});return result;}
 return {add,covers,surfaceAt,laneOffset,nearby,segmentsNear:(p,r=30)=>query(roadGrid,p,r),obstacles:(p,r=70)=>query(buildingGrid,p,r).flatMap(b=>b.parts),structuresNear:(p,r=60)=>query(structureGrid,p,r),watersNear:(p,r=60)=>query(waterGrid,p,r),snapshot,get revision(){return revision;},get ready(){return tiles.size>0;},get segments(){return segments;},get roads(){return roads;},get buildings(){return buildings.filter(b=>b.parts.length);},cell:key};
}
