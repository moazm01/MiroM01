"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { getBackendHttpUrl, getBackendWsUrl } from "@/lib/local-api";
import type {
  BoardPalette,
  BoardPattern,
  Camera,
  Color,
  Layer,
} from "@/types/canvas";

export type PresenceState = {
  cursor: { x: number; y: number } | null;
  selection: string[];
  pencilDraft: [x: number, y: number, pressure: number][] | null;
  penColor: Color | null;
};

export type UserInfo = {
  name?: string;
  picture?: string;
  color?: string;
};

export type RoomUser = {
  connectionId: number;
  clientId?: string;
  info?: UserInfo;
  presence: PresenceState;
};

export type StorageRoot = {
  layers: Record<string, Layer>;
  layerIds: string[];
};

export type BoardMeta = {
  camera: Camera;
  boardTheme: BoardPalette;
  boardPattern: BoardPattern;
};

export type SyncStatus =
  | "connecting"
  | "saved"
  | "saving"
  | "reconnecting"
  | "error";

const MAX_HISTORY = 100;

export function shallow<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (
    typeof a !== "object" ||
    a === null ||
    typeof b !== "object" ||
    b === null
  ) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!Object.is(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a as Record<string, unknown>);
  const keysB = Object.keys(b as Record<string, unknown>);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (
      !Object.prototype.hasOwnProperty.call(b, key) ||
      !Object.is(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
      )
    ) {
      return false;
    }
  }
  return true;
}

export class LiveObject<T extends Record<string, unknown>> {
  private data: T;

  constructor(initial: T) {
    this.data = { ...initial };
  }

  get<K extends keyof T>(key: K): T[K] {
    return this.data[key];
  }

  set<K extends keyof T>(key: K, value: T[K]): void {
    this.data = { ...this.data, [key]: value };
  }

  update(patch: Partial<T>): void {
    this.data = { ...this.data, ...patch };
  }

  toObject(): T {
    return { ...this.data };
  }
}

export class LiveMap<
  K extends string,
  V extends LiveObject<Record<string, unknown>>,
> {
  private map: Map<K, V>;

  constructor(entries?: Iterable<readonly [K, V]>) {
    this.map = new Map(entries);
  }

  get size(): number {
    return this.map.size;
  }

  get(key: K): V | undefined {
    return this.map.get(key);
  }

  set(key: K, value: V): void {
    this.map.set(key, value);
  }

  delete(key: K): boolean {
    return this.map.delete(key);
  }

  toJSON(): Record<string, Record<string, unknown>> {
    const out: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of this.map.entries()) {
      out[k] = v.toObject();
    }
    return out;
  }
}

export class LiveList<T> {
  private items: T[];

  constructor(initial: T[] = []) {
    this.items = [...initial];
  }

  push(item: T): number {
    return this.items.push(item);
  }

  indexOf(item: T): number {
    return this.items.indexOf(item);
  }

  delete(index: number): void {
    if (index >= 0 && index < this.items.length) {
      this.items.splice(index, 1);
    }
  }

  move(fromIndex: number, toIndex: number): void {
    if (
      fromIndex < 0 ||
      fromIndex >= this.items.length ||
      toIndex < 0 ||
      toIndex >= this.items.length
    ) {
      return;
    }
    const [item] = this.items.splice(fromIndex, 1);
    this.items.splice(toIndex, 0, item);
  }

  toJSON(): T[] {
    return [...this.items];
  }
}

type HistoryEntry = {
  layers: Record<string, Layer>;
  layerIds: string[];
  selection: string[];
};

function cloneLayer(v: Layer): Layer {
  if ("points" in v && Array.isArray(v.points)) {
    return {
      ...v,
      fill: { ...v.fill },
      points: v.points.map((p) => [...p]),
    };
  }
  return { ...v, fill: { ...v.fill } };
}

function cloneLayers(layers: Record<string, Layer>): Record<string, Layer> {
  const out: Record<string, Layer> = {};
  for (const [k, v] of Object.entries(layers)) {
    out[k] = cloneLayer(v);
  }
  return out;
}

class LocalRoomStore {
  readonly boardId: string;
  readonly clientId: string;
  private userName: string;
  private userColor: string;
  private ws: WebSocket | null = null;
  private destroyed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private presenceTimer: ReturnType<typeof setTimeout> | null = null;
  private cameraTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingPresenceFlush = false;
  private dirtyStorage = false;
  private dirtyCamera = false;

  private listeners = new Set<() => void>();
  private initialized = false;
  private status: SyncStatus = "connecting";
  private errorMessage: string | null = null;

  private storage: StorageRoot = { layers: {}, layerIds: [] };
  private meta: BoardMeta = {
    camera: { x: 0, y: 0, zoom: 1 },
    boardTheme: "classic",
    boardPattern: "dots",
  };
  private self: RoomUser;
  private others: RoomUser[] = [];

  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private historyPaused = false;
  private pausedSnapshot: HistoryEntry | null = null;
  private pausedHadStorageChange = false;

  private activeTx: {
    depth: number;
    beforeSnapshot: HistoryEntry;
    liveMap: LiveMap<string, LiveObject<Layer>>;
    liveList: LiveList<string>;
    presenceAddedToHistory: boolean;
    presencePatch: Partial<PresenceState> | null;
  } | null = null;

  private version = 0;

  constructor(
    boardId: string,
    initialPresence: PresenceState,
    userName = "You",
    userColor = "#2563EB",
  ) {
    this.boardId = boardId;
    this.clientId = `tab_${Math.random().toString(36).slice(2, 10)}`;
    this.userName = userName;
    this.userColor = userColor;
    this.self = {
      connectionId: 0,
      info: { name: userName, picture: "", color: userColor },
      presence: { ...initialPresence },
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  getInitialized(): boolean {
    return this.initialized;
  }

  getErrorMessage(): string | null {
    return this.errorMessage;
  }

  getSyncStatus(): SyncStatus {
    return this.status;
  }

  getStorage(): StorageRoot {
    return this.storage;
  }

  getMeta(): BoardMeta {
    return this.meta;
  }

  getSelf(): RoomUser {
    return this.self;
  }

  getOthers(): RoomUser[] {
    return this.others;
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  connect() {
    this.destroyed = false;
    this.openSocket();

    if (typeof window !== "undefined") {
      window.addEventListener("beforeunload", this.handleUnloadFlush);
      window.addEventListener("pagehide", this.handleUnloadFlush);
      document.addEventListener("visibilitychange", this.handleVisibilityFlush);
    }
  }

  destroy() {
    this.destroyed = true;
    this.flushBeacon();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.presenceTimer) clearTimeout(this.presenceTimer);
    if (this.cameraTimer) clearTimeout(this.cameraTimer);
    if (typeof window !== "undefined") {
      window.removeEventListener("beforeunload", this.handleUnloadFlush);
      window.removeEventListener("pagehide", this.handleUnloadFlush);
      document.removeEventListener(
        "visibilitychange",
        this.handleVisibilityFlush,
      );
    }
    if (this.ws) {
      try {
        this.ws.close(1000, "Component unmount");
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private handleVisibilityFlush = () => {
    if (document.visibilityState === "hidden") {
      this.flushBeacon();
    }
  };

  private handleUnloadFlush = () => {
    this.flushBeacon();
  };

  flushBeacon() {
    if (!this.initialized || (!this.dirtyStorage && !this.dirtyCamera)) return;
    if (typeof navigator === "undefined" || !navigator.sendBeacon) return;
    try {
      const payload = JSON.stringify({
        layers: this.storage.layers,
        layerIds: this.storage.layerIds,
        camera: this.meta.camera,
        boardTheme: this.meta.boardTheme,
        boardPattern: this.meta.boardPattern,
        clientId: this.clientId,
      });
      navigator.sendBeacon(
        `${getBackendHttpUrl()}/api/boards/${this.boardId}/state`,
        new Blob([payload], { type: "text/plain" }),
      );
      this.dirtyStorage = false;
      this.dirtyCamera = false;
    } catch {
      // ignore
    }
  }

  private openSocket() {
    if (this.destroyed) return;

    const wsUrl = `${getBackendWsUrl()}?boardId=${encodeURIComponent(
      this.boardId,
    )}&clientId=${encodeURIComponent(this.clientId)}&name=${encodeURIComponent(
      this.userName,
    )}&color=${encodeURIComponent(this.userColor)}`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.errorMessage = null;
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === "init") {
          this.self = {
            ...this.self,
            connectionId: Number(msg.connectionId || 1),
          };
          this.storage = {
            layers: (msg.layers as Record<string, Layer>) || {},
            layerIds: (msg.layerIds as string[]) || [],
          };
          this.meta = {
            camera: (msg.camera as Camera) || { x: 0, y: 0, zoom: 1 },
            boardTheme: (msg.boardTheme as BoardPalette) || "classic",
            boardPattern: (msg.boardPattern as BoardPattern) || "dots",
          };
          this.version = Number(msg.version || 1);
          this.others = Array.isArray(msg.others)
            ? (msg.others as RoomUser[])
            : [];
          this.initialized = true;
          this.status = "saved";
          this.dirtyStorage = false;
          this.dirtyCamera = false;
          this.emit();
          return;
        }

        if (msg.type === "ack") {
          this.version = Number(msg.version || this.version);
          this.status = "saved";
          this.dirtyStorage = false;
          this.emit();
          return;
        }

        if (msg.type === "state_sync") {
          if (msg.originClientId === this.clientId) return;
          this.storage = {
            layers: (msg.layers as Record<string, Layer>) || {},
            layerIds: (msg.layerIds as string[]) || [],
          };
          this.version = Number(msg.version || this.version);
          this.status = "saved";
          this.emit();
          return;
        }

        if (msg.type === "meta_sync") {
          if (msg.originClientId === this.clientId) return;
          this.meta = {
            ...this.meta,
            boardTheme: (msg.boardTheme as BoardPalette) || this.meta.boardTheme,
            boardPattern:
              (msg.boardPattern as BoardPattern) || this.meta.boardPattern,
          };
          this.emit();
          return;
        }

        if (msg.type === "presence_join") {
          const user = msg.user as RoomUser;
          if (!user || user.connectionId === this.self.connectionId) return;
          this.others = [
            ...this.others.filter((u) => u.connectionId !== user.connectionId),
            user,
          ];
          this.emit();
          return;
        }

        if (msg.type === "presence_update") {
          const connId = Number(msg.connectionId);
          const presence = msg.presence as PresenceState;
          this.others = this.others.map((u) =>
            u.connectionId === connId ? { ...u, presence } : u,
          );
          this.emit();
          return;
        }

        if (msg.type === "presence_leave") {
          const connId = Number(msg.connectionId);
          this.others = this.others.filter((u) => u.connectionId !== connId);
          this.emit();
        }
      };

      ws.onclose = (ev) => {
        this.ws = null;
        if (this.destroyed) return;
        if (ev.code === 4004) {
          this.status = "error";
          this.errorMessage = "Board was deleted or no longer exists.";
          this.emit();
          return;
        }
        this.status = "reconnecting";
        this.emit();
        this.reconnectTimer = setTimeout(() => {
          this.openSocket();
        }, 1000);
      };

      ws.onerror = () => {
        if (!this.initialized) {
          this.fallbackHttpInit();
        }
      };
    } catch {
      this.fallbackHttpInit();
    }
  }

  private async fallbackHttpInit() {
    try {
      const res = await fetch(
        `${getBackendHttpUrl()}/api/boards/${this.boardId}/state`,
        { cache: "no-store" },
      );
      if (!res.ok) {
        this.status = "error";
        this.errorMessage = "Board not found.";
        this.initialized = true;
        this.emit();
        return;
      }
      const data = await res.json();
      this.storage = {
        layers: data.layers || {},
        layerIds: data.layerIds || [],
      };
      this.meta = {
        camera: data.camera || { x: 0, y: 0, zoom: 1 },
        boardTheme: data.boardTheme || "classic",
        boardPattern: data.boardPattern || "dots",
      };
      this.version = Number(data.version || 1);
      this.initialized = true;
      this.status = "reconnecting";
      this.emit();
    } catch {
      this.status = "error";
      this.errorMessage =
        "Cannot connect to local Miro server (127.0.0.1:3101).";
      this.initialized = true;
      this.emit();
    }
  }

  setCamera = (next: Camera | ((prev: Camera) => Camera)) => {
    const resolved =
      typeof next === "function" ? next(this.meta.camera) : next;
    const clamped: Camera = {
      x: Math.round(resolved.x),
      y: Math.round(resolved.y),
      zoom: Math.max(0.15, Math.min(4, Number(resolved.zoom.toFixed(3)))),
    };
    this.meta = { ...this.meta, camera: clamped };
    this.dirtyCamera = true;
    this.emit();

    if (this.cameraTimer) clearTimeout(this.cameraTimer);
    this.cameraTimer = setTimeout(() => {
      this.cameraTimer = null;
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: "meta_update",
            camera: this.meta.camera,
          }),
        );
        this.dirtyCamera = false;
      }
    }, 350);
  };

  setBoardAppearance = (patch: {
    boardTheme?: BoardPalette;
    boardPattern?: BoardPattern;
  }) => {
    this.meta = {
      ...this.meta,
      boardTheme: patch.boardTheme || this.meta.boardTheme,
      boardPattern: patch.boardPattern || this.meta.boardPattern,
    };
    this.emit();

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "meta_update",
          boardTheme: this.meta.boardTheme,
          boardPattern: this.meta.boardPattern,
        }),
      );
    } else {
      fetch(`${getBackendHttpUrl()}/api/boards/${this.boardId}/meta`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boardTheme: this.meta.boardTheme,
          boardPattern: this.meta.boardPattern,
          clientId: this.clientId,
        }),
      }).catch(() => {});
    }
  };

  private snapshotCurrent(): HistoryEntry {
    return {
      layers: cloneLayers(this.storage.layers),
      layerIds: [...this.storage.layerIds],
      selection: [...this.self.presence.selection],
    };
  }

  private pushUndo(entry: HistoryEntry) {
    this.undoStack = [...this.undoStack.slice(-(MAX_HISTORY - 1)), entry];
    this.redoStack = [];
  }

  private sendStorageCommit(immediate: boolean) {
    this.dirtyStorage = true;
    this.status = "saving";

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "commit_state",
          baseVersion: this.version,
          layers: this.storage.layers,
          layerIds: this.storage.layerIds,
          camera: this.meta.camera,
          immediate,
          opId: `${this.clientId}_${Date.now()}`,
        }),
      );
    } else {
      fetch(`${getBackendHttpUrl()}/api/boards/${this.boardId}/state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layers: this.storage.layers,
          layerIds: this.storage.layerIds,
          camera: this.meta.camera,
          clientId: this.clientId,
        }),
      })
        .then((r) => {
          if (r.ok) {
            this.dirtyStorage = false;
            this.status = this.ws ? "saved" : "reconnecting";
            this.emit();
          }
        })
        .catch(() => {
          this.status = "reconnecting";
          this.emit();
        });
    }
  }

  setMyPresence = (
    patch: Partial<PresenceState>,
    options?: { addToHistory?: boolean },
  ) => {
    if (options?.addToHistory && !this.historyPaused) {
      this.pushUndo(this.snapshotCurrent());
    }

    this.self = {
      ...this.self,
      presence: {
        ...this.self.presence,
        ...patch,
      },
    };
    this.emit();

    this.pendingPresenceFlush = true;
    if (!this.presenceTimer) {
      this.presenceTimer = setTimeout(() => {
        this.presenceTimer = null;
        if (
          this.pendingPresenceFlush &&
          this.ws &&
          this.ws.readyState === WebSocket.OPEN
        ) {
          this.pendingPresenceFlush = false;
          this.ws.send(
            JSON.stringify({
              type: "presence",
              presence: this.self.presence,
            }),
          );
        }
      }, 16);
    }
  };

  runMutation<Args extends unknown[], R>(
    callback: (
      ctx: {
        storage: {
          get: <K extends "layers" | "layerIds">(
            key: K,
          ) => K extends "layers"
            ? LiveMap<string, LiveObject<Layer>>
            : LiveList<string>;
        };
        self: RoomUser;
        setMyPresence: (
          patch: Partial<PresenceState>,
          options?: { addToHistory?: boolean },
        ) => void;
      },
      ...args: Args
    ) => R,
    ...args: Args
  ): R {
    const isOutermost = this.activeTx === null;
    if (isOutermost) {
      this.activeTx = {
        depth: 0,
        beforeSnapshot: this.snapshotCurrent(),
        liveMap: new LiveMap<string, LiveObject<Layer>>(
          Object.entries(this.storage.layers).map(([k, v]) => [
            k,
            new LiveObject(cloneLayer(v)) as LiveObject<Layer>,
          ]),
        ),
        liveList: new LiveList<string>(this.storage.layerIds),
        presenceAddedToHistory: false,
        presencePatch: null,
      };
    }

    const tx = this.activeTx!;
    tx.depth += 1;

    const wrappedSetMyPresence = (
      patch: Partial<PresenceState>,
      options?: { addToHistory?: boolean },
    ) => {
      if (options?.addToHistory) tx.presenceAddedToHistory = true;
      tx.presencePatch = { ...(tx.presencePatch || {}), ...patch };
    };

    const storageProxy = {
      get: <K extends "layers" | "layerIds">(key: K) => {
        return (key === "layers"
          ? tx.liveMap
          : tx.liveList) as K extends "layers"
          ? LiveMap<string, LiveObject<Layer>>
          : LiveList<string>;
      },
    };

    try {
      return callback(
        {
          storage: storageProxy,
          self: this.self,
          setMyPresence: wrappedSetMyPresence,
        },
        ...args,
      );
    } finally {
      tx.depth -= 1;
      if (tx.depth === 0) {
        this.activeTx = null;
        const nextLayers = tx.liveMap.toJSON() as Record<string, Layer>;
        const nextLayerIds = tx.liveList.toJSON();

        const storageChanged =
          JSON.stringify(nextLayers) !== JSON.stringify(this.storage.layers) ||
          JSON.stringify(nextLayerIds) !==
            JSON.stringify(this.storage.layerIds);

        if (storageChanged) {
          if (this.historyPaused) {
            this.pausedHadStorageChange = true;
          } else {
            this.pushUndo(tx.beforeSnapshot);
          }

          this.storage = {
            layers: nextLayers,
            layerIds: nextLayerIds,
          };
          this.sendStorageCommit(!this.historyPaused);
        } else if (tx.presenceAddedToHistory && !this.historyPaused) {
          this.pushUndo(tx.beforeSnapshot);
        }

        if (tx.presencePatch) {
          this.setMyPresence(tx.presencePatch);
        } else if (storageChanged) {
          this.emit();
        }
      }
    }
  }

  replaceBoardState = (
    nextLayers: Record<string, Layer>,
    nextLayerIds: string[],
  ) => {
    this.pushUndo(this.snapshotCurrent());
    this.storage = {
      layers: cloneLayers(nextLayers),
      layerIds: [...nextLayerIds],
    };
    this.sendStorageCommit(true);
    this.emit();
  };

  history = {
    pause: () => {
      if (!this.historyPaused) {
        this.historyPaused = true;
        this.pausedSnapshot = this.snapshotCurrent();
        this.pausedHadStorageChange = false;
      }
    },
    resume: () => {
      if (this.historyPaused) {
        this.historyPaused = false;
        if (this.pausedHadStorageChange && this.pausedSnapshot) {
          this.pushUndo(this.pausedSnapshot);
          this.sendStorageCommit(true);
        }
        this.pausedSnapshot = null;
        this.pausedHadStorageChange = false;
        this.emit();
      }
    },
    undo: () => {
      if (this.undoStack.length === 0) return;
      const prev = this.undoStack[this.undoStack.length - 1];
      this.undoStack = this.undoStack.slice(0, -1);
      this.redoStack = [...this.redoStack, this.snapshotCurrent()].slice(
        -MAX_HISTORY,
      );
      this.storage = {
        layers: cloneLayers(prev.layers),
        layerIds: [...prev.layerIds],
      };
      this.self = {
        ...this.self,
        presence: {
          ...this.self.presence,
          selection: [...prev.selection],
        },
      };
      this.sendStorageCommit(true);
      this.emit();
    },
    redo: () => {
      if (this.redoStack.length === 0) return;
      const next = this.redoStack[this.redoStack.length - 1];
      this.redoStack = this.redoStack.slice(0, -1);
      this.undoStack = [...this.undoStack, this.snapshotCurrent()].slice(
        -MAX_HISTORY,
      );
      this.storage = {
        layers: cloneLayers(next.layers),
        layerIds: [...next.layerIds],
      };
      this.self = {
        ...this.self,
        presence: {
          ...this.self.presence,
          selection: [...next.selection],
        },
      };
      this.sendStorageCommit(true);
      this.emit();
    },
  };
}

const RoomContext = createContext<LocalRoomStore | null>(null);

export const LiveblocksProvider = ({
  children,
}: {
  children: ReactNode;
  authEndpoint?: string;
  throttle?: number;
}) => {
  return <>{children}</>;
};

export const RoomProvider = ({
  id,
  initialPresence,
  userName = "You",
  userColor = "#2563EB",
  children,
}: {
  id: string;
  initialPresence: PresenceState;
  initialStorage?: unknown;
  userName?: string;
  userColor?: string;
  children: ReactNode;
}) => {
  const storeRef = useRef<LocalRoomStore | null>(null);
  if (!storeRef.current || storeRef.current.boardId !== id) {
    storeRef.current = new LocalRoomStore(
      id,
      initialPresence,
      userName,
      userColor,
    );
  }
  const store = storeRef.current;

  useEffect(() => {
    store.connect();
    return () => {
      store.destroy();
    };
  }, [store]);

  return <RoomContext.Provider value={store}>{children}</RoomContext.Provider>;
};

function useRoomStore(): LocalRoomStore {
  const store = useContext(RoomContext);
  if (!store) {
    throw new Error("Must be used inside RoomProvider");
  }
  return store;
}

export const ClientSideSuspense = ({
  fallback,
  children,
}: {
  fallback: ReactNode;
  children: ReactNode | (() => ReactNode);
}) => {
  const store = useRoomStore();
  const initialized = useSyncExternalStore(
    store.subscribe,
    () => store.getInitialized(),
    () => false,
  );
  const error = useSyncExternalStore(
    store.subscribe,
    () => store.getErrorMessage(),
    () => null,
  );

  if (!initialized) return <>{fallback}</>;
  if (error) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center gap-3 bg-background text-foreground p-6">
        <p className="text-base font-medium">{error}</p>
        <a
          href="/"
          className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm hover:bg-blue-700"
        >
          Back to boards
        </a>
      </div>
    );
  }

  return <>{typeof children === "function" ? children() : children}</>;
};

const DEFAULT_BOARD_META: BoardMeta = {
  camera: { x: 0, y: 0, zoom: 1 },
  boardTheme: "classic",
  boardPattern: "dots",
};

function useMemoizedStoreSnapshot<S, R>(
  store: LocalRoomStore,
  getRaw: () => S,
  selector: (raw: S) => R,
  isEqual: (a: R, b: R) => boolean = Object.is,
): R {
  const cacheRef = useRef<{ hasValue: boolean; value: R } | null>(null);
  const getSnapshot = () => {
    const next = selector(getRaw());
    if (cacheRef.current?.hasValue && isEqual(cacheRef.current.value, next)) {
      return cacheRef.current.value;
    }
    cacheRef.current = { hasValue: true, value: next };
    return next;
  };
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

export function useStorage<R>(
  selector: (root: StorageRoot) => R,
  isEqual?: (a: R, b: R) => boolean,
): R {
  const store = useRoomStore();
  return useMemoizedStoreSnapshot(
    store,
    () => store.getStorage(),
    selector,
    isEqual,
  );
}

export function useBoardMeta() {
  const store = useRoomStore();
  const meta = useSyncExternalStore(
    store.subscribe,
    () => store.getMeta(),
    () => DEFAULT_BOARD_META,
  );

  return {
    camera: meta.camera,
    boardTheme: meta.boardTheme,
    boardPattern: meta.boardPattern,
    setCamera: store.setCamera,
    setBoardAppearance: store.setBoardAppearance,
  };
}

export function useSelf<R = RoomUser>(
  selector: (me: RoomUser) => R = (me) => me as unknown as R,
  isEqual?: (a: R, b: R) => boolean,
): R {
  const store = useRoomStore();
  return useMemoizedStoreSnapshot(
    store,
    () => store.getSelf(),
    selector,
    isEqual,
  );
}

export function useOthers(): RoomUser[] {
  const store = useRoomStore();
  return useSyncExternalStore(
    store.subscribe,
    () => store.getOthers(),
    () => [],
  );
}

export function useOthersConnectionIds(): number[] {
  const store = useRoomStore();
  return useMemoizedStoreSnapshot(
    store,
    () => store.getOthers(),
    (others) => others.map((u) => u.connectionId),
    shallow,
  );
}

export function useOther<R>(
  connectionId: number,
  selector: (user: RoomUser) => R,
  isEqual?: (a: R | undefined, b: R | undefined) => boolean,
): R | undefined {
  const store = useRoomStore();
  return useMemoizedStoreSnapshot<RoomUser[], R | undefined>(
    store,
    () => store.getOthers(),
    (others) => {
      const found = others.find((u) => u.connectionId === connectionId);
      return found ? selector(found) : undefined;
    },
    isEqual,
  );
}

export function useOthersMapped<R>(
  selector: (user: RoomUser) => R,
  isEqual: (a: R, b: R) => boolean = shallow,
): [number, R][] {
  const store = useRoomStore();
  return useMemoizedStoreSnapshot(
    store,
    () => store.getOthers(),
    (others) => others.map((u) => [u.connectionId, selector(u)] as [number, R]),
    (a, b) => {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (a[i][0] !== b[i][0] || !isEqual(a[i][1], b[i][1])) return false;
      }
      return true;
    },
  );
}

export function useMutation<Args extends unknown[], R>(
  callback: (
    ctx: {
      storage: {
        get: <K extends "layers" | "layerIds">(
          key: K,
        ) => K extends "layers"
          ? LiveMap<string, LiveObject<Layer>>
          : LiveList<string>;
      };
      self: RoomUser;
      setMyPresence: (
        patch: Partial<PresenceState>,
        options?: { addToHistory?: boolean },
      ) => void;
    },
    ...args: Args
  ) => R,
  deps: React.DependencyList,
): (...args: Args) => R {
  const store = useRoomStore();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableCallback = useCallback(callback, deps);
  return useCallback(
    (...args: Args) => store.runMutation(stableCallback, ...args),
    [store, stableCallback],
  );
}

export function useHistory() {
  const store = useRoomStore();
  return store.history;
}

export function useReplaceBoardState() {
  const store = useRoomStore();
  return store.replaceBoardState;
}

export function useCanUndo(): boolean {
  const store = useRoomStore();
  return useSyncExternalStore(
    store.subscribe,
    () => store.canUndo(),
    () => false,
  );
}

export function useCanRedo(): boolean {
  const store = useRoomStore();
  return useSyncExternalStore(
    store.subscribe,
    () => store.canRedo(),
    () => false,
  );
}

export function useSyncStatus(): SyncStatus {
  const store = useRoomStore();
  return useSyncExternalStore(
    store.subscribe,
    () => store.getSyncStatus(),
    () => "connecting",
  );
}
