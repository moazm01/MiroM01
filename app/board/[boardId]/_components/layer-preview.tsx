"use client";

import React, { memo } from "react";

import { colorToCSS } from "@/lib/utils";
import { useStorage } from "@/liveblocks.config";
import { LayerType } from "@/types/canvas";

import { Arrow } from "./arrow";
import { Ellipse } from "./eliipse";
import { Frame } from "./frame";
import { ImageLayerView } from "./image-layer";
import { Note } from "./note";
import { Path } from "./path";
import { Rectangle } from "./rectangle";
import { Text } from "./text";

type LayerPreviewProps = {
  id: string;
  onLayerPointerDown: (e: React.PointerEvent, layerId: string) => void;
  selectionColor?: string;
  isEditing: boolean;
  onStartEdit: (id: string) => void;
  onStopEdit: () => void;
};

export const LayerPreview = memo(
  ({
    id,
    onLayerPointerDown,
    selectionColor,
    isEditing,
    onStartEdit,
    onStopEdit,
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
      default:
        console.warn("Unknown layer type");
        return null;
    }
  },
);

LayerPreview.displayName = "LayerPreview";
