// Cameras and numbers for tools/part-pictures.mjs.
//   camera  angle round and down in degrees, distance in mm, target
//   open    how far the parts are open, 0 to 1; without it the case is open and the cover down
//   hide    nodes that are left out, for a look inside
//   move    nodes taken out of their place: x, y, z in mm, then the turns round x, y, z in degrees
//   marks   where the numbers go: x, y, z in mm from the middle of the machine, or from the node in front
const CASE = ['Body_Mesh', 'JackA_All', 'JackB_All', 'Case_Lid', 'Case_Flap', 'Lid_Stay_L', 'Lid_Stay_R', 'Cable_1', 'Cable_2', 'Cable_3', 'Cable_4', 'Cable_5', 'Cable_6', 'Cover'];
const KEYS = ['Key_All', 'Key_Letters', 'KeyPress_All'];
export const PICTURES = {
  case: { camera: [32, 62, 760, [0, 55, 0]], open: { lid: 0, flap: 0 }, marks: { box: [139, 45, 110], lock: ['Case_Flap', -14, 93, 9] } },
  back: { camera: [205, 68, 620, [0, 70, -100]], open: { lid: 0, flap: 0 }, marks: { handle: [52, 78, -178], hinge: [85, 108, -171], plate: [-14, 41, -171] } },
  lid: { camera: [10, 80, 680, [0, 285, -200]], marks: { lamps: ['Case_Lid', -110, 30, 332], filter: ['Case_Lid', 50, 36, 275], memo: ['Case_Lid', -86, 36, 212], cables: ['Case_Lid', 0, 30, 66], stays: ['Lid_Stay_L_Joint', -130, 0, 0] } },
  plugboard: { camera: [14, 66, 500, [0, 45, 170]], marks: { flap: ['Case_Flap', -70, 60, 0], sockets: [-24, 60, 139], plugs: [24, 77, 160], cables: ['Case_Flap', 0, 32, -4], test: [115, 60, 139] } },
  keyboard: { camera: [14, 46, 330, [0, 92, 98]], marks: { keys: [-36, 99, 89], plate: [-60, 90, 132], number: [30, 91, 128] } },
  contacts: { camera: [68, 80, 300, [70, 60, 60]], hide: [...CASE, 'Inside_4'], ground: 12, marks: { springs: [96, 78, 78], guide: [122, 71, 100], contacts: [100, 40, 48], frame: [104, 28, 108] } },
  lamps: { camera: [0, 40, 370, [0, 84, 14]], open: { cover: 1 }, marks: { bulbs: [-12, 90, 10], box: [64, 83, 23], cable: [-108, 84, 12], lamp: [108, 84, 12], posts: [-120, 86, 22] } },
  cover: { camera: [6, 34, 460, [0, 100, -30]], marks: { sheet: [-100, 104, -110], shield: ['Rotor_Shield', -65, 1, 80], windows: ['Rotor_Shield', -20, 1, 65], letters: ['Cover', -16, 3, 181], screws: ['Cover', 112, 8, 198], clips: ['Cover', -119, 6, 168], switch: ['Cover', 41, 4, 106], nuts: ['Cover', 116, 10, 117] } },
  drum: { camera: [22, 45, 370, [-5, 88, -70]], open: { cover: 1 }, marks: { rotors: ['Rotor_Middle', 7.6, 40, 30], disc: [28, 105, -62], reflector: [-82, 90, -30] , label: ['Cover_Inside', 72, 0, 16] } },
  lever: { camera: [-38, 42, 280, [-75, 75, -85]], open: { cover: 1 }, marks: { lever: ['Release_Lever', -101, 49, -36] } },
  rotor: { camera: [0, 62, 285, [0, 54, 20]], hide: [...CASE, ...KEYS, 'Inside', 'Rotor_Middle'], light: 0.55, move: { Rotor_Left: [-2, 0, 95, 0, 42, 0], Rotor_Right: [30, 0, 95, 0, -42, 0] }, ground: 12, marks: { ring: ['Rotor_Left', -7.6, 8, 41], catch: ['Rotor_Left', 3, 32, 27], wheel: ['Rotor_Left', 8, 48, 6], plates: ['Rotor_Left', -16, 13, -17], notch: ['Rotor_Left', -16, -20, 28], pins: ['Rotor_Right', 18, 0, 17], ratchet: ['Rotor_Right', 14, -28, 22], number: ['Rotor_Right', 18, 16, 9] } },
  stepping: { camera: [155, 60, 300, [-15, 62, -125]], open: { cover: 1 }, hide: [...CASE, 'Inside_1', 'Inside_4'], ground: 14.2, marks: { frame: [-100, 38, -127], pawls: ['Pawl_Right', 10, 22, 0], comb: [0, 92, -146], rollers: ['Roller_Left', 7, 0, 0], shaft: [-88, 81, -138] } },
  wiring: { camera: [62, 60, 450, [66, 50, 10]], hide: [...CASE, ...KEYS], ground: 12, marks: { main: [113, 41, 72], second: [113, 29, 86], battery: [105, 100, -120], contacts: [116, 84, -22], red: [106, 89, -64] } },
};
