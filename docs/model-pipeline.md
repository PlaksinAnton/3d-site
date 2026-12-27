# Model pipeline

How `model/Enigma_I_web.glb` becomes the three files in `site/assets/`. The source is only read, never changed.

## Result

Measured on the files with `node check.mjs`, unless marked otherwise.

| | Source | Phone | Computer | Outline |
| --- | --- | --- | --- | --- |
| File | 13.26 MB | 3.70 MB | 7.81 MB | 0.17 MB |
| Triangles drawn | 613,190 | 148,516 | 253,413 | 13,762 |
| Draw commands, model only | 222 | 37 | 37 | 1 |
| The same with the shadow pass (calculated) | 444 | 65 | 65 | 2 |
| Textures | 12 | 12 | 12 | 0 |
| Memory for textures (calculated) | about 820 MB | 9.9 MB | 32 MB | 0 |

Texture memory is calculated for a GPU that reads ETC2 and ASTC. A GPU that turns every texture into a one byte per pixel format needs up to twice as much.

## Build

```sh
cd tools/model
npm install
KTX=/path/to/ktx node build.mjs            # all files, or: mobile | desktop | outline
node check.mjs                             # contract and numbers
node compare.mjs mobile home,rotors lit    # pictures next to the source, needs Playwright
```

`ktx` comes from [KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases) 4.4.2. Encoded textures are kept in `out/`, so later builds are fast.
`hidden.json` is made by `node visibility.mjs` (needs Playwright, about 2.5 minutes). Run it again only if the source or the camera limits change.

## What each step does

1. **Cut into parts** (`source.mjs`). 1,895 pieces, each with the group it moves with.
2. **Text** (`labels.mjs`). Letters were 168 thousand triangles. Each line is now a flat patch at the same height with a shared alpha texture; rotor numbers follow the curve of the ring. Colour is in the vertices.
3. **Hidden surfaces** (`visibility.mjs`). Every triangle is drawn in its own colour from 1,596 camera places and lid positions. Only triangles that stay unseen together with everything two rings around them go. Cables stay whole because of their shadow.
4. **Fewer triangles** (`simplify.mjs`). Per part, with a limit in millimetres: 0.085 for the phone, 0.04 for the computer. Wires, lamps, glass and cables take 1.5 to 2.5 times more, the springs under the keys 6 times.
   The usual way, keeping every texture seam, removed little and left streaks. So the shape is simplified alone, then shading is made from the new shape (large faces count for more, which keeps panels flat) and texture places are taken from the flat projection of each atlas piece.
5. **Plain colours**. Bare metal and wires moved into free places of the parts atlas and need no draw commands of their own.
6. **Textures** (`textures.mjs`). Only pixels that lie on a visible surface are averaged; empty ones are filled from their neighbours, so black gaps do not bleed into edges.
7. **Join** (`build.mjs`). One mesh per material inside each moving group. The three rotors share one mesh; only the ring of numbers is turned.

## Decisions

- **Meshopt, not Draco.** Its decoder is about a tenth of the size and unpacks faster.
- **ETC1S for most textures, UASTC where it shows.** ETC1S has few dark shades and turned the dark brown of `Enigma_Parts` purple. On the computer its shading map is UASTC too.
- **Wood colour is stretched to the full range** and the material holds the factors that undo it. Otherwise the 32 steps of ETC1S stain it. Wood is also set to non-metal in the material, so compression noise cannot make it metallic.
- **No normal map for the wood.** Compressed, its fine pores turned into dark squares on the side walls. The colour map already shows the grain, so it looks slightly softer than the source very close up. UASTC at 1024 on the computer was tried: dark dots stayed and the file grew to 8.14 MB.
- **Contact dirt is left out of the shading maps.** It lies where parts touch and crept out as torn light patches around the red screw caps.
- **Wood colour is 2048 on phones too.** It covers most of the picture. Other phone textures are 1024.
- **No baked light (technique 3).** The lid, flap and cover move and the lamp switches on in the intro, so painted shadows would stay in the wrong place. Contact shading (AO) from the source is kept, it depends little on the lamp.
- **No new normal maps (technique 2).** The source maps are kept for paint, parts and cables, and the shapes changed by less than 0.1 mm.
- **No instancing (technique 4).** Keys, lamps and sockets do not move on their own in this version, so joining them costs fewer commands. The rotors do share one mesh.
- **One-sided materials.** The source was two-sided, and the dark inside of walls showed at edges as dotted lines.
- **Rougher wood.** The source was evenly half glossy (0.46 to 0.51), which looked like plastic in cold light. Now around 0.6. Raising the contrast of the grain as well was tried and dropped: it made light spots on the open front in cold light.
- **Plain transparent glass** instead of refraction.

## Nodes and materials

`Enigma` holds `Body` (everything fixed) and the moving nodes of the model contract, with the places and turns of the source. Meshes hang below them as `<name>_Mesh`, and `<name>_Numbers` on rotors. The scale of those lower nodes belongs to the compression, so move only the upper ones.

New materials: `Enigma_Label` (text, transparent, needs no shadow) and `Enigma_Plug` (looks like `Enigma_Parts`, but only on cables, so it can fade with them). Draw glass after labels.

## Known limits

- Very close, the grain of the black paint is softer on phones than in the source.
- Undersides of the plugs are missing. No allowed camera place shows them.
- Triangle removal assumes the present camera limits. If the camera may go lower or closer, run `visibility.mjs` again.
- Pressing single keys or lighting single lamps needs another grouping in `build.mjs`.
