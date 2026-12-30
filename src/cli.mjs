import {readFile,writeFile} from 'node:fs/promises';
import {renderScene,encodeWav} from './engine.mjs';
try {
  const [, , input, output, solo] = process.argv;
  if(!input||!output) throw new Error('Usage: node src/cli.mjs scene.json output.wav [solo-layer-id]');
  const scene=JSON.parse(await readFile(input,'utf8'));
  const mix=renderScene(scene,{solo:solo??null});
  await writeFile(output,encodeWav(mix),{flag:'wx'});
  console.log(JSON.stringify({duration:mix.duration,sampleRate:mix.sampleRate,peak:mix.peak,scale:mix.scale,rms:mix.rms,output}));
}catch(e){console.error(e.message);process.exitCode=1;}
