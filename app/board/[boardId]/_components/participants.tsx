"use client";

import { UserCog } from "lucide-react";
import { useState } from "react";

import { Hint } from "@/components/hint";
import { UserProfileModal } from "@/components/modals/user-profile-modal";
import { Button } from "@/components/ui/button";
import { connectionIdToColor } from "@/lib/utils";
import { useOthers, useSelf } from "@/liveblocks.config";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { UserAvatar } from "./user-avatar";

const MAX_SHOWN_OTHER_USERS = 2;

export const Participants = () => {
  const users = useOthers();
  const currentUser = useSelf();
  const { activeUser } = useLocalWorkspace();
  const [profileOpen, setProfileOpen] = useState(false);
  const hasMoreUsers = users.length > MAX_SHOWN_OTHER_USERS;

  return (
    <>
      <div className="absolute z-20 h-12 top-2 right-2 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-md px-2.5 flex items-center gap-2 shadow-md">
        <div className="flex gap-x-2">
          {users
            .slice(0, MAX_SHOWN_OTHER_USERS)
            .map(({ connectionId, info }) => {
              return (
                <UserAvatar
                  borderColor={
                    info?.color || connectionIdToColor(connectionId)
                  }
                  key={connectionId}
                  src={info?.picture}
                  name={info?.name}
                  fallback={info?.name?.[0]?.toUpperCase() || "T"}
                />
              );
            })}

          {currentUser && (
            <UserAvatar
              borderColor={activeUser.color}
              src={currentUser.info?.picture}
              name={`${activeUser.name} (You)`}
              fallback={activeUser.name[0]?.toUpperCase() || "Y"}
            />
          )}

          {hasMoreUsers && (
            <UserAvatar
              name={`${users.length - MAX_SHOWN_OTHER_USERS} more`}
              fallback={`+${users.length - MAX_SHOWN_OTHER_USERS}`}
            />
          )}
        </div>

        <Hint label="Switch or edit local user" side="bottom" sideOffset={10}>
          <Button
            type="button"
            variant="board"
            size="icon"
            className="h-8 w-8"
            onClick={() => setProfileOpen(true)}
          >
            <UserCog className="h-4 w-4" />
          </Button>
        </Hint>
      </div>

      <UserProfileModal open={profileOpen} onOpenChange={setProfileOpen} />
    </>
  );
};

export const ParticipantsSkeleton = () => {
  return (
    <div
      className="w-[120px] absolute h-12 top-2 right-2 bg-white dark:bg-neutral-900 rounded-md p-3 flex items-center shadow-md"
      aria-hidden
    />
  );
};
