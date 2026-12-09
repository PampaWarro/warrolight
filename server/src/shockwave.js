// The phone remote's drop button: a bright ring that bursts out from the
// middle of the lights to their far ends, drawn over whatever effect is
// playing. Each tap starts one; fast taps stack, up to MAX_WAVES at once.
// Holding the button keeps them coming, one every REPEAT_MS, until it's let go.
const DURATION_MS = 1200;
const MAX_WAVES = 4;
// The ring's soft edge, and how far its afterglow trails behind it, as shares
// of the wired LEDs.
const RING_WIDTH = 0.06;
const TRAIL_LENGTH = 0.15;
const TRAIL_LEVEL = 0.3;
// Three rings a second while held, so 4 are on their way out at once. A hold
// longer than MAX_HOLD_MS stops, in case the phone went away without letting go.
const REPEAT_MS = 1000 / 3;
const MAX_HOLD_MS = 60000;

const easeOut = (t) => 1 - (1 - t) ** 3;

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
    // While the button is held: when the hold started and when the next ring
    // is due. Null otherwise.
    this.holding = null;
  }

  trigger(now = Date.now()) {
    this.waves.push(now);
    if (this.waves.length > MAX_WAVES) {
      this.waves.shift();
    }
  }

  // Held: a ring now, then one every REPEAT_MS until release().
  hold(now = Date.now()) {
    this.holding = { start: now, next: now };
  }

  release() {
    this.holding = null;
  }

  // Starts the rings a hold has due by now, on a steady grid so the pace stays
  // even whatever the frame rate; after a stall it carries on from now.
  repeat(now) {
    const holding = this.holding;
    if (!holding) {
      return;
    }
    if (now - holding.start > MAX_HOLD_MS) {
      this.release();
      return;
    }
    if (now - holding.next > REPEAT_MS) {
      holding.next = now;
    }
    while (holding.next <= now) {
      this.trigger(holding.next);
      holding.next += REPEAT_MS;
    }
  }

  // Adds the rings, in white, to colors already scaled for the show (bytes),
  // at the brightness bar's level. Never changes a color array in place: the
  // dark LEDs of a frame can all share one.
  draw(leds, brightness, now = Date.now()) {
    this.repeat(now);
    this.waves = this.waves.filter((start) => now - start < DURATION_MS);
    if (!this.waves.length || !(brightness > 0)) {
      return;
    }
    const fronts = this.waves.map((start) => {
      const t = Math.max(0, now - start) / DURATION_MS;
      // The ring starts just inside the middle and ends past the far ends.
      return {
        radius: easeOut(t) * (1 + 2 * RING_WIDTH) - RING_WIDTH,
        fade: (1 - t) ** 1.5
      };
    });
    for (let i = 0; i < leds.length; i++) {
      const d = this.place[i];
      if (Number.isNaN(d)) {
        continue;
      }
      let glow = 0;
      for (const { radius, fade } of fronts) {
        const off = (d - radius) / RING_WIDTH;
        const trail = d < radius ? TRAIL_LEVEL * Math.exp((d - radius) / TRAIL_LENGTH) : 0;
        glow += (Math.exp(-off * off) + trail) * fade;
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
