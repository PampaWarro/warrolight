import React from "react";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

// Digits that roll to their new value instead of jumping to it.
export const RollingNumber = ({ value }: { value: number }) => {
  const digits = String(Math.round(value)).split("");
  return (
    <span className="rolling" aria-label={String(Math.round(value))}>
      {digits.map((digit, i) => (
        // Keyed from the right, so the ones stay the ones when 9 becomes 10.
        <span key={digits.length - i} className="rolling-digit" aria-hidden="true">
          <span
            className="rolling-strip"
            style={{ transform: `translateY(${-Number(digit) * 10}%)` }}
          >
            {DIGITS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
};
