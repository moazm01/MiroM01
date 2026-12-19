import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { URL } from "node:url";
import { WebSocketServer } from "ws";
import { BUILTIN_BLUEPRINTS } from "../lib/blueprints/builtin.mjs";
import { applyDslToState } from "../lib/dsl/differ.mjs";
import { buildBoardOutline, serializeDsl } from "../lib/dsl/serializer.mjs";
import { runElkAutoLayout } from "../lib/layout/elk-layout.mjs";

const HOST = process.env.MIRO_BACKEND_HOST || process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.MIRO_BACKEND_PORT || 3101);
const APP_VERSION = process.env.APP_VERSION || "dev";
const CHAOS_ERROR_RATE = Number(process.env.CHAOS_ERROR_RATE || 0);
const CHAOS_READY_FAIL = process.env.CHAOS_READY_FAIL === "1";
const METRICS_TOKEN = process.env.METRICS_TOKEN || "";
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);
const ALLOW_ANY_ORIGIN = ALLOWED_ORIGINS.has("*");
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(
  process.env.MIRO_DATA_DIR || path.join(ROOT_DIR, "data"),
);
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const ASSETS_DIR = path.join(DATA_DIR, "assets");
const DB_PATH = path.join(DATA_DIR, "miro.db");

const MAX_LAYERS = 5000;
const MAX_BODY_BYTES = 12 * 1024 * 1024;
const MAX_ASSET_BYTES = 6 * 1024 * 1024;
const MAX_BACKUPS = 15;
const BACKUP_INTERVAL_MS = 10 * 60 * 1000;

const PLACEHOLDER_IMAGES = [
  "/placeholders/1.svg",
  "/placeholders/2.svg",
  "/placeholders/3.svg",
  "/placeholders/4.svg",
  "/placeholders/5.svg",
  "/placeholders/6.svg",
  "/placeholders/7.svg",
  "/placeholders/8.svg",
  "/placeholders/9.svg",
  "/placeholders/10.svg",
];

const WORKSPACE_COLORS = [
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#DB2777",
  "#0891B2",
];

const VALID_PALETTES = new Set([
  "classic",
  "warm",
  "midnight",
  "blueprint",
  "chalkboard",
]);
const VALID_PATTERNS = new Set(["dots", "grid", "plain"]);
const VALID_UI_THEMES = new Set(["light", "dark", "system"]);
const VALID_WHEEL_MODES = new Set(["zoom", "pan"]);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });
fs.mkdirSync(ASSETS_DIR, { recursive: true });

function configureDb(database) {
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec("PRAGMA synchronous = FULL;");
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec("PRAGMA busy_timeout = 5000;");
}

function listBackupsDesc() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.startsWith("miro-") && name.endsWith(".db"))
    .sort()
    .reverse()
    .map((name) => path.join(BACKUP_DIR, name));
}

function openHealthyDatabase() {
  let database = new DatabaseSync(DB_PATH);
  configureDb(database);

  const check = database.prepare("PRAGMA quick_check;").get();
  if (check?.quick_check !== "ok") {
    console.error("[db] Integrity check failed:", check);
    database.close();
    const backups = listBackupsDesc();
    let restored = false;
    for (const backupPath of backups) {
      try {
        const testDb = new DatabaseSync(backupPath);
        const testCheck = testDb.prepare("PRAGMA quick_check;").get();
        testDb.close();
        if (testCheck?.quick_check === "ok") {
          const corruptPath = path.join(
            DATA_DIR,
            `miro.db.corrupt-${Date.now()}`,
          );
          if (fs.existsSync(DB_PATH)) fs.renameSync(DB_PATH, corruptPath);
          for (const suffix of ["-wal", "-shm"]) {
            if (fs.existsSync(DB_PATH + suffix)) fs.unlinkSync(DB_PATH + suffix);
          }
          fs.copyFileSync(backupPath, DB_PATH);
          console.warn(`[db] Restored healthy backup from ${backupPath}`);
          restored = true;
          break;
        }
      } catch {
        // try older backup
      }
    }
    if (!restored) {
      throw new Error(
        "Database failed integrity check and no healthy backup was found.",
      );
    }
    database = new DatabaseSync(DB_PATH);
    configureDb(database);
  }
  return database;
}

const db = openHealthyDatabase();

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS boards (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    author_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    image_url TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_boards_org_updated ON boards(org_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS favourites (
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, board_id)
  );

  CREATE INDEX IF NOT EXISTS idx_fav_user_org ON favourites(user_id, org_id);

  CREATE TABLE IF NOT EXISTS board_states (
    board_id TEXT PRIMARY KEY REFERENCES boards(id) ON DELETE CASCADE,
    layers_json TEXT NOT NULL,
    layer_ids_json TEXT NOT NULL,
    camera_json TEXT NOT NULL DEFAULT '{"x":0,"y":0,"zoom":1}',
    board_theme TEXT NOT NULL DEFAULT 'classic',
    board_pattern TEXT NOT NULL DEFAULT 'dots',
    version INTEGER NOT NULL DEFAULT 1,
    checksum TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS deleted_boards (
    id TEXT PRIMARY KEY,
    board_json TEXT NOT NULL,
    state_json TEXT NOT NULL,
    deleted_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS session_state (
    id TEXT PRIMARY KEY,
    active_user_id TEXT NOT NULL,
    active_workspace_id TEXT NOT NULL,
    last_route TEXT NOT NULL DEFAULT '/',
    ui_theme TEXT NOT NULL DEFAULT 'dark',
    default_board_theme TEXT NOT NULL DEFAULT 'classic',
    default_board_pattern TEXT NOT NULL DEFAULT 'dots',
    wheel_mode TEXT NOT NULL DEFAULT 'zoom',
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS spaces (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    parent_space_id TEXT REFERENCES spaces(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'folder',
    color TEXT NOT NULL DEFAULT '#2563EB',
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_spaces_ws ON spaces(workspace_id, created_at ASC);

  CREATE TABLE IF NOT EXISTS templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    persona TEXT NOT NULL DEFAULT 'custom',
    category TEXT NOT NULL DEFAULT 'General',
    description TEXT NOT NULL DEFAULT '',
    dsl_content TEXT NOT NULL,
    is_builtin INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE VIRTUAL TABLE IF NOT EXISTS board_search_fts USING fts5(
    board_id UNINDEXED,
    org_id UNINDEXED,
    title,
    tags,
    content
  );
`);

// Safe migrations for existing v0.1 / v1.0 databases
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table});`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

ensureColumn(
  "board_states",
  "camera_json",
  `TEXT NOT NULL DEFAULT '{"x":0,"y":0,"zoom":1}'`,
);
ensureColumn("board_states", "board_theme", `TEXT NOT NULL DEFAULT 'classic'`);
ensureColumn("board_states", "board_pattern", `TEXT NOT NULL DEFAULT 'dots'`);
ensureColumn(
  "boards",
  "space_id",
  "TEXT REFERENCES spaces(id) ON DELETE SET NULL",
);
ensureColumn("boards", "tags_json", "TEXT NOT NULL DEFAULT '[]'");

// Seed defaults
const userCount = db.prepare("SELECT COUNT(*) AS count FROM users").get();
if (!userCount || userCount.count === 0) {
  db.prepare(
    "INSERT INTO users (id, name, color, created_at) VALUES (?, ?, ?, ?)",
  ).run("local-owner", "You", "#2563EB", Date.now());
}

const wsCount = db.prepare("SELECT COUNT(*) AS count FROM workspaces").get();
if (!wsCount || wsCount.count === 0) {
  db.prepare(
    "INSERT INTO workspaces (id, name, color, created_at) VALUES (?, ?, ?, ?)",
  ).run("ws_default", "Personal Studio", WORKSPACE_COLORS[0], Date.now());
}

const firstUser = db
  .prepare("SELECT id FROM users ORDER BY created_at ASC LIMIT 1")
  .get();
const firstWs = db
  .prepare("SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1")
  .get();

const sessRow = db
  .prepare("SELECT * FROM session_state WHERE id = 'default'")
  .get();
if (!sessRow) {
  db.prepare(
    `INSERT INTO session_state (
      id, active_user_id, active_workspace_id, last_route,
      ui_theme, default_board_theme, default_board_pattern, wheel_mode, updated_at
    ) VALUES ('default', ?, ?, '/', 'dark', 'classic', 'dots', 'zoom', ?)`,
  ).run(firstUser.id, firstWs.id, Date.now());
}

let dirtySinceBackup = false;
let lastBackupAt = null;

function createSnapshotBackup(reason = "auto") {
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const dest = path.join(BACKUP_DIR, `miro-${stamp}-${reason}.db`);
    const escaped = dest.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}';`);
    lastBackupAt = Date.now();
    dirtySinceBackup = false;

    const backups = listBackupsDesc();
    for (const oldPath of backups.slice(MAX_BACKUPS)) {
      try {
        fs.unlinkSync(oldPath);
      } catch {
        // ignore cleanup error
      }
    }
    return dest;
  } catch (err) {
    console.error("[backup] Snapshot failed:", err);
    return null;
  }
}

createSnapshotBackup("startup");

function clampColorChannel(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function sanitizeCamera(raw) {
  if (!raw || typeof raw !== "object") return { x: 0, y: 0, zoom: 1 };
  const x = Number.isFinite(raw.x) ? raw.x : 0;
  const y = Number.isFinite(raw.y) ? raw.y : 0;
  const zoom = Number.isFinite(raw.zoom)
    ? Math.max(0.15, Math.min(4, raw.zoom))
    : 1;
  return { x, y, zoom };
}

const VALID_SHAPE_KINDS = new Set([
  "diamond",
  "roundedRect",
  "cylinder",
  "parallelogram",
  "hexagon",
  "cloud",
  "actor",
]);
const VALID_BORDER_STYLES = new Set(["solid", "dashed", "dotted"]);
const VALID_GRID_VIEWS = new Set(["table", "kanban", "timeline"]);
const VALID_COL_TYPES = new Set([
  "text",
  "select",
  "priority",
  "date",
  "checkbox",
  "link",
]);

function extractSearchableText(layers) {
  if (!layers || typeof layers !== "object") return "";
  const parts = [];
  for (const layer of Object.values(layers)) {
    if (!layer || typeof layer !== "object") continue;
    if (typeof layer.value === "string" && layer.value.trim()) {
      parts.push(layer.value.trim());
    }
    if (typeof layer.label === "string" && layer.label.trim()) {
      parts.push(layer.label.trim());
    }
    if (typeof layer.title === "string" && layer.title.trim()) {
      parts.push(layer.title.trim());
    }
    if (typeof layer.markdown === "string" && layer.markdown.trim()) {
      parts.push(layer.markdown.trim());
    }
    if (typeof layer.speakerNotes === "string" && layer.speakerNotes.trim()) {
      parts.push(layer.speakerNotes.trim());
    }
    if (Array.isArray(layer.tags)) {
      parts.push(layer.tags.join(" "));
    }
    if (Array.isArray(layer.rows)) {
      for (const row of layer.rows) {
        if (row && row.cells && typeof row.cells === "object") {
          for (const val of Object.values(row.cells)) {
            if (typeof val === "string" && val.trim()) parts.push(val.trim());
          }
        }
      }
    }
  }
  return parts.join("\n").slice(0, 200000);
}

function findMatchingLayerInBoard(boardId, query) {
  if (!query || !query.trim()) return null;
  const q = query.trim().toLowerCase();
  const room = rooms.get(boardId);
  let layers = room?.layers;
  if (!layers) {
    const row = db
      .prepare("SELECT layers_json FROM board_states WHERE board_id = ?")
      .get(boardId);
    if (!row?.layers_json) return null;
    try {
      layers = JSON.parse(row.layers_json);
    } catch {
      return null;
    }
  }
  for (const [layerId, l] of Object.entries(layers || {})) {
    if (!l || typeof l !== "object") continue;
    const label = l.title || l.value || l.label || "";
    const hay = [
      label,
      l.markdown || "",
      l.speakerNotes || "",
      Array.isArray(l.tags) ? l.tags.join(" ") : "",
      Array.isArray(l.rows)
        ? l.rows.map((r) => Object.values(r.cells || {}).join(" ")).join(" ")
        : "",
    ]
      .join(" ")
      .toLowerCase();
    if (hay.includes(q)) {
      return {
        layerId,
        label: String(label || "Matched item").slice(0, 60),
      };
    }
  }
  return null;
}

function upsertBoardSearchFts(boardId, layersOverride = null) {
  try {
    const board = db
      .prepare("SELECT id, org_id, title, tags_json FROM boards WHERE id = ?")
      .get(boardId);
    db.prepare("DELETE FROM board_search_fts WHERE board_id = ?").run(boardId);
    if (!board) return;

    let layers = layersOverride;
    if (!layers) {
      const state = db
        .prepare("SELECT layers_json FROM board_states WHERE board_id = ?")
        .get(boardId);
      if (state?.layers_json) {
        try {
          layers = JSON.parse(state.layers_json);
        } catch {
          layers = {};
        }
      }
    }
    let tagsText = "";
    try {
      const parsed = JSON.parse(board.tags_json || "[]");
      if (Array.isArray(parsed)) tagsText = parsed.join(" ");
    } catch {
      tagsText = "";
    }
    const content = extractSearchableText(layers);
    db.prepare(
      "INSERT INTO board_search_fts (board_id, org_id, title, tags, content) VALUES (?, ?, ?, ?, ?)",
    ).run(board.id, board.org_id, board.title || "", tagsText, content);
  } catch (err) {
    console.error("[fts] Index update failed:", err);
  }
}

// Backfill FTS index for any existing boards missing from board_search_fts
{
  const missingBoards = db
    .prepare(
      `SELECT b.id FROM boards b
       WHERE NOT EXISTS (SELECT 1 FROM board_search_fts f WHERE f.board_id = b.id)`,
    )
    .all();
  for (const row of missingBoards) {
    upsertBoardSearchFts(row.id);
  }
}

// Seed / refresh built-in Persona Blueprints
{
  const now = Date.now();
  const stmt = db.prepare(
    `INSERT INTO templates (id, name, persona, category, description, dsl_content, is_builtin, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       persona = excluded.persona,
       category = excluded.category,
       description = excluded.description,
       dsl_content = excluded.dsl_content`,
  );
  for (const bp of BUILTIN_BLUEPRINTS) {
    stmt.run(
      bp.id,
      bp.name,
      bp.persona,
      bp.category,
      bp.description,
      bp.dslContent,
      now,
    );
  }
}

function sanitizeLayer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const type = Number(raw.type);
  if (!Number.isInteger(type) || type < 0 || type > 11) return null;

  const x = Number.isFinite(raw.x) ? raw.x : 0;
  const y = Number.isFinite(raw.y) ? raw.y : 0;
  const width = Number.isFinite(raw.width) ? Math.max(0, raw.width) : 100;
  const height = Number.isFinite(raw.height) ? Math.max(0, raw.height) : 100;

  const fill =
    raw.fill && typeof raw.fill === "object"
      ? {
          r: clampColorChannel(raw.fill.r),
          g: clampColorChannel(raw.fill.g),
          b: clampColorChannel(raw.fill.b),
        }
      : { r: 0, g: 0, b: 0 };

  const clean = { type, x, y, width, height, fill };

  if (typeof raw.value === "string") {
    clean.value = raw.value.slice(0, 50000);
  }
  if (typeof raw.locked === "boolean") {
    clean.locked = raw.locked;
  }
  if (Number.isFinite(raw.fontSize)) {
    clean.fontSize = Math.max(8, Math.min(128, raw.fontSize));
  }
  if (
    raw.textAlign === "left" ||
    raw.textAlign === "center" ||
    raw.textAlign === "right"
  ) {
    clean.textAlign = raw.textAlign;
  }
  if (Number.isFinite(raw.strokeWidth)) {
    clean.strokeWidth = Math.max(1, Math.min(24, raw.strokeWidth));
  }
  if (Number.isFinite(raw.opacity)) {
    clean.opacity = Math.max(0.1, Math.min(1, raw.opacity));
  }
  if (typeof raw.shortId === "string" && raw.shortId.trim()) {
    clean.shortId = raw.shortId.trim().slice(0, 48);
  }
  if (typeof raw.frameId === "string" && raw.frameId.trim()) {
    clean.frameId = raw.frameId.trim().slice(0, 128);
  }

  if (type === 2) {
    if (!Array.isArray(raw.points) || raw.points.length < 2) return null;
    const pts = [];
    for (const pt of raw.points) {
      if (
        Array.isArray(pt) &&
        pt.length >= 2 &&
        Number.isFinite(pt[0]) &&
        Number.isFinite(pt[1])
      ) {
        const pressure = Number.isFinite(pt[2]) ? pt[2] : 0.5;
        pts.push([pt[0], pt[1], pressure]);
      }
    }
    if (pts.length < 2) return null;
    clean.points = pts;
  }

  if (type === 4 && Array.isArray(raw.tags)) {
    clean.tags = raw.tags
      .filter((t) => typeof t === "string" && t.trim())
      .slice(0, 8)
      .map((t) => t.trim().slice(0, 24));
  }

  if (type === 5) {
    clean.flipX = Boolean(raw.flipX);
    clean.flipY = Boolean(raw.flipY);
    clean.arrowStyle =
      raw.arrowStyle === "curved" || raw.arrowStyle === "elbow"
        ? raw.arrowStyle
        : "straight";
    clean.startHead = Boolean(raw.startHead);
    clean.endHead = raw.endHead !== false;
    if (typeof raw.startBindingId === "string") {
      clean.startBindingId = raw.startBindingId.slice(0, 128);
    }
    if (typeof raw.endBindingId === "string") {
      clean.endBindingId = raw.endBindingId.slice(0, 128);
    }
    if (typeof raw.label === "string" && raw.label.trim()) {
      clean.label = raw.label.slice(0, 200);
    }
  }

  if (type === 6) {
    if (typeof raw.speakerNotes === "string") {
      clean.speakerNotes = raw.speakerNotes.slice(0, 10000);
    }
    if (Number.isFinite(raw.slideOrder)) {
      clean.slideOrder = Math.max(0, Math.round(raw.slideOrder));
    }
  }

  if (type === 7) {
    if (
      typeof raw.src !== "string" ||
      !/^\/api\/assets\/[a-zA-Z0-9_.-]+$/.test(raw.src)
    ) {
      return null;
    }
    clean.src = raw.src;
  }

  if (type === 8) {
    clean.shapeKind = VALID_SHAPE_KINDS.has(raw.shapeKind)
      ? raw.shapeKind
      : "roundedRect";
    if (VALID_BORDER_STYLES.has(raw.borderStyle)) {
      clean.borderStyle = raw.borderStyle;
    }
  }

  if (type === 9) {
    clean.rootId =
      typeof raw.rootId === "string" && raw.rootId.trim()
        ? raw.rootId.slice(0, 128)
        : "root";
    if (typeof raw.parentId === "string" && raw.parentId.trim()) {
      clean.parentId = raw.parentId.slice(0, 128);
    }
    if (typeof raw.collapsed === "boolean") {
      clean.collapsed = raw.collapsed;
    }
    if (raw.side === "left" || raw.side === "right") {
      clean.side = raw.side;
    }
    if (raw.branchColor && typeof raw.branchColor === "object") {
      clean.branchColor = {
        r: clampColorChannel(raw.branchColor.r),
        g: clampColorChannel(raw.branchColor.g),
        b: clampColorChannel(raw.branchColor.b),
      };
    }
  }

  if (type === 10) {
    clean.title =
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.slice(0, 200)
        : "Untitled Doc";
    clean.markdown =
      typeof raw.markdown === "string" ? raw.markdown.slice(0, 100000) : "";
    clean.previewMode =
      raw.previewMode === "expanded" ? "expanded" : "card";
  }

  if (type === 11) {
    clean.title =
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.slice(0, 200)
        : "Untitled Table";
    clean.activeView = VALID_GRID_VIEWS.has(raw.activeView)
      ? raw.activeView
      : "table";
    const cols = Array.isArray(raw.columns) ? raw.columns.slice(0, 30) : [];
    clean.columns = cols
      .filter((c) => c && typeof c === "object" && typeof c.id === "string")
      .map((c) => ({
        id: c.id.slice(0, 64),
        name:
          typeof c.name === "string" && c.name.trim()
            ? c.name.slice(0, 80)
            : c.id.slice(0, 80),
        type: VALID_COL_TYPES.has(c.type) ? c.type : "text",
        ...(Array.isArray(c.options)
          ? {
              options: c.options
                .filter((o) => typeof o === "string")
                .slice(0, 20)
                .map((o) => o.slice(0, 40)),
            }
          : {}),
        ...(Number.isFinite(c.width)
          ? { width: Math.max(60, Math.min(600, c.width)) }
          : {}),
      }));

    const rows = Array.isArray(raw.rows) ? raw.rows.slice(0, 500) : [];
    clean.rows = rows
      .filter((r) => r && typeof r === "object" && typeof r.id === "string")
      .map((r) => {
        const cells = {};
        if (r.cells && typeof r.cells === "object") {
          for (const [k, v] of Object.entries(r.cells)) {
            if (typeof k !== "string") continue;
            if (typeof v === "boolean") cells[k.slice(0, 64)] = v;
            else if (typeof v === "string")
              cells[k.slice(0, 64)] = v.slice(0, 2000);
          }
        }
        return { id: r.id.slice(0, 64), cells };
      });

    if (typeof raw.groupByColumnId === "string" && raw.groupByColumnId.trim()) {
      clean.groupByColumnId = raw.groupByColumnId.slice(0, 64);
    }
    if (typeof raw.dateColumnId === "string" && raw.dateColumnId.trim()) {
      clean.dateColumnId = raw.dateColumnId.slice(0, 64);
    }
    if (typeof raw.endDateColumnId === "string" && raw.endDateColumnId.trim()) {
      clean.endDateColumnId = raw.endDateColumnId.slice(0, 64);
    }
  }

  return clean;
}

function sanitizeAndValidateState(rawLayers, rawLayerIds) {
  const inputLayers =
    rawLayers && typeof rawLayers === "object" && !Array.isArray(rawLayers)
      ? rawLayers
      : {};
  const inputIds = Array.isArray(rawLayerIds) ? rawLayerIds : [];

  const layers = {};
  for (const [id, layer] of Object.entries(inputLayers)) {
    if (typeof id !== "string" || !id || id.length > 128) continue;
    if (Object.keys(layers).length >= MAX_LAYERS) break;
    const clean = sanitizeLayer(layer);
    if (clean) layers[id] = clean;
  }

  const seen = new Set();
  const layerIds = [];
  for (const id of inputIds) {
    if (typeof id === "string" && layers[id] && !seen.has(id)) {
      seen.add(id);
      layerIds.push(id);
    }
  }
  for (const id of Object.keys(layers)) {
    if (!seen.has(id)) {
      seen.add(id);
      layerIds.push(id);
    }
  }

  // Keep frames behind non-frame layers if accidentally pushed at end? No, user can control z-order explicitly!
  const layersJson = JSON.stringify(layers);
  const layerIdsJson = JSON.stringify(layerIds);
  const checksum = crypto
    .createHash("sha256")
    .update(layerIdsJson)
    .update("|")
    .update(layersJson)
    .digest("hex");

  return { layers, layerIds, layersJson, layerIdsJson, checksum };
}

function getSessionState() {
  let row = db
    .prepare("SELECT * FROM session_state WHERE id = 'default'")
    .get();
  if (!row) {
    const u = db
      .prepare("SELECT id FROM users ORDER BY created_at ASC LIMIT 1")
      .get();
    const w = db
      .prepare("SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1")
      .get();
    db.prepare(
      `INSERT INTO session_state (
        id, active_user_id, active_workspace_id, last_route,
        ui_theme, default_board_theme, default_board_pattern, wheel_mode, updated_at
      ) VALUES ('default', ?, ?, '/', 'dark', 'classic', 'dots', 'zoom', ?)`,
    ).run(u.id, w.id, Date.now());
    row = db.prepare("SELECT * FROM session_state WHERE id = 'default'").get();
  }

  // Ensure referenced user & workspace exist
  const userExists = db
    .prepare("SELECT id FROM users WHERE id = ?")
    .get(row.active_user_id);
  const wsExists = db
    .prepare("SELECT id FROM workspaces WHERE id = ?")
    .get(row.active_workspace_id);

  let activeUserId = row.active_user_id;
  let activeWorkspaceId = row.active_workspace_id;

  if (!userExists) {
    const fallback = db
      .prepare("SELECT id FROM users ORDER BY created_at ASC LIMIT 1")
      .get();
    activeUserId = fallback.id;
  }
  if (!wsExists) {
    const fallback = db
      .prepare("SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1")
      .get();
    activeWorkspaceId = fallback.id;
  }

  let lastRoute = row.last_route || "/";
  if (lastRoute.startsWith("/board/")) {
    const bId = lastRoute.slice("/board/".length).split("?")[0];
    const board = db.prepare("SELECT id FROM boards WHERE id = ?").get(bId);
    if (!board) lastRoute = "/";
  }

  return {
    activeUserId,
    activeWorkspaceId,
    lastRoute,
    uiTheme: row.ui_theme || "dark",
    defaultBoardTheme: row.default_board_theme || "classic",
    defaultBoardPattern: row.default_board_pattern || "dots",
    wheelMode: row.wheel_mode || "zoom",
    updatedAt: row.updated_at,
  };
}

function getOrCreateBoardState(boardId) {
  const row = db
    .prepare(
      `SELECT board_id, layers_json, layer_ids_json, camera_json,
              board_theme, board_pattern, version, checksum, updated_at
       FROM board_states WHERE board_id = ?`,
    )
    .get(boardId);

  if (row) {
    try {
      const parsedLayers = JSON.parse(row.layers_json);
      const parsedIds = JSON.parse(row.layer_ids_json);
      let camera = { x: 0, y: 0, zoom: 1 };
      try {
        camera = sanitizeCamera(JSON.parse(row.camera_json || "{}"));
      } catch {
        // default camera
      }
      return {
        boardId,
        layers: parsedLayers,
        layerIds: parsedIds,
        camera,
        boardTheme: VALID_PALETTES.has(row.board_theme)
          ? row.board_theme
          : "classic",
        boardPattern: VALID_PATTERNS.has(row.board_pattern)
          ? row.board_pattern
          : "dots",
        version: row.version,
        checksum: row.checksum,
        updatedAt: row.updated_at,
      };
    } catch (err) {
      console.error(`[state] Failed to parse state for ${boardId}:`, err);
    }
  }

  const sess = getSessionState();
  const empty = sanitizeAndValidateState({}, []);
  const now = Date.now();
  const camera = { x: 0, y: 0, zoom: 1 };
  db.prepare(
    `INSERT OR IGNORE INTO board_states
      (board_id, layers_json, layer_ids_json, camera_json, board_theme, board_pattern, version, checksum, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  ).run(
    boardId,
    empty.layersJson,
    empty.layerIdsJson,
    JSON.stringify(camera),
    sess.defaultBoardTheme,
    sess.defaultBoardPattern,
    empty.checksum,
    now,
  );

  return {
    boardId,
    layers: empty.layers,
    layerIds: empty.layerIds,
    camera,
    boardTheme: sess.defaultBoardTheme,
    boardPattern: sess.defaultBoardPattern,
    version: 1,
    checksum: empty.checksum,
    updatedAt: now,
  };
}

function persistBoardState(boardId, rawLayers, rawLayerIds, meta = {}) {
  const boardExists = db
    .prepare("SELECT id FROM boards WHERE id = ?")
    .get(boardId);
  if (!boardExists) return null;

  const clean = sanitizeAndValidateState(rawLayers, rawLayerIds);
  const now = Date.now();

  db.exec("BEGIN IMMEDIATE;");
  try {
    const existing = db
      .prepare(
        "SELECT version, checksum, camera_json, board_theme, board_pattern FROM board_states WHERE board_id = ?",
      )
      .get(boardId);

    const nextCamera = meta.camera
      ? sanitizeCamera(meta.camera)
      : existing?.camera_json
        ? sanitizeCamera(JSON.parse(existing.camera_json))
        : { x: 0, y: 0, zoom: 1 };

    const nextTheme =
      meta.boardTheme && VALID_PALETTES.has(meta.boardTheme)
        ? meta.boardTheme
        : existing?.board_theme || "classic";

    const nextPattern =
      meta.boardPattern && VALID_PATTERNS.has(meta.boardPattern)
        ? meta.boardPattern
        : existing?.board_pattern || "dots";

    const nextVersion =
      existing && existing.checksum === clean.checksum
        ? existing.version
        : existing
          ? existing.version + 1
          : 1;

    const layersUnchanged = Boolean(
      existing && existing.checksum === clean.checksum,
    );

    db.prepare(
      `INSERT INTO board_states
        (board_id, layers_json, layer_ids_json, camera_json, board_theme, board_pattern, version, checksum, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(board_id) DO UPDATE SET
         layers_json = excluded.layers_json,
         layer_ids_json = excluded.layer_ids_json,
         camera_json = excluded.camera_json,
         board_theme = excluded.board_theme,
         board_pattern = excluded.board_pattern,
         version = excluded.version,
         checksum = excluded.checksum,
         updated_at = excluded.updated_at`,
    ).run(
      boardId,
      clean.layersJson,
      clean.layerIdsJson,
      JSON.stringify(nextCamera),
      nextTheme,
      nextPattern,
      nextVersion,
      clean.checksum,
      now,
    );

    if (!layersUnchanged) {
      db.prepare("UPDATE boards SET updated_at = ? WHERE id = ?").run(
        now,
        boardId,
      );
      dirtySinceBackup = true;
    }

    db.exec("COMMIT;");

    if (!layersUnchanged) {
      upsertBoardSearchFts(boardId, clean.layers);
    }

    return {
      boardId,
      layers: clean.layers,
      layerIds: clean.layerIds,
      camera: nextCamera,
      boardTheme: nextTheme,
      boardPattern: nextPattern,
      version: nextVersion,
      checksum: clean.checksum,
      updatedAt: now,
      unchanged: layersUnchanged,
    };
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore
    }
    throw err;
  }
}

// Active rooms for WebSocket real-time collaboration
const rooms = new Map();

function getRoom(boardId) {
  let room = rooms.get(boardId);
  if (room) return room;

  const board = db.prepare("SELECT id FROM boards WHERE id = ?").get(boardId);
  if (!board) return null;

  const state = getOrCreateBoardState(boardId);
  room = {
    boardId,
    layers: state.layers,
    layerIds: state.layerIds,
    camera: state.camera,
    boardTheme: state.boardTheme,
    boardPattern: state.boardPattern,
    version: state.version,
    checksum: state.checksum,
    clients: new Map(),
    dirty: false,
    flushTimer: null,
  };
  rooms.set(boardId, room);
  return room;
}

function flushRoom(room) {
  if (room.flushTimer) {
    clearTimeout(room.flushTimer);
    room.flushTimer = null;
  }
  if (!room.dirty) return;
  const saved = persistBoardState(room.boardId, room.layers, room.layerIds, {
    camera: room.camera,
    boardTheme: room.boardTheme,
    boardPattern: room.boardPattern,
  });
  if (saved) {
    room.layers = saved.layers;
    room.layerIds = saved.layerIds;
    room.camera = saved.camera;
    room.boardTheme = saved.boardTheme;
    room.boardPattern = saved.boardPattern;
    room.version = saved.version;
    room.checksum = saved.checksum;
  }
  room.dirty = false;
}

function scheduleRoomFlush(room, immediate = false) {
  room.dirty = true;
  if (immediate) {
    flushRoom(room);
    return;
  }
  if (room.flushTimer) return;
  room.flushTimer = setTimeout(() => {
    flushRoom(room);
  }, 150);
}

function broadcastToRoom(room, payload, excludeWs = null) {
  const msg = JSON.stringify(payload);
  for (const [clientWs] of room.clients) {
    if (clientWs !== excludeWs && clientWs.readyState === 1) {
      clientWs.send(msg);
    }
  }
}

function getRoomPresenceList(room) {
  const users = [];
  for (const [, info] of room.clients) {
    users.push(info);
  }
  return users;
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (ALLOW_ANY_ORIGIN || ALLOWED_ORIGINS.has(origin)) return true;
  return (
    origin === "http://127.0.0.1:3100" ||
    origin === "http://localhost:3100" ||
    origin === `http://127.0.0.1:${PORT}`
  );
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readRawBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  const buf = await readRawBody(req, MAX_BODY_BYTES);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    throw new Error("Invalid JSON body");
  }
}

const MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const EXT_BY_MIME = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
};

const metrics = {
  requestsTotal: 0,
  errorsTotal: 0,
  durationMsSum: 0,
  durationMsCount: 0,
};

function countWsClients() {
  let total = 0;
  for (const room of rooms.values()) {
    total += room.clients.size;
  }
  return total;
}

const server = http.createServer(async (req, res) => {
  const reqStart = Date.now();
  metrics.requestsTotal += 1;
  res.setHeader("x-app-version", APP_VERSION);
  res.on("finish", () => {
    const dur = Date.now() - reqStart;
    metrics.durationMsSum += dur;
    metrics.durationMsCount += 1;
    if (res.statusCode >= 500) metrics.errorsTotal += 1;
  });

  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    sendJson(res, 403, { error: "Forbidden origin" });
    return;
  }

  const parsedUrl = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  const pathname = parsedUrl.pathname;

  try {
    if (req.method === "GET" && pathname === "/healthz") {
      const counts = db.prepare("SELECT COUNT(*) AS boards FROM boards").get();
      sendJson(res, 200, {
        ok: true,
        service: "api",
        version: APP_VERSION,
        boards: counts?.boards ?? 0,
        lastBackupAt,
        backupCount: listBackupsDesc().length,
      });
      return;
    }

    if (req.method === "GET" && pathname === "/readyz") {
      if (CHAOS_READY_FAIL) {
        sendJson(res, 503, { ok: false, service: "api", version: APP_VERSION, error: "chaos ready fail" });
        return;
      }
      db.prepare("SELECT 1").get();
      sendJson(res, 200, { ok: true, service: "api", version: APP_VERSION });
      return;
    }

    if (req.method === "GET" && pathname === "/metrics") {
      if (METRICS_TOKEN && req.headers.authorization !== `Bearer ${METRICS_TOKEN}`) {
        sendJson(res, 401, { error: "Unauthorized" });
        return;
      }
      const wsClients = countWsClients();
      const lines = [
        "# HELP miro_http_requests_total Total HTTP requests handled",
        "# TYPE miro_http_requests_total counter",
        `miro_http_requests_total{version="${APP_VERSION}"} ${metrics.requestsTotal}`,
        "# HELP miro_http_errors_total Total HTTP 5xx responses",
        "# TYPE miro_http_errors_total counter",
        `miro_http_errors_total{version="${APP_VERSION}"} ${metrics.errorsTotal}`,
        "# HELP miro_http_request_duration_ms_sum Sum of HTTP request durations in ms",
        "# TYPE miro_http_request_duration_ms_sum counter",
        `miro_http_request_duration_ms_sum{version="${APP_VERSION}"} ${metrics.durationMsSum}`,
        "# HELP miro_http_request_duration_ms_count Count of HTTP request durations",
        "# TYPE miro_http_request_duration_ms_count counter",
        `miro_http_request_duration_ms_count{version="${APP_VERSION}"} ${metrics.durationMsCount}`,
        "# HELP miro_ws_clients Active WebSocket clients",
        "# TYPE miro_ws_clients gauge",
        `miro_ws_clients{version="${APP_VERSION}"} ${wsClients}`,
        "",
      ];
      res.writeHead(200, {
        "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(lines.join("\n"));
      return;
    }

    if (CHAOS_ERROR_RATE > 0 && pathname.startsWith("/api/") && Math.random() < CHAOS_ERROR_RATE) {
      console.error(JSON.stringify({ level: "error", msg: "chaos_injected_500", path: pathname, version: APP_VERSION }));
      sendJson(res, 500, { error: "Chaos injected error", version: APP_VERSION });
      return;
    }

    if (req.method === "POST" && pathname === "/api/backup") {
      const dest = createSnapshotBackup("manual");
      sendJson(res, 200, {
        ok: Boolean(dest),
        backupPath: dest,
        lastBackupAt,
        backupCount: listBackupsDesc().length,
      });
      return;
    }

    if (req.method === "GET" && pathname === "/api/backup-status") {
      const backups = listBackupsDesc();
      sendJson(res, 200, {
        dbPath: DB_PATH,
        backupDir: BACKUP_DIR,
        backupCount: backups.length,
        latestBackup: backups[0] || null,
        lastBackupAt,
      });
      return;
    }

    // Session state (continuity)
    if (req.method === "GET" && pathname === "/api/session") {
      sendJson(res, 200, getSessionState());
      return;
    }

    if (req.method === "PATCH" && pathname === "/api/session") {
      const body = await readJsonBody(req);
      const current = getSessionState();

      let activeUserId = current.activeUserId;
      if (typeof body.activeUserId === "string") {
        const u = db
          .prepare("SELECT id FROM users WHERE id = ?")
          .get(body.activeUserId);
        if (u) activeUserId = u.id;
      }

      let activeWorkspaceId = current.activeWorkspaceId;
      if (typeof body.activeWorkspaceId === "string") {
        const w = db
          .prepare("SELECT id FROM workspaces WHERE id = ?")
          .get(body.activeWorkspaceId);
        if (w) activeWorkspaceId = w.id;
      }

      const lastRoute =
        typeof body.lastRoute === "string" && body.lastRoute.startsWith("/")
          ? body.lastRoute.slice(0, 256)
          : current.lastRoute;

      const uiTheme = VALID_UI_THEMES.has(body.uiTheme)
        ? body.uiTheme
        : current.uiTheme;
      const defaultBoardTheme = VALID_PALETTES.has(body.defaultBoardTheme)
        ? body.defaultBoardTheme
        : current.defaultBoardTheme;
      const defaultBoardPattern = VALID_PATTERNS.has(body.defaultBoardPattern)
        ? body.defaultBoardPattern
        : current.defaultBoardPattern;
      const wheelMode = VALID_WHEEL_MODES.has(body.wheelMode)
        ? body.wheelMode
        : current.wheelMode;

      const now = Date.now();
      db.prepare(
        `UPDATE session_state SET
          active_user_id = ?,
          active_workspace_id = ?,
          last_route = ?,
          ui_theme = ?,
          default_board_theme = ?,
          default_board_pattern = ?,
          wheel_mode = ?,
          updated_at = ?
         WHERE id = 'default'`,
      ).run(
        activeUserId,
        activeWorkspaceId,
        lastRoute,
        uiTheme,
        defaultBoardTheme,
        defaultBoardPattern,
        wheelMode,
        now,
      );

      sendJson(res, 200, getSessionState());
      return;
    }

    // Users CRUD
    if (req.method === "GET" && pathname === "/api/users") {
      const rows = db
        .prepare(
          "SELECT id, name, color, created_at AS createdAt FROM users ORDER BY created_at ASC",
        )
        .all();
      sendJson(res, 200, { users: rows });
      return;
    }

    if (req.method === "POST" && pathname === "/api/users") {
      const body = await readJsonBody(req);
      const name = String(body.name || "").trim().slice(0, 40);
      if (!name) {
        sendJson(res, 400, { error: "User name is required." });
        return;
      }
      const id = `usr_${crypto.randomUUID().slice(0, 12)}`;
      const existing = db.prepare("SELECT COUNT(*) AS c FROM users").get();
      const color =
        typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color)
          ? body.color
          : WORKSPACE_COLORS[(existing?.c ?? 0) % WORKSPACE_COLORS.length];
      const now = Date.now();
      db.prepare(
        "INSERT INTO users (id, name, color, created_at) VALUES (?, ?, ?, ?)",
      ).run(id, name, color, now);
      dirtySinceBackup = true;
      sendJson(res, 201, { id, name, color, createdAt: now });
      return;
    }

    const userMatch = pathname.match(/^\/api\/users\/([a-zA-Z0-9_-]+)$/);
    if (userMatch) {
      const userId = userMatch[1];

      if (req.method === "PATCH") {
        const body = await readJsonBody(req);
        const existing = db
          .prepare("SELECT * FROM users WHERE id = ?")
          .get(userId);
        if (!existing) {
          sendJson(res, 404, { error: "User not found." });
          return;
        }
        const name =
          typeof body.name === "string"
            ? body.name.trim().slice(0, 40)
            : existing.name;
        if (!name) {
          sendJson(res, 400, { error: "User name is required." });
          return;
        }
        const color =
          typeof body.color === "string" &&
          /^#[0-9a-fA-F]{6}$/.test(body.color)
            ? body.color
            : existing.color;
        db.prepare("UPDATE users SET name = ?, color = ? WHERE id = ?").run(
          name,
          color,
          userId,
        );
        dirtySinceBackup = true;
        sendJson(res, 200, {
          id: userId,
          name,
          color,
          createdAt: existing.created_at,
        });
        return;
      }

      if (req.method === "DELETE") {
        const count = db.prepare("SELECT COUNT(*) AS c FROM users").get();
        if ((count?.c ?? 0) <= 1) {
          sendJson(res, 400, { error: "Cannot delete the last local user." });
          return;
        }
        const result = db
          .prepare("DELETE FROM users WHERE id = ?")
          .run(userId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: "User not found." });
          return;
        }
        const fallback = db
          .prepare("SELECT id FROM users ORDER BY created_at ASC LIMIT 1")
          .get();
        db.prepare(
          "UPDATE session_state SET active_user_id = ? WHERE id = 'default' AND active_user_id = ?",
        ).run(fallback.id, userId);
        dirtySinceBackup = true;
        sendJson(res, 200, { ok: true, fallbackUserId: fallback.id });
        return;
      }
    }

    // Workspaces CRUD
    if (req.method === "GET" && pathname === "/api/workspaces") {
      const rows = db
        .prepare(
          "SELECT id, name, color, created_at AS createdAt FROM workspaces ORDER BY created_at ASC",
        )
        .all();
      sendJson(res, 200, { workspaces: rows });
      return;
    }

    if (req.method === "POST" && pathname === "/api/workspaces") {
      const body = await readJsonBody(req);
      const name = String(body.name || "").trim().slice(0, 60);
      if (!name) {
        sendJson(res, 400, { error: "Workspace name is required." });
        return;
      }
      const id = `ws_${crypto.randomUUID().slice(0, 12)}`;
      const existing = db.prepare("SELECT COUNT(*) AS c FROM workspaces").get();
      const color =
        typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color)
          ? body.color
          : WORKSPACE_COLORS[(existing?.c ?? 0) % WORKSPACE_COLORS.length];
      const now = Date.now();
      db.prepare(
        "INSERT INTO workspaces (id, name, color, created_at) VALUES (?, ?, ?, ?)",
      ).run(id, name, color, now);
      dirtySinceBackup = true;
      sendJson(res, 201, { id, name, color, createdAt: now });
      return;
    }

    const wsMatch = pathname.match(/^\/api\/workspaces\/([a-zA-Z0-9_-]+)$/);
    if (wsMatch) {
      const wsId = wsMatch[1];

      if (req.method === "PATCH") {
        const body = await readJsonBody(req);
        const existing = db
          .prepare("SELECT * FROM workspaces WHERE id = ?")
          .get(wsId);
        if (!existing) {
          sendJson(res, 404, { error: "Workspace not found." });
          return;
        }
        const name =
          typeof body.name === "string"
            ? body.name.trim().slice(0, 60)
            : existing.name;
        if (!name) {
          sendJson(res, 400, { error: "Workspace name is required." });
          return;
        }
        const color =
          typeof body.color === "string" &&
          /^#[0-9a-fA-F]{6}$/.test(body.color)
            ? body.color
            : existing.color;
        db.prepare("UPDATE workspaces SET name = ?, color = ? WHERE id = ?").run(
          name,
          color,
          wsId,
        );
        dirtySinceBackup = true;
        sendJson(res, 200, {
          id: wsId,
          name,
          color,
          createdAt: existing.created_at,
        });
        return;
      }

      if (req.method === "DELETE") {
        const count = db.prepare("SELECT COUNT(*) AS c FROM workspaces").get();
        if ((count?.c ?? 0) <= 1) {
          sendJson(res, 400, {
            error: "Cannot delete the last workspace.",
          });
          return;
        }
        const wsRow = db
          .prepare("SELECT * FROM workspaces WHERE id = ?")
          .get(wsId);
        if (!wsRow) {
          sendJson(res, 404, { error: "Workspace not found." });
          return;
        }

        // Archive all boards inside the workspace before deleting it
        const boardsInWs = db
          .prepare("SELECT * FROM boards WHERE org_id = ?")
          .all(wsId);
        for (const b of boardsInWs) {
          const room = rooms.get(b.id);
          if (room) {
            flushRoom(room);
            for (const [clientWs] of room.clients) {
              try {
                clientWs.close(4004, "Workspace deleted");
              } catch {
                // ignore
              }
            }
            rooms.delete(b.id);
          }
        }

        db.exec("BEGIN IMMEDIATE;");
        try {
          const now = Date.now();
          for (const b of boardsInWs) {
            const stateRow = db
              .prepare("SELECT * FROM board_states WHERE board_id = ?")
              .get(b.id);
            db.prepare(
              "INSERT OR REPLACE INTO deleted_boards (id, board_json, state_json, deleted_at) VALUES (?, ?, ?, ?)",
            ).run(
              b.id,
              JSON.stringify(b),
              JSON.stringify(stateRow || {}),
              now,
            );
          }
          db.prepare("DELETE FROM workspaces WHERE id = ?").run(wsId);
          db.exec("COMMIT;");
          dirtySinceBackup = true;
        } catch (err) {
          try {
            db.exec("ROLLBACK;");
          } catch {
            // ignore
          }
          throw err;
        }

        const fallback = db
          .prepare("SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1")
          .get();
        db.prepare(
          "UPDATE session_state SET active_workspace_id = ? WHERE id = 'default' AND active_workspace_id = ?",
        ).run(fallback.id, wsId);

        sendJson(res, 200, {
          ok: true,
          fallbackWorkspaceId: fallback.id,
          archivedBoards: boardsInWs.length,
        });
        return;
      }
    }

    // Local image assets
    if (req.method === "POST" && pathname === "/api/assets") {
      const body = await readJsonBody(req);
      const dataUrl = String(body.dataUrl || "");
      const match = dataUrl.match(
        /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/,
      );
      if (!match) {
        sendJson(res, 400, {
          error: "Only PNG, JPEG, WebP, or SVG images are supported.",
        });
        return;
      }
      const mime = match[1];
      const ext = EXT_BY_MIME[mime];
      const buf = Buffer.from(match[2], "base64");
      if (buf.length === 0 || buf.length > MAX_ASSET_BYTES) {
        sendJson(res, 400, { error: "Image must be under 6 MB." });
        return;
      }
      // Strip potential <script> tags if SVG
      let finalBuf = buf;
      if (mime === "image/svg+xml") {
        const sanitizedSvg = buf
          .toString("utf8")
          .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
          .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "");
        finalBuf = Buffer.from(sanitizedSvg, "utf8");
      }
      const filename = `img_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}${ext}`;
      fs.writeFileSync(path.join(ASSETS_DIR, filename), finalBuf);
      sendJson(res, 201, { url: `/api/assets/${filename}` });
      return;
    }

    const assetMatch = pathname.match(/^\/api\/assets\/([a-zA-Z0-9_.-]+)$/);
    if (req.method === "GET" && assetMatch) {
      const filename = path.basename(assetMatch[1]);
      const fullPath = path.join(ASSETS_DIR, filename);
      if (!fullPath.startsWith(ASSETS_DIR) || !fs.existsSync(fullPath)) {
        sendJson(res, 404, { error: "Asset not found." });
        return;
      }
      const ext = path.extname(filename).toLowerCase();
      const mime = MIME_BY_EXT[ext] || "application/octet-stream";
      const data = fs.readFileSync(fullPath);
      res.writeHead(200, {
        "Content-Type": mime,
        "Cache-Control": "public, max-age=31536000, immutable",
      });
      res.end(data);
      return;
    }

    // Trash / Deleted boards recovery
    if (req.method === "GET" && pathname === "/api/trash") {
      const rows = db
        .prepare(
          "SELECT id, board_json, deleted_at AS deletedAt FROM deleted_boards ORDER BY deleted_at DESC",
        )
        .all();
      const items = [];
      for (const r of rows) {
        try {
          const board = JSON.parse(r.board_json);
          items.push({
            id: r.id,
            title: board.title || "Untitled",
            orgId: board.org_id,
            authorName: board.author_name || "You",
            imageUrl: board.image_url || "/placeholders/1.svg",
            deletedAt: r.deletedAt,
          });
        } catch {
          // skip corrupt
        }
      }
      sendJson(res, 200, { items });
      return;
    }

    const trashMatch = pathname.match(
      /^\/api\/trash\/([a-zA-Z0-9_-]+)(?:\/(restore))?$/,
    );
    if (trashMatch) {
      const trashId = trashMatch[1];
      const action = trashMatch[2] || "";

      if (req.method === "POST" && action === "restore") {
        const body = await readJsonBody(req);
        const row = db
          .prepare("SELECT * FROM deleted_boards WHERE id = ?")
          .get(trashId);
        if (!row) {
          sendJson(res, 404, { error: "Deleted board not found." });
          return;
        }
        const board = JSON.parse(row.board_json);
        const state = JSON.parse(row.state_json || "{}");

        // Ensure target workspace exists (fallback to requested or first workspace)
        let targetOrgId =
          typeof body.orgId === "string" ? body.orgId : board.org_id;
        const wsExists = db
          .prepare("SELECT id FROM workspaces WHERE id = ?")
          .get(targetOrgId);
        if (!wsExists) {
          const fallback = db
            .prepare("SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1")
            .get();
          targetOrgId = fallback.id;
        }

        const now = Date.now();
        db.exec("BEGIN IMMEDIATE;");
        try {
          db.prepare(
            `INSERT INTO boards (id, org_id, title, author_id, author_name, image_url, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            board.id,
            targetOrgId,
            board.title || "Untitled",
            board.author_id || "local-owner",
            board.author_name || "You",
            board.image_url || "/placeholders/1.svg",
            board.created_at || now,
            now,
          );

          const clean = sanitizeAndValidateState(
            state.layers_json ? JSON.parse(state.layers_json) : {},
            state.layer_ids_json ? JSON.parse(state.layer_ids_json) : [],
          );
          db.prepare(
            `INSERT INTO board_states
              (board_id, layers_json, layer_ids_json, camera_json, board_theme, board_pattern, version, checksum, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            board.id,
            clean.layersJson,
            clean.layerIdsJson,
            state.camera_json || '{"x":0,"y":0,"zoom":1}',
            state.board_theme || "classic",
            state.board_pattern || "dots",
            state.version || 1,
            clean.checksum,
            now,
          );

          db.prepare("DELETE FROM deleted_boards WHERE id = ?").run(trashId);
          db.exec("COMMIT;");
          upsertBoardSearchFts(board.id, clean.layers);
          dirtySinceBackup = true;
        } catch (err) {
          try {
            db.exec("ROLLBACK;");
          } catch {
            // ignore
          }
          throw err;
        }

        sendJson(res, 200, { ok: true, id: board.id, orgId: targetOrgId });
        return;
      }

      if (req.method === "DELETE" && !action) {
        db.prepare("DELETE FROM deleted_boards WHERE id = ?").run(trashId);
        dirtySinceBackup = true;
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    // Global FTS5 search across boards
    if (req.method === "GET" && pathname === "/api/search") {
      const q = (parsedUrl.searchParams.get("q") || "").trim();
      const orgId = parsedUrl.searchParams.get("orgId") || "";
      const limit = Math.max(
        1,
        Math.min(50, Number(parsedUrl.searchParams.get("limit") || 20)),
      );

      if (!q) {
        const rows = orgId
          ? db
              .prepare(
                `SELECT id AS boardId, org_id AS orgId, title, updated_at AS updatedAt
                 FROM boards WHERE org_id = ? ORDER BY updated_at DESC LIMIT ?`,
              )
              .all(orgId, limit)
          : db
              .prepare(
                `SELECT id AS boardId, org_id AS orgId, title, updated_at AS updatedAt
                 FROM boards ORDER BY updated_at DESC LIMIT ?`,
              )
              .all(limit);
        sendJson(res, 200, { results: rows });
        return;
      }

      const ftsTokens = q
        .replace(/[^\p{L}\p{N}_-]+/gu, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `"${t}"*`)
        .join(" ");

      let rows = [];
      if (ftsTokens) {
        try {
          rows = orgId
            ? db
                .prepare(
                  `SELECT f.board_id AS boardId, f.org_id AS orgId, b.title,
                          b.updated_at AS updatedAt,
                          snippet(board_search_fts, 4, '[', ']', '...', 16) AS snippet
                   FROM board_search_fts f
                   JOIN boards b ON b.id = f.board_id
                   WHERE board_search_fts MATCH ? AND f.org_id = ?
                   ORDER BY rank LIMIT ?`,
                )
                .all(ftsTokens, orgId, limit)
            : db
                .prepare(
                  `SELECT f.board_id AS boardId, f.org_id AS orgId, b.title,
                          b.updated_at AS updatedAt,
                          snippet(board_search_fts, 4, '[', ']', '...', 16) AS snippet
                   FROM board_search_fts f
                   JOIN boards b ON b.id = f.board_id
                   WHERE board_search_fts MATCH ?
                   ORDER BY rank LIMIT ?`,
                )
                .all(ftsTokens, limit);
        } catch {
          rows = [];
        }
      }

      if (rows.length === 0) {
        rows = orgId
          ? db
              .prepare(
                `SELECT id AS boardId, org_id AS orgId, title, updated_at AS updatedAt, '' AS snippet
                 FROM boards WHERE org_id = ? AND lower(title) LIKE lower(?)
                 ORDER BY updated_at DESC LIMIT ?`,
              )
              .all(orgId, `%${q}%`, limit)
          : db
              .prepare(
                `SELECT id AS boardId, org_id AS orgId, title, updated_at AS updatedAt, '' AS snippet
                 FROM boards WHERE lower(title) LIKE lower(?)
                 ORDER BY updated_at DESC LIMIT ?`,
              )
              .all(`%${q}%`, limit);
      }

      sendJson(res, 200, {
        results: rows.map((r) => {
          const match = findMatchingLayerInBoard(r.boardId, q);
          return {
            ...r,
            matchLayerId: match?.layerId || null,
            matchLayerLabel: match?.label || null,
          };
        }),
      });
      return;
    }

    // Spaces CRUD
    if (req.method === "GET" && pathname === "/api/spaces") {
      const orgId = parsedUrl.searchParams.get("orgId") || "ws_default";
      const spaces = db
        .prepare(
          `SELECT id, workspace_id AS workspaceId, parent_space_id AS parentSpaceId,
                  name, icon, color, created_at AS createdAt
           FROM spaces WHERE workspace_id = ? ORDER BY created_at ASC`,
        )
        .all(orgId);
      sendJson(res, 200, { spaces });
      return;
    }

    if (req.method === "POST" && pathname === "/api/spaces") {
      const body = await readJsonBody(req);
      const workspaceId = String(
        body.workspaceId || getSessionState().activeWorkspaceId,
      );
      const name = String(body.name || "").trim().slice(0, 60);
      if (!name) {
        sendJson(res, 400, { error: "Space name is required." });
        return;
      }
      const ws = db
        .prepare("SELECT id FROM workspaces WHERE id = ?")
        .get(workspaceId);
      if (!ws) {
        sendJson(res, 404, { error: "Workspace not found." });
        return;
      }
      const id = `spc_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
      const color =
        typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color)
          ? body.color
          : WORKSPACE_COLORS[0];
      const icon = typeof body.icon === "string" ? body.icon.slice(0, 24) : "folder";
      const parentSpaceId =
        typeof body.parentSpaceId === "string" && body.parentSpaceId.trim()
          ? body.parentSpaceId.trim()
          : null;
      const now = Date.now();
      db.prepare(
        `INSERT INTO spaces (id, workspace_id, parent_space_id, name, icon, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, workspaceId, parentSpaceId, name, icon, color, now);
      dirtySinceBackup = true;
      sendJson(res, 201, {
        id,
        workspaceId,
        parentSpaceId,
        name,
        icon,
        color,
        createdAt: now,
      });
      return;
    }

    const spaceMatch = pathname.match(/^\/api\/spaces\/([a-zA-Z0-9_-]+)$/);
    if (spaceMatch) {
      const spaceId = spaceMatch[1];
      if (req.method === "PATCH") {
        const body = await readJsonBody(req);
        const existing = db
          .prepare("SELECT * FROM spaces WHERE id = ?")
          .get(spaceId);
        if (!existing) {
          sendJson(res, 404, { error: "Space not found." });
          return;
        }
        const name =
          typeof body.name === "string" && body.name.trim()
            ? body.name.trim().slice(0, 60)
            : existing.name;
        const color =
          typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color)
            ? body.color
            : existing.color;
        db.prepare("UPDATE spaces SET name = ?, color = ? WHERE id = ?").run(
          name,
          color,
          spaceId,
        );
        dirtySinceBackup = true;
        sendJson(res, 200, {
          id: spaceId,
          workspaceId: existing.workspace_id,
          parentSpaceId: existing.parent_space_id,
          name,
          icon: existing.icon,
          color,
          createdAt: existing.created_at,
        });
        return;
      }

      if (req.method === "DELETE") {
        db.exec("BEGIN IMMEDIATE;");
        try {
          db.prepare("UPDATE boards SET space_id = NULL WHERE space_id = ?").run(
            spaceId,
          );
          const del = db.prepare("DELETE FROM spaces WHERE id = ?").run(spaceId);
          db.exec("COMMIT;");
          if (del.changes === 0) {
            sendJson(res, 404, { error: "Space not found." });
            return;
          }
          dirtySinceBackup = true;
        } catch (err) {
          try {
            db.exec("ROLLBACK;");
          } catch {
            // ignore
          }
          throw err;
        }
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    // Persona Blueprints CRUD & Instantiation
    if (req.method === "GET" && pathname === "/api/blueprints") {
      const rows = db
        .prepare(
          `SELECT id, name, persona, category, description, dsl_content AS dslContent,
                  is_builtin AS isBuiltin, created_at AS createdAt
           FROM templates
           ORDER BY is_builtin DESC, created_at DESC`,
        )
        .all();
      sendJson(res, 200, {
        blueprints: rows.map((r) => ({ ...r, isBuiltin: Boolean(r.isBuiltin) })),
      });
      return;
    }

    if (req.method === "POST" && pathname === "/api/blueprints") {
      const body = await readJsonBody(req);
      const name = String(body.name || "").trim().slice(0, 80);
      if (!name) {
        sendJson(res, 400, { error: "Blueprint name is required." });
        return;
      }
      let dslContent = typeof body.dslContent === "string" ? body.dslContent : "";
      if (!dslContent && typeof body.fromBoardId === "string") {
        const room = rooms.get(body.fromBoardId);
        const state = room || getOrCreateBoardState(body.fromBoardId);
        dslContent = serializeDsl(state.layers, state.layerIds, {
          includeCoords: true,
        });
      }
      if (!dslContent.trim()) {
        sendJson(res, 400, { error: "Blueprint DSL content cannot be empty." });
        return;
      }
      const id = `bp_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
      const persona = String(body.persona || "custom").slice(0, 32);
      const category = String(body.category || "Custom").slice(0, 40);
      const description = String(body.description || "").slice(0, 240);
      const now = Date.now();
      db.prepare(
        `INSERT INTO templates (id, name, persona, category, description, dsl_content, is_builtin, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      ).run(id, name, persona, category, description, dslContent, now);
      dirtySinceBackup = true;
      sendJson(res, 201, {
        id,
        name,
        persona,
        category,
        description,
        dslContent,
        isBuiltin: false,
        createdAt: now,
      });
      return;
    }

    const blueprintMatch = pathname.match(
      /^\/api\/blueprints\/([a-zA-Z0-9_-]+)(?:\/(instantiate))?$/,
    );
    if (blueprintMatch) {
      const bpId = blueprintMatch[1];
      const bpAction = blueprintMatch[2] || "";

      if (req.method === "DELETE" && !bpAction) {
        const row = db
          .prepare("SELECT is_builtin FROM templates WHERE id = ?")
          .get(bpId);
        if (!row) {
          sendJson(res, 404, { error: "Blueprint not found." });
          return;
        }
        if (row.is_builtin) {
          sendJson(res, 400, { error: "Built-in blueprints cannot be deleted." });
          return;
        }
        db.prepare("DELETE FROM templates WHERE id = ?").run(bpId);
        dirtySinceBackup = true;
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === "POST" && bpAction === "instantiate") {
        const bp = db
          .prepare("SELECT * FROM templates WHERE id = ?")
          .get(bpId);
        if (!bp) {
          sendJson(res, 404, { error: "Blueprint not found." });
          return;
        }
        const body = await readJsonBody(req);
        const sess = getSessionState();
        const orgId = String(body.orgId || sess.activeWorkspaceId);
        const spaceId =
          typeof body.spaceId === "string" && body.spaceId.trim()
            ? body.spaceId.trim()
            : null;
        const title =
          String(body.title || bp.name).trim().slice(0, 60) || bp.name;
        const activeUser = db
          .prepare("SELECT id, name FROM users WHERE id = ?")
          .get(body.userId || sess.activeUserId);

        const applied = await applyDslToState({}, [], bp.dsl_content, {
          mode: "create",
          layoutFn: runElkAutoLayout,
        });
        const clean = sanitizeAndValidateState(applied.layers, applied.layerIds);
        const id = `brd_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
        const imageUrl =
          PLACEHOLDER_IMAGES[
            Math.floor(Math.random() * PLACEHOLDER_IMAGES.length)
          ];
        const now = Date.now();
        const tags = [bp.persona, bp.category].filter(Boolean).slice(0, 4);

        db.exec("BEGIN IMMEDIATE;");
        try {
          db.prepare(
            `INSERT INTO boards (id, org_id, space_id, tags_json, title, author_id, author_name, image_url, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            id,
            orgId,
            spaceId,
            JSON.stringify(tags),
            title,
            activeUser?.id || "local-owner",
            activeUser?.name || "You",
            imageUrl,
            now,
            now,
          );
          db.prepare(
            `INSERT INTO board_states
              (board_id, layers_json, layer_ids_json, camera_json, board_theme, board_pattern, version, checksum, updated_at)
             VALUES (?, ?, ?, '{"x":0,"y":0,"zoom":1}', ?, ?, 1, ?, ?)`,
          ).run(
            id,
            clean.layersJson,
            clean.layerIdsJson,
            sess.defaultBoardTheme,
            sess.defaultBoardPattern,
            clean.checksum,
            now,
          );
          db.exec("COMMIT;");
          upsertBoardSearchFts(id, clean.layers);
          dirtySinceBackup = true;
        } catch (err) {
          try {
            db.exec("ROLLBACK;");
          } catch {
            // ignore
          }
          throw err;
        }

        sendJson(res, 201, { id });
        return;
      }
    }

    // List boards
    if (req.method === "GET" && pathname === "/api/boards") {
      const orgId = parsedUrl.searchParams.get("orgId") || "ws_default";
      const search = (parsedUrl.searchParams.get("search") || "").trim();
      const favouritesOnly = parsedUrl.searchParams.get("favourites") === "true";
      const spaceId = parsedUrl.searchParams.get("spaceId") || "";
      const tagFilter = (parsedUrl.searchParams.get("tag") || "").trim().toLowerCase();
      const userId =
        parsedUrl.searchParams.get("userId") || getSessionState().activeUserId;

      let rows;
      if (favouritesOnly) {
        rows = db
          .prepare(
            `SELECT b.id AS _id, b.org_id AS orgId, b.space_id AS spaceId, b.tags_json AS tagsJson,
                    b.title, b.author_id AS authorId,
                    b.author_name AS authorName, b.image_url AS imageUrl,
                    b.created_at AS _creationTime, b.updated_at AS updatedAt,
                    1 AS isFavourite
             FROM favourites f
             JOIN boards b ON b.id = f.board_id
             WHERE f.user_id = ? AND f.org_id = ?
             ORDER BY b.updated_at DESC`,
          )
          .all(userId, orgId);
      } else if (search) {
        rows = db
          .prepare(
            `SELECT b.id AS _id, b.org_id AS orgId, b.space_id AS spaceId, b.tags_json AS tagsJson,
                    b.title, b.author_id AS authorId,
                    b.author_name AS authorName, b.image_url AS imageUrl,
                    b.created_at AS _creationTime, b.updated_at AS updatedAt,
                    CASE WHEN f.board_id IS NOT NULL THEN 1 ELSE 0 END AS isFavourite
             FROM boards b
             LEFT JOIN favourites f ON f.board_id = b.id AND f.user_id = ?
             WHERE b.org_id = ? AND lower(b.title) LIKE lower(?)
             ORDER BY b.updated_at DESC`,
          )
          .all(userId, orgId, `%${search}%`);
      } else {
        rows = db
          .prepare(
            `SELECT b.id AS _id, b.org_id AS orgId, b.space_id AS spaceId, b.tags_json AS tagsJson,
                    b.title, b.author_id AS authorId,
                    b.author_name AS authorName, b.image_url AS imageUrl,
                    b.created_at AS _creationTime, b.updated_at AS updatedAt,
                    CASE WHEN f.board_id IS NOT NULL THEN 1 ELSE 0 END AS isFavourite
             FROM boards b
             LEFT JOIN favourites f ON f.board_id = b.id AND f.user_id = ?
             WHERE b.org_id = ?
             ORDER BY b.updated_at DESC`,
          )
          .all(userId, orgId);
      }

      const mapped = rows
        .map((r) => {
          let tags = [];
          try {
            const parsed = JSON.parse(r.tagsJson || "[]");
            if (Array.isArray(parsed)) tags = parsed;
          } catch {
            tags = [];
          }
          const { tagsJson: _drop, ...rest } = r;
          return {
            ...rest,
            tags,
            isFavourite: Boolean(r.isFavourite),
          };
        })
        .filter((b) => (!spaceId ? true : b.spaceId === spaceId))
        .filter((b) =>
          !tagFilter
            ? true
            : b.tags.some((t) => String(t).toLowerCase() === tagFilter),
        );

      sendJson(res, 200, { boards: mapped });
      return;
    }

    // Create board
    if (req.method === "POST" && pathname === "/api/boards") {
      const body = await readJsonBody(req);
      const sess = getSessionState();
      const orgId = String(body.orgId || sess.activeWorkspaceId);
      const title =
        String(body.title || "Untitled").trim().slice(0, 60) || "Untitled";

      const ws = db
        .prepare("SELECT id FROM workspaces WHERE id = ?")
        .get(orgId);
      if (!ws) {
        sendJson(res, 404, { error: "Workspace not found." });
        return;
      }

      const activeUser = db
        .prepare("SELECT id, name FROM users WHERE id = ?")
        .get(body.userId || sess.activeUserId);

      const id = `brd_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
      const spaceId =
        typeof body.spaceId === "string" && body.spaceId.trim()
          ? body.spaceId.trim()
          : null;
      const tags = Array.isArray(body.tags)
        ? body.tags
            .filter((t) => typeof t === "string" && t.trim())
            .slice(0, 8)
            .map((t) => t.trim().slice(0, 24))
        : [];
      const imageUrl =
        PLACEHOLDER_IMAGES[
          Math.floor(Math.random() * PLACEHOLDER_IMAGES.length)
        ];
      const now = Date.now();
      const empty = sanitizeAndValidateState({}, []);

      db.exec("BEGIN IMMEDIATE;");
      try {
        db.prepare(
          `INSERT INTO boards (id, org_id, space_id, tags_json, title, author_id, author_name, image_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          id,
          orgId,
          spaceId,
          JSON.stringify(tags),
          title,
          activeUser?.id || "local-owner",
          activeUser?.name || "You",
          imageUrl,
          now,
          now,
        );

        db.prepare(
          `INSERT INTO board_states
            (board_id, layers_json, layer_ids_json, camera_json, board_theme, board_pattern, version, checksum, updated_at)
           VALUES (?, ?, ?, '{"x":0,"y":0,"zoom":1}', ?, ?, 1, ?, ?)`,
        ).run(
          id,
          empty.layersJson,
          empty.layerIdsJson,
          sess.defaultBoardTheme,
          sess.defaultBoardPattern,
          empty.checksum,
          now,
        );

        db.exec("COMMIT;");
        upsertBoardSearchFts(id, empty.layers);
        dirtySinceBackup = true;
      } catch (err) {
        try {
          db.exec("ROLLBACK;");
        } catch {
          // ignore
        }
        throw err;
      }

      sendJson(res, 201, { id });
      return;
    }

    // Board routes: /api/boards/:id...
    const boardMatch = pathname.match(
      /^\/api\/boards\/([a-zA-Z0-9_-]+)(?:\/(favourite|state|export|meta|outline|dsl))?$/,
    );
    if (boardMatch) {
      const boardId = boardMatch[1];
      const subAction = boardMatch[2] || "";

      if (req.method === "GET" && !subAction) {
        const board = db
          .prepare(
            `SELECT id AS _id, org_id AS orgId, space_id AS spaceId, tags_json AS tagsJson,
                    title, author_id AS authorId,
                    author_name AS authorName, image_url AS imageUrl,
                    created_at AS _creationTime, updated_at AS updatedAt
             FROM boards WHERE id = ?`,
          )
          .get(boardId);
        if (!board) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }
        let tags = [];
        try {
          const parsed = JSON.parse(board.tagsJson || "[]");
          if (Array.isArray(parsed)) tags = parsed;
        } catch {
          tags = [];
        }
        const { tagsJson: _drop, ...rest } = board;
        sendJson(res, 200, { board: { ...rest, tags } });
        return;
      }

      if (req.method === "PATCH" && !subAction) {
        const body = await readJsonBody(req);
        const existing = db
          .prepare("SELECT * FROM boards WHERE id = ?")
          .get(boardId);
        if (!existing) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }

        let title = existing.title;
        if (body.title !== undefined) {
          const trimmed = String(body.title || "").trim();
          if (!trimmed) {
            sendJson(res, 400, { error: "Title is required." });
            return;
          }
          if (trimmed.length > 60) {
            sendJson(res, 400, {
              error: "Title cannot be longer than 60 characters.",
            });
            return;
          }
          title = trimmed;
        }

        const spaceId =
          body.spaceId !== undefined
            ? typeof body.spaceId === "string" && body.spaceId.trim()
              ? body.spaceId.trim()
              : null
            : existing.space_id;

        const tagsJson =
          body.tags !== undefined && Array.isArray(body.tags)
            ? JSON.stringify(
                body.tags
                  .filter((t) => typeof t === "string" && t.trim())
                  .slice(0, 8)
                  .map((t) => t.trim().slice(0, 24)),
              )
            : existing.tags_json || "[]";

        const now = Date.now();
        db.prepare(
          "UPDATE boards SET title = ?, space_id = ?, tags_json = ?, updated_at = ? WHERE id = ?",
        ).run(title, spaceId, tagsJson, now, boardId);
        upsertBoardSearchFts(boardId);
        dirtySinceBackup = true;
        sendJson(res, 200, {
          id: boardId,
          title,
          spaceId,
          tags: JSON.parse(tagsJson),
        });
        return;
      }

      if (req.method === "DELETE" && !subAction) {
        const room = rooms.get(boardId);
        if (room) {
          flushRoom(room);
          for (const [clientWs] of room.clients) {
            try {
              clientWs.close(4004, "Board deleted");
            } catch {
              // ignore
            }
          }
          rooms.delete(boardId);
        }

        const boardRow = db
          .prepare("SELECT * FROM boards WHERE id = ?")
          .get(boardId);
        if (!boardRow) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }
        const stateRow = db
          .prepare("SELECT * FROM board_states WHERE board_id = ?")
          .get(boardId);

        db.exec("BEGIN IMMEDIATE;");
        try {
          db.prepare(
            "INSERT OR REPLACE INTO deleted_boards (id, board_json, state_json, deleted_at) VALUES (?, ?, ?, ?)",
          ).run(
            boardId,
            JSON.stringify(boardRow),
            JSON.stringify(stateRow || {}),
            Date.now(),
          );
          db.prepare("DELETE FROM boards WHERE id = ?").run(boardId);
          db.prepare("DELETE FROM board_search_fts WHERE board_id = ?").run(
            boardId,
          );
          db.prepare(
            "UPDATE session_state SET last_route = '/' WHERE id = 'default' AND last_route = ?",
          ).run(`/board/${boardId}`);
          db.exec("COMMIT;");
          dirtySinceBackup = true;
        } catch (err) {
          try {
            db.exec("ROLLBACK;");
          } catch {
            // ignore
          }
          throw err;
        }

        sendJson(res, 200, { ok: true });
        return;
      }

      if (subAction === "favourite") {
        const board = db
          .prepare("SELECT id, org_id FROM boards WHERE id = ?")
          .get(boardId);
        if (!board) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }
        const userId =
          parsedUrl.searchParams.get("userId") || getSessionState().activeUserId;
        if (req.method === "POST") {
          db.prepare(
            `INSERT OR IGNORE INTO favourites (org_id, user_id, board_id, created_at)
             VALUES (?, ?, ?, ?)`,
          ).run(board.org_id, userId, boardId, Date.now());
          dirtySinceBackup = true;
          sendJson(res, 200, { ok: true, isFavourite: true });
          return;
        }
        if (req.method === "DELETE") {
          db.prepare(
            "DELETE FROM favourites WHERE user_id = ? AND board_id = ?",
          ).run(userId, boardId);
          dirtySinceBackup = true;
          sendJson(res, 200, { ok: true, isFavourite: false });
          return;
        }
      }

      if (subAction === "meta" && req.method === "PATCH") {
        const body = await readJsonBody(req);
        const state = getOrCreateBoardState(boardId);
        const nextCamera = body.camera ? sanitizeCamera(body.camera) : state.camera;
        const nextTheme =
          body.boardTheme && VALID_PALETTES.has(body.boardTheme)
            ? body.boardTheme
            : state.boardTheme;
        const nextPattern =
          body.boardPattern && VALID_PATTERNS.has(body.boardPattern)
            ? body.boardPattern
            : state.boardPattern;

        db.prepare(
          `UPDATE board_states
           SET camera_json = ?, board_theme = ?, board_pattern = ?
           WHERE board_id = ?`,
        ).run(JSON.stringify(nextCamera), nextTheme, nextPattern, boardId);

        const room = rooms.get(boardId);
        if (room) {
          room.camera = nextCamera;
          room.boardTheme = nextTheme;
          room.boardPattern = nextPattern;
          if (body.boardTheme || body.boardPattern) {
            broadcastToRoom(room, {
              type: "meta_sync",
              boardTheme: nextTheme,
              boardPattern: nextPattern,
              originClientId: body.clientId || null,
            });
          }
        }
        sendJson(res, 200, {
          ok: true,
          camera: nextCamera,
          boardTheme: nextTheme,
          boardPattern: nextPattern,
        });
        return;
      }

      if (subAction === "state") {
        if (req.method === "GET") {
          const room = rooms.get(boardId);
          if (room) {
            sendJson(res, 200, {
              boardId,
              layers: room.layers,
              layerIds: room.layerIds,
              camera: room.camera,
              boardTheme: room.boardTheme,
              boardPattern: room.boardPattern,
              version: room.version,
              checksum: room.checksum,
            });
            return;
          }
          const board = db
            .prepare("SELECT id FROM boards WHERE id = ?")
            .get(boardId);
          if (!board) {
            sendJson(res, 404, { error: "Board not found." });
            return;
          }
          sendJson(res, 200, getOrCreateBoardState(boardId));
          return;
        }

        if (req.method === "POST") {
          const body = await readJsonBody(req);
          const saved = persistBoardState(boardId, body.layers, body.layerIds, {
            camera: body.camera,
            boardTheme: body.boardTheme,
            boardPattern: body.boardPattern,
          });
          if (!saved) {
            sendJson(res, 404, { error: "Board not found." });
            return;
          }
          const room = rooms.get(boardId);
          if (room) {
            room.layers = saved.layers;
            room.layerIds = saved.layerIds;
            room.camera = saved.camera;
            room.boardTheme = saved.boardTheme;
            room.boardPattern = saved.boardPattern;
            room.version = saved.version;
            room.checksum = saved.checksum;
            room.dirty = false;
            if (!saved.unchanged) {
              broadcastToRoom(room, {
                type: "state_sync",
                layers: saved.layers,
                layerIds: saved.layerIds,
                version: saved.version,
                checksum: saved.checksum,
                originClientId: body.clientId || null,
              });
            }
          }
          sendJson(res, 200, {
            ok: true,
            version: saved.version,
            checksum: saved.checksum,
          });
          return;
        }
      }

      if (req.method === "GET" && subAction === "outline") {
        const board = db
          .prepare("SELECT id, title, org_id AS orgId FROM boards WHERE id = ?")
          .get(boardId);
        if (!board) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }
        const room = rooms.get(boardId);
        const state = room || getOrCreateBoardState(boardId);
        sendJson(res, 200, buildBoardOutline(board, state.layers, state.layerIds));
        return;
      }

      if (subAction === "dsl") {
        const board = db
          .prepare("SELECT id, title FROM boards WHERE id = ?")
          .get(boardId);
        if (!board) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }

        if (req.method === "GET") {
          const room = rooms.get(boardId);
          const state = room || getOrCreateBoardState(boardId);
          const frameId = parsedUrl.searchParams.get("frameId") || null;
          const includeCoords =
            parsedUrl.searchParams.get("includeCoords") === "true";
          const idsParam = parsedUrl.searchParams.get("ids");
          const scopeIds = idsParam
            ? idsParam.split(",").map((s) => s.trim()).filter(Boolean)
            : null;
          const dsl = serializeDsl(state.layers, state.layerIds, {
            includeCoords,
            frameId,
            scopeIds,
          });
          sendJson(res, 200, {
            boardId: board.id,
            title: board.title,
            dsl,
          });
          return;
        }

        if (req.method === "POST") {
          const body = await readJsonBody(req);
          const dslText = typeof body.dsl === "string" ? body.dsl : "";
          const mode = body.mode === "create" ? "create" : "patch";
          const dryRun = Boolean(body.dryRun);

          const room = rooms.get(boardId);
          const current = room || getOrCreateBoardState(boardId);

          const applied = await applyDslToState(
            current.layers,
            current.layerIds,
            dslText,
            {
              mode,
              layoutFn: runElkAutoLayout,
            },
          );

          if (dryRun) {
            sendJson(res, 200, {
              ok: true,
              dryRun: true,
              stats: applied.stats,
              ...(body.returnState
                ? { layers: applied.layers, layerIds: applied.layerIds }
                : {}),
            });
            return;
          }

          const saved = persistBoardState(
            boardId,
            applied.layers,
            applied.layerIds,
            {
              camera: current.camera,
              boardTheme: current.boardTheme,
              boardPattern: current.boardPattern,
            },
          );
          if (!saved) {
            sendJson(res, 404, { error: "Board not found." });
            return;
          }

          if (room) {
            room.layers = saved.layers;
            room.layerIds = saved.layerIds;
            room.version = saved.version;
            room.checksum = saved.checksum;
            room.dirty = false;
            if (!saved.unchanged) {
              broadcastToRoom(room, {
                type: "state_sync",
                layers: saved.layers,
                layerIds: saved.layerIds,
                version: saved.version,
                checksum: saved.checksum,
                originClientId: body.clientId || "mcp_dsl",
              });
            }
          }

          sendJson(res, 200, {
            ok: true,
            boardId,
            version: saved.version,
            stats: applied.stats,
          });
          return;
        }
      }

      if (req.method === "GET" && subAction === "export") {
        const board = db
          .prepare("SELECT * FROM boards WHERE id = ?")
          .get(boardId);
        if (!board) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }
        const room = rooms.get(boardId);
        if (room) flushRoom(room);
        const state = getOrCreateBoardState(boardId);
        sendJson(res, 200, {
          exportedAt: new Date().toISOString(),
          format: "miro-local-board-v2",
          board,
          state: {
            layers: state.layers,
            layerIds: state.layerIds,
            camera: state.camera,
            boardTheme: state.boardTheme,
            boardPattern: state.boardPattern,
            version: state.version,
            checksum: state.checksum,
          },
        });
        return;
      }
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    console.error("[http] Error handling", req.method, pathname, err);
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : "Internal server error",
    });
  }
});

// WebSocket server on same HTTP server
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY_BYTES });
let nextConnectionId = 1;

server.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin)) {
    socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
    socket.destroy();
    return;
  }

  const parsedUrl = new URL(req.url || "/", `http://${HOST}:${PORT}`);
  if (parsedUrl.pathname !== "/ws") {
    socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
    socket.destroy();
    return;
  }

  const boardId = parsedUrl.searchParams.get("boardId") || "";
  const room = getRoom(boardId);
  if (!room) {
    socket.write("HTTP/1.1 404 Board Not Found\r\n\r\n");
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit("connection", ws, req, room, parsedUrl);
  });
});

wss.on("connection", (ws, _req, room, parsedUrl) => {
  const connectionId = nextConnectionId++;
  const clientId =
    parsedUrl.searchParams.get("clientId") || `client_${connectionId}`;
  const name = (parsedUrl.searchParams.get("name") || "You").slice(0, 40);
  const color = parsedUrl.searchParams.get("color") || "#2563EB";

  const clientInfo = {
    connectionId,
    clientId,
    info: { name, picture: "", color },
    presence: {
      cursor: null,
      selection: [],
      pencilDraft: null,
      penColor: null,
    },
  };

  room.clients.set(ws, clientInfo);

  // Send initial snapshot + room presence + camera + theme
  ws.send(
    JSON.stringify({
      type: "init",
      connectionId,
      boardId: room.boardId,
      layers: room.layers,
      layerIds: room.layerIds,
      camera: room.camera,
      boardTheme: room.boardTheme,
      boardPattern: room.boardPattern,
      version: room.version,
      checksum: room.checksum,
      others: getRoomPresenceList(room).filter(
        (u) => u.connectionId !== connectionId,
      ),
    }),
  );

  broadcastToRoom(
    room,
    {
      type: "presence_join",
      user: clientInfo,
    },
    ws,
  );

  ws.on("message", (rawData) => {
    let msg;
    try {
      msg = JSON.parse(rawData.toString("utf8"));
    } catch {
      return;
    }

    if (!msg || typeof msg !== "object") return;

    if (msg.type === "presence") {
      clientInfo.presence = {
        cursor: msg.presence?.cursor ?? clientInfo.presence.cursor,
        selection: Array.isArray(msg.presence?.selection)
          ? msg.presence.selection
          : clientInfo.presence.selection,
        pencilDraft:
          msg.presence?.pencilDraft !== undefined
            ? msg.presence.pencilDraft
            : clientInfo.presence.pencilDraft,
        penColor:
          msg.presence?.penColor !== undefined
            ? msg.presence.penColor
            : clientInfo.presence.penColor,
      };
      broadcastToRoom(
        room,
        {
          type: "presence_update",
          connectionId,
          presence: clientInfo.presence,
        },
        ws,
      );
      return;
    }

    if (msg.type === "meta_update") {
      if (msg.camera) {
        room.camera = sanitizeCamera(msg.camera);
      }
      let themeChanged = false;
      if (msg.boardTheme && VALID_PALETTES.has(msg.boardTheme)) {
        room.boardTheme = msg.boardTheme;
        themeChanged = true;
      }
      if (msg.boardPattern && VALID_PATTERNS.has(msg.boardPattern)) {
        room.boardPattern = msg.boardPattern;
        themeChanged = true;
      }
      scheduleRoomFlush(room, themeChanged);
      if (themeChanged) {
        broadcastToRoom(
          room,
          {
            type: "meta_sync",
            boardTheme: room.boardTheme,
            boardPattern: room.boardPattern,
            originClientId: clientId,
          },
          ws,
        );
      }
      return;
    }

    if (msg.type === "commit_state") {
      const clean = sanitizeAndValidateState(msg.layers, msg.layerIds);
      if (msg.camera) room.camera = sanitizeCamera(msg.camera);

      if (clean.checksum === room.checksum) {
        ws.send(
          JSON.stringify({
            type: "ack",
            opId: msg.opId || null,
            version: room.version,
            checksum: room.checksum,
          }),
        );
        return;
      }

      room.layers = clean.layers;
      room.layerIds = clean.layerIds;
      room.checksum = clean.checksum;

      const immediate = Boolean(msg.immediate);
      scheduleRoomFlush(room, immediate);

      if (!immediate) {
        room.version += 1;
      }

      ws.send(
        JSON.stringify({
          type: "ack",
          opId: msg.opId || null,
          version: room.version,
          checksum: room.checksum,
        }),
      );

      broadcastToRoom(
        room,
        {
          type: "state_sync",
          layers: room.layers,
          layerIds: room.layerIds,
          version: room.version,
          checksum: room.checksum,
          originClientId: clientId,
          opId: msg.opId || null,
        },
        ws,
      );
    }
  });

  ws.on("close", () => {
    room.clients.delete(ws);
    broadcastToRoom(room, {
      type: "presence_leave",
      connectionId,
    });
    if (room.clients.size === 0) {
      flushRoom(room);
      rooms.delete(room.boardId);
    }
  });
});

const backupTimer = setInterval(() => {
  if (dirtySinceBackup) {
    createSnapshotBackup("periodic");
  }
}, BACKUP_INTERVAL_MS);
backupTimer.unref();

function shutdown(signal) {
  console.log(`[server] Received ${signal}, flushing boards & WAL...`);
  clearInterval(backupTimer);
  for (const room of rooms.values()) {
    flushRoom(room);
  }
  try {
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    db.close();
  } catch (err) {
    console.error("[db] Shutdown error:", err);
  }
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

server.listen(PORT, HOST, () => {
  console.log(`[miro-backend] Listening on http://${HOST}:${PORT}`);
  console.log(`[miro-backend] SQLite DB: ${DB_PATH}`);
});
