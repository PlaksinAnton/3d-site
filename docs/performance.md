# Performance: before and after

## Before (27 December 2026)

The stage 2 scene with the full source model, as it came: `before/`. Raw numbers: `docs/measurements/before.json`.
Phone (390 × 844, density 2) and desktop (1440 × 900) load the same files, so the numbers are the same.

| | Before | After, phone files | After, computer |
| --- | --- | --- | --- |
| Whole download, with Brotli | 13.8 MB | 5.6 MB | 9.2 MB |
| Model, closed case for the intro, table | 13.26 MB | 5.05 MB | 8.71 MB |
| Decoders | 0.07 MB | 0.24 MB | 0.24 MB |
| Page without the model: code, fonts, text | 0.48 MB | 0.26 MB | 0.26 MB |
| Texture memory (calculated) | 829 MB | 38 MB | 65 MB |
| Draw calls per frame while turning | 672 | 61 | 61 |
| Triangles per frame while turning | 1,843,000 | 364,000 | 578,000 |
| Draw calls while a part moves, with shadows | 672 | 102 | 102 |
| Triangles while a part moves, with shadows | 1,843,000 | 632,000 | 990,000 |
| First text or picture, simulated 10 Mbit/s | not comparable | 0.3 s | 0.3 s |
| Frame rate | see below | see below | not measured |

"After" was measured on 28 December 2026 with the redrawn model (commit 88a7f3e) and the photographed table, raw numbers in the history of `docs/measurements/after.json`, which now holds the full quality version. The first compressed model was lighter (4.4 and 8.5 MB, 41 calls, 150,000 and 255,000 triangles) but showed corners and blurred textures close up. Models are sent with Brotli too, which saves a sixth; a host that does not compress `.glb` sends 6.7 and 10.6 MB in all. Without compression the version "before" sends 16.0 MB.

- "After" redraws shadows only when a part moves, so a turn costs no shadow pass. "Before" draws them in every frame, so its numbers always include them. The two rows with shadows compare like with like.
- Texture memory depends on the format the video card reads. The numbers are for the build machine and include the table and the room.
- "Before": one frame draws the model three times: once for the shadow, once behind the glass, once for the picture. The model itself has 613,000 triangles in 92 meshes.
- Texture memory is width × height × 4 bytes plus a third for mip levels. It includes the table, room and dust, in "before" about 7 MB. Render targets are not counted.
- In the mock-up the points on the model are tested against every triangle in each frame. With the full model this took 11.5 ms per frame on the build machine, most of a 16.7 ms frame. It belongs to "before" and makes its frame rate worse.

## Saving work without changing the look (28 December 2026, evening)

After "After" was measured Antony chose the look over the weight: every device now gets the computer files in full quality. The phone then became hot within 30 seconds of looking at the model, so work is saved only where it cannot be seen. `?max` in the address draws every frame of the screen with the full shapes in full density, to compare looks.

| Phone 360 × 713, density 3 | Maximum | Now |
| --- | --- | --- |
| Pictures per second while turning, 120 Hz screen | 120 | 60 |
| Pixels per picture while turning | 1080 × 2139 | 720 × 1426 |
| Pixels in the picture at rest | 1080 × 2139 | 1080 × 2139 |
| Triangles while turning | 1,395,000 | 508,000 |
| Triangles while a part moves, with shadows | 2,438,000 | 884,000 |
| Time per picture on the build machine, software drawing | 2.15 s | 0.83 s |
| Drawing goes on after the last movement | about 3 s | 2 s |

Together about five times less work per second on a 120 Hz screen and 2.6 times on a 60 Hz one. This is calculated from software drawing; heat and frame rate have to be checked on the phone.

- **Frames** (`viewer.js`): never more than 60 pictures a second in movement, 30 for dust, none at rest.
- **Density** (`viewer.js`): 2 in movement, the full density of the screen, up to 3, 0.12 s after it.
- **Levels** (`levels.js`, `tools/model/levels.mjs`): lighter shapes that miss the full ones by less than 0.4 of a pixel. Close by the full shapes are drawn. Measured against the maximum: close to the keys every pixel is the same; from farther away 0.1–0.6% of pixels differ by more than 12 of 255, mostly on glints, and side by side the pictures look the same.
- **Order** (`orderParts` in `levels.js`): the cover, keys and case first, the table and the room last, so that hidden surfaces are not painted. 15–25% less time, same picture.
- **Points in the order of the levels** (`orderPoints` in `levels.js`, right after unpacking): a level read 971,000 scattered points for the 315,000 it needs, now 334,000 in one stretch. Same picture to the pixel. Not done in the file, which would grow by 5%.
- **Slow devices, second try (29 December 2026)**: Antony rejected the blur in movement on the realme C85 (324 × 506 canvas, 45 fps, slowest 1% 20 fps) and saw heavy drops when turning by hand. Now: density in movement never below 1.5; first only shapes that miss by up to 0.8 of a pixel at full density (360,000 triangles with shadows instead of 554,000, no visible difference beside the maximum); the device is tried out while the case is still closed, so the first turn is already light; the sharp picture waits 0.7 s after a turn on slow devices; shadows and dust are no longer cut. "Measure performance" now turns in short swipes and shows what one picture costs with less of each kind of work, among them light baked on the table and on the machine. Not yet measured on the phone.
- **Anisotropy** 8 instead of 16: same picture.

Textures take 221 MB (calculated, the table and the room are not in a compressed format). That is the price of the look: it costs memory, not work in every frame.

## Opening the case sooner (28 December 2026, night)

On Antony's phone the private preview of the version above was ready after 11.2 s, with 60 fps on average, 37 in the slowest 1% and 31 MB of files. The phone got less warm than before.

| Until the case opens | Before | Now |
| --- | --- | --- |
| Model file | 24.3 MB | 9.0 MB |
| Everything, with Brotli | 24.6 MB | 12.2 MB |
| Model file in the private preview | 32.4 MB as text | 12.0 MB as text |
| Triangles in the file | 511,000 | 176,000 |

- **First file** (`tools/model/first.mjs`): the machine as the first view shows it. Shapes are the finest level (0.06 mm off at most), pictures come without their largest copies, and what the shut inner cover hides is left out. `seen.mjs` finds that out by looking at the machine from 300 places, and from 60 more at the spare lamps in the lid.
- **Full file**: starts downloading when the first stands on the table, is unpacked after the intro and takes the place of the first in the same position. Until then the button "Lift cover" is not there, and a very close view is less sharp.
- **Preview**: claude.ai refuses `.glb`, so the models still travel there as text, a third larger and slow to turn back. Load times measured in the preview are therefore longer than on a real host.
- **Slowest frames**: when the browser missed one refresh of a 120 Hz screen, the page waited for one more and the picture came after 25 ms, 40 fps. Missed refreshes are now counted, so it comes on time.
- "Measure performance" now tells when the first file was downloaded and unpacked and when the full detail was there.

After every new build of `enigma-desktop.glb`: `npm run site` in `tools/model/` makes the levels, the first file and the file with the materials (needs Playwright, about a minute).

## The machine rebuilt after a real Enigma I (28 December 2026, 21:30)

The new model has more parts, most of them under the inner cover. `first.mjs` marks the shapes of which nothing can be seen while that cover and its shield are shut (`covered`), and `machine-state.js` does not draw them until one of the two opens. 40 close views with and without them: 37 are the same, three differ in 4 to 6 pixels of 810,000. The numbers are for the build 23c5d17.

| | Model before | Rebuilt model |
| --- | --- | --- |
| Triangles while turning | 508,000 | 472,000 |
| Draw calls while turning | 73 | 90 |
| Triangles while a part moves, with shadows | 884,000 | 776,000 |
| First file of the machine | 9.0 MB | 8.3 MB |
| Everything until the case opens, with Brotli | 12.2 MB | 11.8 MB |

## Slow phones (29 December 2026)

A realme C85 (Snapdragon 685) drew 15 pictures a second, 6 in the slowest 1%, and the case could open after 13.3 s: downloaded by 5.9, unpacked by 7.0. What holds it up, pixels or shapes, is not known yet. "Measure performance" now finds that out by itself on a device below 40 fps.

- **For every device: only what is in sight.** While the inner cover is shut, `first.mjs` gives each shape under it a level with only the triangles in sight. Triangles while turning: 495,000 before, 309,000 now. With shadows: 748,000 and 520,000. Pictures compared with `?max` from four places: no difference to the eye.
- **For slow devices: cheaper movement** (`quality.js`), replaced the same day, see "Slow devices, second try" above. Below 40 fps for two seconds of movement: density 1.5, then 1.15, then 0.9, with rougher shapes, then smaller shadows, then no dust. Below 22 fps two steps at once. At rest the picture is drawn in full density with the usual shapes. A device that keeps 40 fps is not touched.
- **For every device: programs of the graphics card ahead of time.** `enigma-shaders.glb` (0.24 MB, 0.02 with Brotli) holds all materials on single triangles, so the programs are built while the machine is still downloading. On the build machine all but 3 of 40 were ready before the machine was unpacked. Small textures go to the card several per frame, and the first drawings are packed into fewer frames.

## On a real phone (28 December 2026)

Antony's Android phone, "Measure performance", one run of each version. Numbers: `docs/measurements/phone.json`.

| | Before | After |
| --- | --- | --- |
| Average frame rate | 89 fps | 119 fps |
| Slowest 1% of frames | 40 fps | 73 fps |
| Texture memory (calculated on the phone) | 829 MB | 16 MB |
| Model ready after | 3.4 s | 1.0 s |

- 119 fps is probably the limit of a 120 Hz screen, so the real reserve may be larger.
- This run used the first compressed model. The full quality version is in the second table.
- "Model ready after" is only a hint: the private preview packs files differently, and it is not known what was already in the cache.
- This phone is fast: even "before" stays above 30 fps. Not checked: slower phones, Safari on iPhone, heating during long use.

The version with full quality on the same phone, private preview, one run each, drawing limited to 60 fps:

| | First saving, 20:53 | Two steps, rebuilt model, 01:21 |
| --- | --- | --- |
| Average frame rate | 60 fps | 60 fps |
| Slowest 1% of frames | 37 fps | 53 fps |
| Triangles | 507,929 | 472,057 |
| Draw calls | 73 | 90 |
| Case can open after | 11.2 s | 3.6 s |
| of it downloaded by | not measured | 2.2 s |
| of it unpacked by | not measured | 2.5 s |
| Full detail after | 11.2 s | 8.5 s |
| Files loaded | 31 MB | 41 MB |

The two runs were hours apart, so the speed of the network and the cache may have differed.

## How to repeat

```sh
node tools/measure.mjs . /before/ docs/measurements/before.json   # before; needs Playwright
npm install && npm run build && npm run measure                   # after
```

Frame rate has to be measured on a real device: open the page, menu, "Measure performance", Start. Both versions run the same test.

## Light (29 December 2026)

realme C85, build 2d68ea8: 25 fps, slowest 1% 10 fps, canvas 540 × 844. One picture at density 2, with waiting for the graphics card: 117 ms; at half the density 75; rougher shapes 114; no table 107; table without light 100; machine without light 62. The rows were measured one after the other while the phone may still have been speeding up, so the last ones may flatter. In movement density is 1.5 and the phone prepares the next picture while the card still draws, hence 40 ms per picture and not 117.

- **No double work** (first `lean.js`, `surface.js`): roughness, metal and wear were read two or three times per pixel, five shadow samples each turned by their own sine and cosine, lights behind a surface were calculated in full. On the build machine 606 → 541 ms, same picture (0.001–0.009% of the pixels differ by more than 12 of 255).
- **Tried and dropped: the two lights behind painted into the reflections.** 540 → 529 ms, but 4.5% of the pixels at home view differ visibly.
- **Highlights cannot be painted into the textures**: they move with the camera.
- "Measure performance" now warms the phone up first, leaves out one kind of work at a time (shadows, lights, reflections, relief, slanted textures) and repeats the first row at the end as a check.

### Second measurement and the short way (29 December 2026)

realme C85, build d67be15, density 1.5: one picture 70–74 ms; half the density 43; rougher shapes 77; no shadows 62; no lights behind 66; no lamp either 30; no reflections 53; no relief 58; simpler textures 64; machine without light 32. 26 fps, slowest 1% 10. So the pictures came in bursts, 26 a second on paper while the card needed 70 ms for each.

- **Light written anew** (`lean.js`): the formulas of three.js 0.187 for exactly this scene, with everything shared by the three lights calculated once, in 16-bit numbers wherever they suffice. Against the old picture 0.01% of the pixels at home view, 0.14% close to the keys differ by more than 12 of 255. Real 16-bit rounding, imitated on the build machine, changes no pixel by more than 3.
- **Shadows**: three of the five samples first; the other two only at the edge of a shadow.
- **Soft light of the room**: nine numbers found once at the start instead of a texture look-up per pixel.
- **Slanted textures**: anisotropy 4 instead of 8 on the machine, 0.001% of the pixels differ by more than 12.
- **Even pace** (`isQueueFull` in `viewer.js`): no more than one picture waits behind the one being drawn.
- **Checked, nothing to gain**: only 17% of the solid pixels are painted over later.
- `?max` keeps the original light. On the build machine 616 → 512 ms; the gain of 16-bit numbers shows only on a phone and is not measured yet. If three.js is updated, compare `lean.js` with its light again.

### Third measurement and what nobody sees (29 December 2026)

realme C85, build 7b46d59 (the short way above): one picture 45 ms instead of 70–74; half the density 33; no shadows 45; no lights behind 45; no lamp either 28; no reflections 33; no relief 40; machine without light 27. 36 fps, slowest 1% 20 fps (before: 26 and 10). The "rougher shapes" and "simpler textures" rows came out slower than the full picture (51 ms), so single rows are only good to several ms. The model was ready after 69 s, 66 of them download; neither the files nor the loading code had changed since the build before, the cause is not known.

About 27 ms do not depend on the light, so the next step was the shapes:

- **Lamps, key levers and contact strips under the shut inner cover are not drawn** (`COVERED` in `machine-state.js`). They come back as soon as the cover or its shield moves. Triangles in one picture on the build machine: home view 554k → 447k, all shadows included.
- The spare lamps in the lid share their shape with the lamps under the cover, so `seen.mjs` now looks at them on purpose. Without that they lost their fronts.
- Against the build before, 0.009% of the pixels at home view differ by more than 12 of 255, none at the other six views.
- `levels.mjs` now removes the empty meshes that earlier runs left in the files.

### Fourth measurement and where this ends (29 December 2026)

realme C85, build 9e4f15c: 38 fps, slowest 1% 17 fps, one picture 44.7 ms at the start and 38.8 at the end; half the density 28.8; rougher shapes 44.0; no shadows 37.8; no lights behind 40.3; no lamp either 27.3; no reflections 35.7; no relief 38.8; simpler textures 44.7; machine without light 25.4. Ready after 8.7 s (downloaded by 5.7), full detail after 16.2 s: the minute-long download did not come back.

- Against 7b46d59 (36 fps, 20, 45 ms) this is within the scatter: the same picture differs by 6 ms inside one run. Leaving out the hidden lamps did not help measurably here.
- "Slowest 1%" is the mean of one or two pictures out of about 160, so 17 and 20 say the same.
- A quarter of the pixels takes 28.8 ms, so roughly 24 ms do not depend on the number of pixels (calculated). **Correction, same evening:** the row "rougher shapes" said nothing. On a slow device the usual picture already used the lightest shapes, so both rows drew the same 172,463 triangles. The shapes may well be those 24 ms; the row "shapes only, no pixels" below will tell.

realme C85 on the same canvas, 540 × 844, over the day (the 117 ms were taken at density 2, the others at 1.5):

| Build | Average | Slowest 1% | One picture |
| --- | --- | --- | --- |
| 2d68ea8 | 25 fps | 10 fps | 117 ms (density 2) |
| d67be15 | 26 fps | 10 fps | 70–74 ms |
| 7b46d59 | 36 fps | 20 fps | 45 ms |
| 9e4f15c | 38 fps | 17 fps | 39–45 ms |

Counted on the build machine with `npm run measure`, same build, phone and computer alike (`docs/measurements/after.json`):

| | Before | Now, full quality |
| --- | --- | --- |
| Triangles per frame while turning | 1,843,000 | 172,000 |
| Draw calls per frame while turning | 672 | 89 |
| Triangles while a part moves, with shadows | 1,843,000 | 311,000 |
| Texture memory (calculated) | 829 MB | 221 MB |
| Download until the case opens | 13.8 MB | 12.0 MB |
| Whole download | 13.8 MB | 32.0 MB |

The whole download grew because the model was made anew in far more detail; the larger part arrives after the case is open.

## The same picture in movement and at rest (29 December 2026, night)

Antony saw the drop in quality in movement on good and on slow phones and asked to try without it. Movement now has the density and the shapes of rest on every device (`SAME_IN_MOVEMENT` in `quality.js`, `SHARP` in `viewer.js`). `?eased` in the address brings the former savings back for comparison. On a screen of density 3 a picture in movement now has 2.25 times the pixels, on the realme (density 2) 1.8 times. What that costs on a phone is not measured yet.

iPhone 15 Pro Max, build 9e4f15c, with density 2 in movement: 59 fps, slowest 1% 34, one picture 3.4 ms once the graphics card was at full pace.

Checked for the question whether hidden triangles are drawn, computer drawing at 720 × 1120:

- **Backs**: no material of the model is two-sided, so triangles facing away are dropped before any pixel is painted.
- **Behind other parts**: with the inner cover shut 1.17 solid pixels were painted for each one seen at home view; with it open 1.24, and 2.19 close to the rotors.
- **Order** (`orderParts` in `levels.js`): own orders for the cover shut and open. Counted part by part from 14 sides, open: 1.44 → about 1.23, shut: 1.13 → 1.03.
- **Light only where it is seen** (`nearest.js`): first only the distance of every surface is drawn, then light is worked out for the nearest one. The machine is drawn twice, so it can also be slower. Each device draws the open machine both ways while the case is still shut in the dark, about a dozen pictures, and keeps the new way if it saves at least 5%. On the build machine: home view no difference, close to the rotors 630 instead of 700 ms. At most 0.004% of the pixels differ by more than 12 of 255.
- **Distance of each copy** (`createLevels`): the shape of keys and lamps was chosen by a ball around all 26, which nearly always touches the camera close up. Now each copy counts. Close to the rotors 1,188,000 → 626,000 triangles, 850 → 700 ms on the build machine. There 1% of the pixels differ by more than 12, thin edges of keys and lamps; side by side it looks the same. Other views do not change.

"Measure performance" now shows the way of drawing not chosen, shapes without pixels, the former savings in movement, and the inner cover open: turning at home view, and one picture close to the rotors. It takes about half a minute on a fast phone.
