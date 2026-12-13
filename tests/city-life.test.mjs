import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {createStreetWorld} from '../lib/street-world.mjs';
import {createRoad,roadPose} from '../lib/route-drive.mjs';
import {normalizeRoute} from '../lib/geo.mjs';
import {createStreetRenderer} from '../lib/street-renderer.mjs';
import {normalizeStreetData,streetTile} from '../lib/street-data.mjs';
import {shopFor,buildingFrontage,SIGNS,SIGN_INDEX,signUv} from '../lib/street-shops.mjs';
import {createPedestrians,pedestrianLook} from '../lib/pedestrians.mjs';

function ampel(){const road=createRoad(normalizeRoute(JSON.parse(fs.readFileSync(new URL('../data/example-route.json',import.meta.url))).response));road.streetWorld=createStreetWorld(road);road.streetWorld.add(JSON.parse(fs.readFileSync(new URL('../data/ampel-street-snapshot.json',import.meta.url))));return road;}

test('city is streamed in chunks without long frames and keeps shops, poles and furniture',()=>{
 const road=ampel(),renderer=createStreetRenderer(new THREE.Group(),road);
 renderer.update({...roadPose(road,0)},420,0);assert.ok(renderer.summary.chunks>0&&renderer.summary.pending>0,'first frame shows the nearest chunks and defers the rest');
 let worst=0;for(let d=0;d<500;d+=.5){const t=performance.now();renderer.update({...roadPose(road,d)},420,0);worst=Math.max(worst,performance.now()-t);}
 assert.ok(worst<150,`worst frame ${worst.toFixed(1)} ms`);
 const s=renderer.summary;assert.equal(s.pending,0);assert.ok(s.shops>50);assert.ok(s.poles>10);assert.ok(s.lamps>5);
 const kept=renderer.summary.chunks;renderer.update({...roadPose(road,500)},420,1);assert.equal(renderer.summary.chunks,kept,'standing still rebuilds nothing');
 renderer.dispose();
});
test('loading a tile no longer clips every building up front',()=>{
 const road=createRoad(normalizeRoute(JSON.parse(fs.readFileSync(new URL('../data/example-route.json',import.meta.url))).response)),world=createStreetWorld(road);
 const t=performance.now();world.add(JSON.parse(fs.readFileSync(new URL('../data/ampel-street-snapshot.json',import.meta.url))));assert.ok(performance.now()-t<400);
 assert.ok(world.obstacles(roadPose(road,200),30).length>0);
});
test('shop uses are deterministic, varied and each sign exists in the atlas',()=>{
 assert.equal(SIGNS.length,32);for(const s of SIGNS){const uv=signUv(SIGN_INDEX[s.text]);assert.ok(uv.u0>=0&&uv.u1<=1&&uv.v0>=0&&uv.v1<=1);}
 const road=ampel(),w=road.streetWorld,types=new Map();
 for(const b of w.nearby(roadPose(road,900),400).buildings){const f=b.parts[0]?buildingFrontage(b.parts[0].polygon,w.surfaceAt):null,u=shopFor(b,f);if(u){assert.ok(SIGN_INDEX[u.sign]!==undefined,u.sign);types.set(u.type,(types.get(u.type)||0)+1);}assert.deepEqual(shopFor(b,f),u);}
 for(const type of ['shop','warung','minimarket','bengkel','masjid'])assert.ok(types.get(type)>0,`${type} appears`);
 assert.equal(shopFor({osmId:5,kind:'mosque',width:20,length:20},null).type,'masjid');
});
test('toll viaducts, river bridges and rivers render from OSM tags',()=>{
 const scale=111320*Math.cos(-7*Math.PI/180),geo=(x,z)=>[112.002+x/scale,-7.002+z/111320],coordinates=[geo(0,-150),geo(0,0),geo(0,200)],road=createRoad({coordinates,cumulative:[0,150,350],distanceM:350});
 const way=(id,c,tags)=>({type:'way',id,tags,geometry:c.map(([lon,lat])=>({lon,lat}))});
 const tile={...streetTile([112.002,-7.002]),bounds:[111.9995,-7.0045,112.0045,-6.9995]};
 const data=normalizeStreetData({elements:[way(1,coordinates,{highway:'secondary',width:'8'}),way(2,[geo(-200,80),geo(200,80)],{highway:'motorway',bridge:'yes',layer:'1'}),way(4,[geo(0,20),geo(0,45)],{highway:'secondary',bridge:'yes'}),way(5,[geo(-200,32),geo(200,32)],{waterway:'river'})]},tile);
 road.streetWorld=createStreetWorld(road);road.streetWorld.add(data);
 assert.ok(road.streetWorld.surfaceAt({x:0,z:182}).drivable,'the street bridge over the river stays drivable');
 assert.equal(road.streetWorld.structuresNear({x:0,z:230},30).length>0,true);
 const r=createStreetRenderer(new THREE.Group(),road);r.update({x:0,z:230,heading:0},420,0,{budgetMs:1e6});assert.ok(r.summary.structures>0);r.dispose();
});
test('pedestrians walk on sidewalks, never on the asphalt, and look Indonesian',()=>{
 const road=ampel(),group=new THREE.Group(),walkers=createPedestrians(group,{count:20}),player={...roadPose(road,300),speed:0};
 for(let i=0;i<400;i++)walkers.update(road.streetWorld,player,1/30,i/30);
 assert.ok(walkers.count>=10);for(const p of walkers.people){const s=road.streetWorld.surfaceAt(p);assert.ok(!s||s.distance>=s.width/2+.4);}
 const kinds=new Set(Array.from({length:60},(_,i)=>pedestrianLook(i).kind));assert.deepEqual([...kinds].sort(),['child','man','woman']);
 assert.ok(Array.from({length:60},(_,i)=>pedestrianLook(i)).filter(l=>l.kind==='woman').every(l=>l.head),'women wear hijab');
 walkers.dispose();
});
import {WALI_LESSONS,answerQuiz,eduScore,readEduProgress,tipOfTheMoment,lessonFor} from '../lib/edu-values.mjs';
import {SEED_LOCATIONS} from '../lib/locations.mjs';
test('every Walisongo maqbarah has a lesson with a valid quiz, and progress is validated',()=>{
 const wali=SEED_LOCATIONS.filter(l=>l.type==='maqbarah');assert.equal(wali.length,9);for(const place of wali)assert.ok(lessonFor(place.id),place.id);
 for(const l of WALI_LESSONS){assert.ok(l.quiz.answer>=0&&l.quiz.answer<l.quiz.options.length);assert.ok(l.story.length>60&&l.practice.length>20);}
 let p={answered:{}};assert.equal(answerQuiz(p,'sunan-ampel',2).correct,false);p=answerQuiz(p,'sunan-ampel',0).progress;assert.equal(eduScore(p).done,1);
 assert.deepEqual(readEduProgress('{"answered":{"sunan-ampel":0,"evil":1,"sunan-giri":"x"}}'),{answered:{'sunan-ampel':0}});assert.deepEqual(readEduProgress('not json'),{answered:{}});
 assert.ok(tipOfTheMoment(0).text&&tipOfTheMoment(123456789).kind);
});
