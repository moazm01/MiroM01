# MiroM01 (`v1.0.0`)

**A local-first, zero-cloud collaborative whiteboard studio — built for speed, data ownership, and uninterrupted focus.**

MiroM01 is a self-contained desktop-grade whiteboard workspace that runs entirely on your machine (`127.0.0.1`). It combines real-time multi-tab collaboration, infinite pan & zoom, frames, arrows, sticky notes, local image assets, global dark mode, and customizable whiteboard themes with **ACID-compliant SQLite WAL persistence** — without requiring external accounts, API keys, or cloud servers.

---

## Why MiroM01?

Most open-source Miro clones are designed as cloud-hosted demos that depend on third-party authentication, hosted databases, and external WebSocket rooms. While that model works well for quick online prototypes, it introduces friction for everyday personal and team use:

- **Your boards stay yours**: Every workspace, board, sticky note, drawing, and uploaded image is stored locally in `data/miro.db` (SQLite with `WAL`, `synchronous = FULL`, and `foreign_keys = ON`). Zero external telemetry or cloud sync.
- **Built for real work, not just demos**: Includes infinite zoom (`15%–400%`), `Space + Drag` panning, straight/curved arrows, named Frames/Slides with a jump navigator, local image drag-and-drop, layer locking, duplicate/copy/paste, and **PNG / SVG / JSON** export.
- **Continue right where you left off**: Reopening MiroM01 automatically restores your active local user, workspace, UI theme, last open board, and exact camera/zoom viewport.
- **Lightweight footprint**: Runs a pre-built Next.js production server alongside a single Node.js SQLite/WebSocket backend (~176 MB combined RSS), avoiding heavy dev-server watchers.

---

## Key Features

### Canvas & Diagramming
- **Infinite Pan & Zoom**: Zoom smoothly toward the cursor (`Wheel` or `Ctrl + Wheel`), pan with `Space + Drag` or middle-mouse drag, and toggle between **Wheel = Zoom** and **Wheel = Pan** in the bottom-right HUD.
- **Rich Layer Types**:
  - **Sticky Notes & Text**: Explicit edit mode (double-click, `Enter`, or immediately after creation) separated cleanly from single-click drag selection, with `S / M / L` font sizing.
  - **Shapes & Freehand**: Rectangles, Ellipses, and smooth `perfect-freehand` Pen strokes.
  - **Arrows / Connectors**: Straight and curved arrows with wide hit targets.
  - **Frames / Slides**: Named frame containers with a bottom-right **Frames Navigator** that smoothly fits and jumps to any slide.
  - **Local Images**: Insert via toolbar button or drag-and-drop directly onto the canvas (stored locally in `data/assets/`).
- **Precision Controls**: `Shift + Click` multi-select, marquee selection, arrow-key nudging (`1px` / `10px`), `Ctrl + D` duplicate, `Ctrl + C / V` copy-paste, layer Lock/Unlock, Bring to Front / Send to Back, and a 100-step Undo/Redo history.

### Themes & Visual Comfort
- **Global App Theme**: Switch between **Light**, **Dark**, and **System** modes across the dashboard, modals, and floating toolbars.
- **Whiteboard Themes & Backgrounds**: Choose per-board from **Classic Light**, **Warm Paper**, **Midnight Dark**, **Blueprint**, and **Chalkboard**, paired with **Dots**, **Grid**, or **Plain** zoom-synced SVG backgrounds.

### Data Safety, Workspaces & Recovery
- **Workspaces & Local User Profiles**: Create, rename, recolor, and delete workspaces; switch between local user profiles with custom cursor names and colors.
- **Trash & Recovery**: Deleted boards (and boards from deleted workspaces) are archived in `deleted_boards` and can be restored in one click from the **Trash** tab.
- **Rolling Backups & Export**: Automatic `VACUUM INTO` SQLite snapshots in `data/backups/`, `navigator.sendBeacon` flush on tab close, and one-click **PNG**, **SVG**, and **JSON** board exports.

---

## Quick Start

### Prerequisites
- **Node.js `>= 22.5`** (uses built-in `node:sqlite`)
- **npm**

### Install & Run
```bash
git clone https://github.com/moazm01/MiroM01.git
cd MiroM01
npm install
npm run build
```

Start both local servers (SQLite/WebSocket backend on `127.0.0.1:3101` and Next.js frontend on `127.0.0.1:3100`):

```bash
# Terminal 1: Local SQLite + WebSocket backend
npm run backend

# Terminal 2: Next.js production server
npm run start
```

Then open **http://127.0.0.1:3100** in your browser.

---

## Acknowledgements

MiroM01 began from [`sanidhyy/miro-clone`](https://github.com/sanidhyy/miro-clone) and draws thoughtful inspiration from the open-source whiteboard community — including [`Prem759-0/Miro-clone-public`](https://github.com/Prem759-0/Miro-clone-public) (dark mode & pan/zoom), [`SimonKenyonShepard/miral`](https://github.com/SimonKenyonShepard/miral) (frames/slides, grid themes, locking & nudging), [`aiurda/canvaco`](https://github.com/aiurda/canvaco) (image uploads & canvas export), [`Bienfait-ijambo/miro-clone`](https://github.com/Bienfait-ijambo/miro-clone) (self-hosted user/workspace CRUD), and [`jatin1510/miro-clone`](https://github.com/jatin1510/miro-clone) (keyboard shortcuts & color tools).

---

## License

MIT — see [LICENSE](LICENSE) for details.
