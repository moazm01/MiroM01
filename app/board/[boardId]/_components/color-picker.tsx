"use client";

import { Palette } from "lucide-react";

import { colorToCSS, hexToColor } from "@/lib/utils";
import type { Color } from "@/types/canvas";

type ColorPickerProps = {
  onChange: (color: Color) => void;
};

const PRESET_COLORS: Color[] = [
  { r: 243, g: 82, b: 35 },
  { r: 255, g: 249, b: 177 },
  { r: 68, g: 202, b: 99 },
  { r: 39, g: 142, b: 237 },
  { r: 155, g: 105, b: 245 },
  { r: 252, g: 142, b: 42 },
  { r: 24, g: 24, b: 27 },
  { r: 255, g: 255, b: 255 },
  { r: 236, g: 72, b: 153 },
  { r: 20, g: 184, b: 166 },
];

export const ColorPicker = ({ onChange }: ColorPickerProps) => {
  return (
    <div className="flex flex-wrap gap-1.5 items-center max-w-[196px] pr-2 mr-2 border-r border-neutral-200 dark:border-neutral-700">
      {PRESET_COLORS.map((color, idx) => (
        <ColorButton key={idx} color={color} onClick={onChange} />
      ))}

      <label
        title="Custom color"
        className="w-7 h-7 rounded-md border border-neutral-300 dark:border-neutral-600 flex items-center justify-center cursor-pointer hover:opacity-80 transition bg-gradient-to-br from-rose-400 via-amber-300 to-sky-400"
      >
        <Palette className="h-3.5 w-3.5 text-neutral-900" />
        <input
          type="color"
          className="sr-only"
          onChange={(e) => {
            const parsed = hexToColor(e.target.value);
            if (parsed) onChange(parsed);
          }}
        />
      </label>
    </div>
  );
};

type ColorButtonProps = {
  onClick: (color: Color) => void;
  color: Color;
};

const ColorButton = ({ color, onClick }: ColorButtonProps) => {
  return (
    <button
      type="button"
      className="w-7 h-7 items-center flex justify-center hover:opacity-75 transition"
      onClick={() => onClick(color)}
    >
      <div
        className="h-7 w-7 rounded-md border border-neutral-300 dark:border-neutral-600"
        style={{ background: colorToCSS(color) }}
        aria-hidden
      />
    </button>
  );
};
