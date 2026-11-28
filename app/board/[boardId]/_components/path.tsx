import getStroke from "perfect-freehand";
import React, { memo, useMemo } from "react";

import { getSvgPathFromStroke } from "@/lib/utils";

type PathProps = {
  x: number;
  y: number;
  points: readonly (readonly number[])[];
  fill: string;
  onPointerDown?: (e: React.PointerEvent) => void;
  stroke?: string;
};

export const Path = memo(
  ({ x, y, points, fill, onPointerDown, stroke }: PathProps) => {
    const pathData = useMemo(
      () =>
        getSvgPathFromStroke(
          getStroke(
            points.map((point) => [...point]),
            {
              size: 16,
              thinning: 0.5,
              smoothing: 0.5,
              streamline: 0.5,
            },
          ),
        ),
      [points],
    );

    return (
      <path
        className="drop-shadow-md"
        onPointerDown={onPointerDown}
        d={pathData}
        style={{
          transform: `translate(${x}px, ${y}px)`,
        }}
        x={0}
        y={0}
        fill={fill}
        stroke={stroke}
        strokeWidth={1}
      />
    );
  },
);

Path.displayName = "Path";
