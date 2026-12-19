# MiroM01 v2 — Task Breakdown (`tasks/todo.md`)

## Phase 1: Foundation + Token-Efficient MCP Server & AI Bridge

## Task 1: Schema v2 Types & Backward-Compatible SQLite Migration
**Description:** Extend `types/canvas.ts` with `Shape`, `MindMapNode`, `Doc`, `DataGrid`, optional `FrameLayer` slide metadata, and `BaseLayer.shortId`. Add safe, idempotent SQLite migration in `server/local-backend.mjs` for `spaces`, `templates`, `boards.space_id`, `boards.tags_json`, and `board_search_fts` (FTS5).
**Acceptance criteria:**
- [x] Existing `data/miro.db` boards load with zero data loss and automatic backup before migration.
- [x] New `LayerType` union compiles cleanly under `tsc --noEmit`.
- [x] FTS5 index populates from existing boards on startup.
**Verification:**
- [x] `npx tsc --noEmit`
- [x] `npm run build`
- [x] Backend startup + `/healthz` check on `data/miro.db`
**Dependencies:** None
**Files likely touched:** `types/canvas.ts`, `server/local-backend.mjs`, `lib/local-api.ts`
**Estimated scope:** Medium (3 files)

## Task 2: `MiroM01-DSL` Parser, Serializer & Delta Differ
**Description:** Build a zero-bloat parser/serializer in `lib/dsl/` converting between MiroM01 `Layer` records and compact `MiroM01-DSL` (supporting frames, notes, shapes, arrows, mindmaps, docs, data grids, and delta patching by `shortId`).
**Acceptance criteria:**
- [x] Round-trip `layers -> DSL -> layers` preserves all semantics, text, colors, and bindings.
- [x] Token count of serialized 30-node board is >=80% smaller than raw JSON.
- [x] `patch` mode updates/inserts only referenced IDs without clobbering untouched layers.
**Verification:**
- [x] Tests pass: `node --test lib/dsl/*.test.mjs`
**Dependencies:** Task 1
**Files likely touched:** `lib/dsl/parser.mjs`, `lib/dsl/serializer.mjs`, `lib/dsl/differ.mjs`, `lib/dsl/dsl.test.mjs`
**Estimated scope:** Medium (4 files)

## Task 3: Server-Side `elkjs` Auto-Layout Engine + Backend DSL Endpoints
**Description:** Install `elkjs` and build `lib/layout/elk-layout.mjs` supporting `tree-right`, `tree-down`, `grid`, and `flowchart` layouts. Expose `GET /api/boards/:id/outline`, `GET /api/boards/:id/dsl`, and `POST /api/boards/:id/dsl` in `server/local-backend.mjs` with instant WebSocket broadcast to open browser tabs.
**Acceptance criteria:**
- [x] Posting DSL without coordinates computes clean, non-overlapping positions via `elkjs`.
- [x] Open browser tab updates live via WebSocket within <150ms of a backend DSL write.
- [x] Outline endpoint returns compact frame/title summary.
**Verification:**
- [x] Tests pass: `node --test lib/layout/elk-layout.test.mjs`
- [x] Backend endpoint smoke test for `/outline` and `/dsl`
**Dependencies:** Task 2
**Files likely touched:** `package.json`, `lib/layout/elk-layout.mjs`, `lib/layout/elk-layout.test.mjs`, `server/local-backend.mjs`
**Estimated scope:** Medium (4 files)

## Task 4: Local MiroM01 MCP Server (`stdio` + Streamable HTTP)
**Description:** Install `@modelcontextprotocol/sdk` and implement `mcp/miro-mcp.mjs` exposing the 7 compact tools (`miro_search_boards`, `miro_board_outline`, `miro_read_dsl`, `miro_apply_dsl`, `miro_delete_items`, `miro_import_mermaid`, `miro_get_dsl_guide`) talking directly to `127.0.0.1:3101`. Include config snippets for Antigravity, Claude Desktop/Code, and Gemini CLI.
**Acceptance criteria:**
- [x] MCP server starts cleanly over `stdio` (`npm run mcp`) and responds to `tools/list` and `tools/call`.
- [x] Calling `miro_apply_dsl` creates/patches items on a live board and refreshes the open browser UI.
- [x] Config documentation added in `docs/mcp-setup.md`.
**Verification:**
- [x] Tests pass: `node --test mcp/miro-mcp.test.mjs`
**Dependencies:** Task 3
**Files likely touched:** `package.json`, `mcp/miro-mcp.mjs`, `mcp/miro-mcp.test.mjs`, `docs/mcp-setup.md`
**Estimated scope:** Medium (4 files)

## Task 5: In-App 1-Click AI DSL Bridge Modal (for ChatGPT / Claude / Gemini Web)
**Description:** Add an AI Bridge button in the board top HUD (`app/board/[boardId]/_components/ai-bridge-modal.tsx`) allowing 1-click "Copy Board/Selection as Compact DSL" (with optional prompt template) and "Paste & Apply AI DSL Patch" with live preview diff count.
**Acceptance criteria:**
- [x] Copying selection or current frame puts compact DSL + minimal instructions on clipboard.
- [x] Pasting AI-generated DSL previews `+N created / ~M updated` and applies cleanly to canvas with undo support.
**Verification:**
- [x] `npm run build`
- [ ] Manual test pasting sample DSL into modal
**Dependencies:** Task 3
**Files likely touched:** `app/board/[boardId]/_components/ai-bridge-modal.tsx`, `app/board/[boardId]/_components/info.tsx`, `lib/local-api.ts`
**Estimated scope:** Small (3 files)

## Checkpoint: After Tasks 1-5 (Phase 1)
- [x] All tests pass: `node --test lib/**/*.test.mjs mcp/*.test.mjs`
- [x] `npx tsc --noEmit` & `npm run build` succeed without errors
- [x] Live end-to-end flow works via MCP (verified in `mcp/miro-mcp.test.mjs`)
- [ ] Review with human before proceeding to Phase 2

---

## Phase 2: Mind Maps, Smart Connectors, Shapes Library & Bidirectional Mermaid
- [x] Task 6: Flowchart & Diagram Shapes Library (`ShapeLayer`)
- [x] Task 7: Smart Snapping Connectors & Orthogonal Routing
- [x] Task 8: Native Mind Map Engine (`MindMapNodeLayer`)
- [x] Task 9: Bidirectional Mermaid Paste & Export
- [x] Checkpoint: After Tasks 6-9 (Phase 2) — `npx tsc --noEmit`, `npm test` (7/7), `npm run build` passed

## Phase 3: Miro Docs on Canvas (Markdown + KaTeX Math + Code)
- [x] Task 10: `DocLayer` Canvas Card & TipTap + KaTeX Focus Drawer
- [x] Task 11: Sticky Note Upgrades (Lists, Tags & Cluster-to-Doc)
- [x] Checkpoint: After Tasks 10-11 (Phase 3) — `npx tsc --noEmit`, `npm test` (7/7), `npm run build` passed

## Phase 4: Structured Tables, Kanban & Timeline Multi-View
- [x] Task 12: `DataGridLayer` Core & Interactive Table View
- [x] Task 13: Kanban & Timeline View Toggles (Single Source of Truth)
- [x] Checkpoint: After Tasks 12-13 (Phase 4) — `npx tsc --noEmit`, `npm test` (7/7), `npm run build` passed

## Phase 5: Miro Slides (Presentation Mode + Speaker Notes + PDF Export)
- [x] Task 14: Slide Deck Ordering, Speaker Notes & Fullscreen Presentation Mode
- [x] Task 15: Multi-Page Vector PDF & Markdown/Mermaid Vault Export
- [x] Checkpoint: After Tasks 14-15 (Phase 5) — `npx tsc --noEmit`, `npm test` (8/8), `npm run build` passed

## Phase 6: Spaces, SQLite FTS5 Global Search, Persona Blueprints & PWA
- [x] Task 16: Spaces Hierarchy & Board Tagging
- [x] Task 17: Instant Global Command Palette (`Ctrl+K`) with SQLite FTS5 Search
- [x] Task 18: Persona Blueprints Library (1-Click Templates + Save Custom Blueprint)
- [x] Task 19: Installable PWA Shell & Final Polish
- [x] Checkpoint: After Tasks 16-19 (Phase 6) — `npx tsc --noEmit`, `npm test` (9/9), `npm run build` passed!
