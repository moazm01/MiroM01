export type Color = {
  r: number;
  g: number;
  b: number;
};

export type Camera = {
  x: number;
  y: number;
  zoom: number;
};

export type BoardPalette =
  | "classic"
  | "warm"
  | "midnight"
  | "blueprint"
  | "chalkboard";

export type BoardPattern = "dots" | "grid" | "plain";

export type UITheme = "light" | "dark" | "system";
export type WheelMode = "zoom" | "pan";

export enum LayerType {
  Rectangle = 0,
  Ellipse = 1,
  Path = 2,
  Text = 3,
  Note = 4,
  Arrow = 5,
  Frame = 6,
  Image = 7,
}

type BaseLayer = {
  x: number;
  y: number;
  height: number;
  width: number;
  fill: Color;
  value?: string;
  locked?: boolean;
  fontSize?: number;
  textAlign?: "left" | "center" | "right";
  strokeWidth?: number;
  opacity?: number;
};

export type RectangleLayer = BaseLayer & {
  type: LayerType.Rectangle;
};

export type EllipseLayer = BaseLayer & {
  type: LayerType.Ellipse;
};

export type PathLayer = BaseLayer & {
  type: LayerType.Path;
  points: number[][];
};

export type TextLayer = BaseLayer & {
  type: LayerType.Text;
};

export type NoteLayer = BaseLayer & {
  type: LayerType.Note;
};

export type ArrowLayer = BaseLayer & {
  type: LayerType.Arrow;
  flipX?: boolean;
  flipY?: boolean;
  arrowStyle?: "straight" | "curved";
  startHead?: boolean;
  endHead?: boolean;
  startBindingId?: string;
  endBindingId?: string;
};

export type FrameLayer = BaseLayer & {
  type: LayerType.Frame;
};

export type ImageLayer = BaseLayer & {
  type: LayerType.Image;
  src: string;
};

export type Point = {
  x: number;
  y: number;
};

export type XYWH = {
  x: number;
  y: number;
  height: number;
  width: number;
};

export enum Side {
  Top = 1,
  Bottom = 2,
  Left = 4,
  Right = 8,
}

export type InsertableLayerType =
  | LayerType.Ellipse
  | LayerType.Rectangle
  | LayerType.Text
  | LayerType.Note
  | LayerType.Arrow
  | LayerType.Frame;

export type CanvasState =
  | {
      mode: CanvasMode.None;
    }
  | {
      mode: CanvasMode.SelectionNet;
      origin: Point;
      current?: Point;
    }
  | {
      mode: CanvasMode.Translating;
      current: Point;
    }
  | {
      mode: CanvasMode.Inserting;
      layerType: InsertableLayerType;
      origin?: Point;
      current?: Point;
    }
  | {
      mode: CanvasMode.Pencil;
    }
  | {
      mode: CanvasMode.Pressing;
      origin: Point;
    }
  | {
      mode: CanvasMode.Resizing;
      initialBounds: XYWH;
      corner: Side;
    }
  | {
      mode: CanvasMode.Panning;
      lastScreen: Point;
    };

export enum CanvasMode {
  None,
  Pressing,
  SelectionNet,
  Translating,
  Inserting,
  Resizing,
  Pencil,
  Panning,
}

export type Layer =
  | RectangleLayer
  | EllipseLayer
  | PathLayer
  | TextLayer
  | NoteLayer
  | ArrowLayer
  | FrameLayer
  | ImageLayer;
