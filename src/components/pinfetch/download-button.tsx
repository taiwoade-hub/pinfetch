"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Download, ExternalLink, Loader2, RotateCcw, X } from "lucide-react";
import type { DownloadState, MediaItem } from "@/lib/pinterest/types";
import { usePinfetch } from "@/lib/store";
import { openDirect } from "@/lib/downloader/download";
import { Button } from "@/components/ui/button";

export function DownloadButton({ item }: { item: MediaItem }) {
  const download = usePinfetch((s) => s.downloads[item.id]) ?? { phase: "idle", progress: 0 } as DownloadState;
  const startDownload = usePinfetch((s) => s.startDownload);
  const cancelDownload = usePinfetch((s) => s.cancelDownload);

  const phase = download.phase;
  const progress = download.progress;
  const indeterminate = phase === "downloading" && progress < 0;
  const pct = Math.round(Math.max(0, progress) * 100);

  return (
    <div className="w-full space-y-2.5">
      <motion.div animate={phase === "error" ? { x: [0, -7, 7, -4, 4, 0] } : { x: 0 }} transition={{ duration: 0.4 }}>
        <Button
          size="lg"
          disabled={phase === "downloading"}
          onClick={() => void startDownload(item.id)}
          className="relative h-12 w-full overflow-hidden rounded-xl text-[15px]"
          aria-label={
            phase === "complete" ? "Downloaded" : phase === "error" ? "Retry download" : "Download media"
          }
        >
          {phase === "idle" ? (
            <>
              <Download className="size-4" />
              Download {item.kind === "video" ? "video" : "image"}
            </>
          ) : phase === "downloading" ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {indeterminate ? "Downloading…" : `${pct}%`}
            </>
          ) : phase === "complete" ? (
            <>
              <Check className="size-4" />
              Saved to your device
            </>
          ) : (
            <>
              <RotateCcw className="size-4" />
              {download.error ? "Try again" : "Retry"}
            </>
          )}
        </Button>
      </motion.div>

      {phase === "downloading" ? (
        <div className="space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
            <motion.div
              className={
                indeterminate
                  ? "h-full w-1/3 rounded-full bg-primary"
                  : "h-full rounded-full bg-primary"
              }
              animate={
                indeterminate
                  ? { x: ["-100%", "260%"] }
                  : { width: `${pct}%`, x: 0 }
              }
              transition={
                indeterminate
                  ? { repeat: Infinity, duration: 1.1, ease: "easeInOut" }
                  : { ease: "easeOut", duration: 0.15 }
              }
              style={indeterminate ? { width: "33%" } : undefined}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Streaming the original file locally</span>
            <button
              type="button"
              onClick={() => cancelDownload(item.id)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="size-3" />
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <AnimatePresence>
        {phase === "error" && download.error ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3"
          >
            <p className="text-sm font-medium text-destructive">{download.error}</p>
            {download.fallbackUrl ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-2.5 rounded-lg"
                onClick={() => openDirect(download.fallbackUrl as string)}
              >
                <ExternalLink className="size-3.5" />
                Open direct link
              </Button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
