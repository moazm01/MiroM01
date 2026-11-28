"use client";

import { memo } from "react";

import { useSelectionBounds } from "@/hooks/use-selection-bounds";
import { useSelf, useStorage } from "@/liveblocks.config";
import { type Camera, LayerType, Side, type XYWH } from "@/types/canvas";

interface SelectionBoxProps {
  camera: Camera;
  onResizeHandlePointerDown: (corner: Side, initialBounds: XYWH) => void;
}

const HANDLE_WIDTH = 8;

export const SelectionBox = memo(
  ({ camera, onResizeHandlePointerDown }: SelectionBoxProps) => {
    const selection = useSelf((me) => me.presence.selection);
    const soleLayerId = selection.length === 1 ? selection[0] : null;

    const isShowingHandles = useStorage(
      (root) =>
        Boolean(
          soleLayerId &&
            root.layers[soleLayerId] &&
            root.layers[soleLayerId].type !== LayerType.Path &&
            !root.layers[soleLayerId].locked,
        ),
    );

    const hasLocked = useStorage((root) =>
      selection.some((id) => Boolean(root.layers[id]?.locked)),
    );

    const bounds = useSelectionBounds();

    if (!bounds) {
      return null;
    }

    const zoom = camera.zoom || 1;
    const hw = HANDLE_WIDTH / zoom;
    const sw = 1.5 / zoom;

    return (
      <>
        <rect
          className={
            hasLocked
              ? "fill-transparent stroke-amber-500 pointer-events-none"
              : "fill-transparent stroke-blue-500 pointer-events-none"
          }
          style={{
            transform: `translate(${bounds.x}px, ${bounds.y}px)`,
          }}
          x={0}
          y={0}
          width={bounds.width}
          height={bounds.height}
          strokeWidth={sw}
          strokeDasharray={hasLocked ? `${4 / zoom} ${4 / zoom}` : undefined}
        />
        {isShowingHandles && (
          <>
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "nwse-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x - hw / 2}px, ${bounds.y - hw / 2}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Top + Side.Left, bounds);
              }}
            />
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "ns-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x + bounds.width / 2 - hw / 2}px, ${bounds.y - hw / 2}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Top, bounds);
              }}
            />
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "nesw-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x - hw / 2 + bounds.width}px, ${bounds.y - hw / 2}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Top + Side.Right, bounds);
              }}
            />
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "ew-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x - hw / 2 + bounds.width}px, ${bounds.y + bounds.height / 2 - hw / 2}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Right, bounds);
              }}
            />
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "nwse-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x - hw / 2 + bounds.width}px, ${bounds.y - hw / 2 + bounds.height}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Bottom + Side.Right, bounds);
              }}
            />
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "ns-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x + bounds.width / 2 - hw / 2}px, ${bounds.y - hw / 2 + bounds.height}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Bottom, bounds);
              }}
            />
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "nesw-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x - hw / 2}px, ${bounds.y - hw / 2 + bounds.height}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Bottom + Side.Left, bounds);
              }}
            />
            <rect
              className="fill-white stroke-blue-500"
              x={0}
              y={0}
              strokeWidth={sw}
              style={{
                cursor: "ew-resize",
                width: `${hw}px`,
                height: `${hw}px`,
                transform: `translate(${bounds.x - hw / 2}px, ${bounds.y - hw / 2 + bounds.height / 2}px)`,
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                onResizeHandlePointerDown(Side.Left, bounds);
              }}
            />
          </>
        )}
      </>
    );
  },
);

SelectionBox.displayName = "SelectionBox";
