# Soundstage Cues
**A local, portable soundscape authoring lab for AI-assisted game and video makers.** Sketch separate spatial ambience and interaction cues, move a virtual listener through them, audition the result, and export repeatable stereo PCM.

![Soundstage Cues editor](preview.png)

Instead of asking a coding agent to make “better sound,” hand it a small scene JSON with location, timing, gain, occlusion and seeds. This is an independent project — not an OpenAI product and no Astra access is required.

## Get started

1. Clone this repo.
2. Run `python3 -m http.server 8080 --bind 127.0.0.1` from the repository and open [http://127.0.0.1:8080](http://127.0.0.1:8080).
3. Render and play `Quiet shoreline`, change listener movement or one cue's position, and compare with headphones at a safe volume.
4. Export scene JSON (version-controlled), mix WAV or a solo stereo cue WAV. Reimport JSON without uploading anything.

No npm install is needed. Serve the files with any static HTTP server; module scripts may not work from `file://`. All processing is local and no external assets load. The browser preview requires an implementation of Web Audio. Rendering and WAV export work without an audio device.

## Why another audio tool?

[SFXR/jsfxr](https://github.com/chr15m/jsfxr) is a mature retro-style individual sound-effect generator. [SFX Forge](https://github.com/JesseRWeigel/sfxforge) already offers procedural effect banks, seeded variations and WAV export. Soundstage Cues is narrower: **a time- and position-aware scene sketch with a moving listener, editable individual layers and a reusable source-of-truth scene file.** It does not replace those more complete synthesizers, FMOD, Wwise, an audio engineer, or field recordings.

The workflow was inspired by the layered, movement-responsive examples in OpenAI's [How to make your 3D worlds sound better](https://developers.openai.com/blog/how-to-make-your-3d-worlds-sound-better). The implementation here is original and uses a much simpler stereo model; it is not the article's binaural acoustic renderer.

## What you can do

- Wind and water beds; footsteps, splash, creak and UI click cues.
- Up to eight separate seeded layers; each layer has a start and end, repeat interval (0 = once), volume, world position, occlusion amount and mute.
- Listener moves in a straight line; heading 0 faces +Z and positive heading rotates toward +X.
- Render stereo WAV (PCM16, 16/22.05/44.1/48 kHz), inspect peak and RMS and see whether the whole mix was scaled to avoid clipping.
- Export each individual layer independently. Solo exports use the same timeline and spatial path but their own headroom scaling; they are not guaranteed to sum exactly to the full mix.
- Reproduce the render from JSON in Node and use it as audio for a timeline/video or a reference while implementing in-game spatial audio.

These are **procedural sketches**, not authentic recorded environmental sounds or musical compositions. Use them for prototyping, testing a sound design, or as a base for your own sound assets.

## CLI

Node 20+ recommended.

```sh
node src/cli.mjs examples/shoreline.json shoreline.wav
node src/cli.mjs examples/shoreline.json dock.wav dock-creak
npm test
```

The CLI deliberately refuses to overwrite an existing file. It prints duration, peak, RMS and applied headroom scale.

### Integrate in a game

```js
import { renderScene, validateScene, encodeWav } from './src/engine.mjs';
const { left, right, sampleRate, duration } = renderScene(validateScene(myScene));
const ctx = new AudioContext();
await ctx.resume(); // call from a user gesture
const buf = ctx.createBuffer(2, left.length, sampleRate);
buf.copyToChannel(left, 0);
buf.copyToChannel(right, 1);
const source = ctx.createBufferSource();
source.buffer = buf;
source.connect(ctx.destination);
source.start();
```

Read the engine's `spatialCue` to implement equal-power left/right position and distance attenuation with your own real-time audio graph. The baked output here follows a planned path, **not** arbitrary live player movement or head tracking. Effects are generated from filtered noise, damped transients and small inharmonic resonances — no model calls, source recordings or copyrighted music.

### Using this with Codex / Astra

A short starting instruction:

> Audition examples/shoreline.json as a spatial soundscape. Keep separate sources and quiet between movement cues. Replace the path and timings to match the actual player interaction. Export the scene JSON and WAV; compare both with the intended movement and do not claim a recording is authentic.

Then have the agent adjust one layer at a time and measure the generated signal and placement. For video, use the full WAV or solo tracks as reference and mix them in your editor; adjust the final mix against picture.

## Known limits

- Straight-line listener path; fixed heading and static cue coordinates. Not continuous game runtime simulation, arbitrary 3D paths, reverb or accurate propagation.
- Simplified 2D equal-power panning, distance falloff and scalar occlusion low-pass. Heading is not HRTF, and no elevation, Doppler, realistic materials or room geometry.
- Up to 30 seconds, eight layers and fixed supported sample rates; designed for drafts and sound effects, not long-form soundtracks. Ambient clips fade in/out and are not seam-verified loops.
- No user audio upload, no third-party recordings, no licensed assets, no generative AI model required.
- Render is deterministic within the same JS implementation; exact last-bit floating point results across different runtimes are not guaranteed.
- No automatically claimed support for every browser/device. See verification below.

## Verification

- `npm test`: deterministic PCM, six cue types, spatial pan and movement, occlusion, timing, muting, solo, repeat, WAV header, bounds validation and clipping protection.
- Browser manual/headless smoke checks are documented in [VERIFICATION.md](VERIFICATION.md).
- License: MIT. All code and default scene parameters are original (the browser uses system fonts).
