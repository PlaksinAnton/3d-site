# Performance: before and after

## Before (27 December 2026)

The stage 2 scene with the full source model, as it came: `before/`. Raw numbers: `docs/measurements/before.json`.
Phone (390 × 844, density 2) and desktop (1440 × 900) load the same files, so the numbers are the same.

| | Before | After |
| --- | --- | --- |
| Whole download, as served without compression | 16.0 MB | |
| Whole download, with Brotli | 13.8 MB | |
| Model file | 13.26 MB | |
| Page without the model: code, fonts, text | 0.48 MB | 0.26 MB |
| Texture memory (calculated) | 829 MB | |
| Draw calls per frame, with shadows and glass | 672 | |
| Triangles per frame, with shadows and glass | 1,843,000 | |
| Frame rate on a phone | not measured | |

"After" is filled in once the compressed model is in place.

- One frame draws the model three times: once for the shadow, once behind the glass, once for the picture. The model itself has 613,000 triangles in 92 meshes.
- Texture memory is width × height × 4 bytes plus a third for mip levels. It includes the table, room and dust, about 7 MB. Render targets are not counted.
- In the mock-up the points on the model are tested against every triangle in each frame. With the full model this took 11.5 ms per frame on the build machine, most of a 16.7 ms frame. It belongs to "before" and makes its frame rate worse.

## How to repeat

```sh
node tools/measure.mjs . /before/ docs/measurements/before.json   # before; needs Playwright
npm install && npm run build && npm run measure                   # after
```

Frame rate has to be measured on a real device: open the page, menu, "Measure performance", Start. Both versions run the same test.
