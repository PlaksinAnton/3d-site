# Site structure and agreements

Stage 2: a working mock-up with a stand-in model. No build step, no dependencies to install.

## Files

| Path | What it is |
| --- | --- |
| `model/` | Source model. Never edited. Work on copies in `site/assets/` (created in stage 3). |
| `docs/3d-notes.md.md` | Main document for optimisation and 3D behaviour. |
| `site/index.html` | All pages. One document, so the 3D canvas survives navigation. |
| `site/css/style.css` | Styles. Palette variables are at the top. |
| `site/js/app.js` | Menu, pages (`#how-its-built` and so on), buttons. |
| `site/js/viewer.js` | Renderer, camera, controls, points on the model, render on demand. |
| `site/js/gestures.js` | Tells a tap from a rotation. |
| `site/js/machine-state.js` | Opens and closes parts, turns rotors. Works by node name. |
| `site/js/room.js` | Table, lamp, cold light from behind, reflections, blurred room, dust. |
| `site/js/hit-areas.js` | Simple boxes for taps and hidden points, instead of testing every triangle. |
| `site/js/materials.js` | Look of the model's materials, by name. |
| `site/js/intro.js` | Timeline of the arrival from the dark. |
| `site/js/placeholder.js` | Stand-in model. Replaced by the GLB in stage 3. |
| `site/js/perf.js` | Local performance test: one six-second turn from the home view. |
| `site/js/model-loader.js`, `model-parser.js` | Download the GLB files and unpack them (Meshopt, KTX2). |
| `site/js/quality.js` | Starting quality for the device; lowers it when frames stay slow. |
| `site/assets/` | Compressed models (`enigma-mobile`, `-desktop`, `-outline`) and the picture for browsers without WebGL. |
| `before/` | Frozen version with the full source model, for comparison only. |
| `tools/` | Build, local server, measuring, tests. |
| `docs/stage3-checklist.md`, `docs/performance.md` | Every point of the notes with its status; numbers before and after. |
| `site/vendor/three/` | three.js 0.187.0, unmodified. |

## Model contract

- Metres, Y up, front towards +Z. Root `Enigma`, raised 0.004 m. The table top is y = 0.
- `machine-state.js` needs `Case_Lid`, `Case_Flap`, `Cover`, `Cable_1`..`Cable_6`, `Rotor_Left`, `Rotor_Middle`, `Rotor_Right`.
- Closed is rotation.x = 0. Open is -105° (`Case_Lid`), 90° (`Case_Flap`), -100° (`Cover`). A rotor step is 2π/26.
- Cable materials must not be shared with parts that stay visible: they fade out before the flap closes.
- Order of movement: the cover waits for the lid, the lid waits for the cover, the flap waits for the cables.
- Camera target (0, 0.15, 0.01). It never goes below the table.

## Interaction

- Drag always rotates, also when it starts on a point. A tap is under 400 ms and moves less than 10 px (touch) or 4 px (mouse).
- Tap a point, or the lid, flap or cover itself, to move that part. Tap a rotor to turn it one step.
- The bar has buttons for turning, so nothing depends on dragging alone (WCAG 2.5.7).
- The machine page does not scroll, so both scroll options in the notes are not needed there.

- The menu has no panel. On wide screens it lies over the scene and the camera is shifted (`--covered`), below 900 px it opens over the whole screen.

## Look

Titles and menu: Cutive, proportional letters drawn after typewriter faces. Text: Golos Text. Large areas are near black and neutral. Brown belongs to the wood, amber marks what can be pressed and the current page.

## For stage 3

- Swap `createPlaceholder()` for the GLB loader. Pass its promise to `playIntro({ loaded })`: the walk in the dark lasts until it resolves, then the lamp goes on.
- The intro plays in full even when the system asks for less motion, because the owner reviews it that way. Before a public launch pass `calm: matchMedia("(prefers-reduced-motion: reduce)").matches` to `playIntro()` for automatic starts: only the light changes then.
- `placePoints()` and `partUnder()` raycast against the whole model. With the real one, use simple invisible boxes.
- Dust drifts while something moves and for four seconds after, then the page stops drawing.
- Minify three.js and the site code. Draw calls include the shadow pass.

## Open it locally

```sh
cd site
python -m http.server 8080      # or: npx http-server -p 8080
```

Faster version, with compression and caching: `npm install`, `npm run build`, `npm start`. It serves `dist/`, which is also what to put online.

Open `http://localhost:8080`. From a phone in the same Tailscale network: `http://<computer's Tailscale IP>:8080`.
