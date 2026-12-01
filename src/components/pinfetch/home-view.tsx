"use client";

import { motion } from "framer-motion";
import { ArrowRight, Film, Image as ImageIcon, Layers, Link2, Play, Upload } from "lucide-react";
import { usePinfetch } from "@/lib/store";
import { SAMPLES } from "@/lib/pinterest/adapter";
import { staggerContainer, staggerItem } from "@/lib/animations";
import { UrlInput } from "./url-input";

const SUPPORTED = [
  { icon: Link2, label: "pin.it" },
  { icon: Layers, label: "Pins & Ideas" },
  { icon: ImageIcon, label: "JPG / PNG / GIF" },
  { icon: Film, label: "MP4 Video" },
  { icon: Upload, label: "Drop files" },
];

export function HomeView() {
  const loadSample = usePinfetch((s) => s.loadSample);
  const resolveUrl = usePinfetch((s) => s.resolveUrl);
  const setInputUrl = usePinfetch((s) => s.setInputUrl);
  const resolving = usePinfetch((s) => s.resolving);
  const history = usePinfetch((s) => s.history);
  const setView = usePinfetch((s) => s.setView);
  const recent = history.slice(0, 4);

  return (
    <div className="flex flex-col gap-9 pb-4 pt-2 sm:items-center sm:gap-14 sm:pt-8">
      {/* Hero — editorial left-aligned on mobile, centered on desktop */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="flex w-full flex-col items-start text-left sm:items-center sm:text-center"
      >
        <motion.span
          variants={staggerItem}
          className="mb-3 inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:hidden"
        >
          <span className="size-1.5 rounded-full bg-primary" />
          Original quality · Zero re-encoding
        </motion.span>

        <motion.h1
          variants={staggerItem}
          className="max-w-xl text-[28px] font-semibold leading-[1.12] tracking-tight text-foreground sm:text-5xl"
        >
          Pinterest media, original quality.
        </motion.h1>
        <motion.p
          variants={staggerItem}
          className="mt-2.5 max-w-lg text-sm leading-relaxed text-muted-foreground sm:mt-3 sm:text-base"
        >
          Paste any <span className="font-mono text-foreground">pin.it</span> or{" "}
          <span className="font-mono text-foreground">pinterest.com</span> link to preview and
          download untouched images, GIFs, and MP4 videos.
        </motion.p>

        <motion.div variants={staggerItem} className="mt-5 w-full sm:mt-7">
          <UrlInput autoFocus />
        </motion.div>

        {/* Horizontal swipeable format chips on mobile; centered wrap on desktop */}
        <motion.div
          variants={staggerItem}
          className="no-scrollbar -mx-4 mt-3 flex w-[calc(100%+2rem)] items-center gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:flex-wrap sm:justify-center sm:overflow-visible sm:px-0"
        >
          {SUPPORTED.map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
            >
              <Icon className="size-3" />
              {label}
            </span>
          ))}
        </motion.div>
      </motion.div>

      {/* Recent downloads */}
      {recent.length > 0 ? (
        <section className="w-full" aria-labelledby="recent-heading">
          <div className="mb-3 flex items-center justify-between">
            <h2
              id="recent-heading"
              className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Recent downloads
            </h2>
            <button
              type="button"
              onClick={() => setView("history")}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              View all ({history.length})
              <ArrowRight className="size-3" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            {recent.map((entry) => (
              <button
                key={entry.id}
                type="button"
                disabled={resolving}
                onClick={() => {
                  if (entry.sourceUrl) {
                    setInputUrl(entry.sourceUrl);
                    void resolveUrl(entry.sourceUrl);
                  } else {
                    setView("history");
                  }
                }}
                className="group overflow-hidden rounded-xl border border-border bg-card text-left transition-colors hover:border-foreground/30 active:bg-secondary/50 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
                  {entry.thumbUrl ? (
                    <img
                      src={entry.thumbUrl}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center">
                      <Film className="size-5 text-muted-foreground" />
                    </span>
                  )}
                  <span className="absolute right-2 top-2 rounded bg-background/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-foreground">
                    {entry.format}
                  </span>
                </div>
                <p className="truncate px-2.5 py-2 text-xs font-medium text-foreground sm:px-3">
                  {entry.filename}
                </p>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Quick samples */}
      <section className="w-full" aria-labelledby="samples-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2
            id="samples-heading"
            className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Quick samples
          </h2>
          <span className="text-xs text-muted-foreground">Tap to preview</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={resolving}
              onClick={() => void loadSample(sample.id)}
              className="group relative overflow-hidden rounded-xl border border-border bg-card text-left transition-colors hover:border-foreground/30 active:bg-secondary/50 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
              aria-label={`Load sample: ${sample.title}`}
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-secondary">
                <img
                  src={sample.poster}
                  alt={sample.title}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  loading="lazy"
                />
                {sample.kind === "video" ? (
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid size-10 place-items-center rounded-full border border-border bg-background/95 text-foreground">
                      <Play className="size-4 translate-x-px" />
                    </span>
                  </span>
                ) : null}
                <span className="absolute right-2 top-2 rounded bg-background/95 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-foreground">
                  {sample.kind === "video" ? "MP4" : "JPG"}
                </span>
              </div>
              <div className="border-t border-border bg-card px-2.5 py-2 sm:px-3">
                <p className="truncate text-xs font-medium capitalize text-foreground">
                  {sample.title.replace(/-/g, " ")}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
