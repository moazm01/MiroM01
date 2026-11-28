"use client";

import { useCallback, useEffect, useState } from "react";

import {
  fetchBoards,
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
  };
};

export const BoardList = ({ orgId, query }: BoardListProps) => {
  const { userId } = useLocalWorkspace();
  const [data, setData] = useState<BoardRecord[] | undefined>(undefined);

  const loadBoards = useCallback(async () => {
    try {
      const boards = await fetchBoards({
        orgId,
        userId,
        search: query.search,
        favourites: query.favourites,
      });
      setData(boards);
    } catch {
      setData([]);
    }
  }, [orgId, userId, query.search, query.favourites]);

  useEffect(() => {
    loadBoards();
    return subscribeBoardsChanged(() => {
      loadBoards();
    });
  }, [loadBoards]);

  if (data === undefined)
    return (
      <div>
        <h2 className="text-3xl">
          {query.favourites ? "Favourite boards" : "Team boards"}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-5 mt-8 pb-10">
          <NewBoardButton orgId={orgId} disabled />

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
    return <EmptyBoards />;
  }

  return (
    <div>
      <h2 className="text-3xl">
        {query.favourites ? "Favourite boards" : "Team boards"}
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-5 mt-8 pb-10">
        <NewBoardButton orgId={orgId} />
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
          />
        ))}
      </div>
    </div>
  );
};
