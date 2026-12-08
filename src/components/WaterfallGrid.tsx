"use client";

import React, { useEffect, useState } from "react";
import type { Article } from "@/lib/types";
import { NewsCard } from "./NewsCard";

interface WaterfallGridProps {
  articles: Article[];
  animateKey?: string;
}

function getColCount(width: number): number {
  if (width >= 1080) return 4;
  if (width >= 720) return 3;
  return 2;
}

export function WaterfallGrid({ articles, animateKey }: WaterfallGridProps) {
  const [colCount, setColCount] = useState(2);

  useEffect(() => {
    const update = () => setColCount(getColCount(window.innerWidth));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const columns: { article: Article; order: number }[][] = Array.from(
    { length: colCount },
    () => []
  );
  articles.forEach((article, idx) => {
    columns[idx % colCount].push({ article, order: idx });
  });

  return (
    <div
      key={animateKey}
      className="grid items-start gap-2.5 max-[359px]:gap-2 md:gap-3.5"
      style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
    >
      {columns.map((col, colIdx) => (
        <div
          key={colIdx}
          className="flex flex-col min-w-0 gap-2.5 max-[359px]:gap-2 md:gap-3.5"
        >
          {col.map(({ article, order }) => (
            <div
              key={article.id}
              className={animateKey ? "anim-card-swap" : undefined}
              style={
                animateKey
                  ? { animationDelay: `${Math.min(order * 32, 192)}ms` }
                  : undefined
              }
            >
              <NewsCard article={article} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
