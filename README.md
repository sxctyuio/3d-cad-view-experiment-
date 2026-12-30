# 3D CAD viewer with Claude and hand control

Ask Claude for an object, let it check its own work, then test it and print it. Works with touch, mouse or your fingertips through the camera. It opens with a sample phone stand.

## Put it on GitHub Pages
1. Push this folder to the `main` branch of a repository.
2. In Settings > Pages, set **Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes each push.
3. Open the Pages link.

## Run it on your computer
Run `python3 -m http.server` in this folder, then open http://localhost:8000.
Opening `index.html` directly from disk will not work.

## What it does
- **Claude:** describe an object. Claude returns parts, then gets six pictures and measurements of the result and corrects it, for up to 3 self-check rounds. Select a part first to ask about it instead.
- **Model:** solids and cuts (box, cylinder, sphere, prism), with editable sizes, positions and angles.
- **Try it:** a physics scene of the design doing its job. Tilt the table, change the load and grip, or poke things.
- **Stress test:** a finite-element estimate of whether it holds, coloured by stress.
- **Build it:** printability checks, weight, steps, and STL, 3MF, DXF, OpenSCAD and project files.
- **Versions:** the last 30, kept in the browser, with undo and redo.

## Claude API key
The key is saved unencrypted in this browser's local storage and sent only to api.anthropic.com. Every page on the same origin can read it, and all project sites under one `username.github.io` share an origin. Use a key with a spending limit, and **Forget key** on a shared computer.

## Hand gestures
- One fingertip: move the pointer and rotate.
- Two fingertips: pan, and spread or close them to zoom.
- Make a fist: click where you were pointing, or reposition your hand.

## Limits
- One rigid design at a time: no hinges or other moving joints, no STEP export and no STL import.
- The stress test treats the part as solid and small-bending. It leaves out infill, layer bonds, impact and fatigue. Slanted walls read weaker than they are. Nothing here replaces a real test where a break could hurt someone.

## Tests
`npm i --no-save manifold-3d@4.0.0 @dimforge/rapier3d-compat@0.21.0 && node test/run.mjs`

## Files
`cad.js` geometry and file formats, `fea.js` stress test, `sim.js` physics, `stand.js` sample model, `index.html` everything else.

## Third-party parts
- MediaPipe Tasks Vision 0.10.14 and the hand landmarker model (Apache-2.0, see LICENSE-mediapipe).
  The model was taken from the npm package `ptmaker-vision-models` 1.1.0 and stored as base64 in `hand_model.js`.
- Loaded from jsDelivr at pinned versions with integrity hashes: three.js 0.160.0 (MIT), Manifold 4.0.0 (Apache-2.0), Rapier 0.21.0 (Apache-2.0).
