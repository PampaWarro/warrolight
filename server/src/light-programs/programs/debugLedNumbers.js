const LightProgram = require("./../base-programs/LightProgram");

// Shows how the lights are wired, to check every strip at a glance. Each
// output of a light box has its own color, the same on every box: 1 red,
// 2 orange, 3 yellow, 4 green, 5 cyan, 6 blue, 7 purple, 8 pink. Along it the
// LEDs are counted like a tape measure: the first LED is white, then one white
// LED every 10, three around every 50 and five around every 100, and the last
// LED the output drives blinks. showLed lights that LED number on every
// output, with a dark LED on each side. Lights no box drives stay dark.
const OUTPUT_COLORS = [
  [255, 0, 0],
  [255, 100, 0],
  [255, 210, 0],
  [0, 255, 0],
  [0, 220, 255],
  [0, 50, 255],
  [140, 0, 255],
  [255, 0, 140]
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

module.exports = class DebugLedNumbers extends LightProgram {
  init() {
    // Each light's output on its box (0 is the first), its LED number on that
    // output (1 is the first) and how many LEDs that output drives.
    const { targetDevice = [], targetPosition = [], deviceNames = [], outputDevices = {} } =
      (this.lightController && this.lightController.multiplexer) || {};
    this.wiring = [];
    for (let i = 0; i < this.numberOfLeds; i++) {
      const device = outputDevices[deviceNames[targetDevice[i]]];
      if (!device) {
        this.wiring.push(null);
        continue;
      }
      const total = device.params.numberOfLights;
      // Setups say how many LEDs each output drives; without it the whole
      // box counts as one strip.
      const perOutput = device.ledsPerOutput || total;
      const output = Math.floor(targetPosition[i] / perOutput);
      this.wiring.push({
        output,
        led: (targetPosition[i] % perOutput) + 1,
        length: Math.min(perOutput, total - output * perOutput)
      });
    }
  }

  drawFrame(leds, context) {
    const blinkOn = Math.floor(context.timeInMs / 500) % 2 === 0;
    const { showLed, colorBrightness } = this.config;
    const colors = OUTPUT_COLORS.map(color => color.map(c => c * colorBrightness));
    for (let i = 0; i < leds.length; i++) {
      const wire = this.wiring[i];
      if (!wire) {
        leds[i] = OFF;
      } else if (showLed > 0 && Math.abs(wire.led - showLed) <= 1) {
        leds[i] = wire.led === showLed ? WHITE : OFF;
      } else if (wire.led === wire.length) {
        leds[i] = blinkOn ? WHITE : OFF;
      } else if (isMark(wire.led)) {
        leds[i] = WHITE;
      } else {
        leds[i] = colors[wire.output % colors.length];
      }
    }
  }

  static configSchema() {
    const res = super.configSchema();
    // How bright the output colors are next to the white marks.
    res.colorBrightness = { type: Number, min: 0.05, max: 1, step: 0.05, default: 0.4 };
    // An LED number to light on every output, 0 for none.
    res.showLed = { type: Number, min: 0, max: 300, step: 1, default: 0 };
    return res;
  }
};
