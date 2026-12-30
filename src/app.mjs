import {TYPES,defaultScene,makeLayer,validateScene,renderScene,encodeWav} from './engine.mjs';
const $=id=>document.getElementById(id);
const colors={wind:'#8ec0db',water:'#59cbde',footstep:'#e0b67a',splash:'#79e0bb',creak:'#dba5b7',click:'#d7b8f1'};
let scene=defaultScene(),audioContext=null,player=null,rendered=null,serial=0;
function status(t){$('status').textContent=t}
function stop(){if(player){try{player.stop()}catch{} player=null;} $('stop').disabled=true;}
function dirty(){stop();rendered=null;status('Edited · render to hear');$('peak').textContent=$('rms').textContent=$('scale').textContent='—';drawWave(null);drawMap();}
function safeNumber(el,previous){const v=Number(el.value),min=Number(el.min),max=Number(el.max);if(!Number.isFinite(v)||el.value===''){el.value=previous;return previous}return Math.max(min,Math.min(max,v));}
function bind(id,get,set,number=true,rebuild=false){
  const el=$(id);el.onchange=()=>{set(number?safeNumber(el,get()):el.value);el.value=get();dirty();if(rebuild)drawLayers()};el.value=get();
}
function drawFields(){
  bind('scene-name',()=>scene.name,v=>scene.name=v,false);
  bind('duration',()=>scene.duration,v=>{scene.duration=v;for(const l of scene.layers){l.start=Math.min(l.start,v-.1);l.end=Math.max(l.start+.1,Math.min(l.end,v));}},true,true);
  const sr=$('sampleRate');sr.value=scene.sampleRate;sr.onchange=()=>{scene.sampleRate=Number(sr.value);dirty()};
  bind('from-x',()=>scene.listener.from.x,v=>scene.listener.from.x=v);bind('from-z',()=>scene.listener.from.z,v=>scene.listener.from.z=v);
  bind('to-x',()=>scene.listener.to.x,v=>scene.listener.to.x=v);bind('to-z',()=>scene.listener.to.z,v=>scene.listener.to.z=v);
  bind('heading',()=>scene.listener.headingDeg,v=>scene.listener.headingDeg=v);
  bind('masterGain',()=>scene.masterGain,v=>scene.masterGain=v);
}
function svgNode(type,attrs,text=''){const el=document.createElementNS('http://www.w3.org/2000/svg',type);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,v);if(text)el.textContent=text;return el;}
function drawMap(){
  const container=$('map-data');container.replaceChildren();
  const points=[scene.listener.from,scene.listener.to,...scene.layers],extent=Math.max(8,...points.map(p=>Math.max(Math.abs(p.x),Math.abs(p.z))));
  const scale=104/extent, xy=p=>[220+p.x*scale,130-p.z*scale];
  const [fx,fy]=xy(scene.listener.from),[tx,ty]=xy(scene.listener.to);
  container.append(svgNode('path',{d:`M ${fx} ${fy} L ${tx} ${ty}`,stroke:'#86e6c0','stroke-width':2,'stroke-dasharray':'6 5',fill:'none'}));
  for(const l of scene.layers){
    const[x,y]=xy(l),col=colors[l.type];container.append(svgNode('circle',{cx:x,cy:y,r:13,fill:col,opacity:.12}),svgNode('circle',{cx:x,cy:y,r:4,fill:col,opacity:l.muted?.25:1}));
    container.append(svgNode('text',{x:x+9,y:y-8,fill:col,'font-size':10},l.id));
  }
  container.append(svgNode('circle',{cx:fx,cy:fy,r:5,fill:'#86e6c0'}),svgNode('text',{x:fx+10,y:fy+16,fill:'#d1eadf','font-size':11},'START'),
    svgNode('circle',{cx:tx,cy:ty,r:6,stroke:'#86e6c0',fill:'#15252d','stroke-width':2}),svgNode('text',{x:tx+10,y:ty-9,fill:'#d1eadf','font-size':11},'END'));
  container.append(svgNode('text',{x:15,y:20,fill:'#8ba4aa','font-size':10},' +Z ↑'));
}
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function field(l,key,name,min,max,step,control){const label=node('label','',name),inp=node('input');inp.type='number';inp.min=min;inp.max=max;inp.step=step;inp.value=l[key];inp.dataset.cue=l.id;inp.dataset.field=key;label.append(inp);control.append(label);
  inp.onchange=()=>{let v=safeNumber(inp,l[key]);if(key==='interval'&&v>0&&v<.2)v=.2;if(key==='seed')v=Math.round(v);if(key==='start')v=Math.min(v,l.end-.01);if(key==='end')v=Math.max(v,l.start+.01);l[key]=v;inp.value=v;dirty();drawLayers()};
}
function drawLayers(){
  const root=$('layers');root.replaceChildren();$('add').disabled=scene.layers.length>=8;
  for(const l of scene.layers){
    const row=node('article','cue '+(l.muted?'muted':''));row.dataset.layer=l.id;const title=node('div','cue-title');
    const name=node('strong');const dot=node('i');dot.style.background=colors[l.type];name.append(dot,document.createTextNode(l.id));title.append(name);
    const type=node('select');type.setAttribute('aria-label',l.id+' effect');for(const t of TYPES){const opt=node('option','',t);opt.value=t;type.append(opt)}type.value=l.type;type.onchange=()=>{l.type=type.value;dirty();drawLayers()};title.append(type);row.append(title);
    const controls=node('div','cue-controls');field(l,'gain','Gain',0,1,.05,controls);field(l,'x','X (m)',-50,50,.5,controls);field(l,'z','Z (m)',-50,50,.5,controls);field(l,'occlusion','Occlusion',0,1,.1,controls);field(l,'seed','Seed',0,4294967295,1,controls);field(l,'start','Start (s)',0,scene.duration,.1,controls);field(l,'end','End (s)',.01,scene.duration,.1,controls);if(!['wind','water'].includes(l.type)) field(l,'interval','Repeat (s; 0 once)',0,30,.1,controls);row.append(controls);
    const buttons=node('div','cue-btns'),lab=node('label','mute','Mute'),check=node('input');check.type='checkbox';check.checked=l.muted;check.setAttribute('aria-label','Mute '+l.id);check.onchange=()=>{l.muted=check.checked;dirty();drawLayers()};lab.prepend(check);
    const solo=node('button','secondary','Solo WAV');solo.setAttribute('aria-label','Export '+l.id+' WAV');solo.onclick=()=>fileWav(l.id);
    const remove=node('button','danger','Remove');remove.setAttribute('aria-label','Remove '+l.id);remove.onclick=()=>{scene.layers=scene.layers.filter(x=>x!==l);dirty();drawLayers()};buttons.append(lab,solo,remove);row.append(buttons);
    const timeline=node('div','timeline'),bar=node('span');bar.style.left=(l.start/scene.duration*100)+'%';bar.style.width=((l.end-l.start)/scene.duration*100)+'%';timeline.setAttribute('aria-label',`${l.id}: ${l.start} to ${l.end} seconds`);timeline.append(bar);row.append(timeline);root.append(row);
  }
}
function drawWave(out){const canvas=$('wave'),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.fillStyle='#0a161b';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#2b4549';for(const y of [h*.25,h*.75]){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
  if(!out)return;
  for(const [data,center,color] of [[out.left,h*.25,'#86e6c0'],[out.right,h*.75,'#6bcad9']]){
    ctx.strokeStyle=color;ctx.beginPath();for(let x=0;x<w;x++){let max=0;const start=Math.floor(x*data.length/w),end=Math.max(start+1,Math.floor((x+1)*data.length/w));for(let i=start;i<end;i++)max=Math.max(max,Math.abs(data[i]||0));ctx.moveTo(x,center-max*h*.23);ctx.lineTo(x,center+max*h*.23);}ctx.stroke();
  }
}
function render(solo=null){
  const out=renderScene(scene,{solo});if(!solo){rendered=out;drawWave(out);$('peak').textContent=out.peak.toFixed(3);$('rms').textContent=out.rms.toFixed(3);$('scale').textContent=out.scale.toFixed(3);}
  return out;
}
function download(bytes,name,type){const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const filename=()=>scene.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'soundscape';
function fileWav(solo=null){try{const out=solo?render(solo):(rendered||render());download(encodeWav(out),filename()+(solo?'-'+solo:'')+'.wav','audio/wav');status('WAV exported · '+out.duration.toFixed(1)+'s');}catch(e){status(e.message)}}
$('play').onclick=async()=>{try{stop();if(!audioContext){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw new Error('Web Audio playback unavailable. WAV export still works.');audioContext=new C()}await audioContext.resume();const out=rendered||render(),buf=audioContext.createBuffer(2,out.left.length,out.sampleRate);buf.copyToChannel(out.left,0);buf.copyToChannel(out.right,1);player=audioContext.createBufferSource();player.buffer=buf;player.connect(audioContext.destination);const started=player;started.onended=()=>{if(player===started){player=null;$('stop').disabled=true;status('Playback complete')}};player.start();$('stop').disabled=false;status('Playing · '+out.duration.toFixed(1)+'s')}catch(e){status(e.message)}};
$('stop').onclick=()=>{stop();status('Stopped')};
$('wav').onclick=()=>fileWav();
$('json').onclick=()=>{try{download(JSON.stringify(validateScene(scene),null,2),filename()+'.json','application/json');status('JSON exported')}catch(e){status(e.message)}};
$('import').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>256*1024)throw new Error('Choose a scene JSON smaller than 256 KiB');scene=validateScene(JSON.parse(await f.text()));dirty();drawFields();drawLayers();status('Scene loaded · render to hear')}catch(e){status('Import rejected: '+e.message)}finally{e.target.value=''}};
$('add').onclick=()=>{if(scene.layers.length>=8)return;let id;do{id='cue-'+ ++serial}while(scene.layers.some(l=>l.id===id));scene.layers.push(makeLayer('footstep',id,scene.duration));dirty();drawLayers()};
$('reset').onclick=()=>{scene=defaultScene();dirty();drawFields();drawLayers();status('Example restored')};
drawFields();drawLayers();drawMap();drawWave(null);
