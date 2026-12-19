"use client";

import React, { memo } from "react";

import { colorToCSS } from "@/lib/utils";
import { useStorage } from "@/liveblocks.config";
import { LayerType } from "@/types/canvas";

import { Arrow } from "./arrow";
import { DataGridView } from "./data-grid";
import { DocLayerView } from "./doc-layer";
import { Ellipse } from "./eliipse";
import { Frame } from "./frame";
import { ImageLayerView } from "./image-layer";
import { MindMapNodeView } from "./mindmap-node";
import { Note } from "./note";
import { Path } from "./path";
import { Rectangle } from "./rectangle";
import { ShapeView } from "./shape";
import { Text } from "./text";

type LayerPreviewProps = {
  id: string;
  onLayerPointerDown: (e: React.PointerEvent, layerId: string) => void;
  selectionColor?: string;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
  mindMapMeta?: {
    childCount: number;
    hiddenDescendantCount: number;
    onAddChild: (parentId: string) => void;
    onAddSibling: (nodeId: string) => void;
    onToggleCollapse: (nodeId: string) => void;
  };
  isZoomedOut?: boolean;
};

export const LayerPreview = memo(
  ({
    id,
    onLayerPointerDown,
    selectionColor,
    isEditing,
    onStartEdit,
    onStopEdit,
    mindMapMeta,
    isZoomedOut,
  }: LayerPreviewProps) => {
    const layer = useStorage((root) => root.layers[id]);

    if (!layer) return null;

    switch (layer.type) {
      case LayerType.Frame:
        return (
          <Frame
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            isEditing={isEditing}
            onStartEdit={onStartEdit}
            onStopEdit={onStopEdit}
          />
        );
      case LayerType.Path:
        return (
          <Path
            key={id}
            points={layer.points}
            onPointerDown={(e) => onLayerPointerDown(e, id)}
            x={layer.x}
            y={layer.y}
            fill={layer.fill ? colorToCSS(layer.fill) : "#000"}
            stroke={selectionColor}
          />
        );
      case LayerType.Note:
        return (
          <Note
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            isEditing={isEditing}
            onStartEdit={onStartEdit}
            onStopEdit={onStopEdit}
          />
        );
      case LayerType.Text:
        return (
          <Text
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            isEditing={isEditing}
            onStartEdit={onStartEdit}
            onStopEdit={onStopEdit}
          />
        );
      case LayerType.Ellipse:
        return (
          <Ellipse
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
          />
        );
      case LayerType.Rectangle:
        return (
          <Rectangle
            id={id}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            layer={layer}
          />
        );
      case LayerType.Arrow:
        return (
          <Arrow
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            isEditing={isEditing}
            onStartEdit={onStartEdit}
            onStopEdit={onStopEdit}
          />
        );
      case LayerType.Image:
        return (
          <ImageLayerView
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
          />
        );
      case LayerType.Shape:
        return (
          <ShapeView
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            isEditing={isEditing}
            onStartEdit={onStartEdit}
            onStopEdit={onStopEdit}
          />
        );
      case LayerType.MindMapNode:
        return (
          <MindMapNodeView
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            isEditing={isEditing}
            onStartEdit={onStartEdit}
            onStopEdit={onStopEdit}
            childCount={mindMapMeta?.childCount ?? 0}
            hiddenDescendantCount={mindMapMeta?.hiddenDescendantCount ?? 0}
            onAddChild={mindMapMeta?.onAddChild}
            onAddSibling={mindMapMeta?.onAddSibling}
            onToggleCollapse={mindMapMeta?.onToggleCollapse}
          />
        );
      case LayerType.Doc:
        return (
          <DocLayerView
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            onStartEdit={onStartEdit}
            isZoomedOut={isZoomedOut}
          />
        );
      case LayerType.DataGrid:
        return (
          <DataGridView
            id={id}
            layer={layer}
            onPointerDown={onLayerPointerDown}
            selectionColor={selectionColor}
            isZoomedOut={isZoomedOut}
          />
        );
      default:
        console.warn("Unknown layer type");
        return null;
    }
  },
);

LayerPreview.displayName = "LayerPreview";
