"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SHORTCUTS = [
  { keys: "V / Esc", action: "Select tool / Clear selection" },
  { keys: "T / N / R / O", action: "Text / Sticky Note / Rectangle / Ellipse" },
  { keys: "S / M / D / G", action: "Diagram Shapes / Mind Map / Doc / Table-Kanban" },
  { keys: "A / F / P", action: "Arrow (Smart Snap) / Frame / Freehand Pen" },
  { keys: "F5", action: "Start Slides Presentation Mode" },
  { keys: "Tab / Enter (Mind Map)", action: "Add child node / Add sibling node" },
  { keys: "Ctrl + V (Mermaid)", action: "Paste Mermaid diagram as native editable shapes" },
  { keys: "Space + Drag", action: "Pan canvas (or Middle Mouse Drag)" },
  { keys: "Wheel / Ctrl+Wheel", action: "Zoom in & out toward cursor" },
  { keys: "Shift + 1 / Ctrl + 0", action: "Fit board to screen / Reset zoom 100%" },
  { keys: "Double-click canvas", action: "Create a Studio Card note at cursor" },
  { keys: "Right-click canvas/item", action: "Open contextual menu" },
  { keys: "Double-click Note/Text", action: "Edit text content" },
  { keys: "Shift + Click", action: "Add or remove item from selection" },
  { keys: "Alt + Drag", action: "Disable smart alignment snapping while dragging" },
  { keys: "Ctrl + G / Ctrl + Shift + G", action: "Group / Ungroup selected layers" },
  { keys: "Arrow keys", action: "Nudge selected layers (Shift = 10px)" },
  { keys: "Ctrl + D", action: "Duplicate selected layers" },
  { keys: "Ctrl + C / Ctrl + V", action: "Copy / Paste selected layers" },
  { keys: "Ctrl + Z / Ctrl + Shift + Z", action: "Undo / Redo" },
  { keys: "Delete / Backspace", action: "Delete selected layers" },
];

export const ShortcutsModal = ({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Quick controls for navigating and editing on the board.
          </DialogDescription>
        </DialogHeader>
        <div className="divide-y divide-border text-sm max-h-[60vh] overflow-y-auto">
          {SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              className="py-2 flex items-center justify-between gap-4"
            >
              <span className="text-muted-foreground">{s.action}</span>
              <kbd className="px-2 py-0.5 rounded bg-muted text-foreground font-mono text-xs shrink-0">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
