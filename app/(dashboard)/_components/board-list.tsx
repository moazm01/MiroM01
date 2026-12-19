"use client";

import { Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  fetchBoards,
  fetchSpaces,
  type Space,
  subscribeBoardsChanged,
  type BoardRecord,
} from "@/lib/local-api";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { BoardCard } from "./board-card";
import { EmptyBoards } from "./empty-boards";
import { EmptyFavourites } from "./empty-favourites";
import { EmptySearch } from "./empty-search";
import { NewBoardButton } from "./new-board-button";

type BoardListProps = {
  orgId: string;
  query: {
    search?: string;
    favourites?: string;
    spaceId?: string;
    tag?: string;
  };
  onOpenBlueprints?: () => void;
};

export const BoardList = ({ orgId, query, onOpenBlueprints }: BoardListProps) => {
  const router = useRouter();
  const { userId } = useLocalWorkspace();
  const [data, setData] = useState<BoardRecord[] | undefined>(undefined);
  const [spaces, setSpaces] = useState<Space[]>([]);

  const loadBoards = useCallback(async () => {
    try {
      const [boards, spaceList] = await Promise.all([
        fetchBoards({
          orgId,
          userId,
          search: query.search,
          favourites: query.favourites,
          spaceId: query.spaceId,
          tag: query.tag,
        }),
        fetchSpaces(orgId),
      ]);
      setData(boards);
      setSpaces(spaceList);
    } catch {
      setData([]);
    }
  }, [orgId, userId, query.search, query.favourites, query.spaceId, query.tag]);

  useEffect(() => {
    loadBoards();
    return subscribeBoardsChanged(() => {
      loadBoards();
    });
  }, [loadBoards]);

  const activeSpace = useMemo(
    () => spaces.find((s) => s.id === query.spaceId) || null,
    [spaces, query.spaceId],
  );

  const heading = query.favourites
    ? "Favourite boards"
    : activeSpace
      ? activeSpace.name
      : "All boards";

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const b of data || []) {
      for (const t of b.tags || []) set.add(t);
    }
    return Array.from(set).sort();
  }, [data]);

  if (data === undefined)
    return (
      <div>
        <div className="flex items-baseline gap-3">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em]">
            {heading}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5 mt-6 pb-10">
          <NewBoardButton orgId={orgId} spaceId={query.spaceId} disabled />

          {Array.from({ length: 4 }).map((_, i) => (
            <BoardCard.Skeleton key={i} />
          ))}
        </div>
      </div>
    );

  if (!data?.length && query.search) {
    return <EmptySearch />;
  }

  if (!data.length && query.favourites) {
    return <EmptyFavourites />;
  }

  if (!data?.length) {
    return (
      <EmptyBoards
        spaceId={query.spaceId}
        onOpenBlueprints={() =>
          onOpenBlueprints
            ? onOpenBlueprints()
            : window.dispatchEvent(new CustomEvent("miro:open-blueprints"))
        }
      />
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-foreground">
            {heading}
          </h2>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {data.length} {data.length === 1 ? "board" : "boards"}
          </span>
          {query.tag && (
            <button
              type="button"
              onClick={() => {
                const params = new URLSearchParams();
                params.set("view", "dashboard");
                if (query.spaceId) params.set("spaceId", query.spaceId);
                router.push(`/?${params.toString()}`);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-primary/[0.12] text-primary dark:bg-primary/20 dark:text-[#409CFF] border border-primary/20 hover:bg-primary/20 transition-colors"
            >
              #{query.tag}
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onOpenBlueprints
              ? onOpenBlueprints()
              : window.dispatchEvent(new CustomEvent("miro:open-blueprints"))
          }
          className="gap-1.5 rounded-xl border-border bg-card hover:bg-accent"
        >
          <Sparkles className="h-4 w-4 text-primary" />
          Persona Blueprints
        </Button>
      </div>

      {availableTags.length > 0 && !query.tag && (
        <div className="flex flex-wrap items-center gap-1.5 mt-3">
          {availableTags.slice(0, 10).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                const params = new URLSearchParams();
                params.set("view", "dashboard");
                if (query.spaceId) params.set("spaceId", query.spaceId);
                params.set("tag", tag);
                router.push(`/?${params.toString()}`);
              }}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-border bg-card hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5 mt-6 pb-10">
        <NewBoardButton orgId={orgId} spaceId={query.spaceId} />
        {data.map((board) => (
          <BoardCard
            key={board._id}
            id={board._id}
            title={board.title}
            imageUrl={board.imageUrl}
            authorId={board.authorId}
            authorName={board.authorName}
            createdAt={board._creationTime}
            orgId={board.orgId}
            isFavourite={Boolean(board.isFavourite)}
            tags={board.tags}
          />
        ))}
      </div>
    </div>
  );
};
