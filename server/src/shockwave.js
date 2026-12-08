// The phone remote's drop button: a bright ring that bursts out from the
// middle of the lights to their far ends, drawn over whatever effect is
// playing. A tap starts one; fast taps stack, up to MAX_WAVES at once.
// Holding the button charges a bigger one: while it charges, light gathers in
// from the far ends toward the middle, and letting go sends the blast.
const DURATION_MS = 1200;
const MAX_WAVES = 4;
// The ring's soft edge, and how far its afterglow trails behind it, as shares
// of the wired LEDs.
const RING_WIDTH = 0.06;
const TRAIL_LENGTH = 0.15;
const TRAIL_LEVEL = 0.3;
// A full charge makes the ring this many times brighter, wider, longer in its
// trail and slower; a partial one, part of the way.
const FULL_CHARGE = { gain: 1.8, width: 2, trail: 1.6, duration: 1700 / DURATION_MS };
// The charge fills in CHARGE_MS, like the rim on the phone. A hold longer than
// MAX_HOLD_MS is dropped, in case the phone went away without letting go; a
// dropped or cancelled charge fades out in FADE_MS.
const CHARGE_MS = 2000;
const MAX_HOLD_MS = 60000;
const FADE_MS = 300;
// The gathering light: a soft band that moves from the far ends (1) to near
// the middle, brighter as it charges, leaving a glow behind it.
const GATHER = { from: 1, to: 0.15, width: 0.09, low: 0.25, high: 0.6, trail: 0.2, trailLevel: 0.35 };

const easeOut = (t) => 1 - (1 - t) ** 3;
const lerp = (a, b, t) => a + (b - a) * t;

class Shockwaves {
  // isWired(i) says whether light i reaches a box: the drawing can hold more
  // than the show has (the Joya's is drawn with 6 totems, 2 of them wired).
  constructor(geometry, isWired = () => true) {
    const { leds, x, y, z } = geometry;
    // The middle: the center of the box around the whole drawing.
    const middle = (values) => (Math.min(...values) + Math.max(...values)) / 2;
    const cx = middle(x);
    const cy = middle(y);
    const cz = middle(z);
    // The ring passes the wired LEDs in order of distance from the middle, at
    // a steady pace through them: by distance alone it would cross a small
    // jewel in a blink and then empty space. Each LED gets its place in that
    // order, 0 for the nearest and 1 for the farthest; unwired ones none.
    const wired = [];
    for (let i = 0; i < leds; i++) {
      if (isWired(i)) {
        wired.push([Math.hypot(x[i] - cx, y[i] - cy, z[i] - cz), i]);
      }
    }
    wired.sort((a, b) => a[0] - b[0]);
    this.place = new Float32Array(leds).fill(NaN);
    wired.forEach(([, i], rank) => {
      this.place[i] = wired.length > 1 ? rank / (wired.length - 1) : 0;
    });
    this.waves = [];
    // When the button started charging, or null; and a cancelled charge's
    // light while it fades out.
    this.charging = null;
    this.fading = null;
  }

  // A ring, as big as charge (0 for a tap, 1 for a full charge).
  trigger(now = Date.now(), charge = 0) {
    const scale = (key) => lerp(1, FULL_CHARGE[key], charge);
    this.waves.push({
      start: now,
      gain: scale("gain"),
      width: RING_WIDTH * scale("width"),
      trail: TRAIL_LENGTH * scale("trail"),
      duration: DURATION_MS * scale("duration")
    });
    if (this.waves.length > MAX_WAVES) {
      this.waves.shift();
    }
  }

  // The button is held: the charge fills until it's released or cancelled.
  charge(now = Date.now()) {
    this.charging = now;
    this.fading = null;
  }

  // Let go: a blast as big as the charge.
  release(now = Date.now()) {
    if (this.charging === null) {
      return;
    }
    const charge = this.chargeAt(now);
    this.charging = null;
    this.trigger(now, charge);
  }

  cancel(now = Date.now()) {
    if (this.charging === null) {
      return;
    }
    this.fading = { ...this.gatherAt(this.chargeAt(now)), start: now };
    this.charging = null;
  }

  chargeAt(now) {
    return Math.min(1, Math.max(0, now - this.charging) / CHARGE_MS);
  }

  gatherAt(charge) {
    return {
      at: lerp(GATHER.from, GATHER.to, 1 - (1 - charge) ** 2),
      gain: lerp(GATHER.low, GATHER.high, charge)
    };
  }

  // The gathering light at this moment: while charging, or fading out after a
  // cancel. Null when there is none.
  gather(now) {
    if (this.charging !== null) {
      if (now - this.charging <= MAX_HOLD_MS) {
        return this.gatherAt(this.chargeAt(now));
      }
      this.cancel(now);
    }
    if (this.fading) {
      const left = 1 - (now - this.fading.start) / FADE_MS;
      if (left > 0) {
        return { at: this.fading.at, gain: this.fading.gain * left };
      }
      this.fading = null;
    }
    return null;
  }

  // Adds the rings and the gathering light, in white, to colors already scaled
  // for the show (bytes), at the brightness bar's level. Never changes a color
  // array in place: the dark LEDs of a frame can all share one.
  draw(leds, brightness, now = Date.now()) {
    this.waves = this.waves.filter((wave) => now - wave.start < wave.duration);
    const gather = this.gather(now);
    if ((!this.waves.length && !gather) || !(brightness > 0)) {
      return;
    }
    const fronts = this.waves.map((wave) => {
      const t = Math.max(0, now - wave.start) / wave.duration;
      // The ring starts just inside the middle and ends past the far ends.
      return {
        radius: easeOut(t) * (1 + 2 * wave.width) - wave.width,
        width: wave.width,
        trail: wave.trail,
        fade: (1 - t) ** 1.5 * wave.gain
      };
    });
    for (let i = 0; i < leds.length; i++) {
      const d = this.place[i];
      if (Number.isNaN(d)) {
        continue;
      }
      let glow = 0;
      for (const { radius, width, trail, fade } of fronts) {
        const off = (d - radius) / width;
        const behind = d < radius ? TRAIL_LEVEL * Math.exp((d - radius) / trail) : 0;
        glow += (Math.exp(-off * off) + behind) * fade;
      }
      if (gather) {
        const off = (d - gather.at) / GATHER.width;
        const behind = d > gather.at ? GATHER.trailLevel * Math.exp((gather.at - d) / GATHER.trail) : 0;
        glow += (Math.exp(-off * off) + behind) * gather.gain;
      }
      if (glow < 0.004) {
        continue;
      }
      const add = 255 * Math.min(glow, 1) * brightness;
      const [r, g, b] = leds[i] || [0, 0, 0];
      leds[i] = [
        Math.min(255, Math.round(r + add)),
        Math.min(255, Math.round(g + add)),
        Math.min(255, Math.round(b + add))
      ];
    }
  }
}

module.exports = { Shockwaves };
