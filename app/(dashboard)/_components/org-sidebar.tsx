"use client";

import {
  Folder,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import {
  createSpace,
  deleteSpace,
  fetchSpaces,
  type Space,
  subscribeBoardsChanged,
} from "@/lib/local-api";
import { cn } from "@/lib/utils";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { LocalVaultButton } from "./local-vault-button";
import { WorkspaceSwitcher } from "./workspace-switcher";

const SIDEBAR_COLLAPSED_KEY = "miro:sidebar-collapsed";

export const OrgSidebar = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeWorkspace } = useLocalWorkspace();

  const favourites = searchParams.get("favourites");
  const trash = searchParams.get("trash");
  const activeSpaceId = searchParams.get("spaceId");

  const [collapsed, setCollapsed] = useState(false);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [addingSpace, setAddingSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState("");

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true") {
        setCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const loadSpaces = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setSpaces([]);
      return;
    }
    try {
      const list = await fetchSpaces(activeWorkspace.id);
      setSpaces(list);
    } catch {
      setSpaces([]);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    loadSpaces();
    return subscribeBoardsChanged(() => loadSpaces());
  }, [loadSpaces]);

  const handleCreateSpace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace?.id || !newSpaceName.trim()) return;
    try {
      const created = await createSpace({
        workspaceId: activeWorkspace.id,
        name: newSpaceName.trim(),
      });
      setNewSpaceName("");
      setAddingSpace(false);
      toast.success(`Space "${created.name}" created.`);
      router.push(`/?view=dashboard&spaceId=${created.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create space");
    }
  };

  const handleDeleteSpace = async (space: Space, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await deleteSpace(space.id);
      toast.success(`Removed space "${space.name}" (boards preserved).`);
      if (activeSpaceId === space.id) {
        router.push("/?view=dashboard");
      }
    } catch {
      toast.error("Failed to remove space");
    }
  };

  const isAllBoardsActive = !favourites && !trash && !activeSpaceId;

  const renderNavLink = ({
    label,
    href,
    active,
    icon: Icon,
    onClick,
    accent,
  }: {
    label: string;
    href?: string | { pathname: string; query: Record<string, string> };
    active?: boolean;
    icon: typeof LayoutDashboard;
    onClick?: () => void;
    accent?: boolean;
  }) => {
    const content = (
      <>
        <Icon
          className={cn(
            "h-4 w-4 shrink-0",
            !collapsed && "mr-2.5",
            accent
              ? "text-primary"
              : active
                ? "text-primary"
                : "text-muted-foreground",
          )}
        />
        {!collapsed && <span className="truncate">{label}</span>}
      </>
    );

    const classes = cn(
      "rounded-xl text-[13px]",
      collapsed
        ? "w-10 h-10 p-0 justify-center mx-auto"
        : "w-full h-9 px-2.5 justify-start",
      accent
        ? "font-medium text-primary hover:text-primary hover:bg-primary/10"
        : active
          ? "font-semibold text-foreground"
          : "font-medium text-muted-foreground hover:text-foreground",
    );

    const button = href ? (
      <Button
        variant={active ? "secondary" : "ghost"}
        size={collapsed ? "icon" : "sm"}
        className={classes}
        aria-label={label}
        asChild
      >
        <Link href={href}>{content}</Link>
      </Button>
    ) : (
      <Button
        type="button"
        variant="ghost"
        size={collapsed ? "icon" : "sm"}
        className={classes}
        aria-label={label}
        onClick={onClick}
      >
        {content}
      </Button>
    );

    if (!collapsed) return button;

    return (
      <Hint label={label} side="right" align="center" sideOffset={14}>
        {button}
      </Hint>
    );
  };

  return (
    <aside
      aria-label="Workspace navigation"
      className={cn(
        "hidden lg:flex flex-col shrink-0 h-full rounded-2xl surface-floating transition-[width,padding] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-[64px] p-2.5 space-y-4" : "w-[236px] p-4 space-y-4",
      )}
    >
      {/* Header: Brand + Collapse Toggle */}
      <div
        className={cn(
          "flex items-center",
          collapsed ? "flex-col gap-2" : "justify-between px-1",
        )}
      >
        <Link
          href="/?view=dashboard"
          aria-label="Miro M01 Dashboard"
          className={cn(
            "flex items-center gap-x-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            collapsed && "justify-center p-1",
          )}
        >
          <Image
            src="/logo.svg"
            alt="Miro M01 Logo"
            height={collapsed ? 28 : 32}
            width={collapsed ? 28 : 32}
          />
          {!collapsed && (
            <span className="text-xl font-semibold tracking-[-0.025em] text-foreground">
              Miro M01
            </span>
          )}
        </Link>

        <Hint
          label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          side={collapsed ? "right" : "bottom"}
          sideOffset={10}
        >
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className={cn(
              "flex items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-accent active:scale-95 transition-[transform,background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              collapsed ? "w-10 h-8" : "w-8 h-8",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </Hint>
      </div>

      <WorkspaceSwitcher collapsed={collapsed} />

      <nav aria-label="Board views" className="space-y-1 w-full flex flex-col">
        {renderNavLink({
          label: "All boards",
          href: "/?view=dashboard",
          active: isAllBoardsActive,
          icon: LayoutDashboard,
        })}
        {renderNavLink({
          label: "Favourite boards",
          href: { pathname: "/", query: { favourites: "true" } },
          active: Boolean(favourites),
          icon: Star,
        })}
        {renderNavLink({
          label: "Blueprints",
          icon: Sparkles,
          accent: true,
          onClick: () =>
            window.dispatchEvent(new CustomEvent("miro:open-blueprints")),
        })}
        {renderNavLink({
          label: "Trash",
          href: { pathname: "/", query: { trash: "true" } },
          active: Boolean(trash),
          icon: Trash2,
        })}
      </nav>

      {/* Spaces Section */}
      <div className="pt-3 border-t border-border/80 space-y-2 flex-1 min-h-0 flex flex-col">
        {!collapsed && (
          <div className="flex items-center justify-between px-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Spaces
            </span>
            <button
              type="button"
              onClick={() => setAddingSpace((v) => !v)}
              aria-label="Create new space"
              title="New Space"
              className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {!collapsed && addingSpace && (
          <form onSubmit={handleCreateSpace} className="px-1 flex items-center gap-1">
            <input
              autoFocus
              value={newSpaceName}
              onChange={(e) => setNewSpaceName(e.target.value)}
              placeholder="e.g. University, Startup..."
              className="w-full h-7 px-2 text-xs rounded-lg border border-border bg-background outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <button
              type="button"
              onClick={() => setAddingSpace(false)}
              className="p-1 rounded-lg text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        )}

        <div className="space-y-1 flex-1 min-h-0 overflow-y-auto">
          {spaces.length === 0 ? (
            !collapsed && (
              <p className="px-2 py-1 text-[11px] text-muted-foreground">
                Group boards by life area or project.
              </p>
            )
          ) : (
            spaces.map((space) => {
              const isActive = activeSpaceId === space.id;
              if (collapsed) {
                return (
                  <Hint
                    key={space.id}
                    label={space.name}
                    side="right"
                    align="center"
                    sideOffset={14}
                  >
                    <Link
                      href={`/?view=dashboard&spaceId=${space.id}`}
                      aria-label={space.name}
                      className={cn(
                        "w-10 h-10 mx-auto rounded-xl flex items-center justify-center transition-colors",
                        isActive
                          ? "bg-secondary text-foreground"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      <Folder
                        className="h-4 w-4 shrink-0"
                        style={{ color: space.color }}
                      />
                    </Link>
                  </Hint>
                );
              }

              return (
                <div
                  key={space.id}
                  className={cn(
                    "group flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs transition-colors",
                    isActive
                      ? "bg-secondary font-semibold text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <Link
                    href={`/?view=dashboard&spaceId=${space.id}`}
                    className="flex items-center gap-2 flex-1 min-w-0"
                  >
                    <Folder
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: space.color }}
                    />
                    <span className="truncate">{space.name}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSpace(space, e)}
                    aria-label={`Remove space ${space.name}`}
                    title="Delete Space (keeps boards)"
                    className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 p-0.5 rounded text-muted-foreground hover:text-destructive transition-opacity"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Footer: Local Vault & Backups */}
      <div className="pt-3 border-t border-border/80">
        <LocalVaultButton collapsed={collapsed} />
      </div>
    </aside>
  );
};
