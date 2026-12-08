const _ = require("lodash");
const audioEmitter = require("./audioEmitter");
const nowPlaying = require("./nowPlaying");

let lastFlushTime = new Date().valueOf();

const Loop = require('accurate-game-loop');

const BLACK = [0, 0, 0];
// NaN and negatives become 0.
const toByte = (value) => (value > 255 ? 255 : value > 0 ? value : 0);

module.exports = class ProgramScheduler {

  constructor(program, config, leds, ledsUpdatedCallback, getGlobalBrightness = () => 1, getEffectGain = () => 1, drawOverlay = () => {}) {
    this.config = config;
    this.program = program;
    this.leds = leds;
    this.ledsUpdatedCallback = ledsUpdatedCallback;
    // The brightness is global to all programs, so that it survives program
    // changes. The globalBrightness param of each program is only used by mix
    // as the weight of each layer.
    this.getGlobalBrightness = getGlobalBrightness;
    // Scales each effect to even out brightness between effects.
    this.getEffectGain = getEffectGain;
    // Draws on top of the scaled frame, like the drop button's shockwave.
    this.drawOverlay = drawOverlay;
    this.timeInMs = 0;
    this.startTime = null;
  }

  start() {
    this.timeInMs = 0;
    this.startTime = Date.now();

    this.program.init();

    const frame = () => {
      this.timeInMs = Date.now() - this.startTime;

      // TODO: find a way to remove this
      this.program.timeInMs = this.timeInMs;

      let startFrameTime = Date.now();
      this.leds.fill([0, 0, 0]);
      this.program.drawFrame(this.leds, {
        timeInMs: this.timeInMs,
        audio: audioEmitter,
        nowPlaying: nowPlaying.currentStatus(),
      });

      const endFrameTime = Date.now();
      let drawingTimeMs = endFrameTime - startFrameTime;
      let frameLength = Math.round(1000 / this.config.fps);
      let remainingTime = frameLength - (endFrameTime - lastFlushTime);

      if (drawingTimeMs > 10) {
        // console.log(`Time tick took: ${drawingTimeMs}ms (${remainingTime}ms remaining)`);
      }
      const now = Date.now().valueOf();
      if (Math.abs(now - lastFlushTime - frameLength) > 3) {
        // console.log(`${now - lastFlushTime}ms (render ${drawingTimeMs}ms, scheduled ${remainingTime}, took ${now - endFrameTime})`);
      }

      lastFlushTime = now;
      // Effects can draw past 255, or NaN. The bytes sent to the lights wrap
      // around (256 shows as 0), so every color is kept in range first, and
      // the frame's level (mean luminance, 0 to 1) is measured on the way.
      let level = 0;
      for (let i = 0; i < this.leds.length; i++) {
        const color = this.leds[i] || BLACK;
        const r = toByte(color[0]);
        const g = toByte(color[1]);
        const b = toByte(color[2]);
        if (color !== this.leds[i] || r !== color[0] || g !== color[1] || b !== color[2]) {
          this.leds[i] = [r, g, b];
        }
        level += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      level /= this.leds.length * 255;
      // Then the show's brightness and the effect's gain scale it. A gain
      // above 1 stops where a channel reaches 255, so colors keep their hue.
      const factor = this.getGlobalBrightness() * this.getEffectGain(level);
      if (factor !== 1) {
        for (let i = 0; i < this.leds.length; i++) {
          const [r, g, b] = this.leds[i];
          const brightest = Math.max(r, g, b);
          const scale = factor > 1 && brightest > 0 ? Math.min(factor, 255 / brightest) : factor;
          // The epsilon keeps 100 * (255 / 100) at 255, not 254.
          this.leds[i] = [
            Math.floor(r * scale + 1e-9),
            Math.floor(g * scale + 1e-9),
            Math.floor(b * scale + 1e-9)
          ];
        }
      }
      // Measured and scaled without it, so the even brightness isn't thrown off.
      this.drawOverlay(this.leds);
      this.ledsUpdatedCallback(this.leds);

      // Needed to change fps config in realtime without start/stop
      if(this.config.fps !== this.loop._times) {
        this.loop.stop();
        this.loop = new Loop(frame, this.config.fps);
        this.loop.start();
      }
    };

    this.loop = new Loop(frame, this.config.fps);
    this.loop.start();
  }

  stop() {
    this.loop.stop();
  }

  restart() {
    this.stop();
    this.program.init();
    this.start();
  }

  get config() {
    return this.program.config;
  }

  set config(config) {
    this.updateConfig(config);
  }

  updateConfig(config) {
    if (this.program) {
      this.program.updateConfig(config);
    }
  }

  getDebugHelpers() {
    if (this.program) {
      return this.program.getDebugHelpers();
    }
  }
}
