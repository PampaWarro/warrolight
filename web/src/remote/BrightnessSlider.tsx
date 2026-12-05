import React, { useEffect, useRef, useState } from "react";
import { haptic } from "./haptics";
import { RollingNumber } from "./RollingNumber";

const SNAPS = [0.25, 0.5, 0.75];
const SNAP_DISTANCE = 0.025;
const SEND_EVERY_MS = 60;
const KEY_STEP = 0.05;

interface Props {
  value: number;
  onChange(value: number): void;
  onToggleOff(): void;
}

// The brightness for the whole show. Drag anywhere on the bar: it snaps to 25,
// 50 and 75% with a tick, and Off goes back to the last level in one tap.
export const BrightnessSlider = ({ value, onChange, onToggleOff }: Props) => {
  const track = useRef<HTMLDivElement>(null);
  const lastSentAt = useRef(0);
  const lastStop = useRef<number | null>(null);
  const [dragValue, setDragValue] = useState<number | null>(null);
  // The value let go of, shown until the server confirms it.
  const [pending, setPending] = useState<number | null>(null);
  const shown = dragValue ?? pending ?? value;
  const percent = Math.round(shown * 100);
  const off = percent === 0;

  useEffect(() => {
    if (pending === null) return;
    if (Math.abs(value - pending) < 0.001) {
      setPending(null);
      return;
    }
    const timeout = window.setTimeout(() => setPending(null), 1500);
    return () => window.clearTimeout(timeout);
  }, [value, pending]);

  // The level under the finger, and the stop it sits on (a snap or an end).
  const levelAt = (clientX: number) => {
    const rect = track.current!.getBoundingClientRect();
    const raw = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const snap = SNAPS.find((s) => Math.abs(raw - s) < SNAP_DISTANCE);
    return { next: snap ?? raw, stop: snap ?? (raw === 0 || raw === 1 ? raw : null) };
  };

  const drag = (clientX: number) => {
    const { next, stop } = levelAt(clientX);
    if (stop !== null && stop !== lastStop.current) haptic("tick");
    lastStop.current = stop;
    setDragValue(next);
    const now = Date.now();
    if (now - lastSentAt.current >= SEND_EVERY_MS) {
      lastSentAt.current = now;
      onChange(next);
    }
  };

  const release = () => {
    if (dragValue === null) return;
    onChange(dragValue);
    setPending(dragValue);
    setDragValue(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const steps: { [key: string]: number } = {
      ArrowRight: shown + KEY_STEP, ArrowUp: shown + KEY_STEP,
      ArrowLeft: shown - KEY_STEP, ArrowDown: shown - KEY_STEP,
      Home: 0, End: 1
    };
    if (!(e.key in steps)) return;
    e.preventDefault();
    onChange(Math.min(1, Math.max(0, steps[e.key])));
  };

  return (
    <div className="remote-brightness">
      <span className="remote-sun" aria-hidden="true">☀</span>
      <div
        ref={track}
        className={`remote-track${dragValue !== null ? " is-dragging" : ""}`}
        role="slider"
        aria-label="Brightness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%`}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          lastStop.current = null;
          drag(e.clientX);
        }}
        onPointerMove={(e) => dragValue !== null && drag(e.clientX)}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={onKeyDown}
      >
        <span className="remote-fill" style={{ transform: `scaleX(${shown})` }} />
        {SNAPS.map((s) => (
          <span key={s} className="remote-tick" style={{ left: `${s * 100}%` }} />
        ))}
      </div>
      <span className="remote-percent">
        <RollingNumber value={percent} />%
      </span>
      <button
        type="button"
        className={`remote-off${off ? " is-off" : ""}`}
        aria-pressed={off}
        onClick={() => {
          haptic("press");
          onToggleOff();
        }}
      >
        {off ? "On" : "Off"}
      </button>
    </div>
  );
};
