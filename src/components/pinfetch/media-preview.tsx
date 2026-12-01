"use client";

import { useCallback, useState } from "react";
import { motion } from "framer-motion";
import { Film, Image as ImageIcon, Maximize2, Repeat, X } from "lucide-react";
import type { MediaItem } from "@/lib/pinterest/types";
import { toStreamUrl } from "@/lib/downloader/download";
import { extensionFromFile, extensionFromUrl } from "@/lib/downloader/filename";
import { usePinfetch, variantOf } from "@/lib/store";
import { mediaReveal } from "@/lib/animations";
import { Skeleton } from "@/components/ui/skeleton";

export function MediaPreview({ item }: { item: MediaItem }) {
  const selectedVariantId = usePinfetch((s) => s.selectedVariant[item.id]);
  const variant = variantOf(item, selectedVariantId);
  const rawSrc =
    item.kind === "video"
      ? (variant?.url ?? item.variants[0]?.url ?? item.previewUrl)
      : (item.previewUrl ?? variant?.url ?? item.variants[0]?.url);

  const ext =
    variant?.kind === "local" && variant.file
      ? extensionFromFile(variant.file)
      : extensionFromUrl(rawSrc, item.kind);
  const isGif = item.kind === "image" && ext === "gif";

  const src =
    rawSrc && item.kind === "video"
      ? rawSrc.startsWith("blob:")
        ? `${rawSrc}#t=0.001`
        : toStreamUrl(rawSrc)
      : rawSrc;

  const poster =
    item.posterUrl && !item.posterUrl.startsWith("blob:")
      ? toStreamUrl(item.posterUrl)
      : item.posterUrl;

  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [loopVideo, setLoopVideo] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const loaded = Boolean(src && loadedSrc === src);

  const onImgRef = useCallback(
    (el: HTMLImageElement | null) => {
      if (el && src && el.complete && el.naturalWidth > 0) {
        setLoadedSrc((prev) => (prev === src ? prev : src));
      }
    },
    [src],
  );

  const onVideoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && src && el.readyState >= 1) {
        setLoadedSrc((prev) => (prev === src ? prev : src));
      }
    },
    [src],
  );

  if (!src) return null;

  const markLoaded = () => setLoadedSrc(src);

  const dimsLabel =
    variant?.width && variant?.height ? `${variant.width} × ${variant.height}` : null;

  return (
    <>
      <div className="relative overflow-hidden rounded-xl border border-border bg-secondary/70 dark:bg-neutral-950">
        {!loaded ? (
          <div className="absolute inset-0 z-10 grid min-h-[280px] place-items-center">
            <Skeleton className="h-full w-full rounded-none" />
          </div>
        ) : null}

        <motion.div
          key={src}
          variants={mediaReveal}
          initial="hidden"
          animate={loaded ? "show" : "hidden"}
          className={loaded ? "flex min-h-[280px] items-center justify-center" : "invisible min-h-[280px]"}
        >
          {item.kind === "image" ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label={`Preview ${item.title} full size`}
              className="group relative flex w-full cursor-zoom-in items-center justify-center focus-visible:outline-none"
            >
              <img
                ref={onImgRef}
                src={src}
                alt={item.title}
                referrerPolicy="no-referrer"
                onLoad={markLoaded}
                onError={markLoaded}
                className="mx-auto max-h-[560px] w-auto max-w-full object-contain"
              />
            </button>
          ) : (
            <video
              ref={onVideoRef}
              src={src}
              poster={poster}
              controls
              playsInline
              loop={loopVideo}
              preload="auto"
              onLoadedMetadata={markLoaded}
              onLoadedData={markLoaded}
              onCanPlay={markLoaded}
              onError={markLoaded}
              className="mx-auto max-h-[560px] w-full bg-black object-contain"
            >
              <track kind="captions" />
            </video>
          )}
        </motion.div>

        {/* Clean flat top-left format badge */}
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/95 px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-foreground">
            {item.kind === "video" ? (
              <Film className="size-3 text-primary" />
            ) : (
              <ImageIcon className="size-3 text-primary" />
            )}
            {item.kind === "video" ? "Video" : isGif ? "GIF" : ext}
          </span>
          {dimsLabel ? (
            <span className="hidden rounded-md border border-border bg-background/95 px-2 py-1 font-mono text-[10px] font-medium tabular-nums text-muted-foreground sm:inline-block">
              {dimsLabel}
            </span>
          ) : null}
        </div>

        {/* Clean top-right preview controls */}
        <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
          {item.kind === "video" ? (
            <button
              type="button"
              onClick={() => setLoopVideo((prev) => !prev)}
              aria-pressed={loopVideo}
              aria-label={loopVideo ? "Disable video loop" : "Enable video loop"}
              className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 font-mono text-[10px] font-medium transition-colors ${
                loopVideo
                  ? "border-primary/40 bg-background/95 text-foreground"
                  : "border-border bg-background/85 text-muted-foreground hover:text-foreground"
              }`}
            >
              <Repeat className="size-3" />
              Loop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Open full preview"
              className="grid size-7 place-items-center rounded-md border border-border bg-background/95 text-muted-foreground transition-colors hover:text-foreground"
            >
              <Maximize2 className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Full-size flat lightbox for images and animated GIFs */}
      {lightboxOpen && item.kind === "image" ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full preview of ${item.title}`}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 grid place-items-center bg-background/95 p-4 sm:p-8"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close preview"
            className="fixed right-4 top-4 grid size-9 place-items-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-secondary"
          >
            <X className="size-4" />
          </button>
          <img
            src={src}
            alt={item.title}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[92vw] rounded-lg border border-border object-contain"
          />
        </div>
      ) : null}
    </>
  );
}

export function MediaPreviewFallback({ item }: { item: MediaItem }) {
  void item;
  return <Film className="size-8 text-muted-foreground" />;
}
