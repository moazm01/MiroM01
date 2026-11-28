"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { BoardList } from "./_components/board-list";
import { EmptyOrg } from "./_components/empty-org";
import { TrashView } from "./_components/trash-view";

const DashboardPage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    activeWorkspace,
    session,
    setLastRoute,
    backendError,
    retryConnection,
  } = useLocalWorkspace();

  const search = searchParams.get("search") || undefined;
  const favourites = searchParams.get("favourites") || undefined;
  const trash = searchParams.get("trash") || undefined;
  const view = searchParams.get("view") || undefined;

  const didCheckResumeRef = useRef(false);

  // Session continuity: when landing cleanly on '/', resume last open board if one exists
  useEffect(() => {
    if (didCheckResumeRef.current) return;
    if (!session) return;

    didCheckResumeRef.current = true;

    const hasExplicitDashboardQuery = Boolean(
      view === "dashboard" || search || favourites || trash,
    );

    if (
      !hasExplicitDashboardQuery &&
      session.lastRoute &&
      session.lastRoute.startsWith("/board/")
    ) {
      router.replace(session.lastRoute);
      return;
    }

    if (hasExplicitDashboardQuery || session.lastRoute !== "/") {
      const target = favourites
        ? "/?favourites=true"
        : trash
          ? "/?trash=true"
          : "/";
      if (session.lastRoute !== target) {
        setLastRoute(target);
      }
    }
  }, [session, view, search, favourites, trash, router, setLastRoute]);

  useEffect(() => {
    if (view === "dashboard") {
      setLastRoute("/");
    } else if (favourites) {
      setLastRoute("/?favourites=true");
    } else if (trash) {
      setLastRoute("/?trash=true");
    }
  }, [view, favourites, trash, setLastRoute]);

  if (backendError) {
    return (
      <div className="flex-1 h-[calc(100%-80px)] p-6 flex flex-col items-center justify-center gap-3 text-center">
        <p className="text-lg font-semibold">
          Local Miro backend server is not reachable
        </p>
        <p className="text-sm text-muted-foreground max-w-md">{backendError}</p>
        <button
          onClick={retryConnection}
          className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
        >
          Retry connection
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 h-[calc(100%-80px)] p-6 overflow-y-auto">
      {trash ? (
        <TrashView />
      ) : !activeWorkspace ? (
        <EmptyOrg />
      ) : (
        <BoardList
          orgId={activeWorkspace.id}
          query={{ search, favourites }}
        />
      )}
    </div>
  );
};

export default DashboardPage;
