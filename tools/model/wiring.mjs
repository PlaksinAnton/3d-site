// Cords and wires inside: bound with brown ribbon, as on photographs of an Enigma I (Crypto Museum, 300002/042, 303184/007).
import { boundCord, curve, sleeveX } from './kit.mjs';
import { tube, merge } from './shapes.mjs';

// All values in mm, in the axes of the machine.
export function wiring() {
  // From the entry disc along the right side to the plugboard.
  const main = [[30, 42, -56], [31, 31, -45], [41, 28, -36], [54, 25, -31], [72, 21, -20], [88, 20, -8], [101, 24, 8], [109, 37, 27], [110, 40, 52], [113, 41, 72], [113.5, 46, 100], [107, 53, 131]];
  // From the plugboard to the lamps and the contacts under the keys, and its end as a loop on the left.
  const second = [[110, 32, 131], [114, 31, 112], [113.5, 29, 86], [112, 27, 62], [110, 26, 42], [103, 27, 23], [97, 46, 16], [96, 72, 12]];
  const loop = [[-92, 74, 6], [-90, 60, -10], [-93, 44, -22], [-95, 33, -26], [-94, 28, -14], [-92, 40, 4], [-92, 74, 24]];
  // Battery to switch.
  const red = [[[86, 83.5, -62], [84, 88, -66], [80, 87.5, -71], [78, 85, -78]], [[95, 83.5, -62], [99, 88.5, -65], [104, 88, -71], [105, 85, -78]]];
  return [
    { look: 'cloth', name: 'In_Cords', shape: merge([boundCord(main, 4.6), boundCord(second, 4), boundCord(loop, 3.6)]) },
    { look: 'wireRed', name: 'In_Battery_wires', shape: merge(red.map((line) => tube(curve(line, 1), 0.9, { sides: 8, tile: 11, around: 1 }))) },
  ];
}
