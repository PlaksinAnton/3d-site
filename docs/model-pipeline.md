# Model pipeline

How the files in `site/assets/` are made. `model/Enigma_I_web.glb` is only read, never changed.

The first version squeezed the source as it was. Close up it showed corners on round keys (made by the squeezing) and blurred, stretched textures (already in the source). This version keeps the layout, names and sizes of the source and draws the rest anew.

## Result

Measured on the files with `node check.mjs`, unless marked otherwise.

| | Source | Phone | Computer | Closed case |
| --- | --- | --- | --- | --- |
| File | 13.26 MB | 5.83 MB | 21.84 MB | 0.13 MB |
| Triangles drawn | 613,190 | 362,412 | 1,157,469 | 7,331 |
| Draw commands, model only | 222 | 57 | 62 | 2 |
| Textures | 12 | 17 | 20 | 2 |
| Memory for textures (calculated) | about 820 MB | 14 MB | 72 MB | 4 MB |

**On 2026-12-28 every device loads the computer version.** The look comes first; lighter versions follow once it is approved. The phone file is still the look before the comparison with photographs and must be rebuilt before use.

Texture memory is calculated for a GPU that reads ETC2 and ASTC. The site turns shadows off for lamps and jacks.

## Build

```sh
cd tools/model
npm install
pip install numpy pillow bpy               # bpy is Blender as a Python package, 5.3 was used
python3 surfaces.py                        # materials, about 20 seconds; downloads the oak photograph once
KTX=/path/to/ktx node build.mjs            # all files, or: mobile | desktop | case
node check.mjs                             # contract and numbers
node compare.mjs mobile home,rotors lit    # pictures next to the source, needs Playwright
```

`ktx` comes from [KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases) 4.4.2. Baking takes about two minutes for the phone version and eight for the computer version. Finished textures and bakes are kept in `out/`, so later builds are fast.

## What each step does

1. **Read** (`source.mjs`). The source is cut into 1,895 parts, each with the group it moves with.
2. **Draw anew** (`redesign.mjs`, `shapes.mjs`). Keys, lamp windows, bulbs, jacks, slotted screws, rotors, reflector and entry disc are new shapes with real bevels. The other parts stay and lose only triangles that move the surface by less than 0.08 mm (phone) or 0.01 mm (computer) (`simplify.mjs`).
3. **Materials** (`surfaces.py`). Paint, polished metal, satin metal, bakelite and wood are small squares that repeat without a seam. They give 6 to 50 pixels per millimetre. The wood is a photograph of real oak: [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), Poly Haven, CC0.
4. **Wear** (`bake.mjs`, `bake.py`). Blender bakes one shared picture: red is shade between parts, green lies along rubbed edges, blue lies in corners where dirt gathers.
5. **Text** (`labels.mjs`). Each line is a flat patch. The texture holds the distance to the edge of the letters, so they stay clean at any size.
6. **Join** (`build.mjs`). One mesh per material inside each moving group. Keys, windows, bulbs and jacks are stored once and drawn 26 times by one command (`EXT_mesh_gpu_instancing`). The three rotors share one mesh.

The site finishes the look in `site/js/surface.js`: it mixes in worn edges and dirt, cuts out the letters and gives glass its bright rim. Without this file the letters are not readable.

## Decisions

- **Repeating materials instead of one big atlas.** An atlas sharp enough for a close view of everything would need hundreds of megabytes on the video card.
- **Round things are drawn once and copied (technique 4).** So a key can have 48 sides on phones and 128 on computers, and the file barely grows.
- **The red cylinders of the rotors are gone.** They cut into the ratchet. In their place is a flat spring with a red triangle that points at the number.
- **Looks checked against photographs of a real Enigma I** ([Crypto Museum](https://www.cryptomuseum.com/crypto/enigma/i/)): number rings of nickel silver with black figures, aluminium thumbwheels, black ratchets, a metal reflector with a red B, plain lamp windows without bright rims, flat white bulbs on a red-brown board, wrinkle paint. The photographs were only looked at; nothing of them is in the files. One difference stays: on the real rotor the ring sits left of the thumbwheel, here right of it, as in the source, because the slots and windows of the cover depend on it.
- **Worn edges are broken up by the pattern of the material.** Otherwise they look like a painted line.
- **Plugs and cables have materials of their own.** They bend and dissolve when the front closes.
- **No baked light (technique 3).** The lid, flap and cover move and the lamp switches on, so painted shadows would stay in the wrong place. Shade between parts is baked, because it depends little on the lamp.
- **Meshopt, not Draco.** Its decoder is about a tenth of the size and unpacks faster.
- **ETC1S for colour, UASTC for relief.** Small-format relief shows blocks in reflections. For colour both formats were compared close up on the wood and looked the same.
- **The computer file stays below 23 MB**, the most the private preview can hold in one file.
- **Relief is half size on phones, except wood.** Next to each other the pictures look the same; the oak lost its pores, so it stays at 1024.
- **The closed case is checked next to the closed model** (`node compare.mjs case closed,latch dark`), because the site swaps one for the other. Its `detail` also decides where the grain falls on the boards: keep 0.25.
- **The closed case uses WebP**, so the first second needs no texture unpacker.
- **One-sided materials.** Two-sided walls showed their dark inside at edges as dotted lines.

## Nodes and materials

`Enigma` holds `Body` (everything fixed) and the moving nodes of the model contract, with the places and turns of the source. Meshes hang below them as `<name>_Mesh`, `<name>_Numbers` on rotors and `<name>_All` for copies. The scale of those lower nodes belongs to the compression, so move only the upper ones.

Materials: `Enigma_Wood`, `Enigma_Paint`, `Enigma_Metal`, `Enigma_Satin`, `Enigma_Bakelite`, `Enigma_Cable`, `Enigma_Plug` (two of them, resin and metal), `Enigma_Label`, `Glass_Window`, `Glass_Bulb`, `Filter_Green`. The colour of metal, satin and bakelite sits in the vertices.

`enigma-case.glb` has the root `Enigma` with one mesh `Case`: only the outside of the closed box, in the same place and size.

## Known limits

- The computer version draws about six times more triangles than the first model on phones. It has not been measured on a real phone.
- Springs under the keyboard plate are left out: nobody can see them.
- Pressing single keys: a key is one copy in `Key_All`, its letter is part of the shared text, so letters would need to become copies too.
