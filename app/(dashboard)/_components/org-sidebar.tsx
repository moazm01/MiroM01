"use client";

import { LayoutDashboard, Star, Trash2 } from "lucide-react";
import { Poppins } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { WorkspaceSwitcher } from "./workspace-switcher";

const font = Poppins({
  subsets: ["latin"],
  weight: ["600"],
});

export const OrgSidebar = () => {
  const searchParams = useSearchParams();
  const favourites = searchParams.get("favourites");
  const trash = searchParams.get("trash");

  return (
    <div className="hidden lg:flex flex-col space-y-6 w-[206px] pl-5 pt-5">
      <Link href="/?view=dashboard">
        <div className="flex items-center gap-x-2">
          <Image src="/logo.svg" alt="Miro Logo" height={60} width={60} />
          <span className={cn("font-semibold text-2xl", font.className)}>
            Miro
          </span>
        </div>
      </Link>

      <WorkspaceSwitcher />

      <div className="space-y-1 w-full">
        <Button
          variant={!favourites && !trash ? "secondary" : "ghost"}
          size="lg"
          className="font-normal justify-start px-2 w-full"
          asChild
        >
          <Link href="/?view=dashboard">
            <LayoutDashboard className="h-4 w-4 mr-2" />
            Team boards
          </Link>
        </Button>

        <Button
          variant={favourites ? "secondary" : "ghost"}
          size="lg"
          className="font-normal justify-start px-2 w-full"
          asChild
        >
          <Link
            href={{
              pathname: "/",
              query: { favourites: "true" },
            }}
          >
            <Star className="h-4 w-4 mr-2" />
            Favourite boards
          </Link>
        </Button>

        <Button
          variant={trash ? "secondary" : "ghost"}
          size="lg"
          className="font-normal justify-start px-2 w-full"
          asChild
        >
          <Link
            href={{
              pathname: "/",
              query: { trash: "true" },
            }}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Trash
          </Link>
        </Button>
      </div>
    </div>
  );
};
