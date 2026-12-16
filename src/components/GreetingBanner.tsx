"use client";

import React, { useEffect, useState } from "react";
import { useAppState } from "./AppProviders";

function getTimeGreeting(hour: number, minute: number): string {
  const totalMinutes = hour * 60 + minute;
  if (totalMinutes >= 5 * 60 && totalMinutes < 11 * 60 + 30) return "早上好";
  if (totalMinutes >= 11 * 60 + 30 && totalMinutes < 14 * 60) return "中午好";
  if (totalMinutes >= 14 * 60 && totalMinutes < 18 * 60) return "下午好";
  if (totalMinutes >= 18 * 60 && totalMinutes < 23 * 60) return "晚上好";
  return "夜深了";
}

interface GreetingBannerProps {
  action?: React.ReactNode;
}

export function GreetingBanner({ action }: GreetingBannerProps) {
  const { userName } = useAppState();
  const [greeting, setGreeting] = useState("早上好");

  useEffect(() => {
    const updateGreeting = () => {
      const now = new Date();
      setGreeting(getTimeGreeting(now.getHours(), now.getMinutes()));
    };
    updateGreeting();
    const timer = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section aria-label="问候语" className="min-w-0 anim-rise flex items-end justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p
          className="m-0 text-[20px] leading-[28px] font-medium"
          style={{ color: "var(--muted)" }}
        >
          {greeting}，
        </p>
        <p
          className="m-0 mt-1 text-[32px] leading-[40px] font-bold tracking-[-0.025em] truncate"
          style={{ color: "var(--text)" }}
        >
          {userName}
        </p>
      </div>
      {action && <div className="shrink-0 pb-1">{action}</div>}
    </section>
  );
}
