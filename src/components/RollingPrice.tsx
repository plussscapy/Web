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
  direction: "up" | "down";
  seq: number;
}

function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

function isNumericPrice(text: string): boolean {
  return /\d/.test(text);
}

function parseNumericValue(text: string): number {
  const cleaned = text.replace(/[^0-9.-]/g, "");
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * Displays a formatted price with tabular fixed-width digits and commas.
 * Whenever the actual quote for the same `identityKey` changes, only the
 * changed digits roll smoothly in the direction of change (up on rise, down on drop).
 * Unchanged quotes and symbol switches render immediately with zero flicker.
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
    direction: "up",
    seq: 0,
  }));

  if (roll.identityKey !== identityKey) {
    setRoll({
      identityKey,
      current: value,
      previous: value,
      direction: "up",
      seq: 0,
    });
  } else if (roll.current !== value) {
    const canAnimate = isNumericPrice(roll.current) && isNumericPrice(value);
    const prevNum = parseNumericValue(roll.current);
    const nextNum = parseNumericValue(value);
    const direction: "up" | "down" =
      Number.isFinite(prevNum) && Number.isFinite(nextNum) && nextNum < prevNum ? "down" : "up";
    setRoll({
      identityKey,
      current: value,
      previous: canAnimate ? roll.current : value,
      direction,
      seq: canAnimate ? roll.seq + 1 : 0,
    });
  }

  const chars = Array.from(roll.current);
  const prevChars = Array.from(roll.previous);
  const shouldDiff = roll.seq > 0 && roll.current !== roll.previous;
  const rollingDown = roll.direction === "down";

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
                className={`${rollingDown ? "rolling-digit-track-down" : "rolling-digit-track"} absolute inset-x-0 top-0 flex flex-col`}
              >
                <span className="flex items-center justify-center h-[1.12em] leading-[1.12]">
                  {rollingDown ? char : fromGlyph}
                </span>
                <span className="flex items-center justify-center h-[1.12em] leading-[1.12]">
                  {rollingDown ? fromGlyph : char}
                </span>
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
