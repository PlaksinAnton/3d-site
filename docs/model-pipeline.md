# Model pipeline

How the files in `site/assets/` are made. `model/Enigma_I_web.glb` is only read, never changed.

The first version squeezed the source as it was. Close up it showed corners on round keys (made by the squeezing) and blurred, stretched textures (already in the source). This version keeps the layout, names and sizes of the source and draws the rest anew.

## Result

Measured on the files with `node check.mjs desktop mobile`, unless marked otherwise.

| | Source | Phone | Computer | Closed case |
| --- | --- | --- | --- | --- |
| File | 13.26 MB | 5.83 MB | 23.08 MB, 23.98 with levels | 0.23 MB |
| Triangles drawn | 613,190 | 362,412 | 1,530,479 | 31,968 |
| Draw commands, model only | 222 | 57 | 102 | 4 |
| Textures | 12 | 17 | 24 | 3 |
| Memory for textures (calculated) | about 820 MB | 14 MB | 70 MB | 4 MB |

**On 2026-12-28 every device loads the computer version.** The look comes first; lighter versions follow once it is approved. The phone file is still the look before the comparison with photographs and must be rebuilt before use.

Texture memory is calculated for a GPU that reads ETC2 and ASTC. The site turns shadows off for lamps and jacks.

## Build

```sh
cd tools/model
npm install
pip install numpy pillow bpy               # bpy is Blender as a Python package, 5.3 was used
python3 surfaces.py                        # materials, about 20 seconds; downloads the oak photograph once
KTX=/path/to/ktx node build.mjs            # all files, or: mobile | desktop | case
node check.mjs                             # contract and numbers of the computer file; add `mobile` for the other
node compare.mjs mobile home,rotors lit    # pictures next to the source, needs Playwright
```

`ktx` comes from [KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases) 4.4.2. Baking takes about two minutes for the phone version and eight for the computer version. Finished textures and bakes are kept in `out/`, so later builds are fast.

## What each step does

1. **Read** (`source.mjs`). The source is cut into 1,895 parts, each with the group it moves with.
2. **Draw anew** (`redesign.mjs`). Only the boards of the case, the box of the battery, the walls of the chassis, the front panel and the filter still come from the source. The rest is drawn, with real bevels: `cover.mjs` (cover, shield, switch), `keyboard.mjs` (stepped plate, lamp box, contacts), `stepping.mjs` (frame, pawls, rollers), `wiring.mjs` (bound cords), `case.mjs` (lock, stays, contents of the lid), `drape.mjs` (cables of the front). `kit.mjs` has the colours, screws and flat parts they share, `shapes.mjs` the plain shapes. The other parts stay and lose only triangles that move the surface by less than 0.08 mm (phone) or 0.01 mm (computer) (`simplify.mjs`).
3. **Materials** (`surfaces.py`). Paint, polished metal, satin metal, bakelite, wood and its cut ends are small squares that repeat without a seam. They give 6 to 50 pixels per millimetre. The wood is a photograph of real oak: [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01), Poly Haven, CC0.
4. **Wear** (`bake.mjs`, `bake.py`). Blender bakes one shared picture: red is shade between parts, green lies along rubbed edges, blue lies in corners where dirt gathers.
5. **Text** (`text.mjs`, `labels.mjs`). Letters on keys and numbers on rotors come from the source, all other text is set in open fonts (SIL Open Font License): Jost, after Futura, and Barlow, after DIN lettering. Only outlines of letters get into the files, no fonts. Each line is a flat patch. The texture holds the distance to the edge of the letters, so they stay clean at any size. The numbers of the rotors use the same sheet with a material of their own, which cuts them into the metal.
6. **Join** (`build.mjs`). One mesh per material inside each moving group. Keys, windows, lamp collars, bulbs and jacks are stored once and drawn 26 times by one command (`EXT_mesh_gpu_instancing`). The three rotors share one mesh.
7. **Levels** (`node levels.mjs desktop`, after every build). Adds lighter shapes for a distant camera to the file. The full shapes stay as they are. See `docs/performance.md`.
8. **First file** (`node first.mjs`, after the levels). Makes `enigma-first.glb`, the light machine that opens the case. Run both after every build, or the first file shows the old machine.

The site finishes the look in `site/js/surface.js`: it mixes in worn edges and dirt, cuts out the letters, engraves the numbers of the rotors with half-lost black paint and gives glass its bright rim. Without this file the letters are not readable.

## Decisions

- **Repeating materials instead of one big atlas.** An atlas sharp enough for a close view of everything would need hundreds of megabytes on the video card.
- **Round things are drawn once and copied (technique 4).** So a key can have 48 sides on phones and 128 on computers, and the file barely grows.
- **The red cylinders of the rotors are gone.** They cut into the ratchet. In their place is a flat spring with a red triangle that points at the number.
- **Looks checked against photographs of a real Enigma I** ([Crypto Museum](https://www.cryptomuseum.com/crypto/enigma/i/)): number rings of nickel silver with black figures, aluminium thumbwheels, black ratchets, a metal reflector with a red B, engraved and filled with paint, plain lamp windows without bright rims, flat white bulbs on a red-brown board, wrinkle paint. The photographs were only looked at; nothing of them is in the files.
- **Rotors in the order of the real machine:** number ring, bare drum with the red triangle, thumbwheel, ratchet. The source has the ring on the right. The cover is redrawn to match: windows 6.75 mm left of the middle of each rotor, slots 8.4 mm right of it.
- **The rotors stand 28 mm apart**, measured on photographs from above; the source had 38 mm and wide gaps. All widths come from `ROTOR_X` and `SIDES` in `kit.mjs`. The reflector, the entry disc, the stepping mechanism, the shield, the battery box and the switch moved with them.
- **Keys and lamps stand in rows 22.5 mm apart, each 4 mm further left than the row behind it** (`KEY_Z`, `LAMP_Z`, `ROW_X` in `kit.mjs`), measured on photographs from above and corrected by the roundness of the keys in the picture. The source had 20 mm and P straight below Q. On the plugboard P does stand below Q.
- **The front hangs on a piano hinge along its whole lower edge**, as in the photographs. The source had it on loose rails. The node `Case_Flap` now sits on the pin of the hinge.
- **The case stands flat on the table.** The four feet of the source are gone, the photographs show none; the lowest point is y = 0.
- **Boards show rings and pores where they are cut**, on the finger joints too. The grain of a board runs along its length; faces across it get `Enigma_EndGrain`.
- **Metal has no stains.** Soft spots looked like mould or zinc coating. Wear is scratches, rubbed edges and dirt in corners only.
- **The wires are cords bound in brown thread** (`wiring.mjs`), as in the photographs: one runs from the entry disc along the right wall to the plugboard, one from the contacts under the keys to the plugboard. Single red wires go only from the battery to its clamps.
- **Cables end in the sleeves of their plugs.** In the lowest row the sleeve looks forward, because downwards it stuck into the floor of the case. `drape.mjs` lets the six cables settle on the open board: they rest on it, cross over each other and bend with a radius of 4 mm or more. In the source they ran through each other.
- **The stepping mechanism stands behind the rotors** (`stepping.mjs`), as in the photographs. The source had three loose hooks in front of them. A frame under the keys swings on two bolts near the floor. Its arms carry the low shaft behind the rotors, and on that shaft sit the three pawls. Above it three sprung levers with red rollers rest in the hollows of the thumbwheels. The black comb over them is the stop that limits a step.
- **The cover has an inside.** Under the windows lies one film with a cream back; a black mask with 26 collars (`Collar_All`) holds it, one collar round each lamp. Checked against photographs of machine A13852.
- **Nothing floats.** Every part was tested for contact with its neighbours (within 0.35 mm). The catches of the lid now touch their plates, the lamp board stands on posts, the bars under the keys reach the walls. Keys touch nothing on purpose: they need a gap to move.
- **Half turns are safe.** Lamp B was missing because its random turn was close to 180 degrees, and turning that matrix into a quaternion divided by zero.
- **Worn edges are broken up by the pattern of the material.** Otherwise they look like a painted line.
- **Plugs and cables have materials of their own.** They bend and dissolve when the front closes.
- **No baked light (technique 3).** The lid, flap and cover move and the lamp switches on, so painted shadows would stay in the wrong place. Shade between parts is baked, because it depends little on the lamp.
- **Meshopt, not Draco.** Its decoder is about a tenth of the size and unpacks faster.
- **ETC1S for colour, UASTC for relief.** Small-format relief shows blocks in reflections. For colour both formats were compared close up on the wood and looked the same.
- **The computer file stays below 24.3 MB**, because the private preview holds files as text of at most 32 MB.
- **Relief is half size on phones, except wood.** Next to each other the pictures look the same; the oak lost its pores, so it stays at 1024.
- **The closed case is checked next to the closed model** (`node compare.mjs case closed,latch dark`), because the site swaps one for the other. Its `detail` also decides where the grain falls on the boards: keep 0.25.
- **The closed case uses WebP**, so the first second needs no texture unpacker.
- **One-sided materials.** Two-sided walls showed their dark inside at edges as dotted lines.

- **The sample is one late machine, A13852** ([Crypto Museum](https://www.cryptomuseum.com/crypto/enigma/i/)), built in 1942. Enigmas differed from year to year, so parts of several machines are not mixed. Taken from it: the shield over the wheels with small number windows, the switch with the names of its places, three steps of keys, the lamp box with its two labels, the round hollow of the lock, the stays, and in the lid the instructions, spare lamps and spare cables. The oval ENIGMA plate, the latches and the brass hinges of the source are gone, this machine has none.
- **Numbers grow towards the back** and the notch in the rim follows the rotors I, II, III (letters Y, M, D on the ring).
- **Left out on purpose:** the serial number and the stamps on the instructions. The museum hides the number of its machine.
- **Dull sheet nickel is not drawn as metal** (`plate` in `kit.mjs`: switch, lock, number windows). As bare metal it mirrored the dark room and turned black.
- **Relief is packed tighter** (longer dictionary, `textures.mjs`), which paid for the new parts.
- **Torn flat faces are mended before baking** (`mend` in `bake.py`). Blender leaves out very thin triangles when it unfolds, and lines of wear ran across the cover.

## A press of a key

`keyStroke(t, z)` in `site/js/stroke.js` gives every angle for `t` from 0 to 1; `z` is the row of the key (66, 88.5, 111). The parts are drawn from the same numbers, so pawl and tooth meet.

- A key first closes a gap of 1 mm to the frame, then pushes it down by 4.6°. The rows go down by 8.2, 9.8 and 11.4 mm.
- The right pawl takes its rotor at every press. The others slide on the rim of the rotor to their right (`slide`) and take a tooth only over its notch (`pawl`); then that right neighbour moves along too, which is the double step.
- The pawl pushes a rotor over the crest of its thumbwheel, half a step. The sprung roller pulls it into the next hollow.
- From left to right the rotors are I, II, III. They pass the step on when their window shows 17 (Q), 5 (E) and 22 (V). At rest the windows show 05, 14 and 22, so the very first press also turns the middle rotor.
- **The windows lie 18° before the top of the rotors**, measured on photographs. Only so do the letters of the notches (Y, M, D) meet the pawls at Q, E and V.
- The cables join A-M, F-T, W-X, G-O, K-L and B-S.

## Nodes and materials

`Enigma` holds `Body` (everything fixed) and the moving nodes of the model contract, with the places and turns of the source, except the hinge of the front, the height of the whole and the `x` of the rotors. Meshes hang below them as `<name>_Mesh`, `<name>_Numbers` on rotors and `<name>_All` for copies. The scale of those lower nodes belongs to the compression, so move only the upper ones.

New nodes, all without a turn of their own, so rotation 0 is the closed case at rest:

| Node | Parent | Moves |
| --- | --- | --- |
| `Inside` | `Enigma` | Everything fixed that the cover hides. Can be drawn or loaded later. |
| `Cover_Inside` | `Cover` | The inner side of the cover, seen only when it is up. |
| `Rotor_Shield` | `Cover` | Hinge at its back edge, opens to -100°. |
| `Lid_Stay_L`, `Lid_Stay_R` with `_Joint` | `Enigma` | Lower bars, 78 mm. |
| `Lid_Stay_L_Top`, `Lid_Stay_R_Top` | `Case_Lid` | Upper bars, 78 mm. |
| `Detent_*` with `Roller_*` | `Inside` | Levers behind the thumbwheels, up to 5.5° (`leverSwing` in `stepping.mjs`). |
| `Step_Frame` > `Stepper` > `Pawl_*` | `Inside` | Frame under the keys, low shaft, pawls. `Stepper` has no turn of its own. |
| `Key_All`, `KeyPress_All` | `Body`, `Inside` | 26 copies each: the key, and the rod with the black foot under it. Both go down by `drop`. |
| `KeyStrip_All` | `Inside` | 26 brass strips. Each copy turns about its own origin by `strip`. |
| `Key_Letters` | `Enigma` | The letters of the keys, 26 flat patches in one shape. Each goes down with the key it lies on. |
| `Release_Lever` | `Inside` | Lever at the reflector. Not animated. |

Materials: `Enigma_Wood`, `Enigma_EndGrain`, `Enigma_Paint`, `Enigma_Metal`, `Enigma_Satin`, `Enigma_Bakelite`, `Enigma_Enamel` (the shield over the rotors: pictures of the bakelite, worn like paint), `Enigma_Cable`, `Enigma_Wire`, `Enigma_Plug` (two of them, resin and metal), `Enigma_Label`, `Enigma_Engraving`, `Glass_Window`, `Glass_Bulb`, `Filter_Green`. The colour of metal, satin, bakelite and wires sits in the vertices.

`enigma-case.glb` has the root `Enigma` with one mesh `Case` (`Case_Wood`, `Case_EndGrain`, `Case_Fittings`, `Case_Matte`): only the outside of the closed box, in the same place and size.

## Known limits

- The computer version draws about six times more triangles than the first model on phones. It has not been measured on a real phone.
- The springs on the stems of the keys do not shorten when a key goes down: nobody can see them.
