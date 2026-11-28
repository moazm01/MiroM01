"use client";

import {
  BringToFront,
  CopyPlus,
  Lock,
  SendToBack,
  Spline,
  Trash2,
  Unlock,
} from "lucide-react";
import { memo } from "react";

import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { useDeleteLayers } from "@/hooks/use-delete-layers";
import { useSelectionBounds } from "@/hooks/use-selection-bounds";
import { shallow, useMutation, useSelf, useStorage } from "@/liveblocks.config";
import { type Camera, type Color, LayerType } from "@/types/canvas";

import { ColorPicker } from "./color-picker";

type SelectionToolsProps = {
  camera: Camera;
  setLastUsedColor: (color: Color) => void;
  onDuplicate: () => void;
};

export const SelectionTools = memo(
  ({ camera, setLastUsedColor, onDuplicate }: SelectionToolsProps) => {
    const selection = useSelf((me) => me.presence.selection);

    const selectionMeta = useStorage((root) => {
      let hasLocked = false;
      let hasTextLike = false;
      let hasArrow = false;
      let currentFontSize = 20;
      let currentArrowStyle: "straight" | "curved" = "straight";

      for (const id of selection) {
        const layer = root.layers[id];
        if (!layer) continue;
        if (layer.locked) hasLocked = true;
        if (layer.type === LayerType.Note || layer.type === LayerType.Text) {
          hasTextLike = true;
          if (layer.fontSize) currentFontSize = layer.fontSize;
        }
        if (layer.type === LayerType.Arrow) {
          hasArrow = true;
          if (layer.arrowStyle) currentArrowStyle = layer.arrowStyle;
        }
      }
      return {
        hasLocked,
        hasTextLike,
        hasArrow,
        currentFontSize,
        currentArrowStyle,
      };
    }, shallow);

    const moveToFront = useMutation(
      ({ storage }) => {
        const liveLayerIds = storage.get("layerIds");
        const indices: number[] = [];

        const arr = liveLayerIds.toJSON();

        for (let i = 0; i < arr.length; i++) {
          if (selection.includes(arr[i])) indices.push(i);
        }

        for (let i = indices.length - 1; i >= 0; i--) {
          liveLayerIds.move(
            indices[i],
            arr.length - 1 - (indices.length - 1 - i),
          );
        }
      },
      [selection],
    );

    const moveToBack = useMutation(
      ({ storage }) => {
        const liveLayerIds = storage.get("layerIds");
        const indices: number[] = [];

        const arr = liveLayerIds.toJSON();

        for (let i = 0; i < arr.length; i++) {
          if (selection.includes(arr[i])) indices.push(i);
        }

        for (let i = 0; i < indices.length; i++) {
          liveLayerIds.move(indices[i], i);
        }
      },
      [selection],
    );

    const setFill = useMutation(
      ({ storage }, fill: Color) => {
        const liveLayers = storage.get("layers");
        setLastUsedColor(fill);

        selection.forEach((id) => {
          const layer = liveLayers.get(id);
          if (layer && !layer.get("locked")) {
            layer.set("fill", fill);
          }
        });
      },
      [selection, setLastUsedColor],
    );

    const toggleLock = useMutation(
      ({ storage }) => {
        const liveLayers = storage.get("layers");
        const targetLocked = !selectionMeta.hasLocked;
        selection.forEach((id) => {
          liveLayers.get(id)?.set("locked", targetLocked);
        });
      },
      [selection, selectionMeta.hasLocked],
    );

    const setFontSize = useMutation(
      ({ storage }, size: number) => {
        const liveLayers = storage.get("layers");
        selection.forEach((id) => {
          const layer = liveLayers.get(id);
          if (
            layer &&
            !layer.get("locked") &&
            (layer.get("type") === LayerType.Note ||
              layer.get("type") === LayerType.Text)
          ) {
            layer.set("fontSize", size);
          }
        });
      },
      [selection],
    );

    const toggleArrowStyle = useMutation(
      ({ storage }) => {
        const liveLayers = storage.get("layers");
        const nextStyle =
          selectionMeta.currentArrowStyle === "curved" ? "straight" : "curved";
        selection.forEach((id) => {
          const layer = liveLayers.get(id);
          if (
            layer &&
            !layer.get("locked") &&
            layer.get("type") === LayerType.Arrow
          ) {
            (layer as unknown as { set: (k: string, v: string) => void }).set(
              "arrowStyle",
              nextStyle,
            );
          }
        });
      },
      [selection, selectionMeta.currentArrowStyle],
    );

    const deleteLayers = useDeleteLayers();
    const selectionBounds = useSelectionBounds();

    if (!selectionBounds) return null;

    const zoom = camera.zoom || 1;
    const x =
      (selectionBounds.width / 2 + selectionBounds.x) * zoom + camera.x;
    const rawY = selectionBounds.y * zoom + camera.y;
    const y = Math.max(88, rawY);

    return (
      <div
        className="absolute z-20 p-2.5 rounded-xl bg-white dark:bg-neutral-900 shadow-md border border-neutral-200 dark:border-neutral-800 flex items-center select-none"
        style={{
          transform: `translate(calc(${x}px - 50%), calc(${y - 14}px - 100%))`,
        }}
      >
        <ColorPicker onChange={setFill} />

        {selectionMeta.hasTextLike && (
          <div className="flex items-center gap-0.5 pr-2 mr-2 border-r border-neutral-200 dark:border-neutral-700">
            {[
              { label: "S", size: 16 },
              { label: "M", size: 24 },
              { label: "L", size: 36 },
            ].map((opt) => (
              <Button
                key={opt.label}
                type="button"
                size="sm"
                variant={
                  selectionMeta.currentFontSize === opt.size
                    ? "boardActive"
                    : "board"
                }
                className="h-8 w-8 p-0 text-xs font-semibold"
                onClick={() => setFontSize(opt.size)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        )}

        {selectionMeta.hasArrow && (
          <div className="flex items-center pr-2 mr-2 border-r border-neutral-200 dark:border-neutral-700">
            <Hint label="Toggle Straight / Curved arrow">
              <Button
                type="button"
                size="icon"
                variant={
                  selectionMeta.currentArrowStyle === "curved"
                    ? "boardActive"
                    : "board"
                }
                onClick={toggleArrowStyle}
              >
                <Spline className="h-4 w-4" />
              </Button>
            </Hint>
          </div>
        )}

        <div className="flex items-center gap-0.5">
          <Hint label="Bring to front">
            <Button onClick={moveToFront} variant="board" size="icon">
              <BringToFront className="h-4 w-4" />
            </Button>
          </Hint>
          <Hint label="Send to back">
            <Button onClick={moveToBack} variant="board" size="icon">
              <SendToBack className="h-4 w-4" />
            </Button>
          </Hint>
          <Hint label="Duplicate (Ctrl+D)">
            <Button onClick={onDuplicate} variant="board" size="icon">
              <CopyPlus className="h-4 w-4" />
            </Button>
          </Hint>
          <Hint label={selectionMeta.hasLocked ? "Unlock layer" : "Lock layer"}>
            <Button
              onClick={toggleLock}
              variant={selectionMeta.hasLocked ? "boardActive" : "board"}
              size="icon"
            >
              {selectionMeta.hasLocked ? (
                <Lock className="h-4 w-4 text-amber-600" />
              ) : (
                <Unlock className="h-4 w-4" />
              )}
            </Button>
          </Hint>
        </div>

        <div className="flex items-center pl-2 ml-2 border-l border-neutral-200 dark:border-neutral-700">
          <Hint label="Delete (Del)">
            <Button
              variant="board"
              size="icon"
              disabled={selectionMeta.hasLocked}
              onClick={deleteLayers}
            >
              <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
            </Button>
          </Hint>
        </div>
      </div>
    );
  },
);

SelectionTools.displayName = "SelectionTools";
