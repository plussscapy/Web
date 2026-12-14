"use client";

import React, { useState } from "react";

interface RollingPriceProps {
  /** Formatted price string (e.g. "3,386.42" or "—"). */
  value: string;
  /** Symbol identity (e.g. board.id). Switching identity snaps without rolling or flashing. */
  identityKey: string;
  className?: string;
  style?: React.CSSProperties;
}

interface RollState {
  identityKey: string;
  current: string;
  previous: string;
  seq: number;
}

function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

function isNumericPrice(text: string): boolean {
  return /\d/.test(text);
}

/**
 * Displays a formatted price with tabular fixed-width digits and commas.
 * Whenever the actual quote for the same `identityKey` changes, only the
 * changed digits roll smoothly upward from bottom to top. Unchanged quotes
 * and symbol switches render immediately with zero flicker.
 */
export function RollingPrice({
  value,
  identityKey,
  className = "",
  style,
}: RollingPriceProps) {
  const [roll, setRoll] = useState<RollState>(() => ({
    identityKey,
    current: value,
    previous: value,
    seq: 0,
  }));

  if (roll.identityKey !== identityKey) {
    setRoll({
      identityKey,
      current: value,
      previous: value,
      seq: 0,
    });
  } else if (roll.current !== value) {
    const canAnimate = isNumericPrice(roll.current) && isNumericPrice(value);
    setRoll({
      identityKey,
      current: value,
      previous: canAnimate ? roll.current : value,
      seq: canAnimate ? roll.seq + 1 : 0,
    });
  }

  const chars = Array.from(roll.current);
  const prevChars = Array.from(roll.previous);
  const shouldDiff = roll.seq > 0 && roll.current !== roll.previous;

  return (
    <span
      className={`inline-flex items-baseline tabular-nums whitespace-nowrap ${className}`}
      style={{ fontVariantNumeric: "tabular-nums", ...style }}
    >
      <span className="sr-only">{roll.current}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {chars.map((char, index) => {
          // Align from right so integer/decimal place values line up across comma boundaries.
          const rightIndex = chars.length - 1 - index;
          const prevIndex = prevChars.length - 1 - rightIndex;
          const prevChar = prevIndex >= 0 ? prevChars[prevIndex] : "";
          const changed = shouldDiff && isDigit(char) && prevChar !== char;

          if (!changed) {
            return (
              <span
                key={`static-${rightIndex}`}
                className="inline-flex items-center justify-center h-[1.12em] leading-[1.12]"
              >
                {char}
              </span>
            );
          }

          const fromGlyph = isDigit(prevChar) ? prevChar : "\u00A0";

          return (
            <span
              key={`slot-${rightIndex}`}
              className="relative inline-flex items-center justify-center h-[1.12em] leading-[1.12] overflow-hidden"
            >
              <span className="invisible select-none">{char}</span>
              <span
                key={`roll-${rightIndex}-${roll.seq}`}
                className="rolling-digit-track absolute inset-x-0 top-0 flex flex-col"
              >
                <span className="flex items-center justify-center h-[1.12em] leading-[1.12]">
                  {fromGlyph}
                </span>
                <span className="flex items-center justify-center h-[1.12em] leading-[1.12]">
                  {char}
                </span>
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
