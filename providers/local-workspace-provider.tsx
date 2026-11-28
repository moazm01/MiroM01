"use client";

import { useTheme } from "next-themes";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

import { Loading } from "@/components/auth/loading";
import {
  createUser as apiCreateUser,
  createWorkspace as apiCreateWorkspace,
  deleteUser as apiDeleteUser,
  deleteWorkspace as apiDeleteWorkspace,
  fetchSessionState,
  fetchUsers,
  fetchWorkspaces,
  subscribeBoardsChanged,
  updateSessionState,
  updateUser as apiUpdateUser,
  updateWorkspace as apiUpdateWorkspace,
  type LocalUser,
  type SessionState,
  type Workspace,
} from "@/lib/local-api";
import type { UITheme, WheelMode } from "@/types/canvas";

type LocalWorkspaceContextValue = {
  isLoaded: boolean;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  setActiveWorkspaceId: (id: string) => void;
  createWorkspace: (name: string, color?: string) => Promise<Workspace>;
  renameWorkspace: (id: string, name: string, color?: string) => Promise<Workspace>;
  removeWorkspace: (id: string) => Promise<void>;

  users: LocalUser[];
  activeUser: LocalUser;
  userId: string;
  userName: string;
  setActiveUserId: (id: string) => void;
  createUser: (name: string, color?: string) => Promise<LocalUser>;
  editUser: (id: string, name: string, color?: string) => Promise<LocalUser>;
  removeUser: (id: string) => Promise<void>;

  session: SessionState | null;
  setLastRoute: (route: string) => void;
  setUiThemePreference: (theme: UITheme) => void;
  setWheelModePreference: (mode: WheelMode) => void;

  backendError: string | null;
  retryConnection: () => void;
};

const FALLBACK_USER: LocalUser = {
  id: "local-owner",
  name: "You",
  color: "#2563EB",
  createdAt: 0,
};

const LocalWorkspaceContext = createContext<LocalWorkspaceContextValue | null>(
  null,
);

export const LocalWorkspaceProvider = ({ children }: PropsWithChildren) => {
  const { setTheme } = useTheme();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [users, setUsers] = useState<LocalUser[]>([FALLBACK_USER]);
  const [session, setSession] = useState<SessionState | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const syncedThemeOnce = useRef(false);

  const load = useCallback(async () => {
    try {
      const [wsList, userList, sess] = await Promise.all([
        fetchWorkspaces(),
        fetchUsers(),
        fetchSessionState(),
      ]);
      setWorkspaces(wsList);
      setUsers(userList.length > 0 ? userList : [FALLBACK_USER]);
      setSession(sess);
      setBackendError(null);

      if (!syncedThemeOnce.current && sess.uiTheme) {
        syncedThemeOnce.current = true;
        setTheme(sess.uiTheme);
      }
      setIsLoaded(true);
    } catch (err) {
      setBackendError(
        err instanceof Error
          ? err.message
          : "Unable to reach local Miro database server (127.0.0.1:3101).",
      );
      setIsLoaded(true);
    }
  }, [setTheme]);

  useEffect(() => {
    load();
    return subscribeBoardsChanged(() => {
      load();
    });
  }, [load]);

  const setActiveWorkspaceId = useCallback((id: string) => {
    setSession((prev) => (prev ? { ...prev, activeWorkspaceId: id } : prev));
    updateSessionState({ activeWorkspaceId: id }).catch(() => {});
  }, []);

  const createWorkspace = useCallback(
    async (name: string, color?: string) => {
      const created = await apiCreateWorkspace(name, color);
      await updateSessionState({ activeWorkspaceId: created.id });
      await load();
      return created;
    },
    [load],
  );

  const renameWorkspace = useCallback(
    async (id: string, name: string, color?: string) => {
      const updated = await apiUpdateWorkspace({ id, name, color });
      await load();
      return updated;
    },
    [load],
  );

  const removeWorkspace = useCallback(
    async (id: string) => {
      await apiDeleteWorkspace(id);
      await load();
    },
    [load],
  );

  const setActiveUserId = useCallback((id: string) => {
    setSession((prev) => (prev ? { ...prev, activeUserId: id } : prev));
    updateSessionState({ activeUserId: id }).catch(() => {});
  }, []);

  const createUser = useCallback(
    async (name: string, color?: string) => {
      const created = await apiCreateUser({ name, color });
      await updateSessionState({ activeUserId: created.id });
      await load();
      return created;
    },
    [load],
  );

  const editUser = useCallback(
    async (id: string, name: string, color?: string) => {
      const updated = await apiUpdateUser({ id, name, color });
      await load();
      return updated;
    },
    [load],
  );

  const removeUser = useCallback(
    async (id: string) => {
      await apiDeleteUser(id);
      await load();
    },
    [load],
  );

  const setLastRoute = useCallback((route: string) => {
    setSession((prev) => (prev ? { ...prev, lastRoute: route } : prev));
    updateSessionState({ lastRoute: route }).catch(() => {});
  }, []);

  const setUiThemePreference = useCallback(
    (uiTheme: UITheme) => {
      setTheme(uiTheme);
      setSession((prev) => (prev ? { ...prev, uiTheme } : prev));
      updateSessionState({ uiTheme }).catch(() => {});
    },
    [setTheme],
  );

  const setWheelModePreference = useCallback((wheelMode: WheelMode) => {
    setSession((prev) => (prev ? { ...prev, wheelMode } : prev));
    updateSessionState({ wheelMode }).catch(() => {});
  }, []);

  const activeWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === session?.activeWorkspaceId) ||
      workspaces[0] ||
      null,
    [workspaces, session?.activeWorkspaceId],
  );

  const activeUser = useMemo(
    () =>
      users.find((u) => u.id === session?.activeUserId) ||
      users[0] ||
      FALLBACK_USER,
    [users, session?.activeUserId],
  );

  const value = useMemo<LocalWorkspaceContextValue>(
    () => ({
      isLoaded,
      workspaces,
      activeWorkspace,
      setActiveWorkspaceId,
      createWorkspace,
      renameWorkspace,
      removeWorkspace,
      users,
      activeUser,
      userId: activeUser.id,
      userName: activeUser.name,
      setActiveUserId,
      createUser,
      editUser,
      removeUser,
      session,
      setLastRoute,
      setUiThemePreference,
      setWheelModePreference,
      backendError,
      retryConnection: load,
    }),
    [
      isLoaded,
      workspaces,
      activeWorkspace,
      setActiveWorkspaceId,
      createWorkspace,
      renameWorkspace,
      removeWorkspace,
      users,
      activeUser,
      setActiveUserId,
      createUser,
      editUser,
      removeUser,
      session,
      setLastRoute,
      setUiThemePreference,
      setWheelModePreference,
      backendError,
      load,
    ],
  );

  if (!isLoaded) {
    return <Loading />;
  }

  return (
    <LocalWorkspaceContext.Provider value={value}>
      {children}
    </LocalWorkspaceContext.Provider>
  );
};

export const useLocalWorkspace = () => {
  const ctx = useContext(LocalWorkspaceContext);
  if (!ctx) {
    throw new Error(
      "useLocalWorkspace must be used inside LocalWorkspaceProvider",
    );
  }
  return ctx;
};
