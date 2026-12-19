# Miro M01 v3 — Unified Spatial Thinking OS Plan

Official product name: **Miro M01**  
Vision: One unified local-first workspace combining creative studio pinboards (Milanote), structured diagramming & multi-view systems (Miro), and token-efficient AI orchestration (`MiroM01-DSL` + MCP + `elkjs`).

---

## Phase A — Official Miro M01 Identity, Canvas Ergonomics, Context Menu, Arrange/Snap/Group, Viewport Culling & LOD
- [x] A1: Official **Miro M01** branding across UI, metadata, PWA manifest, and package metadata
- [x] A2: Schema extensions (`groupId`, `labels`, `NoteLayer.variant`/`accentStyle`) + Note Studio Card variant
- [x] A3: Pure `lib/canvas-arrange.mjs` module + `lib/canvas-arrange.test.mjs` unit tests
- [x] A4: Smart Snap Guides, Floating Context Menu, Drag-from-Toolbar, Double-Click Studio Card, Align/Distribute, Group/Ungroup, Convert Note → Doc, updated Shortcuts modal
- [x] A5: Viewport Culling + `< 35%` Zoom LOD shells for `DocLayerView` and `DataGridView`
- [x] Checkpoint A: `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` all pass

## Phase B — Nested Sub-Boards (`BoardPortal`) + Stacking Columns (`Column`)
- [ ] B1: SQLite schema migration (`boards.parent_board_id`, `icon`, `accent_color`) + `/api/boards/:id/ancestors` & `/api/boards/:id/children`
- [ ] B2: `BoardPortalLayer` (`LayerType.BoardPortal = 12`) + Breadcrumbs + `Ctrl+U` parent navigation
- [ ] B3: `ColumnLayer` (`LayerType.Column = 13`) with drag-in/out stacking, collapse, Convert Column → Sub-Board
- [ ] B4: DSL, MCP, and FTS5 support for `board` and `column`
- [ ] Checkpoint B: Tests, typecheck, lint, build & live browser check

## Phase C — Creative Studio Cards (`Checklist`, `Bookmark/Media`, `Swatch`, `Comment`) + `+ Studio` Flyout
- [ ] C1: `ChecklistLayer` (`LayerType.Checklist = 14`)
- [ ] C2: `BookmarkLayer` (`LayerType.Bookmark = 15`) + SSRF-safe `/api/unfurl` + local media/file upload support
- [ ] C3: `SwatchLayer` (`LayerType.Swatch = 16`) + client-side image palette extraction
- [ ] C4: `CommentLayer` (`LayerType.Comment = 17`)
- [ ] C5: `+ Studio` flyout in Toolbar + DSL/MCP/FTS5 integration
- [ ] Checkpoint C: Tests, typecheck, lint, build & live browser check

## Phase D — Unsorted Staging Inbox, Formula-Upgraded DataGrid & Drawing Polish
- [ ] D1: `unsorted_items` SQLite table + API + collapsible Unsorted Drawer (`Ctrl+\`, `Alt+\``)
- [ ] D2: `DataGridLayer` `number`/`currency`/`percent` types + safe zero-`eval` formula engine (`=SUM/AVG/COUNT`)
- [ ] D3: Pen floating pill (stroke widths `2/4/8/16px`, highlighter opacity, eraser mode)
- [ ] Checkpoint D: Tests, typecheck, lint, build & live browser check

## Phase E — Persona Blueprints Expansion, Empty-Board Quick Picker & Recursive Export
- [ ] E1: Expand built-in blueprints to 28+ curated templates across 8 collections
- [ ] E2: Empty-board quick blueprint picker with `Keep example content` toggle
- [ ] E3: Focus Board Presentation mode + recursive `Include Sub-boards` Markdown export + Assets ZIP endpoint
- [ ] Checkpoint E: Final end-to-end verification
