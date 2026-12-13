import * as THREE from 'three';
import {SIGNS,SIGN_COLUMNS,SIGN_ROWS} from './street-shops.mjs';
export function createCityTextures(){
 if(typeof document==='undefined')return {asphalt:null,paving:null,facade:null,roof:null,signs:null,dispose(){}};
 let seed=7341;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;},textures=[];
 function make(size,draw,repeat=1){const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const c=canvas.getContext('2d');draw(c,size);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(repeat,repeat);texture.anisotropy=8;textures.push(texture);return texture;}
 const asphalt=make(512,(c,s)=>{c.fillStyle='#738087';c.fillRect(0,0,s,s);for(let i=0;i<50000;i++){const shade=75+Math.floor(random()*85);c.fillStyle=`rgba(${shade},${shade+4},${shade+5},.24)`;const size=random()<.94?1:2;c.fillRect(random()*s,random()*s,size,size);}});
 const paving=make(512,(c,s)=>{c.fillStyle='#d3d1c2';c.fillRect(0,0,s,s);for(let y=0;y<s;y+=64)for(let x=-64;x<s;x+=128){const dx=x+(y/64%2)*64;c.fillStyle=['#c9c7b9','#d2cfc1','#c4c3b6'][Math.floor(random()*3)];c.fillRect(dx+2,y+2,124,60);c.strokeStyle='#b1b2a8';c.strokeRect(dx+1,y+1,126,62);}});
 const facade=make(1024,(c,s)=>{c.fillStyle='#eee9dc';c.fillRect(0,0,s,s);for(let i=0;i<28000;i++){c.fillStyle=random()<.5?'#ffffff0c':'#67594208';c.fillRect(random()*s,random()*s,2,2);}c.fillStyle='#d0c7b8';c.fillRect(0,0,s,22);c.fillRect(0,s-58,s,58);c.fillStyle='#fcfaf2';c.fillRect(0,22,s,10);c.fillStyle='#b7ae9e';c.fillRect(0,s-61,s,5);c.fillStyle='#f5efe1';c.fillRect(110,220,318,490);c.fillRect(596,220,318,490);for(const x of [130,616]){const grad=c.createLinearGradient(x,245,x+260,650);grad.addColorStop(0,'#637c81');grad.addColorStop(1,'#2b4146');c.fillStyle=grad;c.fillRect(x,244,278,442);c.fillStyle='#e5ddd0';c.fillRect(x+134,244,10,442);c.fillRect(x,454,278,10);c.fillStyle='#ffffff38';c.beginPath();c.moveTo(x+14,260);c.lineTo(x+104,260);c.lineTo(x+15,398);c.fill();c.fillStyle='#b7b09c';c.fillRect(x-18,690,314,15);}});
 const roof=make(512,(c,s)=>{c.fillStyle='#c49473';c.fillRect(0,0,s,s);for(let y=0;y<s;y+=64)for(let x=-64;x<s;x+=64){const dx=x+(y/64%2)*32;c.fillStyle=['#bb8461','#c28e6c','#b77b57'][Math.floor(random()*3)];c.fillRect(dx+1,y+1,62,62);c.fillStyle='#9c674c';c.fillRect(dx+1,y+57,62,5);c.fillStyle='#e0ac8433';c.fillRect(dx+8,y+2,5,54);}});
 // Shop sign atlas: 4 × 8 painted boards, 512 × 128 px each.
 const signCanvas=document.createElement('canvas');signCanvas.width=512*SIGN_COLUMNS;signCanvas.height=128*SIGN_ROWS;const g=signCanvas.getContext('2d');
 SIGNS.forEach((sign,i)=>{const x=(i%SIGN_COLUMNS)*512,y=Math.floor(i/SIGN_COLUMNS)*128;g.fillStyle=sign.bg;g.fillRect(x,y,512,128);
  if(sign.stripe){g.fillStyle='#f6c42b';g.fillRect(x,y+100,512,10);g.fillStyle=sign.stripe;g.fillRect(x,y+110,512,18);}
  g.strokeStyle='rgba(0,0,0,.35)';g.lineWidth=6;g.strokeRect(x+3,y+3,506,122);g.fillStyle=sign.fg;g.textAlign='center';g.textBaseline='middle';
  let size=58;g.font=`900 ${size}px Arial, sans-serif`;while(g.measureText(sign.text).width>470&&size>24){size-=2;g.font=`900 ${size}px Arial, sans-serif`;}g.fillText(sign.text,x+256,y+(sign.stripe?46:50));
  g.font='700 22px Arial, sans-serif';g.globalAlpha=.9;g.fillText(sign.sub,x+256,y+(sign.stripe?84:96));g.globalAlpha=1;
  for(let k=0;k<900;k++){g.fillStyle=k%2?'rgba(255,255,255,.05)':'rgba(0,0,0,.05)';g.fillRect(x+random()*512,y+random()*128,2,2);}});
 const signs=new THREE.CanvasTexture(signCanvas);signs.colorSpace=THREE.SRGBColorSpace;signs.anisotropy=8;textures.push(signs);
 return {asphalt,paving,facade,roof,signs,dispose(){textures.forEach(t=>t.dispose());}};
}
