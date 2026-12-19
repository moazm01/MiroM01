"use client";

import { LayoutDashboard, Search, Sparkles, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { openCommandPalette } from "@/components/command-palette";
import { UserProfileModal } from "@/components/modals/user-profile-modal";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

import { LocalVaultButton } from "./local-vault-button";
import { SearchInput } from "./search-input";
import { WorkspaceSwitcher } from "./workspace-switcher";

export const Navbar = () => {
  const { activeUser } = useLocalWorkspace();
  const [userModalOpen, setUserModalOpen] = useState(false);
  const searchParams = useSearchParams();
  const favourites = searchParams.get("favourites");
  const trash = searchParams.get("trash");

  return (
    <>
      <div className="flex flex-col gap-2 px-3 sm:px-5 py-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
          <div className="hidden lg:flex lg:flex-1 min-w-0 items-center gap-2">
            <SearchInput />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openCommandPalette()}
              className="h-9 gap-2 text-xs text-muted-foreground shrink-0 rounded-xl border-border bg-card hover:bg-accent"
              title="Search across all boards, docs, notes, and tables (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Global Search</span>
              <kbd className="px-1.5 py-0.5 rounded-md bg-muted font-mono text-[10px] tabular-nums">
                Ctrl+K
              </kbd>
            </Button>
          </div>

          <div className="block lg:hidden flex-1 min-w-0">
            <WorkspaceSwitcher maxWidth="320px" />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-card text-xs font-medium text-muted-foreground select-none whitespace-nowrap"
              title="All boards are stored locally in SQLite on your machine with zero cloud sync."
            >
              <span
                className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
                aria-hidden
              />
              Local &amp; Private
            </div>

            <div className="lg:hidden">
              <LocalVaultButton collapsed />
            </div>

            <ThemeToggle />

            <button
              type="button"
              onClick={() => setUserModalOpen(true)}
              className="flex items-center gap-2 px-1.5 sm:px-2.5 py-1.5 rounded-full surface-card hover:bg-accent text-xs font-medium transition active:scale-[0.98] shrink-0"
              title="Switch or edit local user profile"
            >
              <span
                className="w-5 h-5 rounded-full text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                style={{ backgroundColor: activeUser.color }}
              >
                {activeUser.name[0]?.toUpperCase() || "Y"}
              </span>
              <span className="hidden sm:inline max-w-[110px] truncate">
                {activeUser.name}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile/narrow-viewport navigation */}
        <div className="flex lg:hidden flex-wrap items-center gap-1">
          <Button
            variant={!favourites && !trash ? "secondary" : "ghost"}
            size="sm"
            className="h-8 px-2.5 rounded-xl text-xs"
            asChild
          >
            <Link href="/?view=dashboard">
              <LayoutDashboard className="h-3.5 w-3.5 mr-1.5" />
              Boards
            </Link>
          </Button>
          <Button
            variant={favourites ? "secondary" : "ghost"}
            size="sm"
            className="h-8 px-2.5 rounded-xl text-xs"
            asChild
          >
            <Link href="/?favourites=true">
              <Star className="h-3.5 w-3.5 mr-1.5" />
              Favourites
            </Link>
          </Button>
          <Button
            variant={trash ? "secondary" : "ghost"}
            size="sm"
            className="h-8 px-2.5 rounded-xl text-xs"
            asChild
          >
            <Link href="/?trash=true">
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Trash
            </Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 rounded-xl text-xs text-primary hover:text-primary hover:bg-primary/10"
            onClick={() =>
              window.dispatchEvent(new CustomEvent("miro:open-blueprints"))
            }
          >
            <Sparkles className="h-3.5 w-3.5 mr-1" />
            Blueprints
          </Button>
        </div>
      </div>

      <UserProfileModal open={userModalOpen} onOpenChange={setUserModalOpen} />
    </>
  );
};
