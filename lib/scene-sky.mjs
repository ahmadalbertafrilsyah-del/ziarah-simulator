import * as THREE from 'three';
// Procedural tropical sky: gradient, sun disc and glow, drifting clouds and night stars.
// The same dome lights the city through a PMREM environment map so paint, glass and metal reflect the sky.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));

// Sun path for Java (~7°S): rises in the east at 06:00, passes high in the northern sky, sets at 18:00.
export function sunDirection(hour){
 const t=(hour-6)/12*Math.PI,height=Math.sin(t),elevation=Math.max(-.25,height)*1.0;
 const hx=Math.cos(t),hz=-.32,l=Math.hypot(hx,hz)||1;
 return {x:hx/l*Math.cos(elevation),y:Math.sin(elevation),z:hz/l*Math.cos(elevation),elevation};
}

const vertexShader=`
varying vec3 vDir;
void main(){
 vDir=normalize(position);
 vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0);
 gl_Position=p.xyww;
}`;
const fragmentShader=`
uniform vec3 topColor;uniform vec3 horizonColor;uniform vec3 groundColor;uniform vec3 sunColor;uniform vec3 sunDir;
uniform float daylight;uniform float time;uniform float clouds;uniform float stars;
varying vec3 vDir;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.0,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return v;}
void main(){
 vec3 dir=normalize(vDir);float h=dir.y;
 vec3 col=mix(horizonColor,topColor,pow(clamp(h,0.0,1.0),.55));
 col=mix(col,groundColor,smoothstep(0.0,-.18,h));
 float s=max(dot(dir,normalize(sunDir)),0.0),up=smoothstep(-.12,.05,sunDir.y);
 col+=sunColor*(pow(s,6.0)*.22+pow(s,48.0)*.35)*up;
 if(clouds>0.0&&h>0.0){
  vec2 uv=dir.xz/(h+.12)*1.6+vec2(time*.004,time*.0015);
  float n=fbm(uv),cover=smoothstep(.52,.78,n)*clouds;
  float shade=fbm(uv+normalize(sunDir.xz+1e-4)*.08);
  vec3 lit=mix(vec3(.55,.58,.64),vec3(1.0,.98,.94),clamp(1.1-shade+.25,0.0,1.0));
  vec3 cloud=mix(topColor*.35+horizonColor*.15,lit*(.35+.75*daylight)+sunColor*pow(s,4.0)*.3*up,daylight*.85+.15);
  col=mix(col,cloud,cover*smoothstep(0.0,.12,h));
 }
 if(stars>0.0&&h>0.0){vec2 g=floor(dir.xz/(h+.3)*220.0);float st=step(.9975,hash(g))*stars*smoothstep(0.0,.3,h);col+=vec3(st);}
 col+=sunColor*pow(s,1400.0)*30.0*up;
 gl_FragColor=vec4(col,1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

function domeMaterial(){
 return new THREE.ShaderMaterial({vertexShader,fragmentShader,side:THREE.BackSide,depthWrite:false,depthTest:true,fog:false,uniforms:{
  topColor:{value:new THREE.Color()},horizonColor:{value:new THREE.Color()},groundColor:{value:new THREE.Color()},sunColor:{value:new THREE.Color('#fff1d6')},
  sunDir:{value:new THREE.Vector3(0,1,0)},daylight:{value:1},time:{value:0},clouds:{value:1},stars:{value:0}}});
}

export function createSky(renderer,scene){
 const geometry=new THREE.SphereGeometry(1,48,24),material=domeMaterial(),dome=new THREE.Mesh(geometry,material);
 dome.frustumCulled=false;dome.renderOrder=-10;dome.name='sky-dome';scene.add(dome);
 // Environment lighting comes from a cloud-free copy of the dome rendered into a PMREM cube.
 const envScene=new THREE.Scene(),envMaterial=domeMaterial(),envDome=new THREE.Mesh(geometry,envMaterial);envDome.scale.setScalar(50);envScene.add(envDome);envMaterial.uniforms.clouds.value=.35;
 const pmrem=new THREE.PMREMGenerator(renderer);let envTarget=null,lastKey=null;
 const sunDir=new THREE.Vector3(),deepSky=new THREE.Color('#2f7fc4'),paleSky=new THREE.Color('#b8d6ea');
 function update(light,camera,seconds=0,{environment=true}={}){
  const sun=sunDirection(light.hour);sunDir.set(sun.x,sun.y,sun.z);
  const night=1-light.daylight,sunColor=new THREE.Color('#fff3dc').lerp(new THREE.Color('#ffb36b'),clamp(light.warm*1.3));
  for(const m of [material,envMaterial]){const u=m.uniforms;u.topColor.value.set(light.sky).lerp(deepSky,.55*light.daylight);u.horizonColor.value.set(light.horizon).lerp(paleSky,.35*light.daylight*(1-light.warm));u.groundColor.value.set(light.ground).lerp(new THREE.Color(light.haze),.6);u.sunColor.value.copy(sunColor);u.sunDir.value.copy(sunDir);u.daylight.value=light.daylight;}
  material.uniforms.time.value=seconds;material.uniforms.stars.value=clamp(night*1.4-.3);
  dome.position.copy(camera.position);dome.scale.setScalar(camera.far*.92);
  // Rebuild reflections only when the light changes noticeably (about every 6 game minutes).
  const key=Math.round(light.hour*10);
  if(environment&&key!==lastKey){lastKey=key;const next=pmrem.fromScene(envScene,0,.1,100);envTarget?.dispose();envTarget=next;scene.environment=next.texture;}
  if(!environment&&scene.environment){scene.environment=null;envTarget?.dispose();envTarget=null;lastKey=null;}
  return {sun,sunColor};
 }
 function dispose(){scene.remove(dome);geometry.dispose();material.dispose();envMaterial.dispose();envTarget?.dispose();pmrem.dispose();if(scene.environment)scene.environment=null;}
 return {update,dispose,dome};
}
