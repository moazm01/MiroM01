# MiroM01 v2 — Implementation Plan

## Overview
Evolve MiroM01 (`v1.0.0`, Next.js 16 + React 19 + Node 22 `node:sqlite` WAL + `ws`) into a complete local-first AI Innovation Workspace matching Miro's 2025–2026 suite for 5 personal workflows (Student, Scholar, Entrepreneur, Leader/Thinker, Content Creator), powered by a token-efficient 7-tool MCP Server + Compact Semantic DSL (`MiroM01-DSL`) + server-side `elkjs` auto-layout + 1-click Copy/Paste AI Bridge.

## Architecture Decisions
- **Canvas Engine**: Keep MiroM01's custom SVG + `node:sqlite` engine and plug in focused MIT libraries (`elkjs`, `mermaid`, `TipTap`, `KaTeX`, `@tanstack/react-table`, `@modelcontextprotocol/sdk`).
- **Token-Efficient AI Bridge**: Local MCP Server (`stdio` + Streamable HTTP) using `MiroM01-DSL` + server-side `elkjs` auto-layout + 1-click Copy/Paste DSL Bridge modal in the board UI for standalone web chats.
- **V2 Feature Pillars**: (1) Mind Maps + Smart Connectors + Shapes + Bidirectional Mermaid, (2) Canvas Docs (Markdown + KaTeX + Code), (3) DataGrid (Table/Kanban/Timeline single dataset), (4) Slides Presentation Mode + PDF/Markdown export, (5) Spaces + SQLite FTS5 Global Search + Persona Blueprints + PWA.
- **Build Sequence**: Phase 1 (Foundation + MCP/DSL Engine) first, followed by vertical phases 2–6 with checkpoints after each phase.

## Task List

### Phase 1: Foundation + Token-Efficient MCP Server & AI Bridge
- [x] Task 1: Schema v2 Types & Backward-Compatible SQLite Migration
- [x] Task 2: `MiroM01-DSL` Parser, Serializer & Delta Differ
- [x] Task 3: Server-Side `elkjs` Auto-Layout Engine + Backend DSL Endpoints
- [x] Task 4: Local MiroM01 MCP Server (`stdio` + Streamable HTTP)
- [x] Task 5: In-App 1-Click AI DSL Bridge Modal (for ChatGPT / Claude / Gemini Web)
- [x] Checkpoint: Phase 1 Complete (awaiting human review before Phase 2)

### Phase 2: Mind Maps, Smart Connectors, Shapes Library & Bidirectional Mermaid
- [x] Task 6: Flowchart & Diagram Shapes Library (`ShapeLayer`)
- [x] Task 7: Smart Snapping Connectors & Orthogonal Routing
- [x] Task 8: Native Mind Map Engine (`MindMapNodeLayer`)
- [x] Task 9: Bidirectional Mermaid Paste & Export
- [x] Checkpoint: Phase 2 Complete (awaiting human review before Phase 3)

### Phase 3: Miro Docs on Canvas (Markdown + KaTeX Math + Code)
- [x] Task 10: `DocLayer` Canvas Card & TipTap + KaTeX Focus Drawer
- [x] Task 11: Sticky Note Upgrades (Lists, Tags & Cluster-to-Doc)
- [x] Checkpoint: Phase 3 Complete (awaiting human review before Phase 4)

### Phase 4: Structured Tables, Kanban & Timeline Multi-View
- [x] Task 12: `DataGridLayer` Core & Interactive Table View
- [x] Task 13: Kanban & Timeline View Toggles (Single Source of Truth)
- [x] Checkpoint: Phase 4 Complete (awaiting human review before Phase 5)

### Phase 5: Miro Slides (Presentation Mode + Speaker Notes + PDF Export)
- [x] Task 14: Slide Deck Ordering, Speaker Notes & Fullscreen Presentation Mode
- [x] Task 15: Multi-Page Vector PDF & Markdown/Mermaid Vault Export
- [x] Checkpoint: Phase 5 Complete (awaiting human review before Phase 6)

### Phase 6: Spaces, SQLite FTS5 Global Search, Persona Blueprints & PWA
- [x] Task 16: Spaces Hierarchy & Board Tagging
- [x] Task 17: Instant Global Command Palette (`Ctrl+K`) with SQLite FTS5 Search
- [x] Task 18: Persona Blueprints Library (1-Click Templates + Save Custom Blueprint)
- [x] Task 19: Installable PWA Shell & Final Polish
- [x] Checkpoint: Phase 6 Complete — MiroM01 v2 Complete!

## Risks and Mitigations
- **SVG DOM slowdowns with Docs/Tables**: Render heavy `<foreignObject>` editors with viewport culling and lightweight previews when zoomed out (`< 40%`).
- **SQLite migration safety**: Trigger automatic `VACUUM INTO` backup before migrations; keep `board_states` JSON 100% backward-compatible with `LayerType 0..7`.
- **LLM malformed DSL**: Keep DSL minimal and forgiving with line-level error hints; lazy-load syntax guides via `miro_get_dsl_guide`.
