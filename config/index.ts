import type { Metadata } from "next";

export const siteConfig: Metadata = {
  title: "Miro M01",
  description:
    "Local-first AI Innovation Workspace: Infinite Canvas, Mind Maps, Docs with KaTeX, Tables/Kanban/Timeline, Slides & Token-Efficient MCP.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Miro M01",
  },
  keywords: [
    "reactjs",
    "nextjs",
    "vercel",
    "react",
    "miro",
    "board",
    "shadcn",
    "shadcn-ui",
    "radix-ui",
    "cn",
    "clsx",
    "draw",
    "convex",
    "sonner",
    "liveblocks",
    "zod",
    "nosql",
    "lucide-react",
    "next-themes",
    "clerk-themes",
    "clerk",
    "postcss",
    "prettier",
    "react-dom",
    "tailwindcss",
    "tailwindcss-animate",
    "ui/ux",
    "js",
    "javascript",
    "typescript",
    "eslint",
    "html",
    "css",
  ] as Array<string>,
  authors: {
    name: "Sanidhya Kumar Verma",
    url: "https://github.com/sanidhyy",
  },
} as const;

export const links = {
  sourceCode: "https://github.com/sanidhyy/miro-clone",
} as const;
