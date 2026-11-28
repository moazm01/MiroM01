"use client";

import type { ReactNode } from "react";

import {
  ClientSideSuspense,
  LiveList,
  LiveMap,
  LiveObject,
  LiveblocksProvider,
  RoomProvider,
} from "@/lib/local-realtime";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";
import { Layer } from "@/types/canvas";

type RoomProps = {
  children: React.ReactNode;
  roomId: string;
  fallback: NonNullable<ReactNode> | null;
};

export const Room = ({ children, roomId, fallback }: RoomProps) => {
  const { activeUser } = useLocalWorkspace();

  return (
    <LiveblocksProvider>
      <RoomProvider
        id={roomId}
        userName={activeUser.name}
        userColor={activeUser.color}
        initialPresence={{
          cursor: null,
          selection: [],
          pencilDraft: null,
          penColor: null,
        }}
        initialStorage={{
          layers: new LiveMap<string, LiveObject<Layer>>(),
          layerIds: new LiveList([]),
        }}
      >
        <ClientSideSuspense fallback={fallback}>{children}</ClientSideSuspense>
      </RoomProvider>
    </LiveblocksProvider>
  );
};
