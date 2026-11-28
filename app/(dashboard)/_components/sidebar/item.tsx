"use client";

import { Hint } from "@/components/hint";
import { cn } from "@/lib/utils";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

type ItemProps = {
  id: string;
  name: string;
  color: string;
};

export const Item = ({ id, name, color }: ItemProps) => {
  const { activeWorkspace, setActiveWorkspaceId } = useLocalWorkspace();
  const isActive = activeWorkspace?.id === id;

  return (
    <li className="aspect-square relative">
      <Hint label={name} side="right" align="start" sideOffset={18}>
        <button
          type="button"
          onClick={() => setActiveWorkspaceId(id)}
          style={{ backgroundColor: color }}
          className={cn(
            "w-full h-full rounded-md cursor-pointer opacity-75 hover:opacity-100 transition text-white font-semibold text-sm flex items-center justify-center",
            isActive && "opacity-100 ring-2 ring-white",
          )}
        >
          {name.charAt(0).toUpperCase()}
        </button>
      </Hint>
    </li>
  );
};
