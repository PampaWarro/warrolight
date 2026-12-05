const { Stripe } = require("../../src/geometry");

// A standing equilateral triangle made of 3 LED strips, one per side, each on
// its own output of the horizontals Teensy (joya-h). Front view:
//
//            C
//           / \
//   side 1 /   \ side 2
//         /     \
//        A ----- B
//         side 3
//
// Data direction: side 1 runs A to C and side 2 runs B to C (both start at the
// bottom and meet at the tip), side 3 runs A to B. That keeps every strip's
// input at ground level. If a strip ends up wired the other way, flip it in
// setups/triangle.json with "reverse": true instead of changing this file.

// The horizontals Teensy drives up to 285 LEDs per output. Longer strips light
// only their first 285 unless that Teensy is reflashed with a bigger number.
const LEDS_PER_SIDE = 285;
const LEDS_PER_METER = 60;
// Same units as the jewel and the totems: meters times 20.
const SCALE = 20;

const side = (LEDS_PER_SIDE / LEDS_PER_METER) * SCALE;
const height = (side * Math.sqrt(3)) / 2;

// Points are [x, z, height], as in joyahd.js.
const A = [-side / 2, 0, 0];
const B = [side / 2, 0, 0];
const C = [0, 0, height];

const stripes = [
  Stripe.fromXZUpwardY(A, C, LEDS_PER_SIDE), // side 1, output 1
  Stripe.fromXZUpwardY(B, C, LEDS_PER_SIDE), // side 2, output 2
  Stripe.fromXZUpwardY(A, B, LEDS_PER_SIDE), // side 3, output 3
];

// First and last LED of each strip, at the corners.
const vertices = [];
let offset = 0;
for (const stripe of stripes) {
  vertices.push(offset, offset + stripe.leds - 1);
  offset += stripe.leds;
}

module.exports = {
  stripes,
  vertices,
};
