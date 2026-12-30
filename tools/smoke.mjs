// Optional browser QA. Run a static server first. Use a local Playwright installation.
// PLAYWRIGHT_MODULE may point to a module path if it isn't installed in this repository.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.argv[2]||'http://127.0.0.1:8080';
const browser=await chromium.launch({headless:true,args:['--mute-audio'],...(process.env.PLAYWRIGHT_CHROME_PATH?{executablePath:process.env.PLAYWRIGHT_CHROME_PATH}:{})});
const context=await browser.newContext({viewport:{width:1440,height:1080},acceptDownloads:true});
const tmp=await mkdtemp(path.join(tmpdir(),'soundstage-smoke-'));
try{
 const page=await context.newPage();
 const errors=[],offOrigin=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:'))offOrigin.push(r.url())});
 await page.goto(url); await page.locator('[data-layer]').first().waitFor();
 assert.equal(await page.locator('[data-layer]').count(),4);
 await page.locator('#play').click();await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Playing'));
 assert.notEqual(await page.locator('#peak').textContent(),'—');assert(await page.locator('#stop').isEnabled());
 const playingShot=process.argv[3];if(playingShot) await page.screenshot({path:playingShot,fullPage:true});
 await page.locator('#stop').click();assert.equal(await page.locator('#status').textContent(),'Stopped');
 // Shared renderer and browser WAV export checked against CLI-equivalent output.
 const wavPromise=page.waitForEvent('download');await page.locator('#wav').click();const wav=await wavPromise;
 const wavPath=path.join(tmp,'mix.wav');await wav.saveAs(wavPath);const bytes=await readFile(wavPath);
 assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.readUInt16LE(22),2);assert.equal(bytes.readUInt32LE(24),44100);assert.equal(bytes.readUInt32LE(40),44100*8*4);
 const {renderScene,defaultScene,encodeWav}=await import('../src/engine.mjs');
 const expected=Buffer.from(encodeWav(renderScene(defaultScene())));
 assert.equal(bytes.length,expected.length);
 // IEEE floating-point implementation may differ at a quantization boundary; n= measured.
 let differentSamples=0,maxSampleDelta=0;
 for(let i=44;i<bytes.length;i+=2){const delta=Math.abs(bytes.readInt16LE(i)-expected.readInt16LE(i));if(delta)differentSamples++;maxSampleDelta=Math.max(maxSampleDelta,delta)}
 assert(maxSampleDelta<=1);
 await page.locator('#add').click();assert.equal(await page.locator('[data-layer]').count(),5);
 await page.locator('[data-cue="cue-1"][data-field="gain"]').fill('0.7');
 await page.locator('[data-cue="cue-1"][data-field="gain"]').press('Tab');
 await page.getByRole('checkbox',{name:'Mute cue-1'}).check();
 const jsonPromise=page.waitForEvent('download');await page.locator('#json').click();const json=await jsonPromise; const jsonPath=path.join(tmp,'scene.json');await json.saveAs(jsonPath);
 const conf=JSON.parse(await readFile(jsonPath,'utf8'));assert.equal(conf.layers.length,5);assert.equal(conf.layers[4].gain,.7);assert.equal(conf.layers[4].muted,true);
 await page.locator('#reset').click();assert.equal(await page.locator('[data-layer]').count(),4);
 await page.locator('#import').setInputFiles(jsonPath);await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Scene loaded'));
 assert.equal(await page.locator('[data-layer]').count(),5);assert(await page.getByRole('checkbox',{name:'Mute cue-1'}).isChecked());
 const invalid=path.join(tmp,'invalid.json');await writeFile(invalid,'{"version":2}');await page.locator('#import').setInputFiles(invalid);await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Import rejected'));assert.equal(await page.locator('[data-layer]').count(),5);
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
 assert.deepEqual(errors,[]);assert.deepEqual(offOrigin,[]);
 console.log(JSON.stringify({status:'PASS',browser:browser.version(),differentSamples,maxSampleDelta,frames:bytes.readUInt32LE(40)/4,errors,offOrigin}));
}finally{await context.close();await browser.close();await rm(tmp,{recursive:true,force:true});}
