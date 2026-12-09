import React, { useCallback, useEffect, useRef, useState } from "react";
import { ShockwaveAction } from "../types";
import { haptic } from "./haptics";

interface Props {
  disabled?: boolean;
  onShockwave(action?: ShockwaveAction): void;
}

// Held this long, a touch keeps the explosions coming, one every REPEAT_MS,
// at the same pace as on the server.
const REPEAT_MS = 1000 / 3;

// The drop button on the preview: each tap sends a shockwave through the
// lights, on top of the effect. A touch fires on contact, not on release, so
// it lands on the beat; a keyboard fires on Enter or Space. Held, it keeps
// firing, three a second, with a ring and a light tick on the button for
// each, until it's let go.
export const DropButton = ({ disabled, onShockwave }: Props) => {
  // Counts the rings that spread from the button; the last two are drawn, so
  // each one finishes before it goes.
  const [rings, setRings] = useState(0);
  const [holding, setHolding] = useState(false);
  const hold = useRef({ delay: 0, repeat: 0, holding: false });

  const pulse = (kind: "tick" | "press") => {
    haptic(kind);
    setRings((n) => n + 1);
  };

  // Ends a touch; true when it had become a hold.
  const endHold = useCallback(() => {
    const h = hold.current;
    window.clearTimeout(h.delay);
    window.clearInterval(h.repeat);
    const held = h.holding;
    h.holding = false;
    setHolding(false);
    return held;
  }, []);

  const startHolding = () => {
    const h = hold.current;
    h.holding = true;
    onShockwave("hold");
    setHolding(true);
    pulse("tick");
    h.repeat = window.setInterval(() => pulse("tick"), REPEAT_MS);
  };

  // Ends a touch, and tells the server when it was a hold.
  const letGo = useCallback(() => {
    if (endHold()) {
      onShockwave("release");
    }
  }, [endHold, onShockwave]);

  // Offline mid-hold: stop here; the server lets go when the page goes.
  useEffect(() => {
    if (disabled) {
      endHold();
    }
  }, [disabled, endHold]);

  // Hidden, closed or gone mid-hold (locked, switched away, the remote
  // switched to the editor): no release will come, and the server may not
  // notice the page went, so let go of the hold.
  useEffect(() => {
    const onHide = (e: Event) => {
      if (e.type === "pagehide" || document.visibilityState === "hidden") {
        letGo();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      letGo();
    };
  }, [letGo]);

  return (
    <button
      type="button"
      className={`remote-drop${holding ? " is-holding" : ""}`}
      aria-label="Shockwave"
      title="Shockwave"
      disabled={disabled}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button !== 0 || disabled) {
          return;
        }
        // Keep the touch even if the finger drifts off the button.
        e.currentTarget.setPointerCapture(e.pointerId);
        onShockwave();
        pulse("press");
        hold.current.delay = window.setTimeout(startHolding, REPEAT_MS);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        letGo();
      }}
      onPointerCancel={letGo}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        // detail 0: Enter or Space. A tap already fired on touch.
        if (e.detail === 0 && !disabled) {
          onShockwave();
          pulse("press");
        }
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="3" fill="currentColor" />
        <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
          <path d="M5.3 5.3l2.5 2.5M16.2 16.2l2.5 2.5M5.3 18.7l2.5-2.5M16.2 7.8l2.5-2.5" />
        </g>
      </svg>
      {[rings - 1, rings]
        .filter((n) => n > 0)
        .map((n) => (
          <span key={n} className="remote-drop-ring" aria-hidden="true" />
        ))}
    </button>
  );
};
