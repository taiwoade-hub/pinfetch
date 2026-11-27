"use client";


import { motion } from "framer-motion";
import { ArrowRight, Film, Image as ImageIcon, Layers, MousePointerSquareDashed, Play } from "lucide-react";
import { usePinfetch } from "@/lib/store";
import { SAMPLES } from "@/lib/pinterest/adapter";
import { staggerContainer, staggerItem, springSoft } from "@/lib/animations";
import { UrlInput } from "./url-input";

const SUPPORTED = [
  { icon: ImageIcon, label: "i.pinimg.com images" },
  { icon: Film, label: "v.pinimg.com videos" },
  { icon: Layers, label: "pinterest.com Pins" },
];

export function HomeView() {
  const loadSample = usePinfetch((s) => s.loadSample);
  const resolving = usePinfetch((s) => s.resolving);
  const history = usePinfetch((s) => s.history);
  const setView = usePinfetch((s) => s.setView);
  const recent = history.slice(0, 4);

  return (
    <div className="flex flex-col items-center gap-12 pb-4 pt-2 sm:gap-16 sm:pt-6">
      {/* Hero */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="flex w-full flex-col items-center text-center"
      >
        <motion.h1
          variants={staggerItem}
          className="max-w-2xl text-4xl font-semibold tracking-tight text-foreground sm:text-5xl"
        >
          Save Pins, the clean way.
        </motion.h1>
        <motion.p
          variants={staggerItem}
          className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground"
        >
          Paste a Pinterest link or drop a file. PinFetch shows the real media,
          the real qualities, and downloads the original — everything happens
          right here in your browser.
        </motion.p>

        <motion.div variants={staggerItem} className="mt-8 w-full">
          <UrlInput autoFocus />
        </motion.div>

        <motion.div
          variants={staggerItem}
          className="mt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground"
        >
          {SUPPORTED.map(({ icon: Icon, label }) => (
            <span key={label} className="flex items-center gap-1.5">
              <Icon className="size-3.5" />
              {label}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <MousePointerSquareDashed className="size-3.5" />
            Drag a link or file anywhere
          </span>
        </motion.div>
      </motion.div>

      {/* Samples */}
      <motion.section
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="w-full"
        aria-labelledby="samples-heading"
      >
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 id="samples-heading" className="text-lg font-semibold tracking-tight text-foreground">
              Try the full flow with a sample
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Hosted by PinFetch — pick one, then download it for real.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SAMPLES.map((sample) => (
            <motion.button
              key={sample.id}
              type="button"
              variants={staggerItem}
              disabled={resolving}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.98 }}
              transition={springSoft}
              onClick={() => void loadSample(sample.id)}
              className="group relative overflow-hidden rounded-xl border border-border bg-card outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-60"
              aria-label={`Load sample: ${sample.title}`}
            >
              <div className="aspect-[3/4] w-full overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                <img
                  src={sample.poster}
                  alt={sample.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  loading="lazy"
                />
              </div>
              {sample.kind === "video" ? (
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid size-11 place-items-center rounded-full bg-background/85 text-foreground shadow-sm transition-transform duration-300 group-hover:scale-105">
                    <Play className="size-4 translate-x-px" />
                  </span>
                </span>
              ) : null}
              <span className="absolute inset-x-0 bottom-0 bg-background/85 px-3 py-2 text-left text-[11px] font-medium text-foreground backdrop-blur-[2px]">
                {sample.title.replace(/-/g, " ")}
              </span>
            </motion.button>
          ))}
        </div>
      </motion.section>

      {/* Recent downloads */}
      {recent.length > 0 ? (
        <motion.section
          variants={staggerContainer}
          initial="hidden"
          animate="show"
          className="w-full"
          aria-labelledby="recent-heading"
        >
          <div className="mb-4 flex items-end justify-between">
            <div>
              <h2 id="recent-heading" className="text-lg font-semibold tracking-tight text-foreground">
                Recent downloads
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Stored locally in this browser only.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView("history")}
              className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary transition-colors hover:text-primary/80"
            >
              View all
              <ArrowRight className="size-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {recent.map((entry) => (
              <motion.button
                key={entry.id}
                type="button"
                variants={staggerItem}
                whileHover={{ y: -3 }}
                transition={springSoft}
                onClick={() => setView("history")}
                className="overflow-hidden rounded-xl border border-border bg-card text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
              >
                <div className="aspect-[3/4] w-full overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                  {entry.thumbUrl ? (
                    <img
                      src={entry.thumbUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center">
                      <Film className="size-5 text-muted-foreground" />
                    </span>
                  )}
                </div>
                <p className="truncate px-3 py-2 text-[11px] font-medium text-foreground">
                  {entry.filename}
                </p>
              </motion.button>
            ))}
          </div>
        </motion.section>
      ) : null}
    </div>
  );
}
