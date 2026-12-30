// Original procedural nonmusical sound design. No recordings, model calls or dependencies.
export const TYPES = ['wind', 'water', 'footstep', 'splash', 'creak', 'click'];
const AMBIENT = new Set(['wind', 'water']);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b-a)*t;
const finite = (v, name, min, max) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)
    throw new Error(name + ' must be a number from ' + min + ' to ' + max);
  return v;
};
const point = (p,n) => ({x:finite(p?.x,n+'.x',-50,50), z:finite(p?.z,n+'.z',-50,50)});

export function validateScene(s) {
  if (s?.version !== 1) throw new Error('Unsupported cue-scene version (expected 1)');
  const duration = finite(s.duration,'duration',1,30);
  if (![16000,22050,44100,48000].includes(s.sampleRate)) throw new Error('Unsupported sampleRate');
  if (!Array.isArray(s.layers) || s.layers.length > 8) throw new Error('Expected 0–8 layers');
  const ids = new Set();
  const layers = s.layers.map((l,i) => {
    const key='layer '+(i+1);
    if (typeof l?.id !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(l.id) || ids.has(l.id)) throw new Error(key+' needs a unique simple id');
    ids.add(l.id);
    if (!TYPES.includes(l.type)) throw new Error(key+' has unsupported type');
    const seed=finite(l.seed,key+' seed',0,4294967295);
    if (!Number.isInteger(seed)) throw new Error(key+' seed must be an integer');
    const start=finite(l.start,key+' start',0,duration);
    const end=finite(l.end,key+' end',start,duration);
    if (end<=start) throw new Error(key+' end must exceed start');
    const interval=finite(l.interval,key+' interval',0,30);
    if (interval!==0 && interval<.2) throw new Error(key+' interval must be 0 or at least .2 seconds');
    if (typeof l.muted!=='boolean') throw new Error(key+' muted must be true or false');
    return {id:l.id,type:l.type,seed,start,end,interval,gain:finite(l.gain,key+' gain',0,1),
      ...point(l,key),occlusion:finite(l.occlusion,key+' occlusion',0,1),muted:l.muted};
  });
  return {version:1,name:String(s.name??'Untitled soundscape').slice(0,80),duration,sampleRate:s.sampleRate,
    masterGain:finite(s.masterGain,'masterGain',0,1), listener:{from:point(s.listener?.from,'listener.from'),
      to:point(s.listener?.to,'listener.to'),headingDeg:finite(s.listener?.headingDeg,'headingDeg',-180,180)},layers};
}
export function rng(seed) {
  let x=(seed>>>0) ^ 0x9e3779b9;
  return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
}
export function spatialCue(source, listener, headingDeg=0) {
  const x=source.x-listener.x,z=source.z-listener.z;
  const heading=headingDeg*Math.PI/180;
  const distance=Math.hypot(x,z);
  const lateral=x*Math.cos(heading)-z*Math.sin(heading);
  const pan=distance>1e-9?clamp(lateral/distance,-1,1):0;
  const angle=(pan+1)*Math.PI/4;
  const attenuation=1/(1+distance*.16);
  return {left:Math.cos(angle)*attenuation,right:Math.sin(angle)*attenuation,distance,pan};
}
const eventLength={footstep:.31,splash:.66,creak:.9,click:.09};
function fade(t,d,edge=.015){return clamp(Math.min(t/edge,(d-t)/edge),0,1);}
function filteredNoise(random, sr, hz) {
  let v=0;const k=1-Math.exp(-2*Math.PI*hz/sr);
  return ()=>{v+=(random()*2-1-v)*k;return v};
}
function sound(type, seed, duration, sr) {
  const n=Math.ceil(duration*sr), out=new Float32Array(n), random=rng(seed);
  const low=filteredNoise(random,sr,130), middle=filteredNoise(random,sr,900), high=filteredNoise(random,sr,4100);
  const phase=random()*2*Math.PI;
  const variant=.83+.34*random();
  for(let i=0;i<n;i++){
    const t=i/sr;
    const f=fade(t,duration,type==='wind'||type==='water'?.09:.008);
    let sample=0;
    if(type==='wind') {
      const gust=.42+.3*Math.sin(2*Math.PI*.17*t+phase)+.2*Math.sin(2*Math.PI*.39*t+phase*.7);
      sample=(low()*1.5+middle()*.32)*gust;
    } else if(type==='water') {
      const lap=(.55+.45*Math.sin(2*Math.PI*.60*t+phase))**2;
      sample=(middle()*.7+high()*.16+low()*.6)*lap;
    } else if(type==='footstep') {
      // Damped heel and granular scuff. Each event uses a separate seed.
      const thump=Math.sin(2*Math.PI*72*variant*t)*Math.exp(-24*t);
      sample=thump*.3+low()*Math.exp(-15*t)*.65+high()*Math.exp(-11*Math.abs(t-.07))*.43;
    } else if(type==='splash') {
      sample=(high()*.55+middle()*.75)*Math.exp(-5.8*t)*(1+.13*Math.sin(2*Math.PI*8*t+phase));
    } else if(type==='creak') {
      const groan=(Math.sin(2*Math.PI*(87*variant*t+12*t*t)+phase)+Math.sin(2*Math.PI*(144*variant*t+23*t*t))*.28);
      sample=(groan*.23+middle()*.18)*Math.sin(Math.PI*clamp(t/duration,0,1))**1.3;
    } else if(type==='click') {
      sample=(high()*.49+Math.sin(2*Math.PI*810*variant*t)*.19)*Math.exp(-60*t);
    }
    out[i]=clamp(sample*f,-1,1);
  }
  return out;
}
export function renderScene(raw,{solo=null}={}) {
  const s=validateScene(raw),sr=s.sampleRate,n=Math.round(sr*s.duration);
  if(solo!==null&&!s.layers.some(l=>l.id===solo)) throw new Error('Unknown solo layer');
  const left=new Float32Array(n),right=new Float32Array(n);
  for(const l of s.layers){
    if(l.muted || (solo!==null&&l.id!==solo) || l.gain===0) continue;
    const begin=Math.round(l.start*sr), limit=Math.min(n,Math.round(l.end*sr));
    // Simple occlusion control: lower high frequencies and direct level; not a physical acoustics solver.
    const k=1-Math.exp(-2*Math.PI*lerp(Math.min(sr*.46,8000),360,l.occlusion)/sr);
    let lowpass=0;
    function add(clip,at){
      for(let j=0;j<clip.length && at+j<limit;j++){
        const i=at+j;
        const progress=i/Math.max(1,n-1);
        const listener={x:lerp(s.listener.from.x,s.listener.to.x,progress),z:lerp(s.listener.from.z,s.listener.to.z,progress)};
        const g=spatialCue(l,listener,s.listener.headingDeg);
        const tail=clamp((limit-i)/(.015*sr),0,1);
        lowpass+=(clip[j]-lowpass)*k;
        const sample=lowpass*l.gain*(1-.62*l.occlusion)*s.masterGain*tail;
        left[i]+=sample*g.left;right[i]+=sample*g.right;
      }
    }
    if(AMBIENT.has(l.type)){
      add(sound(l.type,l.seed,(limit-begin)/sr,sr),begin);
    }else{
      const step=l.interval?Math.round(l.interval*sr):limit-begin;
      let index=0;
      for(let at=begin;at<limit;at+=Math.max(1,step)){
        lowpass=0;
        add(sound(l.type,(l.seed+Math.imul(index++,0x45d9f3b))>>>0,eventLength[l.type],sr),at);
      }
    }
  }
  let prePeak=0;for(let i=0;i<n;i++){
    const f=fade(i/sr,s.duration,.015);left[i]*=f;right[i]*=f;
    prePeak=Math.max(prePeak,Math.abs(left[i]),Math.abs(right[i]));
  }
  // Fixed global scaling, only if needed, to prevent clipping. Exposed to user.
  const scale=prePeak>.98?.98/prePeak:1;
  let energy=0;
  for(let i=0;i<n;i++){left[i]*=scale;right[i]*=scale;energy+=left[i]**2+right[i]**2;}
  return {left,right,sampleRate:sr,duration:s.duration,peak:prePeak*scale,scale,rms:Math.sqrt(energy/(n*2))};
}
export function encodeWav({left,right,sampleRate}){
  if(left.length!==right.length || !(sampleRate>0))throw new Error('Invalid stereo PCM');
  const buf=new ArrayBuffer(44+left.length*4),v=new DataView(buf), ascii=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  ascii(0,'RIFF');v.setUint32(4,buf.byteLength-8,true);ascii(8,'WAVE');ascii(12,'fmt ');
  v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,sampleRate,true);
  v.setUint32(28,sampleRate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,left.length*4,true);
  const pcm=x=>Math.round(clamp(x,-1,1)*(x<0?32768:32767));
  for(let i=0;i<left.length;i++){v.setInt16(44+i*4,pcm(left[i]),true);v.setInt16(46+i*4,pcm(right[i]),true);}
  return new Uint8Array(buf);
}
export const makeLayer = (type='footstep',id='cue-1',duration=8)=>({type,id,seed:42,start:0,end:duration,interval:AMBIENT.has(type)?0:1.2,gain:.35,x:1,z:3,occlusion:0,muted:false});
export function defaultScene(){
  return {version:1,name:'Quiet shoreline',duration:8,sampleRate:44100,masterGain:.72,
    listener:{from:{x:0,z:0},to:{x:3,z:5},headingDeg:0},
    layers:[
      {...makeLayer('water','shore-water'),gain:.8,x:5,z:4,seed:22},
      {...makeLayer('wind','shore-wind'),gain:.5,x:-5,z:2,seed:91},
      {...makeLayer('footstep','gravel-walk'),start:1.0,end:6.2,interval:.6,gain:.42,x:1,z:1,seed:85},
      {...makeLayer('creak','dock-creak'),start:6.3,end:7.8,interval:0,gain:.7,x:3,z:6,seed:17}
    ]};
}
