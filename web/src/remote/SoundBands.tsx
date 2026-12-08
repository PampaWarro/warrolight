import React, { useEffect, useRef } from "react";
import { MicSample } from "../types";

interface Props {
  // Hears the mic's bands until the returned function is called.
  listen(listener: (samples: MicSample[]) => void): () => void;
}

// The sound's bands as the editor shows them: bass in red on top, mid in
// green, high in blue, each bar as tall and as bright as its level, the
// newest on the right. The server sends the samples in batches about every
// 100 ms; each batch is spread over that time, so the bars scroll smoothly.
const BATCH_MS = 100;
const PX_PER_MS = 0.15;
const MIN_BRIGHTNESS = 30;
const BANDS = [
  { key: "bass", color: (v: number) => `rgb(${v},0,0)` },
  { key: "mid", color: (v: number) => `rgb(0,${v},0)` },
  { key: "high", color: (v: number) => `rgb(0,0,${v})` }
] as const;

interface Bar {
  at: number;
  until: number;
  sample: MicSample;
}

export const SoundBands = ({ listen }: Props) => {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const bars: Bar[] = [];
    // When the last batch's bars end: the next batch follows on from there,
    // unless it comes late.
    let next = 0;
    const stop = listen((samples) => {
      const now = performance.now();
      const step = BATCH_MS / Math.max(1, samples.length);
      let at = next > now && next - now < 2 * BATCH_MS ? next : now;
      for (const sample of samples) {
        bars.push({ at, until: at + step, sample });
        at += step;
      }
      next = at;
    });

    let frame = 0;
    const draw = () => {
      frame = window.requestAnimationFrame(draw);
      const el = canvas.current;
      const ctx = el?.getContext("2d");
      if (!el || !ctx) {
        return;
      }
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (el.width !== Math.round(width * ratio) || el.height !== Math.round(height * ratio)) {
        el.width = Math.round(width * ratio);
        el.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const now = performance.now();
      const x = (time: number) => width - (now - time) * PX_PER_MS;
      // Bars that scrolled out on the left go.
      while (bars.length && x(bars[0].until) < 0) {
        bars.shift();
      }
      const bandHeight = height / BANDS.length;
      for (const { at, until, sample } of bars) {
        if (at > now) {
          break;
        }
        const left = x(at);
        // A hair wider than the bar, so neighbours meet without a seam.
        const barWidth = x(Math.min(until, now)) - left + 0.3;
        BANDS.forEach(({ key, color }, row) => {
          const level = Math.min(1, Math.max(0, Number(sample[key]) || 0));
          const barHeight = level * bandHeight;
          ctx.fillStyle = color(Math.max(MIN_BRIGHTNESS, Math.round(level * 255)));
          ctx.fillRect(left, (row + 1) * bandHeight - barHeight, barWidth, barHeight);
        });
      }
    };
    frame = window.requestAnimationFrame(draw);

    return () => {
      stop();
      window.cancelAnimationFrame(frame);
    };
  }, [listen]);

  return (
    <canvas
      ref={canvas}
      className="remote-bands"
      role="img"
      aria-label="Bass, mid and high of the sound as it comes in"
    />
  );
};
