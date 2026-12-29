# Site structure and agreements

Stage 3: the real model, compressed. `site/` runs as it is; `npm run build` makes the smaller version in `dist/`.

## Files

| Path | What it is |
| --- | --- |
| `model/` | Source model. Never edited. Work on copies in `site/assets/`. |
| `docs/3d-notes.md.md` | Main document for optimisation and 3D behaviour. |
| `site/index.html` | All pages. One document, so the 3D canvas survives navigation. |
| `site/css/style.css` | Styles. Palette variables are at the top. |
| `site/js/app.js` | Menu, pages (`#how-its-built` and so on), buttons. |
| `site/js/viewer.js` | Renderer, camera, controls, points on the model, render on demand. |
| `site/js/gestures.js` | Tells a tap from a rotation. |
| `site/js/machine-state.js` | Opens and closes parts, turns rotors. Works by node name. |
| `site/js/linkages.js` | Rollers behind the rotors and stays of the lid: they follow other parts. |
| `site/js/cipher.js` | Rotor wiring, stepping and the way of the current. No 3D. `npm test` types a message from the German manual of 1930. |
| `site/js/keyboard.js` | A key press from start to end; moves keys, contacts, frame and pawls. |
| `site/js/stroke.js` | Geometry of a press, shared with `tools/model/`. |
| `site/js/layout.js` | The three rows of letters, the same for keys, lamps and plugs. |
| `site/js/lamp-glow.js` | The lamp that is lit: glass, letter and a little light around, in the shaders. |
| `site/js/room.js` | Lamp, one cold light (behind the closed case before the lamp goes on, then to the right side, because the open lid would block it: Antony, 29 December 2026), reflections, blurred room, dust. |
| `site/js/table.js` | Table of seven planks with frame and legs, floor, dark contact line under the case. |
| `site/js/hit-areas.js` | Simple boxes for taps and hidden points, instead of testing every triangle. |
| `site/js/materials.js` | Look of the model's materials, by name. |
| `site/js/stand-in.js` | The closed case as two plain boxes, there from the first frame. |
| `site/js/cables.js` | Cables coming out: limp wire, then dissolving. A formula in the shader, no physics. |
| `site/js/intro.js` | Timeline of the arrival from the dark. |
| `site/js/mechanism.js` | Moving drawing of the stepping mechanism on the page “How it’s built”. |
| `site/js/perf.js` | Local performance test: one six-second turn from the home view. |
| `site/js/model-loader.js`, `model-parser.js` | Download the GLB files and unpack them (Meshopt, KTX2). |
| `site/js/quality.js` | Starting quality for the device; lowers it when frames stay slow. |
| `site/assets/` | Compressed models, table pictures (`tools/table.py`), first frame (`tools/poster.mjs`), picture for browsers without WebGL. |
| `before/` | Frozen version with the full source model, for comparison only. |
| `tools/` | Build, local server, measuring, tests. |
| `docs/stage3-checklist.md`, `docs/performance.md` | Every point of the notes with its status; numbers before and after. |
| `site/vendor/three/` | three.js 0.187.0, unmodified. |

## Model contract

- Metres, Y up, front towards +Z. Root `Enigma` stands on the table top, y = 0.
- `machine-state.js` needs `Case_Lid`, `Case_Flap`, `Cover`, `Cable_1`..`Cable_6`, `Rotor_Left`, `Rotor_Middle`, `Rotor_Right`.
- Optional nodes for `linkages.js`, all at rest (0) with the case closed; without them nothing changes:
  - `Detent_Left/Middle/Right`: origin on the middle shaft, roller at the bottom of a notch. Inside each `Roller_Left/Middle/Right`, origin on the axis of the roller.
  - `Lid_Stay_L/R`: lower bar, child of `Enigma`, origin at its pivot on the case, with an empty child `Lid_Stay_L_Joint/R_Joint` at the folding joint. `Lid_Stay_L_Top/R_Top`: upper bar, child of `Case_Lid`, origin at its pivot on the lid. The code takes the lengths from these points. Together the bars have to reach the pivot on the lid at -105°.
  - `Rotor_Shield`: child of `Cover`, origin on its hinge, opens to -100°. The cover and the lid wait until it is folded.
- Closed is rotation.x = 0. Open is -105° (`Case_Lid`), 90° (`Case_Flap`), -100° (`Cover`). A rotor step is 2π/26.
- Cable materials are used only by the cables: `cables.js` adds the bending and dissolving to them.
- Order of movement: the cover waits for the lid, the lid waits for the cover, the flap waits for the cables.
- Camera target (0, 0.15, 0.01). It never goes below the table.

## Interaction

- Drag always rotates, also when it starts on a point. A tap is under 400 ms and moves less than 10 px (touch) or 4 px (mouse).
- Tap a point, or the lid, flap or cover itself, to move that part. Tap a rotor to turn it one step.
- Tap a key to press it. A finger that rests on a key for 0.22 s holds it down and the lamp stays on. Moving on turns the machine and lets the key go. On a computer the letters of the keyboard work too, by place where the layout is not Latin.
- A tap is a stroke of a tenth of a second, then the rotors reach the letter without running past it, then 0.6 s of light. A rotor turned by hand still runs slightly past the letter. Letters typed faster wait for each other.
- The bar has buttons for turning, so nothing depends on dragging alone (WCAG 2.5.7).
- The machine page does not scroll, so both scroll options in the notes are not needed there.

- The menu has no panel. On wide screens it lies over the scene and the camera is shifted (`--covered`), below 900 px it opens over the whole screen.

## Look

Titles and menu: Cutive, proportional letters drawn after typewriter faces. Text: Golos Text. Large areas are near black and neutral. Brown belongs to the wood, amber marks what can be pressed and the current page.

## Page “How it’s built”

- The pictures and the numbers on them come from the model: `node tools/part-pictures.mjs`. Run it after every change of the model (about a minute; one picture: `node tools/part-pictures.mjs rotor`). Cameras and places of the numbers are in `tools/part-pictures.data.mjs`.
- When a part marked “Simplified” is corrected, change its label and text in `site/index.html`.
- An address can name a group of parts: `#how-its-built/rotors`.

## Behaviour to keep

- The intro needs no files to start. CSS shows a small picture of the first frame, then the canvas draws the same: a plain closed case from `stand-in.js`. `enigma-case.glb` replaces it. The lamp goes on when the model is there or that light case, and only the real model opens.
- Under the finger the view follows without any damping. The glide starts only after release (`GLIDE` in `viewer.js`).
- While it waits for the model, the view drifts a little. Light and shadows stand still, so the shadows are not drawn again.
- The model is drawn in small portions into one pixel before it is shown (`rehearse`). Without that the first frame took over two seconds in the test browser, exactly when the case began to open.
- Everything opens lid first, front a moment later. A rotor is a wheel on a spring: it speeds up, runs slightly past the letter and settles in the notch.
- The flap waits until the cables are completely gone, and they come back only when it lies flat.
- The intro plays in full even when the system asks for less motion, because the owner reviews it that way. Movements of the machine do the same (`reducedMotion` at the top of `viewer.js`); `?calm` shows the other behaviour. Before a public launch use the media query there and pass `calm: matchMedia("(prefers-reduced-motion: reduce)").matches` to `playIntro()` for automatic starts: only the light changes then.
- Taps and hidden points are tested against simple boxes (`hit-areas.js`), never against the model's triangles.
- After a lost graphics context the reflections and shadows are rendered again (`webglcontextrestored` in `viewer.js`).
- A key press follows the real order: the pawls turn the rotors on the way down, then the contact closes and the lamp lights. The numbers in the windows, also when a rotor is turned by hand, are the setting of the cipher. The cables count only while the front is open, because with the front shut they are not there.
- `SETTING`, `WINDOW` and `PLUGS` in `machine-state.js` have to match the model: rotors I, II, III, windows 05 14 22, reflector B, cables AM FT WX GO KL BS.
- The lit lamp is not a light source. Wheels that turn under the shut cover do not redraw the shadows.
- Dust drifts while something moves and for four seconds after, then the page stops drawing.
- Draw calls include the shadow pass.

## Open it locally

```sh
cd site
python -m http.server 8080      # or: npx http-server -p 8080
```

Faster version, with compression and caching: `npm install`, `npm run build`, `npm start`. It serves `dist/`, which is also what to put online.

Open `http://localhost:8080`. From a phone in the same Tailscale network: `http://<computer's Tailscale IP>:8080`.
