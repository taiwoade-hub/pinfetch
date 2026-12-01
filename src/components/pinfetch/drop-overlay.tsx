"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Upload, X } from "lucide-react";
import { useDragDrop, type DragPhase } from "@/hooks/useDragDrop";
import { overlayVariants } from "@/lib/animations";

const CONTENT: Record<
  Exclude<DragPhase, "idle">,
  { icon: typeof Upload; title: string; sub: string; tone: "accept" | "reject" | "done" }
> = {
  active: {
    icon: Upload,
    title: "Drop link or file",
    sub: "Pinterest links, images, GIFs, or MP4 videos",
    tone: "accept",
  },
  accepted: {
    icon: Check,
    title: "Dropped",
    sub: "Loading media…",
    tone: "done",
  },
  rejected: {
    icon: X,
    title: "Not supported",
    sub: "Drop a Pinterest link, image, GIF, or video",
    tone: "reject",
  },
};

export function DropOverlay() {
  const phase = useDragDrop();
  const visible = phase !== "idle";
  const content = visible ? CONTENT[phase] : null;

  return (
    <AnimatePresence>
      {visible && content ? (
        <motion.div
          key="drop-overlay"
          variants={overlayVariants}
          initial="hidden"
          animate="show"
          exit="exit"
          className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/80 p-4"
          role="status"
          aria-live="polite"
        >
          <div
            className={
              content.tone === "reject"
                ? "flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-destructive bg-card px-6 py-8 text-center"
                : content.tone === "done"
                  ? "flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border border-border bg-card px-6 py-8 text-center"
                  : "flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-primary bg-card px-6 py-8 text-center"
            }
          >
            <span
              className={
                content.tone === "reject"
                  ? "grid size-12 place-items-center rounded-xl bg-destructive text-white"
                  : content.tone === "done"
                    ? "grid size-12 place-items-center rounded-xl bg-secondary text-foreground"
                    : "grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground"
              }
            >
              <content.icon className="size-5" />
            </span>
            <div className="space-y-1">
              <p className="text-base font-semibold tracking-tight text-foreground">
                {content.title}
              </p>
              <p className="text-xs text-muted-foreground">{content.sub}</p>
            </div>
            {phase === "active" ? (
              <p className="font-mono text-[11px] text-muted-foreground/75">Esc to cancel</p>
            ) : null}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
