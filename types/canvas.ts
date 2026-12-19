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
  Shape = 8,
  MindMapNode = 9,
  Doc = 10,
  DataGrid = 11,
}

export type ShapeKind =
  | "diamond"
  | "roundedRect"
  | "cylinder"
  | "parallelogram"
  | "hexagon"
  | "cloud"
  | "actor";

export type BorderStyle = "solid" | "dashed" | "dotted";

export type DataGridColumnType =
  | "text"
  | "select"
  | "priority"
  | "date"
  | "checkbox"
  | "link";

export type DataGridColumn = {
  id: string;
  name: string;
  type: DataGridColumnType;
  options?: string[];
  width?: number;
};

export type DataGridRow = {
  id: string;
  cells: Record<string, string | boolean>;
};

export type DataGridViewMode = "table" | "kanban" | "timeline";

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
  shortId?: string;
  frameId?: string;
  groupId?: string;
  labels?: { text: string; color: string }[];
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
  tags?: string[];
  variant?: "sticky" | "card";
  accentStyle?: "fill" | "top-strip";
};

export type ArrowLayer = BaseLayer & {
  type: LayerType.Arrow;
  flipX?: boolean;
  flipY?: boolean;
  arrowStyle?: "straight" | "curved" | "elbow";
  startHead?: boolean;
  endHead?: boolean;
  startBindingId?: string;
  endBindingId?: string;
  label?: string;
};

export type FrameLayer = BaseLayer & {
  type: LayerType.Frame;
  speakerNotes?: string;
  slideOrder?: number;
};

export type ImageLayer = BaseLayer & {
  type: LayerType.Image;
  src: string;
};

export type ShapeLayer = BaseLayer & {
  type: LayerType.Shape;
  shapeKind: ShapeKind;
  borderStyle?: BorderStyle;
};

export type MindMapNodeLayer = BaseLayer & {
  type: LayerType.MindMapNode;
  rootId: string;
  parentId?: string;
  collapsed?: boolean;
  side?: "left" | "right";
  branchColor?: Color;
};

export type DocLayer = BaseLayer & {
  type: LayerType.Doc;
  title: string;
  markdown: string;
  previewMode?: "card" | "expanded";
};

export type DataGridLayer = BaseLayer & {
  type: LayerType.DataGrid;
  title: string;
  activeView: DataGridViewMode;
  columns: DataGridColumn[];
  rows: DataGridRow[];
  groupByColumnId?: string;
  dateColumnId?: string;
  endDateColumnId?: string;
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
  | LayerType.Frame
  | LayerType.Shape
  | LayerType.MindMapNode
  | LayerType.Doc
  | LayerType.DataGrid;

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
      shapeKind?: ShapeKind;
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
  | ImageLayer
  | ShapeLayer
  | MindMapNodeLayer
  | DocLayer
  | DataGridLayer;
