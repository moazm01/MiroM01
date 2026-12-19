"use client";

import type {
  BoardPalette,
  BoardPattern,
  Camera,
  UITheme,
  WheelMode,
} from "@/types/canvas";

export type LocalUser = {
  id: string;
  name: string;
  color: string;
  createdAt: number;
};

export type Workspace = {
  id: string;
  name: string;
  color: string;
  createdAt: number;
};

export type SessionState = {
  activeUserId: string;
  activeWorkspaceId: string;
  lastRoute: string;
  uiTheme: UITheme;
  defaultBoardTheme: BoardPalette;
  defaultBoardPattern: BoardPattern;
  wheelMode: WheelMode;
  updatedAt: number;
};

export type Space = {
  id: string;
  workspaceId: string;
  parentSpaceId: string | null;
  name: string;
  icon: string;
  color: string;
  createdAt: number;
};

export type BlueprintTemplate = {
  id: string;
  name: string;
  persona: "student" | "scholar" | "entrepreneur" | "leader" | "creator" | "custom";
  category: string;
  description: string;
  dslContent: string;
  isBuiltin: boolean;
  createdAt: number;
};

export type BoardRecord = {
  _id: string;
  orgId: string;
  spaceId?: string | null;
  tags?: string[];
  title: string;
  authorId: string;
  authorName: string;
  imageUrl: string;
  _creationTime: number;
  updatedAt: number;
  isFavourite?: boolean;
};

export type TrashItem = {
  id: string;
  title: string;
  orgId: string;
  authorName: string;
  imageUrl: string;
  deletedAt: number;
};

export type BackupStatus = {
  dbPath: string;
  backupDir: string;
  backupCount: number;
  latestBackup: string | null;
  lastBackupAt: number | null;
};

export function getBackendHttpUrl(): string {
  const configured = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  if (configured && configured !== "same-origin") {
    return configured.replace(/\/$/, "");
  }
  if (typeof window !== "undefined") {
    const { hostname, port, protocol, origin } = window.location;
    if (
      (hostname === "localhost" || hostname === "127.0.0.1") &&
      port === "3100"
    ) {
      return `${protocol}//${hostname}:3101`;
    }
    return origin;
  }
  return "http://127.0.0.1:3101";
}

export function getBackendWsUrl(): string {
  const configured = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  if (configured && configured !== "same-origin") {
    const base = configured.replace(/\/$/, "").replace(/^http/, "ws");
    return `${base}/ws`;
  }
  if (typeof window !== "undefined") {
    const { hostname, port, host, protocol } = window.location;
    const proto = protocol === "https:" ? "wss:" : "ws:";
    if (
      (hostname === "localhost" || hostname === "127.0.0.1") &&
      port === "3100"
    ) {
      return `${proto}//${hostname}:3101/ws`;
    }
    return `${proto}//${host}/ws`;
  }
  return "ws://127.0.0.1:3101/ws";
}

const syncTarget = typeof window !== "undefined" ? new EventTarget() : null;
const broadcastChannel =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel("miro-local-sync")
    : null;

if (broadcastChannel && syncTarget) {
  broadcastChannel.onmessage = () => {
    syncTarget.dispatchEvent(new Event("boards-changed"));
  };
}

export function emitBoardsChanged() {
  syncTarget?.dispatchEvent(new Event("boards-changed"));
  try {
    broadcastChannel?.postMessage({ type: "boards-changed", ts: Date.now() });
  } catch {
    // ignore
  }
}

export function subscribeBoardsChanged(listener: () => void): () => void {
  if (!syncTarget) return () => {};
  syncTarget.addEventListener("boards-changed", listener);
  return () => syncTarget.removeEventListener("boards-changed", listener);
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${getBackendHttpUrl()}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

// Session
export async function fetchSessionState(): Promise<SessionState> {
  return requestJson<SessionState>("/api/session");
}

export async function updateSessionState(
  patch: Partial<Omit<SessionState, "updatedAt">>,
): Promise<SessionState> {
  return requestJson<SessionState>("/api/session", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

// Users
export async function fetchUsers(): Promise<LocalUser[]> {
  const data = await requestJson<{ users: LocalUser[] }>("/api/users");
  return data.users;
}

export async function createUser(params: {
  name: string;
  color?: string;
}): Promise<LocalUser> {
  const user = await requestJson<LocalUser>("/api/users", {
    method: "POST",
    body: JSON.stringify(params),
  });
  emitBoardsChanged();
  return user;
}

export async function updateUser(params: {
  id: string;
  name?: string;
  color?: string;
}): Promise<LocalUser> {
  const user = await requestJson<LocalUser>(`/api/users/${params.id}`, {
    method: "PATCH",
    body: JSON.stringify({ name: params.name, color: params.color }),
  });
  emitBoardsChanged();
  return user;
}

export async function deleteUser(id: string): Promise<void> {
  await requestJson(`/api/users/${id}`, { method: "DELETE" });
  emitBoardsChanged();
}

// Workspaces
export async function fetchWorkspaces(): Promise<Workspace[]> {
  const data = await requestJson<{ workspaces: Workspace[] }>("/api/workspaces");
  return data.workspaces;
}

export async function createWorkspace(
  name: string,
  color?: string,
): Promise<Workspace> {
  const ws = await requestJson<Workspace>("/api/workspaces", {
    method: "POST",
    body: JSON.stringify({ name, color }),
  });
  emitBoardsChanged();
  return ws;
}

export async function updateWorkspace(params: {
  id: string;
  name?: string;
  color?: string;
}): Promise<Workspace> {
  const ws = await requestJson<Workspace>(`/api/workspaces/${params.id}`, {
    method: "PATCH",
    body: JSON.stringify({ name: params.name, color: params.color }),
  });
  emitBoardsChanged();
  return ws;
}

export async function deleteWorkspace(id: string): Promise<void> {
  await requestJson(`/api/workspaces/${id}`, { method: "DELETE" });
  emitBoardsChanged();
}

// Boards
export async function fetchBoards(params: {
  orgId: string;
  userId?: string;
  search?: string;
  favourites?: string;
  spaceId?: string;
  tag?: string;
}): Promise<BoardRecord[]> {
  const qs = new URLSearchParams({ orgId: params.orgId });
  if (params.userId) qs.set("userId", params.userId);
  if (params.search) qs.set("search", params.search);
  if (params.favourites) qs.set("favourites", params.favourites);
  if (params.spaceId) qs.set("spaceId", params.spaceId);
  if (params.tag) qs.set("tag", params.tag);
  const data = await requestJson<{ boards: BoardRecord[] }>(
    `/api/boards?${qs.toString()}`,
  );
  return data.boards;
}

export async function fetchBoard(id: string): Promise<BoardRecord | null> {
  try {
    const data = await requestJson<{ board: BoardRecord }>(`/api/boards/${id}`);
    return data.board;
  } catch {
    return null;
  }
}

export async function createBoard(params: {
  orgId: string;
  title: string;
  userId?: string;
  spaceId?: string | null;
  tags?: string[];
}): Promise<string> {
  const data = await requestJson<{ id: string }>("/api/boards", {
    method: "POST",
    body: JSON.stringify(params),
  });
  emitBoardsChanged();
  return data.id;
}

export async function updateBoard(params: {
  id: string;
  title?: string;
  spaceId?: string | null;
  tags?: string[];
}): Promise<void> {
  await requestJson(`/api/boards/${params.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...(params.title !== undefined ? { title: params.title } : {}),
      ...(params.spaceId !== undefined ? { spaceId: params.spaceId } : {}),
      ...(params.tags !== undefined ? { tags: params.tags } : {}),
    }),
  });
  emitBoardsChanged();
}

export async function updateBoardMeta(
  id: string,
  meta: {
    camera?: Camera;
    boardTheme?: BoardPalette;
    boardPattern?: BoardPattern;
    clientId?: string;
  },
): Promise<void> {
  await requestJson(`/api/boards/${id}/meta`, {
    method: "PATCH",
    body: JSON.stringify(meta),
  });
}

export async function deleteBoard(id: string): Promise<void> {
  await requestJson(`/api/boards/${id}`, {
    method: "DELETE",
  });
  emitBoardsChanged();
}

export async function favouriteBoard(
  id: string,
  userId?: string,
): Promise<void> {
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
  await requestJson(`/api/boards/${id}/favourite${qs}`, {
    method: "POST",
  });
  emitBoardsChanged();
}

export async function unfavouriteBoard(
  id: string,
  userId?: string,
): Promise<void> {
  const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
  await requestJson(`/api/boards/${id}/favourite${qs}`, {
    method: "DELETE",
  });
  emitBoardsChanged();
}

export async function exportBoardBackup(id: string, title?: string): Promise<void> {
  const data = await requestJson<Record<string, unknown>>(
    `/api/boards/${id}/export`,
  );
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const safeName = (title || id)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName || "board"}.miro-backup.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Assets
export async function uploadLocalImageAsset(dataUrl: string): Promise<string> {
  const data = await requestJson<{ url: string }>("/api/assets", {
    method: "POST",
    body: JSON.stringify({ dataUrl }),
  });
  return data.url;
}

// Trash
export async function fetchTrash(): Promise<TrashItem[]> {
  const data = await requestJson<{ items: TrashItem[] }>("/api/trash");
  return data.items;
}

export async function restoreFromTrash(
  id: string,
  orgId?: string,
): Promise<{ id: string; orgId: string }> {
  const data = await requestJson<{ id: string; orgId: string }>(
    `/api/trash/${id}/restore`,
    {
      method: "POST",
      body: JSON.stringify({ orgId }),
    },
  );
  emitBoardsChanged();
  return data;
}

export async function purgeFromTrash(id: string): Promise<void> {
  await requestJson(`/api/trash/${id}`, { method: "DELETE" });
  emitBoardsChanged();
}

// Backups
export async function fetchBackupStatus(): Promise<BackupStatus> {
  return requestJson<BackupStatus>("/api/backup-status");
}

export async function triggerBackup(): Promise<{
  ok: boolean;
  backupCount: number;
  lastBackupAt: number | null;
}> {
  return requestJson("/api/backup", { method: "POST" });
}

// AI DSL Bridge
export async function fetchBoardDsl(
  boardId: string,
  options?: { ids?: string[]; frameId?: string; includeCoords?: boolean },
): Promise<{ boardId: string; title: string; dsl: string }> {
  const qs = new URLSearchParams();
  if (options?.frameId) qs.set("frameId", options.frameId);
  if (options?.ids && options.ids.length > 0) {
    qs.set("ids", options.ids.join(","));
  }
  if (options?.includeCoords) qs.set("includeCoords", "true");
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return requestJson(`/api/boards/${boardId}/dsl${suffix}`);
}

export async function previewBoardDslPatch(
  boardId: string,
  dsl: string,
  mode: "patch" | "create" = "patch",
): Promise<{
  ok: boolean;
  stats: { created: number; updated: number; deleted: number; warnings: string[] };
  layers: Record<string, unknown>;
  layerIds: string[];
}> {
  return requestJson(`/api/boards/${boardId}/dsl`, {
    method: "POST",
    body: JSON.stringify({ dsl, mode, dryRun: true, returnState: true }),
  });
}

// Spaces
export async function fetchSpaces(workspaceId: string): Promise<Space[]> {
  const data = await requestJson<{ spaces: Space[] }>(
    `/api/spaces?orgId=${encodeURIComponent(workspaceId)}`,
  );
  return data.spaces;
}

export async function createSpace(params: {
  workspaceId: string;
  name: string;
  color?: string;
  parentSpaceId?: string | null;
}): Promise<Space> {
  const space = await requestJson<Space>("/api/spaces", {
    method: "POST",
    body: JSON.stringify(params),
  });
  emitBoardsChanged();
  return space;
}

export async function deleteSpace(id: string): Promise<void> {
  await requestJson(`/api/spaces/${id}`, { method: "DELETE" });
  emitBoardsChanged();
}

// Global FTS5 Search
export type GlobalSearchResult = {
  boardId: string;
  orgId: string;
  title: string;
  updatedAt: number;
  snippet?: string;
  matchLayerId?: string | null;
  matchLayerLabel?: string | null;
};

export async function searchGlobal(
  query: string,
  orgId?: string,
): Promise<GlobalSearchResult[]> {
  const qs = new URLSearchParams();
  if (query.trim()) qs.set("q", query.trim());
  if (orgId) qs.set("orgId", orgId);
  qs.set("limit", "20");
  const data = await requestJson<{ results: GlobalSearchResult[] }>(
    `/api/search?${qs.toString()}`,
  );
  return data.results;
}

// Persona Blueprints
export async function fetchBlueprints(): Promise<BlueprintTemplate[]> {
  const data = await requestJson<{ blueprints: BlueprintTemplate[] }>(
    "/api/blueprints",
  );
  return data.blueprints;
}

export async function instantiateBlueprint(params: {
  blueprintId: string;
  orgId: string;
  spaceId?: string | null;
  title?: string;
  userId?: string;
}): Promise<string> {
  const data = await requestJson<{ id: string }>(
    `/api/blueprints/${params.blueprintId}/instantiate`,
    {
      method: "POST",
      body: JSON.stringify({
        orgId: params.orgId,
        spaceId: params.spaceId,
        title: params.title,
        userId: params.userId,
      }),
    },
  );
  emitBoardsChanged();
  return data.id;
}

export async function saveBoardAsBlueprint(params: {
  fromBoardId: string;
  name: string;
  persona?: BlueprintTemplate["persona"];
  category?: string;
  description?: string;
}): Promise<BlueprintTemplate> {
  return requestJson<BlueprintTemplate>("/api/blueprints", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export async function deleteBlueprint(id: string): Promise<void> {
  await requestJson(`/api/blueprints/${id}`, { method: "DELETE" });
}
