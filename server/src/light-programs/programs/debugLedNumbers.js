const LightProgram = require("./../base-programs/LightProgram");

// Shows how the lights are wired, to check every strip at a glance. Each
// strip (an output of a light box) has its own color, and its LEDs are
// counted like a tape measure: the first LED is a mark, then one every 10,
// three around every 50 and five around every 100 (white, or dark on the
// white strip), and the last LED the output drives blinks. showLed lights
// that LED number on every strip, with a dark LED on each side, and
// onlyStrip keeps one strip lit: the remote's chips, named after the strip
// and its color. Lights no box drives stay dark.
//
// Strips take these colors in order: the setup's stripOrder (strip names),
// then box order for the rest. They were picked to stay apart both on screen
// and on the LEDs (CIEDE2000): on Joya, the first six go to the ribs (side by
// side, so neighbors are far apart), orange, white and sky to the
// horizontals, and mint and purple to the totems. The nine on the jewel are
// at least 20 apart.
const COLORS = [
  ["red", [255, 0, 0]],
  ["cyan", [0, 255, 255]],
  ["yellow", [255, 255, 0]],
  ["blue", [0, 0, 255]],
  ["green", [0, 255, 0]],
  ["pink", [255, 32, 200]],
  ["orange", [255, 128, 0]],
  ["white", [255, 255, 255]],
  ["sky", [0, 128, 255]],
  ["mint", [0, 255, 160]],
  ["purple", [160, 0, 255]]
];
const WHITE = [255, 255, 255];
const OFF = [0, 0, 0];

// Whether LED number n (1 is the first) is a mark on the tape measure.
function isMark(n) {
  const near = (step, reach) => {
    const mark = Math.round(n / step) * step;
    return mark > 0 && Math.abs(n - mark) <= reach;
  };
  return n === 1 || n % 10 === 0 || near(50, 1) || near(100, 2);
}

// The strips that drive some light, in the setup's stripOrder and then box
// order, each with its name (the setup's outputNames, or the box's label and
// the output number) and color,
// and for every light its strip, its LED number on it (1 is the first) and
// how many LEDs that output drives.
function wiring(multiplexer) {
  const { targetDevice = [], targetPosition = [], deviceNames = [], outputDevices = {}, stripOrder = [] } =
    multiplexer || {};
  const lights = [];
  const keys = new Set();
  for (let i = 0; i < targetDevice.length; i++) {
    const config = outputDevices[deviceNames[targetDevice[i]]];
    if (!config) {
      lights.push(null);
      continue;
    }
    const perOutput = config.ledsPerOutput || config.params.numberOfLights;
    const output = Math.floor(targetPosition[i] / perOutput);
    // A strip is one output of one box.
    const key = targetDevice[i] * 1000 + output;
    keys.add(key);
    lights.push({
      key,
      led: (targetPosition[i] % perOutput) + 1,
      length: Math.min(perOutput, config.params.numberOfLights - output * perOutput)
    });
  }
  const named = [...keys].sort((a, b) => a - b).map(key => {
    const deviceName = deviceNames[Math.floor(key / 1000)];
    const config = outputDevices[deviceName];
    const output = key % 1000;
    return { key, name: (config.outputNames || [])[output] || `${config.label || deviceName} ${output + 1}` };
  });
  // Listed strips first, in the listed order; the rest keep box order (the
  // sort is stable).
  const rank = strip => {
    const i = stripOrder.indexOf(strip.name);
    return i < 0 ? stripOrder.length : i;
  };
  const strips = named
    .sort((a, b) => rank(a) - rank(b))
    .map(({ key, name }, k) => {
      const [colorName, color] = COLORS[k % COLORS.length];
      return { key, name, colorName, color };
    });
  const stripOf = new Map(strips.map((strip, k) => [strip.key, k]));
  for (const light of lights) {
    if (light) {
      light.strip = stripOf.get(light.key);
    }
  }
  return { strips, lights };
}

module.exports = class DebugLedNumbers extends LightProgram {
  init() {
    const { strips, lights } = wiring(this.lightController && this.lightController.multiplexer);
    this.strips = strips;
    this.lights = lights;
  }

  drawFrame(leds, context) {
    const blinkOn = Math.floor(context.timeInMs / 500) % 2 === 0;
    const { showLed, colorBrightness, onlyStrip } = this.config;
    const colors = this.strips.map(strip => strip.color.map(c => c * colorBrightness));
    // Marks are white, and dark on the white strip.
    const marks = this.strips.map(strip => (strip.colorName === "white" ? OFF : WHITE));
    for (let i = 0; i < leds.length; i++) {
      const light = this.lights[i];
      if (!light || (onlyStrip > 0 && light.strip !== onlyStrip - 1)) {
        leds[i] = OFF;
      } else if (showLed > 0 && Math.abs(light.led - showLed) <= 1) {
        leds[i] = light.led === showLed ? WHITE : OFF;
      } else if (light.led === light.length) {
        leds[i] = blinkOn ? WHITE : OFF;
      } else if (isMark(light.led)) {
        leds[i] = marks[light.strip];
      } else {
        leds[i] = colors[light.strip];
      }
    }
  }

  static configSchema() {
    const res = super.configSchema();
    // How bright the strip colors are next to the white marks.
    res.colorBrightness = { type: Number, min: 0.05, max: 1, step: 0.05, default: 0.7 };
    // An LED number to light on every strip, 0 for none.
    res.showLed = { type: Number, min: 0, max: 300, step: 1, default: 0 };
    // One strip to keep lit (1 is the first), 0 for all.
    res.onlyStrip = { type: Number, min: 0, max: 16, step: 1, default: 0 };
    return res;
  }

  // The remote's chips: All, then every strip on its own, by name and color.
  static presets(multiplexer) {
    const presets = { All: { onlyStrip: 0 } };
    wiring(multiplexer).strips.forEach((strip, k) => {
      presets[`${strip.name} ${strip.colorName}`] = { onlyStrip: k + 1 };
    });
    return presets;
  }
};
