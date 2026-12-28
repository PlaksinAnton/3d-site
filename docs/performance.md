# Performance: before and after

## Before (27 December 2026)

The stage 2 scene with the full source model, as it came: `before/`. Raw numbers: `docs/measurements/before.json`.
Phone (390 × 844, density 2) and desktop (1440 × 900) load the same files, so the numbers are the same.

| | Before | After, phone | After, computer |
| --- | --- | --- | --- |
| Whole download, with Brotli | 13.8 MB | 4.4 MB | 8.5 MB |
| Model files (machine and outline) | 13.26 MB | 3.87 MB | 7.98 MB |
| Decoders | 0.07 MB | 0.24 MB | 0.24 MB |
| Page without the model: code, fonts, text | 0.48 MB | 0.26 MB | 0.26 MB |
| Texture memory (calculated) | 829 MB | 24 MB | 54 MB |
| Draw calls per frame while turning | 672 | 41 | 41 |
| Triangles per frame while turning | 1,843,000 | 150,000 | 255,000 |
| Draw calls while a part moves, with shadows | 672 | 69 | 69 |
| Triangles while a part moves, with shadows | 1,843,000 | 292,000 | 499,000 |
| First text or picture, simulated 10 Mbit/s | not comparable | 0.3 s | 0.3 s |
| Frame rate | see below | see below | not measured |

"After" was measured on 27 December 2026, raw numbers in `docs/measurements/after.json`. Without compression the version "before" sends 16.0 MB.

- "After" redraws shadows only when a part moves, so a turn costs no shadow pass. "Before" draws them in every frame, so its numbers always include them. The two rows with shadows compare like with like.
- Texture memory depends on the format the video card reads. The numbers are for the build machine and include the table and the room.
- "Before": one frame draws the model three times: once for the shadow, once behind the glass, once for the picture. The model itself has 613,000 triangles in 92 meshes.
- Texture memory is width × height × 4 bytes plus a third for mip levels. It includes the table, room and dust, about 7 MB. Render targets are not counted.
- In the mock-up the points on the model are tested against every triangle in each frame. With the full model this took 11.5 ms per frame on the build machine, most of a 16.7 ms frame. It belongs to "before" and makes its frame rate worse.

## On a real phone (28 December 2026)

Antony's Android phone, "Measure performance", one run of each version. Numbers: `docs/measurements/phone.json`.

| | Before | After |
| --- | --- | --- |
| Average frame rate | 89 fps | 119 fps |
| Slowest 1% of frames | 40 fps | 73 fps |
| Texture memory (calculated on the phone) | 829 MB | 16 MB |
| Model ready after | 3.4 s | 1.0 s |

- 119 fps is probably the limit of a 120 Hz screen, so the real reserve may be larger.
- "Model ready after" is only a hint: the private preview packs files differently, and it is not known what was already in the cache.
- This phone is fast: even "before" stays above 30 fps. Not checked: slower phones, Safari on iPhone, heating during long use.

## How to repeat

```sh
node tools/measure.mjs . /before/ docs/measurements/before.json   # before; needs Playwright
npm install && npm run build && npm run measure                   # after
```

Frame rate has to be measured on a real device: open the page, menu, "Measure performance", Start. Both versions run the same test.
