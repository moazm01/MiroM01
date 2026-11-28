"use client";

import React, { memo } from "react";

import type { BoardPalette, BoardPattern, Camera } from "@/types/canvas";

export const BOARD_THEMES: Record<
  BoardPalette,
  {
    label: string;
    bg: string;
    dot: string;
    gridMinor: string;
    gridMajor: string;
    isDark: boolean;
    defaultStroke: { r: number; g: number; b: number };
  }
> = {
  classic: {
    label: "Classic Light",
    bg: "#F5F5F7",
    dot: "#CBD5E1",
    gridMinor: "rgba(148, 163, 184, 0.22)",
    gridMajor: "rgba(100, 116, 139, 0.36)",
    isDark: false,
    defaultStroke: { r: 24, g: 24, b: 27 },
  },
  warm: {
    label: "Warm Paper",
    bg: "#FAF6EE",
    dot: "#D6CBB5",
    gridMinor: "rgba(180, 160, 130, 0.20)",
    gridMajor: "rgba(150, 130, 100, 0.32)",
    isDark: false,
    defaultStroke: { r: 41, g: 37, b: 36 },
  },
  midnight: {
    label: "Midnight Dark",
    bg: "#13161B",
    dot: "#2D3542",
    gridMinor: "rgba(148, 163, 184, 0.08)",
    gridMajor: "rgba(148, 163, 184, 0.16)",
    isDark: true,
    defaultStroke: { r: 244, g: 244, b: 245 },
  },
  blueprint: {
    label: "Blueprint",
    bg: "#0E2944",
    dot: "#2C5E8F",
    gridMinor: "rgba(56, 189, 248, 0.14)",
    gridMajor: "rgba(56, 189, 248, 0.28)",
    isDark: true,
    defaultStroke: { r: 224, g: 242, b: 254 },
  },
  chalkboard: {
    label: "Chalkboard",
    bg: "#1B2923",
    dot: "#32493F",
    gridMinor: "rgba(167, 243, 208, 0.09)",
    gridMajor: "rgba(167, 243, 208, 0.18)",
    isDark: true,
    defaultStroke: { r: 236, g: 253, b: 245 },
  },
};

type BoardBackgroundProps = {
  palette: BoardPalette;
  pattern: BoardPattern;
  camera: Camera;
};

export const BoardBackground = memo(
  ({ palette, pattern, camera }: BoardBackgroundProps) => {
    const theme = BOARD_THEMES[palette] || BOARD_THEMES.classic;

    if (pattern === "plain") {
      return null;
    }

    const baseGap = pattern === "dots" ? 28 : 32;
    const step = baseGap * camera.zoom;
    const majorStep = step * 5;
    const offsetX = ((camera.x % step) + step) % step;
    const offsetY = ((camera.y % step) + step) % step;
    const majorOffsetX = ((camera.x % majorStep) + majorStep) % majorStep;
    const majorOffsetY = ((camera.y % majorStep) + majorStep) % majorStep;

    const dotRadius = Math.max(0.8, Math.min(2.2, 1.3 * camera.zoom));

    return (
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          {pattern === "dots" ? (
            <pattern
              id="miro-bg-dots"
              x={offsetX}
              y={offsetY}
              width={step}
              height={step}
              patternUnits="userSpaceOnUse"
            >
              <circle cx={1} cy={1} r={dotRadius} fill={theme.dot} />
            </pattern>
          ) : (
            <>
              <pattern
                id="miro-bg-grid-minor"
                x={offsetX}
                y={offsetY}
                width={step}
                height={step}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${step} 0 L 0 0 0 ${step}`}
                  fill="none"
                  stroke={theme.gridMinor}
                  strokeWidth={1}
                />
              </pattern>
              <pattern
                id="miro-bg-grid-major"
                x={majorOffsetX}
                y={majorOffsetY}
                width={majorStep}
                height={majorStep}
                patternUnits="userSpaceOnUse"
              >
                <rect
                  width={majorStep}
                  height={majorStep}
                  fill="url(#miro-bg-grid-minor)"
                />
                <path
                  d={`M ${majorStep} 0 L 0 0 0 ${majorStep}`}
                  fill="none"
                  stroke={theme.gridMajor}
                  strokeWidth={1}
                />
              </pattern>
            </>
          )}
        </defs>

        <rect
          width="100%"
          height="100%"
          fill={
            pattern === "dots"
              ? "url(#miro-bg-dots)"
              : "url(#miro-bg-grid-major)"
          }
        />
      </svg>
    );
  },
);

BoardBackground.displayName = "BoardBackground";
