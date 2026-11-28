"use client";

import { LayoutDashboard, ShieldCheck, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { UserProfileModal } from "@/components/modals/user-profile-modal";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useLocalWorkspace } from "@/providers/local-workspace-provider";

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
      <div className="flex flex-col gap-2 p-5 pb-3">
        <div className="flex items-center gap-x-3">
          <div className="hidden lg:flex lg:flex-1">
            <SearchInput />
          </div>

          <div className="block lg:hidden flex-1">
            <WorkspaceSwitcher maxWidth="376px" />
          </div>

          <div
            className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium select-none"
            title="All boards are stored locally in SQLite on your machine with zero cloud sync."
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Local &amp; Private
          </div>

          <ThemeToggle />

          <button
            type="button"
            onClick={() => setUserModalOpen(true)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-full border border-border bg-background hover:bg-accent text-xs font-medium transition"
            title="Switch or edit local user profile"
          >
            <span
              className="w-5 h-5 rounded-full text-white text-[11px] font-semibold flex items-center justify-center"
              style={{ backgroundColor: activeUser.color }}
            >
              {activeUser.name[0]?.toUpperCase() || "Y"}
            </span>
            <span className="max-w-[110px] truncate">{activeUser.name}</span>
          </button>
        </div>

        {/* Mobile/narrow-viewport navigation */}
        <div className="flex lg:hidden items-center gap-1.5">
          <Button
            variant={!favourites && !trash ? "secondary" : "ghost"}
            size="sm"
            className="h-8 text-xs"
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
            className="h-8 text-xs"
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
            className="h-8 text-xs"
            asChild
          >
            <Link href="/?trash=true">
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Trash
            </Link>
          </Button>
        </div>
      </div>

      <UserProfileModal open={userModalOpen} onOpenChange={setUserModalOpen} />
    </>
  );
};
