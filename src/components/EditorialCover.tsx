"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ArticleCover } from "@/lib/types";

interface EditorialCoverProps {
  cover: ArticleCover;
  variant?: "hero" | "card" | "detail" | "thumb";
}

const ASPECT_CLASS: Record<ArticleCover["aspect"], string> = {
  "4/3": "aspect-[4/3]",
  "3/2": "aspect-[3/2]",
  "16/10": "aspect-[16/10]",
};

const TONE_VAR: Record<ArticleCover["tone"], string> = {
  cobalt: "var(--cover-cobalt)",
  indigo: "var(--cover-indigo)",
  teal: "var(--cover-teal)",
  violet: "var(--cover-violet)",
};

function PatternSvg({ pattern }: { pattern: ArticleCover["pattern"] }) {
  if (pattern === "nodes") {
    return (
      <svg
        viewBox="0 0 320 180"
        className="absolute inset-0 w-full h-full pointer-events-none"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M36 128 L108 62 L188 98 L266 44 M108 62 L152 140 L254 124"
          stroke="var(--cover-line)"
          strokeWidth="1.5"
        />
        <circle cx="36" cy="128" r="5" fill="var(--cover-line)" />
        <circle cx="108" cy="62" r="7" stroke="var(--cover-line)" strokeWidth="2" />
        <circle cx="188" cy="98" r="6" fill="var(--cover-line)" />
        <circle cx="266" cy="44" r="9" stroke="var(--cover-line)" strokeWidth="2" />
        <circle cx="152" cy="140" r="4" fill="var(--cover-line)" />
        <circle cx="254" cy="124" r="5" stroke="var(--cover-line)" strokeWidth="1.6" />
      </svg>
    );
  }
  if (pattern === "grid") {
    return (
      <svg
        viewBox="0 0 320 180"
        className="absolute inset-0 w-full h-full pointer-events-none"
        fill="none"
        aria-hidden="true"
      >
        <rect x="28" y="28" width="84" height="52" rx="8" stroke="var(--cover-line)" strokeWidth="1.5" />
        <rect x="130" y="54" width="94" height="56" rx="8" stroke="var(--cover-line)" strokeWidth="1.5" />
        <rect x="206" y="18" width="82" height="44" rx="8" stroke="var(--cover-line)" strokeWidth="1.4" />
        <path d="M112 54 H130 M177 54 V38 H206" stroke="var(--cover-line)" strokeWidth="1.5" />
      </svg>
    );
  }
  if (pattern === "waves") {
    return (
      <svg
        viewBox="0 0 320 180"
        className="absolute inset-0 w-full h-full pointer-events-none"
        fill="none"
        aria-hidden="true"
      >
        <path d="M0 112 C70 74, 130 144, 210 92 C255 62, 290 76, 320 60" stroke="var(--cover-line)" strokeWidth="2" />
        <path d="M0 134 C82 96, 148 164, 232 114 C270 90, 298 100, 320 88" stroke="var(--cover-line)" strokeWidth="1.4" />
        <rect x="22" y="24" width="68" height="8" rx="4" fill="var(--cover-line)" />
        <rect x="22" y="38" width="44" height="6" rx="3" fill="var(--cover-line)" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 320 180"
      className="absolute inset-0 w-full h-full pointer-events-none"
      fill="none"
      aria-hidden="true"
    >
      <rect x="116" y="42" width="88" height="88" rx="14" stroke="var(--cover-line)" strokeWidth="2" />
      <rect x="136" y="62" width="48" height="48" rx="8" stroke="var(--cover-line)" strokeWidth="1.6" />
      <path d="M140 24 V42 M160 24 V42 M180 24 V42 M140 130 V148 M160 130 V148 M180 130 V148 M94 68 H116 M94 86 H116 M94 104 H116 M204 68 H226 M204 86 H226 M204 104 H226" stroke="var(--cover-line)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function EditorialCover({ cover, variant = "card" }: EditorialCoverProps) {
  const [failedImage, setFailedImage] = useState<string>();
  const original = cover.imageUrl?.trim();
  const imageUrl = original && original !== failedImage ? original : undefined;
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = imageRef.current;
    // An image can fail before React attaches the error handler.
    if (imageUrl && image?.complete && image.naturalWidth === 0) setFailedImage(imageUrl);
  }, [imageUrl]);
  const isThumb = variant === "thumb";
  const aspectClass = isThumb
    ? "h-full w-full"
    : variant === "hero" || variant === "detail"
      ? "aspect-[16/9]"
      : ASPECT_CLASS[cover.aspect];

  if (imageUrl) {
    return (
      <div
        className={`relative w-full overflow-hidden select-none ${aspectClass}`}
        style={{ backgroundColor: TONE_VAR[cover.tone] }}
      >
        <img
          ref={imageRef}
          key={imageUrl}
          src={imageUrl}
          alt={cover.label}
          referrerPolicy="no-referrer"
          loading={variant === "hero" || variant === "detail" ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailedImage(imageUrl)}
          className="cover-art w-full h-full object-cover block"
        />
      </div>
    );
  }

  if (cover.sourceCover) {
    return (
      <div
        aria-hidden="true"
        data-source-cover
        className={`flex w-full items-center justify-center overflow-hidden text-center text-white select-none ${aspectClass} ${isThumb ? "p-1.5" : "p-4"}`}
        style={{ backgroundColor: cover.sourceCover.color }}
      >
        <span className={`min-w-0 max-w-full break-words [overflow-wrap:anywhere] font-bold leading-tight ${isThumb
          ? "text-[12px] md:text-[14px]"
          : "text-[clamp(1.375rem,5.8vw,2.5rem)]"
        }`}>
          {cover.sourceCover.name}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden flex items-end justify-between select-none ${
        isThumb ? "p-2" : "p-2.5"
      } ${aspectClass}`}
      style={{
        backgroundColor: TONE_VAR[cover.tone],
        color: "var(--cover-fg)",
      }}
    >
      <div className="cover-art absolute inset-0 pointer-events-none">
        <PatternSvg pattern={cover.pattern} />
      </div>
      <div
        className={`absolute rounded-md border border-dashed pointer-events-none ${
          isThumb ? "inset-1.5" : "inset-2.5"
        }`}
        style={{ borderColor: "var(--cover-line)" }}
        aria-hidden="true"
      />
      <span
        className={`relative z-10 font-semibold tracking-[0.02em] truncate ${
          isThumb ? "text-[10px]" : "text-[11px]"
        }`}
      >
        {cover.label}
      </span>
      {!isThumb && (
        <span className="relative z-10 text-[10.5px] font-semibold opacity-80">
          {variant === "hero" ? "16:9 焦点" : cover.tag}
        </span>
      )}
    </div>
  );
}
