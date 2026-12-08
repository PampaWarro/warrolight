import React, { useCallback, useEffect, useRef, useState } from "react";
import { ShockwaveAction } from "../types";
import { haptic } from "./haptics";

interface Props {
  disabled?: boolean;
  onShockwave(action?: ShockwaveAction): void;
}

// A touch held this long starts charging, and the charge fills in CHARGE_MS,
// at the same pace as on the server.
const HOLD_MS = 300;
const CHARGE_MS = 2000;

type Charge = "idle" | "charging" | "full";

// The drop button on the preview: each tap sends a shockwave through the
// lights, on top of the effect. A touch fires on contact, not on release, so
// it lands on the beat; a keyboard fires on Enter or Space. Holding it
// charges a bigger one: the rim fills over 2 s, with a light tick each
// quarter and a firm one when full, and letting go sends the blast.
export const DropButton = ({ disabled, onShockwave }: Props) => {
  // Bumped on every ring that spreads from the button; big after a charge.
  const [ring, setRing] = useState({ n: 0, big: false });
  const [charge, setCharge] = useState<Charge>("idle");
  const rim = useRef<SVGCircleElement>(null);
  const hold = useRef({ timer: 0, frame: 0, charging: false });

  const fire = (big = false) => {
    haptic("press");
    setRing(({ n }) => ({ n: n + 1, big }));
  };

  // Ends a hold; true when it had started charging.
  const endHold = useCallback(() => {
    const h = hold.current;
    window.clearTimeout(h.timer);
    window.cancelAnimationFrame(h.frame);
    const charged = h.charging;
    h.charging = false;
    setCharge("idle");
    rim.current?.setAttribute("stroke-dashoffset", "1");
    return charged;
  }, []);

  const startCharging = () => {
    const h = hold.current;
    h.charging = true;
    onShockwave("charge");
    setCharge("charging");
    const start = performance.now();
    let quarters = 0;
    const step = () => {
      const filled = Math.min(1, (performance.now() - start) / CHARGE_MS);
      rim.current?.setAttribute("stroke-dashoffset", String(1 - filled));
      const reached = Math.floor(filled * 4);
      if (reached === 4) {
        haptic("press");
        setCharge("full");
        return;
      }
      if (reached > quarters) {
        quarters = reached;
        haptic("tick");
      }
      h.frame = window.requestAnimationFrame(step);
    };
    h.frame = window.requestAnimationFrame(step);
  };

  // Offline mid-hold: stop here; the server cancels it when the page goes.
  useEffect(() => {
    if (disabled) {
      endHold();
    }
  }, [disabled, endHold]);

  // Hidden or closed mid-hold (locked, switched away): no release will come,
  // and the server may not notice the page went, so let go of the charge.
  useEffect(() => {
    const letGo = (e: Event) => {
      if ((e.type === "pagehide" || document.visibilityState === "hidden") && endHold()) {
        onShockwave("cancel");
      }
    };
    document.addEventListener("visibilitychange", letGo);
    window.addEventListener("pagehide", letGo);
    return () => {
      document.removeEventListener("visibilitychange", letGo);
      window.removeEventListener("pagehide", letGo);
    };
  }, [endHold, onShockwave]);

  // Gone mid-hold (the remote switched to the editor): let go of the charge.
  useEffect(() => {
    const h = hold.current;
    return () => {
      window.clearTimeout(h.timer);
      window.cancelAnimationFrame(h.frame);
      if (h.charging) {
        onShockwave("cancel");
      }
    };
  }, [onShockwave]);

  return (
    <button
      type="button"
      className={`remote-drop${charge === "idle" ? "" : " is-charging"}${charge === "full" ? " is-full" : ""}`}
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
        fire();
        hold.current.timer = window.setTimeout(startCharging, HOLD_MS);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        if (endHold()) {
          onShockwave("release");
          fire(true);
        }
      }}
      onPointerCancel={() => {
        if (endHold()) {
          onShockwave("cancel");
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        // detail 0: Enter or Space. A tap already fired on touch.
        if (e.detail === 0 && !disabled) {
          onShockwave();
          fire();
        }
      }}
    >
      <svg className="remote-drop-rim" viewBox="0 0 52 52" aria-hidden="true">
        <circle ref={rim} cx="26" cy="26" r="24.75" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="3" fill="currentColor" />
        <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" />
          <path d="M5.3 5.3l2.5 2.5M16.2 16.2l2.5 2.5M5.3 18.7l2.5-2.5M16.2 7.8l2.5-2.5" />
        </g>
      </svg>
      {ring.n > 0 ? (
        <span key={ring.n} className={`remote-drop-ring${ring.big ? " is-big" : ""}`} aria-hidden="true" />
      ) : null}
    </button>
  );
};
