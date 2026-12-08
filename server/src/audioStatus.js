// Whether sound is coming in, for the phone remote's Connections sheet,
// reported every second: "none" when no audio arrives at all (no input
// device), "quiet" when it arrives silent, "sound" when it carries sound.
// The level is measured on the raw samples: the input's own levels are
// scaled to its recent loudest, so they can't tell silence from music.
const { EventEmitter } = require("events");
const audioEmitter = require("./audioEmitter");

// No frame for this long means no input.
const STALE_MS = 2000;
// About -50 dBFS: quieter than music through a mic or a line in.
const SOUND_LEVEL = 0.003;
// Stays "sound" this long after the last loud frame, so pauses between
// beats don't flicker.
const HOLD_MS = 3000;

const rmsOf = (frame) => {
  const samples = frame && frame.samples;
  if (samples && samples.length) {
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      sum += samples[i] * samples[i];
    }
    return Math.sqrt(sum / samples.length);
  }
  return Number(frame && frame.rms) || 0;
};

class AudioStatus extends EventEmitter {
  constructor() {
    super();
    this.lastFrameAt = 0;
    this.lastSoundAt = 0;
    this.level = 0;
    audioEmitter.on("audioframe", (frame) => {
      const now = Date.now();
      this.lastFrameAt = now;
      this.level = rmsOf(frame);
      if (this.level >= SOUND_LEVEL) {
        this.lastSoundAt = now;
      }
    });
    setInterval(() => this.emit("status", this.current()), 1000).unref();
  }

  current(now = Date.now()) {
    if (now - this.lastFrameAt > STALE_MS) {
      return { state: "none" };
    }
    return {
      state: now - this.lastSoundAt <= HOLD_MS ? "sound" : "quiet",
      db: this.level > 0 ? Math.round(20 * Math.log10(this.level)) : null
    };
  }
}

module.exports = new AudioStatus();
