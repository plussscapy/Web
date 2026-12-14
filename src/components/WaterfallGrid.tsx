"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import type { Article } from "@/lib/types";
import { NewsCard } from "./NewsCard";

interface WaterfallGridProps {
  articles: Article[];
  animateKey?: string;
  singleColumnOnMobile?: boolean;
}

export function WaterfallGrid({ articles, animateKey, singleColumnOnMobile }: WaterfallGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<Record<string, number>>({});

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const cards = [...grid.querySelectorAll<HTMLElement>("[data-waterfall-card]")];
    const measure = () => {
      const gap = parseFloat(getComputedStyle(grid).columnGap);
      const next = Object.fromEntries(
        cards.map((card) => [card.dataset.waterfallCard!, Math.ceil(card.offsetHeight + gap)])
      );
      setHeights((previous) => cards.length === Object.keys(previous).length &&
        cards.every((card) => previous[card.dataset.waterfallCard!] === next[card.dataset.waterfallCard!])
        ? previous
        : next);
    };
    const observer = new ResizeObserver(measure);
    cards.forEach((card) => observer.observe(card));
    measure();
    return () => observer.disconnect();
  }, [animateKey, articles]);

  const measured = articles.every(({ id }) => heights[id] > 0);
  return (
    <div
      key={animateKey}
      ref={gridRef}
      className={`grid ${singleColumnOnMobile ? "grid-cols-1 min-[480px]:grid-cols-2" : "grid-cols-2"} items-start gap-x-2.5 max-[359px]:gap-x-2 min-[720px]:grid-cols-3 md:gap-x-3.5 min-[1080px]:grid-cols-4`}
      style={measured ? { gridAutoRows: "1px" } : { rowGap: "0.625rem" }}
    >
      {articles.map((article, index) => (
        <div key={article.id} className="min-w-0" style={measured ? { gridRowEnd: `span ${heights[article.id]}` } : undefined}>
          <div
            data-waterfall-card={article.id}
            className={animateKey ? "anim-card-swap" : undefined}
            style={animateKey ? { animationDelay: `${Math.min(index * 32, 192)}ms` } : undefined}
          >
            <NewsCard article={article} />
          </div>
        </div>
      ))}
    </div>
  );
}
