"use client";

import type { DropdownMenuContentProps } from "@radix-ui/react-dropdown-menu";
import {
  Download,
  FileCode2,
  FileImage,
  FileText,
  FolderKanban,
  Link2,
  Pencil,
  Presentation,
  Sparkles,
  Trash2,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmModal } from "@/components/confirm-modal";
import { BoardOrganizeModal } from "@/components/modals/board-organize-modal";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { deleteBoard, exportBoardBackup } from "@/lib/local-api";
import { useRenameModal } from "@/store/use-rename-modal";

type ActionsProps = {
  children: React.ReactNode;
  side?: DropdownMenuContentProps["side"];
  sideOffset?: DropdownMenuContentProps["sideOffset"];
  id: string;
  title: string;
  onExportPng?: () => void;
  onExportSvg?: () => void;
  onExportPdf?: () => void;
  onExportMarkdown?: () => void;
};

export const Actions = ({
  children,
  side,
  sideOffset,
  id,
  title,
  onExportPng,
  onExportSvg,
  onExportPdf,
  onExportMarkdown,
}: ActionsProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const { onOpen } = useRenameModal();
  const { mutate, pending } = useApiMutation(deleteBoard);
  const [modalMode, setModalMode] = useState<"organize" | "blueprint" | null>(
    null,
  );

  const onCopyLink = () => {
    navigator.clipboard
      .writeText(`${window.location.origin}/board/${id}`)
      .then(() => toast.success("Link copied."))
      .catch(() => toast.error("Failed to copy link."));
  };

  const onExportJson = () => {
    exportBoardBackup(id, title)
      .then(() => toast.success("Board backup downloaded."))
      .catch(() => toast.error("Failed to export board."));
  };

  const onDelete = () => {
    mutate(id)
      .then(() => {
        toast.success("Board moved to Trash.");
        if (pathname?.startsWith(`/board/${id}`)) {
          router.push("/?view=dashboard");
        }
      })
      .catch(() => toast.error("Failed to delete board."));
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent
          onClick={(e) => e.stopPropagation()}
          side={side}
          sideOffset={sideOffset}
          className="w-60"
        >
          <DropdownMenuItem onClick={onCopyLink} className="p-3 cursor-pointer">
            <Link2 className="h-4 w-4 mr-2" />
            Copy board link
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onOpen(id, title)}
            className="p-3 cursor-pointer"
          >
            <Pencil className="h-4 w-4 mr-2" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setModalMode("organize")}
            className="p-3 cursor-pointer"
          >
            <FolderKanban className="h-4 w-4 mr-2" />
            Move to Space / Tags
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => setModalMode("blueprint")}
            className="p-3 cursor-pointer"
          >
            <Sparkles className="h-4 w-4 mr-2 text-blue-600" />
            Save as Blueprint
          </DropdownMenuItem>

        <DropdownMenuSeparator />

        {onExportPng && (
          <DropdownMenuItem onClick={onExportPng} className="p-3 cursor-pointer">
            <FileImage className="h-4 w-4 mr-2" />
            Export as PNG
          </DropdownMenuItem>
        )}
        {onExportSvg && (
          <DropdownMenuItem onClick={onExportSvg} className="p-3 cursor-pointer">
            <FileCode2 className="h-4 w-4 mr-2" />
            Export as SVG
          </DropdownMenuItem>
        )}
        {onExportPdf && (
          <DropdownMenuItem onClick={onExportPdf} className="p-3 cursor-pointer">
            <Presentation className="h-4 w-4 mr-2" />
            Export Slides as PDF
          </DropdownMenuItem>
        )}
        {onExportMarkdown && (
          <DropdownMenuItem
            onClick={onExportMarkdown}
            className="p-3 cursor-pointer"
          >
            <FileText className="h-4 w-4 mr-2" />
            Export Markdown Vault (.md)
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onExportJson} className="p-3 cursor-pointer">
          <Download className="h-4 w-4 mr-2" />
          Export backup (.json)
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <ConfirmModal
          header="Move board to Trash?"
          description="You can restore this board anytime from the Trash tab in your dashboard."
          disabled={pending}
          onConfirm={onDelete}
        >
          <Button
            variant="ghost"
            className="p-3 cursor-pointer text-sm w-full justify-start font-normal text-red-600 hover:text-red-700 dark:text-red-400"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Move to Trash
          </Button>
        </ConfirmModal>
        </DropdownMenuContent>
      </DropdownMenu>

      <BoardOrganizeModal
        boardId={id}
        boardTitle={title}
        mode={modalMode || "organize"}
        open={modalMode !== null}
        onOpenChange={(open) => {
          if (!open) setModalMode(null);
        }}
      />
    </>
  );
};
