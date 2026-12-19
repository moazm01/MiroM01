"use client";

import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowUpRight,
  BringToFront,
  Code2,
  CopyPlus,
  FileText,
  GitFork,
  Group,
  Lock,
  SendToBack,
  Spline,
  StickyNote,
  Trash2,
  Ungroup,
  Unlock,
} from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { useDeleteLayers } from "@/hooks/use-delete-layers";
import { useSelectionBounds } from "@/hooks/use-selection-bounds";
import { layersToMermaid } from "@/lib/mermaid-converter.mjs";
import { shallow, useMutation, useSelf, useStorage } from "@/liveblocks.config";
import { type BorderStyle, type Camera, type Color, LayerType } from "@/types/canvas";

import { ColorPicker } from "./color-picker";
import type { AlignDirection } from "./context-menu";

type SelectionToolsProps = {
  camera: Camera;
  setLastUsedColor: (color: Color) => void;
  onDuplicate: () => void;
  onRebalanceMindMap?: (nodeId: string) => void;
  onMergeNotesToDoc?: () => void;
  onConvertNoteToDoc?: () => void;
  onToggleNoteVariant?: () => void;
  onAlign?: (dir: AlignDirection) => void;
  onDistribute?: (axis: "horizontal" | "vertical") => void;
  onGroupToggle?: () => void;
  onConnectSelected?: () => void;
};

export const SelectionTools = memo(
  ({
    camera,
    setLastUsedColor,
    onDuplicate,
    onRebalanceMindMap,
    onMergeNotesToDoc,
    onConvertNoteToDoc,
    onToggleNoteVariant,
    onAlign,
    onDistribute,
    onGroupToggle,
    onConnectSelected,
  }: SelectionToolsProps) => {
    const selection = useSelf((me) => me.presence.selection);
    const layers = useStorage((root) => root.layers);
    const layerIds = useStorage((root) => root.layerIds);
    const [alignOpen, setAlignOpen] = useState(false);
    const alignRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      if (!alignOpen) return;
      const onDown = (e: PointerEvent) => {
        if (alignRef.current && !alignRef.current.contains(e.target as Node)) {
          setAlignOpen(false);
        }
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") setAlignOpen(false);
      };
      window.addEventListener("pointerdown", onDown);
      window.addEventListener("keydown", onKey);
      return () => {
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("keydown", onKey);
      };
    }, [alignOpen]);

    const selectionMeta = useStorage((root) => {
      let hasLocked = false;
      let hasTextLike = false;
      let hasArrow = false;
      let hasShape = false;
      let hasGroup = false;
      let noteCount = 0;
      let cardNoteCount = 0;
      let singleNoteId: string | null = null;
      let mindMapNodeId: string | null = null;
      let currentFontSize = 20;
      let currentArrowStyle: "straight" | "curved" | "elbow" = "straight";
      let currentBorderStyle: BorderStyle = "solid";

      for (const id of selection) {
        const layer = root.layers[id];
        if (!layer) continue;
        if (layer.locked) hasLocked = true;
        if (layer.groupId) hasGroup = true;
        if (
          layer.type === LayerType.Note ||
          layer.type === LayerType.Text ||
          layer.type === LayerType.Shape ||
          layer.type === LayerType.MindMapNode
        ) {
          hasTextLike = true;
          if (layer.fontSize) currentFontSize = layer.fontSize;
        }
        if (layer.type === LayerType.Arrow) {
          hasArrow = true;
          if (layer.arrowStyle) currentArrowStyle = layer.arrowStyle;
        }
        if (layer.type === LayerType.Shape) {
          hasShape = true;
          if (layer.borderStyle) currentBorderStyle = layer.borderStyle;
        }
        if (layer.type === LayerType.MindMapNode) {
          mindMapNodeId = id;
        }
        if (layer.type === LayerType.Note) {
          noteCount += 1;
          singleNoteId = id;
          if (layer.variant === "card") cardNoteCount += 1;
        }
      }
      return {
        count: selection.length,
        hasLocked,
        hasTextLike,
        hasArrow,
        hasShape,
        hasGroup,
        noteCount,
        allNotesCard: noteCount > 0 && cardNoteCount === noteCount,
        singleNoteId: noteCount === 1 ? singleNoteId : null,
        mindMapNodeId,
        currentFontSize,
        currentArrowStyle,
        currentBorderStyle,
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
              layer.get("type") === LayerType.Text ||
              layer.get("type") === LayerType.Shape ||
              layer.get("type") === LayerType.MindMapNode)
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
          selectionMeta.currentArrowStyle === "straight"
            ? "curved"
            : selectionMeta.currentArrowStyle === "curved"
              ? "elbow"
              : "straight";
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

    const cycleBorderStyle = useMutation(
      ({ storage }) => {
        const liveLayers = storage.get("layers");
        const nextStyle: BorderStyle =
          selectionMeta.currentBorderStyle === "solid"
            ? "dashed"
            : selectionMeta.currentBorderStyle === "dashed"
              ? "dotted"
              : "solid";
        selection.forEach((id) => {
          const layer = liveLayers.get(id);
          if (
            layer &&
            !layer.get("locked") &&
            layer.get("type") === LayerType.Shape
          ) {
            (layer as unknown as { set: (k: string, v: string) => void }).set(
              "borderStyle",
              nextStyle,
            );
          }
        });
      },
      [selection, selectionMeta.currentBorderStyle],
    );

    const handleCopyMermaid = async () => {
      const code = layersToMermaid(layers, layerIds, selection);
      if (!code) {
        toast.info("Select diagram shapes or mind map nodes to copy as Mermaid.");
        return;
      }
      try {
        await navigator.clipboard.writeText(code);
        toast.success("Copied selection as Mermaid!");
      } catch {
        toast.error("Clipboard access failed.");
      }
    };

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
        className="absolute z-20 p-2 rounded-2xl surface-floating flex items-center select-none"
        style={{
          transform: `translate(calc(${x}px - 50%), calc(${y - 14}px - 100%))`,
        }}
      >
        <ColorPicker onChange={setFill} />

        {selectionMeta.hasTextLike && (
          <div className="flex items-center gap-0.5 pr-2 mr-2 border-r border-border">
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
          <div className="flex items-center pr-2 mr-2 border-r border-border">
            <Hint
              label={`Routing: ${selectionMeta.currentArrowStyle} (click to cycle)`}
            >
              <Button
                type="button"
                size="sm"
                variant={
                  selectionMeta.currentArrowStyle !== "straight"
                    ? "boardActive"
                    : "board"
                }
                className="h-8 px-2 gap-1 text-xs capitalize"
                onClick={toggleArrowStyle}
              >
                <Spline className="h-3.5 w-3.5" />
                <span>{selectionMeta.currentArrowStyle}</span>
              </Button>
            </Hint>
          </div>
        )}

        {selectionMeta.hasShape && (
          <div className="flex items-center pr-2 mr-2 border-r border-border">
            <Hint label={`Border: ${selectionMeta.currentBorderStyle} (click to cycle)`}>
              <Button
                type="button"
                size="sm"
                variant={
                  selectionMeta.currentBorderStyle !== "solid"
                    ? "boardActive"
                    : "board"
                }
                className="h-8 px-2 text-xs capitalize"
                onClick={cycleBorderStyle}
              >
                {selectionMeta.currentBorderStyle}
              </Button>
            </Hint>
          </div>
        )}

        {selectionMeta.mindMapNodeId && onRebalanceMindMap && (
          <div className="flex items-center pr-2 mr-2 border-r border-border">
            <Hint label="Auto-layout Mind Map tree">
              <Button
                type="button"
                size="icon"
                variant="board"
                onClick={() => onRebalanceMindMap(selectionMeta.mindMapNodeId!)}
              >
                <GitFork className="h-4 w-4 text-purple-600" />
              </Button>
            </Hint>
          </div>
        )}

        {selectionMeta.noteCount >= 1 && (
          <div className="flex items-center gap-0.5 pr-2 mr-2 border-r border-border">
            {onToggleNoteVariant && (
              <Hint
                label={
                  selectionMeta.allNotesCard
                    ? "Switch to Sticky Note style"
                    : "Switch to Studio Card style"
                }
              >
                <Button
                  type="button"
                  size="sm"
                  variant={selectionMeta.allNotesCard ? "boardActive" : "board"}
                  className="h-8 px-2 gap-1 text-xs font-medium"
                  onClick={onToggleNoteVariant}
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  <span>{selectionMeta.allNotesCard ? "Sticky" : "Card"}</span>
                </Button>
              </Hint>
            )}
            {selectionMeta.noteCount === 1 && onConvertNoteToDoc && (
              <Hint label="Convert Note to Markdown Doc">
                <Button
                  type="button"
                  size="sm"
                  variant="board"
                  className="h-8 px-2 gap-1 text-xs font-medium text-blue-600 dark:text-blue-400"
                  onClick={onConvertNoteToDoc}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>To Doc</span>
                </Button>
              </Hint>
            )}
            {selectionMeta.noteCount >= 2 && onMergeNotesToDoc && (
              <Hint label="Synthesize selected Notes into a Doc">
                <Button
                  type="button"
                  size="sm"
                  variant="board"
                  className="h-8 px-2 gap-1 text-xs font-medium text-blue-600 dark:text-blue-400"
                  onClick={onMergeNotesToDoc}
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Merge → Doc</span>
                </Button>
              </Hint>
            )}
          </div>
        )}

        {selectionMeta.count >= 2 && (onAlign || onDistribute || onConnectSelected || onGroupToggle) && (
          <div className="flex items-center gap-0.5 pr-2 mr-2 border-r border-border">
            {(onAlign || onDistribute || onConnectSelected) && (
              <div ref={alignRef} className="relative">
                <Hint label="Align, distribute & connect">
                  <Button
                    type="button"
                    size="sm"
                    variant={alignOpen ? "boardActive" : "board"}
                    className="h-8 px-2 gap-1 text-xs font-medium"
                    onClick={() => setAlignOpen((v) => !v)}
                  >
                    <AlignStartVertical className="h-3.5 w-3.5" />
                    <span>Align</span>
                  </Button>
                </Hint>
                {alignOpen && (
                  <div className="absolute left-0 top-10 surface-floating rounded-2xl p-1.5 w-48 z-30">
                    {onAlign && (
                      <div className="grid grid-cols-6 gap-0.5 pb-1 mb-1 border-b border-border">
                        {(
                          [
                            { dir: "left", label: "Align Left", icon: AlignStartVertical },
                            { dir: "center", label: "Align Center", icon: AlignCenterVertical },
                            { dir: "right", label: "Align Right", icon: AlignEndVertical },
                            { dir: "top", label: "Align Top", icon: AlignStartHorizontal },
                            { dir: "middle", label: "Align Middle", icon: AlignCenterHorizontal },
                            { dir: "bottom", label: "Align Bottom", icon: AlignEndHorizontal },
                          ] as const
                        ).map(({ dir, label, icon: Icon }) => (
                          <button
                            key={dir}
                            type="button"
                            title={label}
                            onClick={() => {
                              onAlign(dir);
                              setAlignOpen(false);
                            }}
                            className="h-7 flex items-center justify-center rounded-lg hover:bg-accent text-foreground"
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>
                    )}
                    {onDistribute && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDistribute("horizontal");
                            setAlignOpen(false);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs hover:bg-accent text-left"
                        >
                          <AlignHorizontalSpaceAround className="h-3.5 w-3.5" />
                          <span>Distribute H</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDistribute("vertical");
                            setAlignOpen(false);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs hover:bg-accent text-left"
                        >
                          <AlignVerticalSpaceAround className="h-3.5 w-3.5" />
                          <span>Distribute V</span>
                        </button>
                      </>
                    )}
                    {onConnectSelected && (
                      <button
                        type="button"
                        onClick={() => {
                          onConnectSelected();
                          setAlignOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs hover:bg-accent text-left"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        <span>Connect with Arrows</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            {onGroupToggle && (
              <Hint
                label={
                  selectionMeta.hasGroup
                    ? "Ungroup (Ctrl+Shift+G)"
                    : "Group (Ctrl+G)"
                }
              >
                <Button
                  type="button"
                  size="icon"
                  variant={selectionMeta.hasGroup ? "boardActive" : "board"}
                  onClick={onGroupToggle}
                >
                  {selectionMeta.hasGroup ? (
                    <Ungroup className="h-4 w-4" />
                  ) : (
                    <Group className="h-4 w-4" />
                  )}
                </Button>
              </Hint>
            )}
          </div>
        )}

        <div className="flex items-center gap-0.5">
          <Hint label="Copy selection as Mermaid">
            <Button onClick={handleCopyMermaid} variant="board" size="icon">
              <Code2 className="h-4 w-4" />
            </Button>
          </Hint>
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

        <div className="flex items-center pl-2 ml-2 border-l border-border">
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
