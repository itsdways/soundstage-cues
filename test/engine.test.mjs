import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultScene,makeLayer,validateScene,renderScene,spatialCue,encodeWav,TYPES} from '../src/engine.mjs';
const scene=(type='footstep')=>({version:1,name:'Test',duration:2,sampleRate:16000,masterGain:.8,listener:{from:{x:0,z:0},to:{x:0,z:0},headingDeg:0},layers:[{...makeLayer(type,'a',2),interval:0,x:0,z:0}]});
const power=x=>x.reduce((n,v)=>n+v*v,0);
test('default scene validates and renders finite, bounded stereo PCM',()=>{
 const out=renderScene(defaultScene());
 assert.equal(out.left.length,352800);assert.equal(out.right.length,out.left.length);assert(out.peak>0&&out.peak<=.98);
 assert(out.left.every(Number.isFinite));assert(out.right.every(Number.isFinite));
});
test('seeded frame data is repeatable; a seed edit changes output',()=>{
 const s=scene('water'),a=renderScene(s);assert.deepEqual(a.left,renderScene(s).left);s.layers[0].seed++;
 assert.notDeepEqual(a.left,renderScene(s).left);
});
test('all six effect families render nonzero finite audio',()=>{
 for(const type of TYPES){const r=renderScene(scene(type));assert(r.peak>.001,type);assert(r.left.every(Number.isFinite),type);}
});
test('distance reduces gain and heading rotates the stereo field',()=>{
 const near=spatialCue({x:1,z:0},{x:0,z:0}),far=spatialCue({x:30,z:0},{x:0,z:0}),turned=spatialCue({x:1,z:0},{x:0,z:0},180);
 assert(near.right>far.right);assert(near.right>.8&&near.left<.001);assert(turned.left>.8&&turned.right<.001);
});
test('listener motion changes left versus right in rendered audio',()=>{
 const s=scene('water');s.listener.from.x=-8;s.listener.to.x=8;const o=renderScene(s);
 assert(power(o.right.slice(0,8000))>power(o.left.slice(0,8000))*3);
 assert(power(o.left.slice(-8000))>power(o.right.slice(-8000))*3);
});
test('occlusion reduces signal level',()=>{
 const s=scene('water'),a=renderScene(s);s.layers[0].occlusion=1;const b=renderScene(s);assert(b.rms<a.rms*.6);
});
test('timing, mute and solo are respected',()=>{
 const s=scene('footstep');s.layers[0].start=.5;s.layers[0].end=1.5;
 const b=renderScene(s);assert.equal(power(b.left.slice(0,8000)),0);assert.equal(power(b.left.slice(24000)),0);assert(b.rms>0);
 s.layers.push({...makeLayer('water','b',2),gain:.5});assert.deepEqual(renderScene(s,{solo:'a'}).left,b.left);
 s.layers[0].muted=true;assert.equal(renderScene(s,{solo:'a'}).peak,0);assert.throws(()=>renderScene(s,{solo:'missing'}),/Unknown solo/);
});
test('repeated event starts occur and use seeded variation',()=>{
 const s=scene('footstep');s.layers[0].interval=.8;const a=renderScene(s);
 assert(power(a.left.slice(0,4800))>0);assert(power(a.left.slice(12800,17600))>0);
 assert.equal(power(a.left.slice(6000,12000)),0);
 assert.notDeepEqual(a.left.slice(0,4800),a.left.slice(12800,17600));
});
test('WAV is RIFF PCM16 stereo with exact frame count',()=>{
 const r=renderScene(scene()),bytes=encodeWav(r),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),ascii=(from,to)=>String.fromCharCode(...bytes.slice(from,to));
 assert.equal(ascii(0,4),'RIFF');assert.equal(ascii(8,12),'WAVE');assert.equal(ascii(36,40),'data');
 assert.equal(v.getUint16(20,true),1);assert.equal(v.getUint16(22,true),2);assert.equal(v.getUint16(34,true),16);assert.equal(v.getUint32(24,true),16000);
 assert.equal(v.getUint32(40,true),r.left.length*4);assert.equal(bytes.length,r.left.length*4+44);
});
test('invalid versions, excessive bounds, duplicate IDs and invalid repeat are rejected',()=>{
 for(const modify of [s=>s.version=2,s=>s.duration=60,s=>s.sampleRate=192000,s=>s.layers.push(s.layers[0]),s=>s.layers[0].interval=.1,s=>s.layers[0].gain='hi',s=>s.layers[0].end=0,s=>s.layers[0].seed=.2]){
  const s=scene();modify(s);assert.throws(()=>validateScene(s));
 }
});
test('mix headroom scaling limits clipping and exposes scale',()=>{
 const s=scene('creak');s.masterGain=1;s.layers=Array.from({length:8},(_,i)=>({...s.layers[0],id:'a'+i,gain:1,seed:7}));
 const a=renderScene(s);assert(a.peak<=.9800001);assert(a.scale<1);
});
