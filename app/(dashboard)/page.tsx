"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { BlueprintsModal } from "./_components/blueprints-modal";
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
  const spaceId = searchParams.get("spaceId") || undefined;
  const tag = searchParams.get("tag") || undefined;

  const [blueprintsOpen, setBlueprintsOpen] = useState(false);
  const didCheckResumeRef = useRef(false);

  useEffect(() => {
    const onOpenBlueprints = () => setBlueprintsOpen(true);
    window.addEventListener("miro:open-blueprints", onOpenBlueprints);
    return () =>
      window.removeEventListener("miro:open-blueprints", onOpenBlueprints);
  }, []);

  // Session continuity: when landing cleanly on '/', resume last open board if one exists
  useEffect(() => {
    if (didCheckResumeRef.current) return;
    if (!session) return;

    didCheckResumeRef.current = true;

    const hasExplicitDashboardQuery = Boolean(
      view === "dashboard" || search || favourites || trash || spaceId || tag,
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
      <div className="flex-1 min-h-0 px-3 sm:px-5 pb-6 pt-2 flex flex-col items-center justify-center gap-3 text-center">
        <div className="surface-card rounded-2xl p-6 sm:p-8 max-w-md w-full flex flex-col items-center gap-3">
          <p className="text-lg font-semibold tracking-[-0.02em]">
            Local Miro M01 backend server is not reachable
          </p>
          <p className="text-sm text-muted-foreground">{backendError}</p>
          <button
            type="button"
            onClick={retryConnection}
            className="mt-1 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 active:scale-[0.98] transition"
          >
            Retry connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 px-3 sm:px-5 pb-6 pt-2 overflow-y-auto">
      {trash ? (
        <TrashView />
      ) : !activeWorkspace ? (
        <EmptyOrg />
      ) : (
        <BoardList
          orgId={activeWorkspace.id}
          query={{ search, favourites, spaceId, tag }}
          onOpenBlueprints={() => setBlueprintsOpen(true)}
        />
      )}
      <BlueprintsModal
        open={blueprintsOpen}
        onOpenChange={setBlueprintsOpen}
        spaceId={spaceId}
      />
    </div>
  );
};

export default DashboardPage;
