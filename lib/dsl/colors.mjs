export const COLOR_ALIASES = {
  yellow: { r: 254, g: 240, b: 138 },
  blue: { r: 191, g: 219, b: 254 },
  green: { r: 187, g: 247, b: 208 },
  pink: { r: 251, g: 207, b: 232 },
  purple: { r: 221, g: 214, b: 254 },
  orange: { r: 254, g: 215, b: 170 },
  red: { r: 254, g: 202, b: 202 },
  gray: { r: 229, g: 231, b: 235 },
  white: { r: 255, g: 255, b: 255 },
  dark: { r: 31, g: 41, b: 55 },
  indigo: { r: 199, g: 210, b: 254 },
  teal: { r: 153, g: 246, b: 228 },
};

export function parseColorToken(token, fallback = COLOR_ALIASES.yellow) {
  if (!token || typeof token !== "string") return { ...fallback };
  const clean = token.trim().toLowerCase();
  if (COLOR_ALIASES[clean]) return { ...COLOR_ALIASES[clean] };
  const hex = clean.match(/^#([0-9a-f]{6})$/);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const shortHex = clean.match(/^#([0-9a-f]{3})$/);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split("").map((c) => parseInt(c + c, 16));
    return { r, g, b };
  }
  return null;
}

export function formatColorToken(color) {
  if (!color || typeof color !== "object") return "yellow";
  const r = Number(color.r) || 0;
  const g = Number(color.g) || 0;
  const b = Number(color.b) || 0;

  let bestName = null;
  let bestDist = Infinity;
  for (const [name, c] of Object.entries(COLOR_ALIASES)) {
    const d = Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b);
    if (d < bestDist) {
      bestDist = d;
      bestName = name;
    }
  }
  if (bestDist <= 18 && bestName) return bestName;
  const hex = [r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("");
  return `#${hex}`;
}
