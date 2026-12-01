"use client";

import { format } from "date-fns";
import { ArrowUpRight, Download, FileVideo, Trash2, X } from "lucide-react";
import { usePinfetch } from "@/lib/store";
import { formatBytes } from "@/lib/downloader/filename";
import { sourceLabel } from "@/lib/pinterest/adapter";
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
  const resolving = usePinfetch((s) => s.resolving);
  const clearAllHistory = usePinfetch((s) => s.clearAllHistory);
  const removeHistoryEntryById = usePinfetch((s) => s.removeHistoryEntryById);
  const setInputUrl = usePinfetch((s) => s.setInputUrl);
  const resolveUrl = usePinfetch((s) => s.resolveUrl);

  return (
    <div className="pb-6">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Download history
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {history.length === 0
              ? "Metadata only, stored locally in this browser."
              : `${history.length} ${history.length === 1 ? "item" : "items"} · stored locally`}
          </p>
        </div>
        {history.length > 0 ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg text-destructive hover:bg-destructive/5 hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
                Clear all
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Clear download history?</AlertDialogTitle>
                <AlertDialogDescription>
                  Removes the local list only. Files already saved to your device are not affected.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-lg">Cancel</AlertDialogCancel>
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
        <div className="grid place-items-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-secondary text-muted-foreground">
            <Download className="size-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-foreground">No downloads yet</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Downloaded images and videos will be logged here locally with their filename, dimensions,
            and size.
          </p>
        </div>
      ) : (
        <ul className="scrollbar-thin space-y-2 sm:max-h-[34rem] sm:overflow-y-auto sm:pr-1">
          {history.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center gap-3.5 rounded-xl border border-border bg-card p-2.5 transition-colors hover:border-foreground/25"
            >
              <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-secondary">
                {entry.thumbUrl ? (
                  <img
                    src={entry.thumbUrl}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center">
                    <FileVideo className="size-4 text-muted-foreground" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-xs font-medium text-foreground" title={entry.filename}>
                  {entry.filename}
                </p>
                <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">
                  {[
                    entry.format.toUpperCase(),
                    entry.width && entry.height ? `${entry.width} × ${entry.height}` : null,
                    formatBytes(entry.sizeBytes),
                    sourceLabel(entry.source),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                  {format(new Date(entry.savedAt), "MMM d, yyyy · HH:mm")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {entry.sourceUrl ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={resolving}
                    aria-label={`Open ${entry.filename} again`}
                    onClick={() => {
                      setInputUrl(entry.sourceUrl!);
                      void resolveUrl(entry.sourceUrl!);
                    }}
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                  >
                    <ArrowUpRight className="size-4" />
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${entry.filename} from history`}
                  onClick={() => void removeHistoryEntryById(entry.id)}
                  className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
                >
                  <X className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
