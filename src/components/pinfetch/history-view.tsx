"use client";


import { motion } from "framer-motion";
import { format } from "date-fns";
import { Download, FileVideo, Trash2, X } from "lucide-react";
import { usePinfetch } from "@/lib/store";
import { formatBytes } from "@/lib/downloader/filename";
import { sourceLabel } from "@/lib/pinterest/adapter";
import { staggerItem } from "@/lib/animations";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function HistoryView() {
  const history = usePinfetch((s) => s.history);
  const clearAllHistory = usePinfetch((s) => s.clearAllHistory);
  const removeHistoryEntryById = usePinfetch((s) => s.removeHistoryEntryById);

  return (
    <div className="pb-4">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Download history
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {history.length === 0
              ? "Metadata only, stored on this device."
              : `${history.length} ${history.length === 1 ? "item" : "items"} · stored on this device`}
          </p>
        </div>
        {history.length > 0 ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" className="rounded-lg text-destructive hover:bg-destructive/5 hover:text-destructive">
                <Trash2 className="size-3.5" />
                Clear all
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Clear download history?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the list from this browser. Files already saved to
                  your device are not affected.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-lg">Keep it</AlertDialogCancel>
                <AlertDialogAction
                  className="rounded-lg bg-destructive text-white hover:bg-destructive/90"
                  onClick={() => void clearAllHistory()}
                >
                  Clear history
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>

      {history.length === 0 ? (
        <motion.div
          variants={staggerItem}
          className="grid place-items-center rounded-2xl border border-dashed border-border bg-card px-6 py-20 text-center"
        >
          <span className="grid size-14 place-items-center rounded-2xl bg-secondary text-muted-foreground">
            <Download className="size-6" />
          </span>
          <p className="mt-4 text-base font-medium text-foreground">
            Nothing here yet
          </p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Download something from the home tab — the filename, size and date
            will appear here, stored only on this device.
          </p>
        </motion.div>
      ) : (
        <ul className="scrollbar-thin max-h-[32rem] space-y-2.5 overflow-y-auto pr-1">
          {history.map((entry) => (
            <motion.li
              key={entry.id}
              variants={staggerItem}
              layout
              className="flex items-center gap-4 rounded-xl border border-border bg-card p-3"
            >
              <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-neutral-100 dark:bg-neutral-900">
                {entry.thumbUrl ? (
                  <img
                    src={entry.thumbUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center">
                    <FileVideo className="size-5 text-muted-foreground" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground" title={entry.filename}>
                  {entry.filename}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {[
                    entry.format.toUpperCase(),
                    entry.width && entry.height ? `${entry.width} × ${entry.height}` : null,
                    formatBytes(entry.sizeBytes),
                    sourceLabel(entry.source),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground/70">
                  {format(new Date(entry.savedAt), "MMM d, yyyy · HH:mm")}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${entry.filename} from history`}
                onClick={() => void removeHistoryEntryById(entry.id)}
                className="shrink-0 rounded-lg text-muted-foreground hover:text-destructive"
              >
                <X className="size-4" />
              </Button>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}
