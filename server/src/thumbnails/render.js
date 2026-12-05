// Renders a snapshot of every program on the setup's geometry, for the effect
// tiles of the phone remote. Runs in its own process (see index.js): it fakes
// the clock that some programs schedule on, and it never takes CPU time from
// the process that drives the lights.
//
// Usage: node -r ts-node/register render.js <setup name>
// Sends one message, { thumbnails: { [program]: { src, dark, broken, error } } },
// then exits.
const { PNG } = require("pngjs");
const { Geometry } = require("../geometry");
const audioEmitter = require("../audioEmitter");

const WIDTH = 240;
const HEIGHT = 144;
const PADDING = 10;
const FPS = 20;
const SECONDS = 14;
const WARM_UP_SECONDS = 2;
// A frame this dim is an effect that waits for music.
const DARK_LEVEL = 0.01;

let now = Date.now();
Date.now = () => now;

const setup = require(`../../setups/${process.argv[2]}`);
const definition = require(`../../setups/geometries/${setup.geometry}`);
const geometry = new Geometry(definition.stripes || definition, definition);
const shapeMapping = require(`../../setups/shape-mappings/${setup.shapeMapping}`);
const LightController = require("../LightController");
const controller = new LightController(
  { onDeviceStatus() {} },
  geometry,
  shapeMapping,
  setup.presetsFile || "default"
);

// Where the shape lands in the image: the same for every program.
const minX = Math.min(...geometry.x);
const minY = Math.min(...geometry.y);
const spanX = Math.max(...geometry.x) - minX;
const spanY = Math.max(...geometry.y) - minY;
const scale = Math.min((WIDTH - 2 * PADDING) / (spanX || 1), (HEIGHT - 2 * PADDING) / (spanY || 1));
const offsetX = (WIDTH - spanX * scale) / 2;
const offsetY = (HEIGHT - spanY * scale) / 2;

// The most colorful frame of the first seconds, as a list of [r, g, b].
function bestFrame(name) {
  const program = controller.instanciateProgram(name);
  program.init();
  const leds = new Array(geometry.leds).fill([0, 0, 0]);
  const nowPlaying = { title: null };
  let best = null;
  for (let frame = 0; frame < SECONDS * FPS; frame++) {
    const timeInMs = (frame * 1000) / FPS;
    now += 1000 / FPS;
    program.timeInMs = timeInMs;
    leds.fill([0, 0, 0]);
    program.drawFrame(leds, { timeInMs, audio: audioEmitter, nowPlaying });
    if (frame < WARM_UP_SECONDS * FPS || frame % 2) {
      continue;
    }
    let score = 0;
    let level = 0;
    for (const color of leds) {
      const [r, g, b] = (color || [0, 0, 0]).map((v) => (Number.isFinite(v) ? v : 0));
      const max = Math.max(r, g, b);
      const chroma = max - Math.min(r, g, b);
      score += max * 0.15 + chroma * (max > 40 ? 1 : 0.3);
      level += max;
    }
    if (!best || score > best.score) {
      best = { score, level, leds: leds.map((color) => [...(color || [0, 0, 0])]) };
    }
  }
  return best;
}

function draw(leds) {
  const png = new PNG({ width: WIDTH, height: HEIGHT });
  for (let p = 0; p < png.data.length; p += 4) {
    png.data.set([6, 6, 9, 255], p);
  }
  const add = (x, y, r, g, b) => {
    if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
    const p = (WIDTH * y + x) * 4;
    png.data[p] = Math.min(255, png.data[p] + r);
    png.data[p + 1] = Math.min(255, png.data[p + 1] + g);
    png.data[p + 2] = Math.min(255, png.data[p + 2] + b);
  };
  for (let i = 0; i < geometry.leds; i++) {
    const x = Math.round(offsetX + (geometry.x[i] - minX) * scale);
    const y = Math.round(offsetY + (geometry.y[i] - minY) * scale);
    const [r, g, b] = leds[i].map((v) => (Number.isFinite(v) ? Math.max(0, Math.min(255, v)) : 0));
    // The strips themselves, faintly, so a dark effect still shows the shape.
    add(x, y, 14, 14, 18);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const glow = Math.exp(-(dx * dx + dy * dy) / 2) * 0.3;
        add(x + dx, y + dy, r * glow, g * glow, b * glow);
      }
    }
  }
  return `data:image/png;base64,${PNG.sync.write(png).toString("base64")}`;
}

const thumbnails = {};
for (const name of Object.keys(controller.programs)) {
  try {
    const best = bestFrame(name);
    const dark = !best || best.level / (geometry.leds * 255) < DARK_LEVEL;
    thumbnails[name] = { src: draw(best ? best.leds : []), dark, broken: false };
  } catch (err) {
    // It would throw on the lights too, so the remote keeps it out of reach.
    thumbnails[name] = { src: null, dark: true, broken: true, error: String(err && err.message) };
  }
}
// Exit only once the message is out: exiting right after process.send drops
// whatever the parent has not read yet, and a busy show reads slowly.
process.send({ thumbnails }, () => process.exit(0));
