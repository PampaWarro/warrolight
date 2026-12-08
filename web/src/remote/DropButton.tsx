import React, { useState } from "react";
import { haptic } from "./haptics";

interface Props {
  disabled?: boolean;
  onFire(): void;
}

// The drop button on the preview: each tap sends a shockwave through the
// lights, on top of the effect. A touch fires on contact, not on release, so
// it lands on the beat; a keyboard fires on Enter or Space.
export const DropButton = ({ disabled, onFire }: Props) => {
  // Bumped on every tap, to restart the ring that spreads from the button.
  const [taps, setTaps] = useState(0);
  const fire = () => {
    if (disabled) {
      return;
    }
    haptic("press");
    onFire();
    setTaps((n) => n + 1);
  };
  return (
    <button
      type="button"
      className="remote-drop"
      aria-label="Shockwave"
      title="Shockwave"
      disabled={disabled}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button === 0) {
          fire();
        }
      }}
      onClick={(e) => {
        e.stopPropagation();
        // detail 0: Enter or Space. A tap already fired on touch.
        if (e.detail === 0) {
          fire();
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
      {taps > 0 ? <span key={taps} className="remote-drop-ring" aria-hidden="true" /> : null}
    </button>
  );
};
