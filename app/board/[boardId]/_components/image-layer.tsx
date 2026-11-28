"use client";

import React, { memo } from "react";

import { getBackendHttpUrl } from "@/lib/local-api";
import type { ImageLayer } from "@/types/canvas";

type ImageLayerProps = {
  id: string;
  layer: ImageLayer;
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  selectionColor?: string;
};

export const ImageLayerView = memo(
  ({ id, layer, onPointerDown, selectionColor }: ImageLayerProps) => {
    const { x, y, width, height, src } = layer;
    const fullSrc = src.startsWith("http")
      ? src
      : `${getBackendHttpUrl()}${src}`;

    return (
      <g onPointerDown={(e) => onPointerDown(e, id)}>
        <image
          href={fullSrc}
          x={x}
          y={y}
          width={width}
          height={height}
          preserveAspectRatio="none"
          className="cursor-move"
        />
        {selectionColor && (
          <rect
            x={x}
            y={y}
            width={width}
            height={height}
            fill="none"
            stroke={selectionColor}
            strokeWidth={2}
            pointerEvents="none"
          />
        )}
      </g>
    );
  },
);

ImageLayerView.displayName = "ImageLayerView";
