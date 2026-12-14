"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  THERMOMETER_ZONES,
  clampTemperature,
  getZoneForTemperature,
} from "./thermometer-utils";

interface ThermometerGaugeProps {
  temperature: number;
  theme: "light" | "dark";
  subtitle?: string;
}

const CX = 190;
const CY = 188;
const R_LABEL = 169;
const R_SCALE = 154;
const R_ARC = 136;
const R_WEDGE_OUT = 120;
const R_WEDGE_IN = 63;
const R_HUB = 54;

const SCALE_TICKS = [0, 20, 40, 60, 80, 100] as const;

function valueToAngleDeg(value: number): number {
  return 180 - (clampTemperature(value) / 100) * 180;
}

function polar(r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return {
    x: CX + r * Math.cos(rad),
    y: CY - r * Math.sin(rad),
  };
}

function arcPath(r: number, startVal: number, endVal: number): string {
  const p1 = polar(r, valueToAngleDeg(startVal));
  const p2 = polar(r, valueToAngleDeg(endVal));
  const largeArc = endVal - startVal > 50 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

function wedgePath(rIn: number, rOut: number, startVal: number, endVal: number): string {
  const o1 = polar(rOut, valueToAngleDeg(startVal));
  const o2 = polar(rOut, valueToAngleDeg(endVal));
  const i2 = polar(rIn, valueToAngleDeg(endVal));
  const i1 = polar(rIn, valueToAngleDeg(startVal));
  const largeArc = endVal - startVal > 50 ? 1 : 0;
  return [
    `M ${o1.x.toFixed(2)} ${o1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 ${largeArc} 1 ${o2.x.toFixed(2)} ${o2.y.toFixed(2)}`,
    `L ${i2.x.toFixed(2)} ${i2.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 ${largeArc} 0 ${i1.x.toFixed(2)} ${i1.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export function ThermometerGauge({ temperature, theme, subtitle }: ThermometerGaugeProps) {
  const uid = useId().replace(/:/g, "");
  const target = clampTemperature(temperature);
  const [displayValue, setDisplayValue] = useState(target);
  const currentRef = useRef(0);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      currentRef.current = target;
      setDisplayValue(target);
      hasMountedRef.current = true;
      return;
    }

    const from = hasMountedRef.current ? currentRef.current : 0;
    hasMountedRef.current = true;
    const duration = 780;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Smooth Apple-like ease-out-quint with subtle organic landing
      const eased = 1 - Math.pow(1 - t, 4);
      const next = from + (target - from) * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = target;
        setDisplayValue(target);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  const isDark = theme === "dark";
  const activeZone = getZoneForTemperature(displayValue);
  const accentColor = isDark ? activeZone.colorDark : activeZone.colorLight;

  const orbPos = polar(R_ARC, valueToAngleDeg(displayValue));
  const needleRotateDeg = -90 + (displayValue / 100) * 180;
  const roundedDisplay = Math.round(displayValue);

  const scaleStroke = isDark ? "rgba(226, 232, 240, 0.2)" : "rgba(15, 23, 42, 0.14)";
  const scaleText = isDark ? "rgba(203, 213, 225, 0.78)" : "rgba(71, 85, 105, 0.85)";
  const dividerStroke = isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(255, 255, 255, 0.85)";
  const hubFill = isDark ? "rgba(38, 38, 40, 0.92)" : "rgba(255, 255, 255, 0.94)";
  const hubBorder = isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(15, 23, 42, 0.08)";

  return (
    <div
      className="relative mx-auto w-full max-w-[430px] select-none"
      role="img"
      aria-label={`市场温度 ${Math.round(target)} 度，处于${activeZone.name}区间，${activeZone.action}`}
    >
      <svg
        viewBox="0 0 380 212"
        className="block w-full h-auto overflow-visible"
        aria-hidden="true"
      >
        <defs>
          {THERMOMETER_ZONES.map((zone) => {
            const p1 = polar(R_ARC, valueToAngleDeg(zone.min));
            const p2 = polar(R_ARC, valueToAngleDeg(zone.max));
            return (
              <linearGradient
                key={zone.id}
                id={`${uid}-seg-${zone.id}`}
                gradientUnits="userSpaceOnUse"
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
              >
                <stop offset="0%" stopColor={zone.arcStart} />
                <stop offset="100%" stopColor={zone.arcEnd} />
              </linearGradient>
            );
          })}

          <radialGradient id={`${uid}-ambient`} cx="50%" cy="88%" r="64%">
            <stop offset="0%" stopColor={activeZone.color} stopOpacity={isDark ? 0.22 : 0.13} />
            <stop offset="68%" stopColor={activeZone.color} stopOpacity={isDark ? 0.05 : 0.03} />
            <stop offset="100%" stopColor={activeZone.color} stopOpacity={0} />
          </radialGradient>

          <filter id={`${uid}-orb-shadow`} x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="3.2"
              floodColor={isDark ? "#000000" : "#0f172a"}
              floodOpacity={isDark ? "0.55" : "0.24"}
            />
          </filter>

          <filter id={`${uid}-needle-shadow`} x="-60%" y="-60%" width="220%" height="220%">
            <feDropShadow
              dx="0"
              dy="1.5"
              stdDeviation="2.2"
              floodColor={activeZone.color}
              floodOpacity={isDark ? "0.55" : "0.35"}
            />
          </filter>
        </defs>

        {/* Subtle zone-tinted atmospheric mist behind the dial */}
        <path
          d={`M ${CX - R_SCALE} ${CY} A ${R_SCALE} ${R_SCALE} 0 0 1 ${CX + R_SCALE} ${CY} Z`}
          fill={`url(#${uid}-ambient)`}
        />

        {/* Outer graduation semicircle arc & scale ticks */}
        <path
          d={arcPath(R_SCALE, 0, 100)}
          fill="none"
          stroke={scaleStroke}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        {SCALE_TICKS.map((tick) => {
          const deg = valueToAngleDeg(tick);
          const tInner = polar(R_SCALE - 4, deg);
          const tOuter = polar(R_SCALE + 2, deg);
          const labelPt = polar(R_LABEL, deg);
          const yOffset = tick === 0 || tick === 100 ? -1 : 3;
          return (
            <g key={tick}>
              <line
                x1={tInner.x}
                y1={tInner.y}
                x2={tOuter.x}
                y2={tOuter.y}
                stroke={scaleStroke}
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <text
                x={labelPt.x}
                y={labelPt.y + yOffset}
                textAnchor="middle"
                fill={scaleText}
                fontSize="11.5"
                fontWeight="500"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Main 5-segment colored thermometer arc */}
        <path
          d={arcPath(R_ARC, 0, 100)}
          fill="none"
          stroke={isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.05)"}
          strokeWidth="19"
          strokeLinecap="round"
        />
        {THERMOMETER_ZONES.map((zone, idx) => {
          const start = idx === 0 ? zone.min : zone.min - 0.8;
          const end = idx === THERMOMETER_ZONES.length - 1 ? zone.max : zone.max + 0.8;
          return (
            <path
              key={zone.id}
              d={arcPath(R_ARC, start, end)}
              fill="none"
              stroke={`url(#${uid}-seg-${zone.id})`}
              strokeWidth="16"
              strokeLinecap="round"
            />
          );
        })}

        {/* Specular glass rim highlight along top edge of colored arc */}
        <path
          d={arcPath(R_ARC + 4.5, 2, 98)}
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Inner 5 frosted-glass zone wedges */}
        {THERMOMETER_ZONES.map((zone) => {
          const isActive = zone.id === activeZone.id;
          const midVal = (zone.min + zone.max) / 2;
          const midDeg = valueToAngleDeg(midVal);
          const textPt = polar(94, midDeg);
          const rotateText = 90 - midDeg;
          const wedgeOpacity = isActive
            ? isDark
              ? 0.28
              : 0.2
            : isDark
              ? 0.1
              : 0.085;
          const textFill = isActive
            ? isDark
              ? zone.colorDark
              : zone.colorLight
            : isDark
              ? "rgba(226, 232, 240, 0.7)"
              : "rgba(51, 65, 85, 0.78)";

          return (
            <g key={zone.id}>
              <path
                d={wedgePath(R_WEDGE_IN, R_WEDGE_OUT, zone.min, zone.max)}
                fill={zone.color}
                fillOpacity={wedgeOpacity}
                stroke={dividerStroke}
                strokeWidth="1.2"
              />
              {isActive && (
                <path
                  d={arcPath(R_WEDGE_OUT - 1, zone.min + 1, zone.max - 1)}
                  fill="none"
                  stroke={isDark ? zone.colorDark : zone.colorLight}
                  strokeOpacity={0.55}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              )}
              <text
                x={textPt.x}
                y={textPt.y}
                textAnchor="middle"
                fill={textFill}
                fontSize="11"
                fontWeight={isActive ? "700" : "500"}
                transform={`rotate(${rotateText.toFixed(2)}, ${textPt.x.toFixed(2)}, ${textPt.y.toFixed(2)})`}
              >
                <tspan x={textPt.x} dy="-3.5">
                  {zone.line1}
                </tspan>
                <tspan x={textPt.x} dy="13.5">
                  {zone.line2}
                </tspan>
              </text>
            </g>
          );
        })}

        {/* Center frosted-glass hub */}
        <path
          d={`M ${CX - R_HUB} ${CY} A ${R_HUB} ${R_HUB} 0 0 1 ${CX + R_HUB} ${CY} Z`}
          fill={hubFill}
          stroke={hubBorder}
          strokeWidth="1"
        />

        {/* Precision animated pointer needle radiating from hub rim toward active zone */}
        <g
          transform={`rotate(${needleRotateDeg.toFixed(2)}, ${CX}, ${CY})`}
          filter={`url(#${uid}-needle-shadow)`}
        >
          {/* Tapered pointer needle */}
          <path
            d={`M ${CX - 3.6} ${CY - 51} L ${CX - 1.5} ${CY - 74} A 1.5 1.5 0 0 1 ${CX + 1.5} ${CY - 74} L ${CX + 3.6} ${CY - 51} A 3.6 3.6 0 0 1 ${CX - 3.6} ${CY - 51} Z`}
            fill={accentColor}
          />
          {/* Subtle glass highlight ridge on the pointer */}
          <line
            x1={CX}
            y1={CY - 53}
            x2={CX}
            y2={CY - 71}
            stroke="rgba(255,255,255,0.48)"
            strokeWidth="1"
            strokeLinecap="round"
          />
        </g>

        {/* Luminous floating glass indicator orb riding on the colored arc */}
        <g filter={`url(#${uid}-orb-shadow)`}>
          <circle
            cx={orbPos.x}
            cy={orbPos.y}
            r="11.5"
            fill={isDark ? "#f8fafc" : "#ffffff"}
            stroke={accentColor}
            strokeWidth="2.5"
          />
          <circle cx={orbPos.x} cy={orbPos.y} r="4.5" fill={accentColor} fillOpacity="0.9" />
        </g>

        {/* Central bold temperature readout */}
        <text
          x={CX}
          y={CY - 12}
          textAnchor="middle"
          fill={accentColor}
          fontSize="34"
          fontWeight="800"
          letterSpacing="-0.04em"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {roundedDisplay}
          <tspan fontSize="15" fontWeight="700" dx="1.5" dy="-12">
            °C
          </tspan>
        </text>
        {subtitle && (
          <text
            x={CX}
            y={CY + 14}
            textAnchor="middle"
            fill={scaleText}
            fontSize="11.5"
            fontWeight="500"
          >
            {subtitle}
          </text>
        )}
      </svg>
    </div>
  );
}
