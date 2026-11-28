import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { URL } from "node:url";
import { WebSocketServer } from "ws";

const HOST = "127.0.0.1";
const PORT = Number(process.env.MIRO_BACKEND_PORT || 3101);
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
    ui_theme TEXT NOT NULL DEFAULT 'system',
    default_board_theme TEXT NOT NULL DEFAULT 'classic',
    default_board_pattern TEXT NOT NULL DEFAULT 'dots',
    wheel_mode TEXT NOT NULL DEFAULT 'zoom',
    updated_at INTEGER NOT NULL
  );
`);

// Safe migrations for existing v0.1 databases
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
    ) VALUES ('default', ?, ?, '/', 'system', 'classic', 'dots', 'zoom', ?)`,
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

function sanitizeLayer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const type = Number(raw.type);
  if (![0, 1, 2, 3, 4, 5, 6, 7].includes(type)) return null;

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

  if (type === 5) {
    clean.flipX = Boolean(raw.flipX);
    clean.flipY = Boolean(raw.flipY);
    clean.arrowStyle = raw.arrowStyle === "curved" ? "curved" : "straight";
    clean.startHead = Boolean(raw.startHead);
    clean.endHead = raw.endHead !== false;
    if (typeof raw.startBindingId === "string") {
      clean.startBindingId = raw.startBindingId.slice(0, 128);
    }
    if (typeof raw.endBindingId === "string") {
      clean.endBindingId = raw.endBindingId.slice(0, 128);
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
      ) VALUES ('default', ?, ?, '/', 'system', 'classic', 'dots', 'zoom', ?)`,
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
    uiTheme: row.ui_theme || "system",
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

const server = http.createServer(async (req, res) => {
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
        boards: counts?.boards ?? 0,
        lastBackupAt,
        backupCount: listBackupsDesc().length,
      });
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

    // List boards
    if (req.method === "GET" && pathname === "/api/boards") {
      const orgId = parsedUrl.searchParams.get("orgId") || "ws_default";
      const search = (parsedUrl.searchParams.get("search") || "").trim();
      const favouritesOnly = parsedUrl.searchParams.get("favourites") === "true";
      const userId =
        parsedUrl.searchParams.get("userId") || getSessionState().activeUserId;

      let rows;
      if (favouritesOnly) {
        rows = db
          .prepare(
            `SELECT b.id AS _id, b.org_id AS orgId, b.title, b.author_id AS authorId,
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
            `SELECT b.id AS _id, b.org_id AS orgId, b.title, b.author_id AS authorId,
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
            `SELECT b.id AS _id, b.org_id AS orgId, b.title, b.author_id AS authorId,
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

      sendJson(res, 200, {
        boards: rows.map((r) => ({ ...r, isFavourite: Boolean(r.isFavourite) })),
      });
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
      const imageUrl =
        PLACEHOLDER_IMAGES[
          Math.floor(Math.random() * PLACEHOLDER_IMAGES.length)
        ];
      const now = Date.now();
      const empty = sanitizeAndValidateState({}, []);

      db.exec("BEGIN IMMEDIATE;");
      try {
        db.prepare(
          `INSERT INTO boards (id, org_id, title, author_id, author_name, image_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          id,
          orgId,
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
      /^\/api\/boards\/([a-zA-Z0-9_-]+)(?:\/(favourite|state|export|meta))?$/,
    );
    if (boardMatch) {
      const boardId = boardMatch[1];
      const subAction = boardMatch[2] || "";

      if (req.method === "GET" && !subAction) {
        const board = db
          .prepare(
            `SELECT id AS _id, org_id AS orgId, title, author_id AS authorId,
                    author_name AS authorName, image_url AS imageUrl,
                    created_at AS _creationTime, updated_at AS updatedAt
             FROM boards WHERE id = ?`,
          )
          .get(boardId);
        if (!board) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }
        sendJson(res, 200, { board });
        return;
      }

      if (req.method === "PATCH" && !subAction) {
        const body = await readJsonBody(req);
        const title = String(body.title || "").trim();
        if (!title) {
          sendJson(res, 400, { error: "Title is required." });
          return;
        }
        if (title.length > 60) {
          sendJson(res, 400, {
            error: "Title cannot be longer than 60 characters.",
          });
          return;
        }
        const now = Date.now();
        const result = db
          .prepare("UPDATE boards SET title = ?, updated_at = ? WHERE id = ?")
          .run(title, now, boardId);
        if (result.changes === 0) {
          sendJson(res, 404, { error: "Board not found." });
          return;
        }
        dirtySinceBackup = true;
        sendJson(res, 200, { id: boardId, title });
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
