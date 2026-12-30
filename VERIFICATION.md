# Verification — 2026-12-30

Local Mac (Apple Silicon), Node 22.22.0 and Google Chrome 159.0.8154.113 (headless).

| Check | Result |
|---|---|
| Node test suite | 11/11 pass |
| CLI export from shoreline scene | 8.000 s, 44,100 Hz, stereo PCM16; FFprobe decoded metadata |
| Browser entry point via local HTTP | 4 default layer controls and map rendered |
| Browser audio start/stop | AudioBuffer playback starts and stop changes state (muted test, no listening judgment) |
| Browser mix WAV vs Node | 352,800 frames per channel, byte-identical PCM samples (0 different, max delta 0) |
| Edit layer, gain, mute, export JSON | Pass; edited configuration verified in downloaded JSON |
| Reset and reimport JSON | Pass; edited gain and mute restored |
| Invalid scene version import | Rejected; prior editor state retained |
| 390 px emulated viewport | No horizontal overflow |
| Browser runtime errors or off-origin requests | None observed during smoke test |

Default mix measured peak 0.237, RMS 0.021, peak protection scale 1.000. These are amplitude measurements, not a measure of naturalness, sound quality or loudness perceptual equivalence.

## Reproduce

Dependency-free tests:
```
npm test
node src/cli.mjs examples/shoreline.json /tmp/soundstage-demo.wav
ffprobe /tmp/soundstage-demo.wav
```

Optional browser smoke using a separately installed Playwright package with a compatible Chromium binary:
```
# Start the server in a separate terminal:
python3 -m http.server 8080 --bind 127.0.0.1
# Then run optional QA:
node tools/smoke.mjs http://127.0.0.1:8080 preview.png
```

If Playwright is not resolved in this project, the optional QA script accepts `PLAYWRIGHT_MODULE` pointing to an existing installation. If a browser isn't bundled with that installation, it accepts `PLAYWRIGHT_CHROME_PATH` for a locally installed, compatible Chrome binary. The actual editor and core tests need neither Playwright nor dependency downloads.

**Not verified:** physical mobile/iPad devices, Safari, Firefox, field-recording realism, subjective headphone audio quality, real-time engine integrations, accessibility beyond basic labeled controls and responsive layout. No paid assets, recorded samples, remote calls, or model credentials were used.
