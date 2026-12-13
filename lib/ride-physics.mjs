// Scooter dynamics: a CVT engine pushing a mass against drag, rolling resistance and brakes,
// and a lean model where the bike turns because it leans (with a short delay), like a real two-wheeler.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=(current,target,rate,dt)=>current+(target-current)*(1-Math.exp(-rate*Math.max(0,dt)));
export const GRAVITY=9.81;
export const SCOOTER={
 baseMassKg:118,     // scooter with fuel
 riderMassKg:66,     // average rider with luggage
 topSpeed:16.67,     // 60 km/h, kept from the original game balance
 maxDriveForce:950,  // N at the rear tyre on launch
 powerW:5600,        // usable power of a ~150cc scooter
 dragArea:.62,       // Cd·A in m²
 rolling:.016,
 engineBrakeN:120,
 brakeDecel:7.2,     // m/s² with both brakes, below the tyre limit
 reverseSpeed:3,     // walking the scooter backwards
 maxLateral:6.3,     // m/s² ≈ 33° lean
 maxLean:.62,
 minRadius:2.3,      // full lock at walking pace
 idleRpm:1600,
 clutchRpm:4200,
 maxRpm:8200,
};
export function riderMass(party){const riders=Array.isArray(party)?party.length:Number.isFinite(party)?party:1;return SCOOTER.baseMassKg+clamp(riders,1,3)*SCOOTER.riderMassKg;}
export function initialDynamics(){return {rpm:SCOOTER.idleRpm,lean:0,pitch:0,accel:0};}

// Longitudinal acceleration (m/s²) for the given controls; positive is forwards.
export function longitudinal(speed,input,massKg=riderMass(1),offRoad=false,topSpeed=SCOOTER.topSpeed){
 const c=SCOOTER,m=Math.max(60,massKg),v=Math.abs(speed),dir=Math.sign(speed);
 const resist=(.5*1.2*c.dragArea*v*v+c.rolling*(offRoad?3:1)*m*GRAVITY)/m;
 if(input.brake){return -dir*(c.brakeDecel+resist);}
 if(input.gas&&speed>=-.05){
  // Power-limited thrust that fades out near the governed top speed.
  const thrust=Math.min(c.maxDriveForce,c.powerW/Math.max(v,1))*(1-Math.pow(clamp(v/topSpeed,0,1),10));
  return thrust/m-resist;
 }
 if(input.reverse&&speed<=.05){return speed>-c.reverseSpeed?-2.4:0;}
 if(v<1e-4)return 0;
 const engineBrake=(input.reverse?c.brakeDecel*.6*m:c.engineBrakeN)/m;
 return -dir*(resist+engineBrake);
}

// CVT: the clutch holds the engine near its power band while speed builds.
export function targetRpm(speed,throttle){
 const c=SCOOTER,v=Math.abs(speed),ratio=Math.min(1,v/c.topSpeed);
 if(throttle)return clamp(c.clutchRpm+ratio*(c.maxRpm-c.clutchRpm)+Math.min(1,v)*600,c.idleRpm,c.maxRpm);
 return clamp(c.idleRpm+ratio*(c.maxRpm-c.idleRpm)*.82,c.idleRpm,c.maxRpm);
}

// Lean the rider wants for this steering input; the path then follows the lean.
export function leanTarget(steer,speed){
 const c=SCOOTER,v=Math.abs(speed),amount=clamp(steer/1.4,-1,1);
 const curvature=amount*Math.min(1/c.minRadius,c.maxLateral/Math.max(v*v,.01));
 return clamp(Math.atan(v*v*curvature/GRAVITY),-c.maxLean,c.maxLean);
}
export function curvatureFor(steer,lean,speed){
 const c=SCOOTER,v=Math.abs(speed),kinematic=clamp(steer/1.4,-1,1)/c.minRadius;
 const dynamic=GRAVITY*Math.tan(lean)/Math.max(v*v,.01);
 // Below jogging pace a scooter is steered by the bars; above it, by leaning.
 const blend=clamp((v-1.5)/3.5,0,1),k=kinematic*(1-blend)+dynamic*blend;
 return clamp(k,-1/c.minRadius,1/c.minRadius);
}

// One integration step for speed, heading change and visual body motion.
export function stepDynamics(state,input,steering,dt,massKg,topSpeed=SCOOTER.topSpeed){
 const c=SCOOTER,speed0=Number(state.speed)||0;
 const accel=longitudinal(speed0,input,massKg,state.offRoad,topSpeed);
 let speed=speed0+accel*dt;
 if(Math.sign(speed)!==Math.sign(speed0)&&speed0!==0&&!(input.reverse&&speed0<=.05)&&!(input.gas&&speed0>=-.05))speed=0;
 if(input.gas&&speed0>=-.05)speed=Math.max(0,speed);
 speed=clamp(speed,-c.reverseSpeed,topSpeed);
 const lean0=Number(state.lean)||0,pitch0=Number(state.pitch)||0,rpm0=Number.isFinite(state.rpm)?state.rpm:c.idleRpm;
 const lean=ease(lean0,speed>0?leanTarget(steering,speed):0,4.2,dt);
 const curvature=curvatureFor(steering,lean,speed);
 const actualAccel=dt>0?(speed-speed0)/dt:0;
 const pitch=ease(pitch0,clamp(-actualAccel*.0085,-.06,.035),7,dt);
 const rpm=ease(rpm0,targetRpm(speed,!!input.gas),input.gas?6:3.2,dt);
 const settle=(v,eps)=>Math.abs(v)<eps?0:v;
 return {speed,curvature,lean:settle(lean,1e-5),pitch:settle(pitch,1e-5),rpm:Math.abs(rpm-c.idleRpm)<.5?c.idleRpm:rpm,accel:settle(actualAccel,1e-4)};
}
