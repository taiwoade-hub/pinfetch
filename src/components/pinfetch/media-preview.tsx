"use client";


import { useState } from "react";
import { motion } from "framer-motion";
import { Film } from "lucide-react";
import type { MediaItem } from "@/lib/pinterest/types";
import { mediaReveal } from "@/lib/animations";
import { Skeleton } from "@/components/ui/skeleton";

export function MediaPreview({ item }: { item: MediaItem }) {
  const [loaded, setLoaded] = useState(false);
  const src =
    item.kind === "video"
      ? (item.variants[0]?.url ?? item.previewUrl)
      : (item.previewUrl ?? item.variants[0]?.url);

  if (!src) return null;

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-neutral-100 dark:bg-neutral-900">
      {!loaded ? (
        <div className="absolute inset-0 grid place-items-center">
          <Skeleton className="h-full w-full rounded-none" />
        </div>
      ) : null}

      <motion.div
        variants={mediaReveal}
        initial="hidden"
        animate={loaded ? "show" : "hidden"}
        className={loaded ? "block" : "invisible"}
      >
        {item.kind === "image" ? (
          <img
            src={src}
            alt={item.title}
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
            className="mx-auto max-h-[520px] w-auto max-w-full object-contain"
          />
        ) : (
          <video
            src={src}
            poster={item.posterUrl}
            controls
            playsInline
            preload="metadata"
            onLoadedData={() => setLoaded(true)}
            onError={() => setLoaded(true)}
            referrerPolicy="no-referrer"
            className="mx-auto max-h-[520px] w-auto max-w-full object-contain"
          >
            <track kind="captions" />
          </video>
        )}
      </motion.div>

      {item.kind === "video" ? (
        <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground">
          <Film className="size-3" />
          Video
        </span>
      ) : null}
    </div>
  );
}

export function MediaPreviewFallback({ item }: { item: MediaItem }) {
  void item;
  return <Film className="size-8 text-muted-foreground" />;
}
