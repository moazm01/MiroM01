"use client";

import React, { memo } from "react";

export type SnapGuide = {
  orientation: "vertical" | "horizontal";
  position: number;
  start: number;
  end: number;
};

type SnapGuidesProps = {
  guides: SnapGuide[];
  zoom: number;
};

export const SnapGuides = memo(({ guides, zoom }: SnapGuidesProps) => {
  if (!guides || guides.length === 0) return null;
  const safeZoom = Math.max(0.25, zoom || 1);
  const strokeWidth = 1 / safeZoom;
  const dash = `${4 / safeZoom} ${3 / safeZoom}`;

  return (
    <g className="pointer-events-none" aria-hidden="true">
      {guides.map((guide, idx) =>
        guide.orientation === "vertical" ? (
          <line
            key={`v_${idx}_${guide.position}`}
            x1={guide.position}
            y1={guide.start}
            x2={guide.position}
            y2={guide.end}
            stroke="#0A84FF"
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
        ) : (
          <line
            key={`h_${idx}_${guide.position}`}
            x1={guide.start}
            y1={guide.position}
            x2={guide.end}
            y2={guide.position}
            stroke="#0A84FF"
            strokeWidth={strokeWidth}
            strokeDasharray={dash}
          />
        ),
      )}
    </g>
  );
});

SnapGuides.displayName = "SnapGuides";
