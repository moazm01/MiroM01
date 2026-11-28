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

export type BoardRecord = {
  _id: string;
  orgId: string;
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
  if (typeof window !== "undefined") {
    const host =
      window.location.hostname === "localhost" ? "localhost" : "127.0.0.1";
    return `${window.location.protocol}//${host}:3101`;
  }
  return process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:3101";
}

export function getBackendWsUrl(): string {
  if (typeof window !== "undefined") {
    const host =
      window.location.hostname === "localhost" ? "localhost" : "127.0.0.1";
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${host}:3101/ws`;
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
}): Promise<BoardRecord[]> {
  const qs = new URLSearchParams({ orgId: params.orgId });
  if (params.userId) qs.set("userId", params.userId);
  if (params.search) qs.set("search", params.search);
  if (params.favourites) qs.set("favourites", params.favourites);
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
  title: string;
}): Promise<void> {
  await requestJson(`/api/boards/${params.id}`, {
    method: "PATCH",
    body: JSON.stringify({ title: params.title }),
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
