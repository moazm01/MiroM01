"use client";

import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { Item } from "./item";

export const List = () => {
  const { workspaces } = useLocalWorkspace();

  if (!workspaces.length) return null;

  return (
    <ul className="space-y-4">
      {workspaces.map((ws) => (
        <Item key={ws.id} id={ws.id} name={ws.name} color={ws.color} />
      ))}
    </ul>
  );
};
