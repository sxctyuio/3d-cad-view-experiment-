# 3D CAD viewer with Claude and hand control

Make an object with Claude or by hand, then test it and print it. Works with touch, mouse or your fingertips through the camera. It opens with a sample phone stand.

## Put it on GitHub Pages
1. Push this folder to the `main` branch of a repository.
2. In Settings > Pages, set **Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes each push.
3. Open the Pages link.

## Run it on your computer
Run `python3 -m http.server` in this folder, then open http://localhost:8000.
Opening `index.html` directly from disk will not work.

## What it does
- **Make it with Claude:** no key needed. **Copy request** puts your request, the current model and its measurements on the clipboard. Paste that into any Claude chat, then paste the answer back. **Copy picture** gives Claude six views, so it can check and fix the shape.
- **Model:** solids and cuts (box, cylinder, sphere, prism), with editable sizes, positions and angles.
- **Try it:** a physics scene of the design doing its job. Tilt the table, change the load and grip, or poke things.
- **Stress test:** a finite-element estimate of whether it holds, coloured by stress.
- **Build it:** printability checks, weight, steps, and STL, 3MF, DXF, OpenSCAD and project files.
- **Versions:** the last 30, kept in the browser, with undo and redo.

## Hand gestures
- One fingertip: move the pointer and rotate.
- Two fingertips: pan, and spread or close them to zoom.
- Make a fist: click where you were pointing, or reposition your hand.

The small picture in the corner shows the camera and the joints it found. Pictures are processed on your device and never sent anywhere.
Tracking runs in its own worker, on the graphics card when it can. Fingers are judged from 3D joints, so your hand can face any way.

## Limits
- One rigid design at a time: no hinges or other moving joints, no STEP export and no STL import.
- The stress test treats the part as solid and small-bending. It leaves out infill, layer bonds, impact and fatigue. Slanted walls read weaker than they are. Nothing here replaces a real test where a break could hurt someone.

## Tests
`npm i --no-save manifold-3d@4.0.0 @dimforge/rapier3d-compat@0.21.0 && node test/run.mjs`

`node test/hands.mjs` (nothing to install)

## Files
`cad.js` geometry and file formats, `fea.js` stress test, `sim.js` physics, `hands.js` finger tracking, `hand-worker.js` runs the hand model, `stand.js` sample model, `index.html` everything else.

## Third-party parts
- MediaPipe Tasks Vision 0.10.14 and the hand landmarker model (Apache-2.0, see LICENSE-mediapipe).
  The model was taken from the npm package `ptmaker-vision-models` 1.1.0 and stored as base64 in `hand_model.js`.
- Loaded from jsDelivr at pinned versions with integrity hashes: three.js 0.160.0 (MIT), Manifold 4.0.0 (Apache-2.0), Rapier 0.21.0 (Apache-2.0).
