# Phone stand viewer with hand control

A 3D viewer for a sample phone stand, controlled by touch, mouse or your fingertips through the camera.

## Put it on GitHub Pages
1. Upload everything in this folder to the root of a repository.
2. In Settings > Pages, deploy from the `main` branch, `/ (root)`.
3. Open the Pages link and tap **Start hand control**.

## Run it on your computer
Run `python3 -m http.server` in this folder, then open http://localhost:8000.
Opening `index.html` directly from disk will not work.

## Gestures
- Pinch thumb and index: touch. Drag on the model to rotate, elsewhere to scroll.
- Quick pinch over a button: tap.
- Curl the other three fingers, then spread or close thumb and index: zoom.
- Pinch with both hands and move apart or together: zoom.

## Third-party parts
- MediaPipe Tasks Vision 0.10.14 and the hand landmarker model (Apache-2.0, see LICENSE-mediapipe).
  The model was taken from the npm package `ptmaker-vision-models` 1.1.0 and stored as base64 in `hand_model.js`.
- three.js 0.160.0 (MIT), loaded from jsDelivr.
