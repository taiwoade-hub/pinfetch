"use client";

import { useEffect } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { usePinfetch } from "@/lib/store";
import { useClipboard } from "@/hooks/useClipboard";
import { viewVariants } from "@/lib/animations";
import { Navbar } from "./navbar";
import { Footer } from "./footer";
import { DropOverlay } from "./drop-overlay";
import { HomeView } from "./home-view";
import { PreviewView } from "./preview-view";
import { HistoryView } from "./history-view";
import { SettingsView } from "./settings-view";

export function PinFetchApp() {
  const view = usePinfetch((s) => s.view);
  const animations = usePinfetch((s) => s.settings.animations);
  const hydrateHistory = usePinfetch((s) => s.hydrateHistory);

  // Rehydrate persisted settings (skipHydration avoids SSR mismatch) + history.
  useEffect(() => {
    void usePinfetch.persist.rehydrate();
    void hydrateHistory();
  }, [hydrateHistory]);

  useClipboard();

  return (
    <MotionConfig reducedMotion={animations ? "user" : "always"}>
      <div className="flex min-h-screen flex-col bg-background">
        <Navbar />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 sm:px-6 sm:py-8">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={view}
              variants={viewVariants}
              initial="hidden"
              animate="show"
              exit="exit"
            >
              {view === "home" ? <HomeView /> : null}
              {view === "preview" ? <PreviewView /> : null}
              {view === "history" ? <HistoryView /> : null}
              {view === "settings" ? <SettingsView /> : null}
            </motion.div>
          </AnimatePresence>
        </main>
        <Footer />
        <DropOverlay />
      </div>
    </MotionConfig>
  );
}
