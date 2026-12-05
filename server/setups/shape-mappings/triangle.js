const _ = require("lodash");
const geometry = require("../geometries/triangle.js");

// Zones the programs can light on their own. Sizes come from the geometry, so
// changing LEDS_PER_SIDE there is enough.
const sides = [];
let offset = 0;
for (const stripe of geometry.stripes) {
  sides.push(_.range(offset, offset + stripe.leds));
  offset += stripe.leds;
}

const shapes = {};
shapes.all = shapes.allOfIt = _.range(0, offset);
shapes.left = sides[0];
shapes.right = sides[1];
shapes.base = sides[2];
shapes.sides = [...sides[0], ...sides[1]];

// The Joya show programs (Joya_BM23_art, Joya_BM23_music) sometimes light two
// zones called "joya" and "totems" separately. On the triangle those are the
// two slanted sides and the base.
shapes.joya = shapes.sides;
shapes.totems = shapes.base;

shapes.vertices = geometry.vertices;

module.exports = function getShapes() {
  return shapes;
};
