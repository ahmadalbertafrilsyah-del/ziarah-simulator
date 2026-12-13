import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoad,newDriver,stepDriver} from '../lib/route-drive.mjs';
import {riderMass,leanTarget,targetRpm,longitudinal,SCOOTER} from '../lib/ride-physics.mjs';
import {sunDirection} from '../lib/scene-sky.mjs';
import {engineSound} from '../lib/ride-audio.mjs';

const coordinates=Array.from({length:120},(_,i)=>[112,-7+i*.0005]);
const cumulative=coordinates.map((_,i)=>i*55.66);
const road=createRoad({coordinates,cumulative,distanceM:cumulative.at(-1)});
const run=(state,input,seconds,options)=>{for(let t=0;t<seconds;t+=1/60)state=stepDriver(road,state,input,1/60,options);return state;};

test('scooter accelerates like a loaded 150cc CVT and respects the governed top speed',()=>{
 const two=run(newDriver(road,10),{gas:true},4.5,{massKg:riderMass(2)}),three=run(newDriver(road,10),{gas:true},4.5,{massKg:riderMass(3)});
 assert.ok(two.speed*3.6>38&&two.speed*3.6<56,`two riders ${two.speed*3.6}`);
 assert.ok(three.speed<two.speed,'more load accelerates slower');
 const top=run(newDriver(road,10),{gas:true},25);assert.ok(top.speed<=SCOOTER.topSpeed&&top.speed*3.6>55);
});
test('braking stops exactly with realistic distance and the nose dives',()=>{
 let s={...newDriver(road,10),speed:16};const start=s.progress;let dive=0;
 for(let t=0;t<4;t+=1/60){s=stepDriver(road,s,{brake:true},1/60);dive=Math.max(dive,s.pitch);}
 assert.equal(s.speed,0);assert.ok(s.progress-start>14&&s.progress-start<22);assert.ok(dive>.02);
});
test('cornering leans into the turn with a delay and lean grows with speed',()=>{
 let s={...newDriver(road,10),speed:9};s=stepDriver(road,s,{steer:1},1/60);
 assert.ok(s.lean>0&&s.lean<.05,'lean builds gradually');s=run(s,{steer:1},.6);assert.ok(s.lean>.2);assert.ok(s.heading>0);
 assert.ok(leanTarget(1.4,8)>leanTarget(1.4,2),'walking pace turns upright');assert.ok(leanTarget(.7,10)<leanTarget(1.4,10));assert.ok(Math.abs(leanTarget(1.4,16))<=SCOOTER.maxLean);
 assert.ok(run({...newDriver(road,10),speed:9},{steer:-1},.6).lean<0);
});
test('engine rpm and sound follow the CVT rather than road speed alone',()=>{
 assert.ok(targetRpm(1,true)>targetRpm(1,false)+2000,'clutch engages at high rpm');
 assert.equal(newDriver(road).rpm,SCOOTER.idleRpm);
 assert.ok(engineSound({speed:2,rpm:6000},true,true).frequency>engineSound({speed:2,rpm:1600},true).frequency);
 assert.equal(longitudinal(0,{},riderMass(2)),0);
});
test('sun rises in the east, stands high at noon and sets in the west',()=>{
 const morning=sunDirection(7),noon=sunDirection(12),evening=sunDirection(17),night=sunDirection(23);
 assert.ok(morning.x>0&&evening.x<0);assert.ok(noon.y>morning.y&&noon.y>evening.y);assert.ok(night.y<0);
});
