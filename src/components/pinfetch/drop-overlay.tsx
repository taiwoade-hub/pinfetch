"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, FileImage, Link2, XCircle } from "lucide-react";
import { useDragDrop, type DragPhase } from "@/hooks/useDragDrop";
import { overlayVariants } from "@/lib/animations";

/**
 * PinFetch — the hidden drop surface.
 *
 * Invisible in the normal interface. While something is dragged over the page
 * it springs in; on drop or cancel it fades out. It never intercepts pointer
 * events itself (pointer-events-none) so the window-level handlers own the
 * drop.
 */

const CONTENT: Record<
  Exclude<DragPhase, "idle">,
  { icon: typeof Link2; title: string; sub: string; tone: "accept" | "reject" | "done" }
> = {
  active: {
    icon: Link2,
    title: "Drop to add to PinFetch",
    sub: "Pinterest links, images and videos",
    tone: "accept",
  },
  accepted: {
    icon: CheckCircle2,
    title: "Added",
    sub: "Resolving your media…",
    tone: "done",
  },
  rejected: {
    icon: XCircle,
    title: "Not supported",
    sub: "Only Pinterest links, images and videos",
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
          className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/90"
          role="status"
          aria-live="polite"
        >
          <div
            className={
              content.tone === "reject"
                ? "absolute inset-3 rounded-2xl border-2 border-dashed border-destructive sm:inset-6"
                : content.tone === "done"
                  ? "absolute inset-3 rounded-2xl border-2 border-dashed border-foreground/40 sm:inset-6"
                  : "absolute inset-3 rounded-2xl border-2 border-dashed border-primary sm:inset-6"
            }
            aria-hidden="true"
          />
          <div className="flex flex-col items-center gap-4 text-center">
            <div
              className={
                content.tone === "reject"
                  ? "grid size-16 place-items-center rounded-2xl bg-destructive/10 text-destructive"
                  : content.tone === "done"
                    ? "grid size-16 place-items-center rounded-2xl bg-primary/10 text-primary"
                    : "grid size-16 place-items-center rounded-2xl bg-primary text-primary-foreground"
              }
            >
              {phase === "active" ? (
                <FileImage className="size-7" />
              ) : (
                <content.icon className="size-7" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-xl font-semibold tracking-tight text-foreground">
                {content.title}
              </p>
              <p className="text-sm text-muted-foreground">{content.sub}</p>
            </div>
            {phase === "active" ? (
              <p className="text-xs text-muted-foreground/70">
                Press Esc to cancel
              </p>
            ) : null}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
