"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "sonner";
import type { DownloadState, HistoryEntry, MediaItem, MediaVariant } from "@/lib/pinterest/types";
import { adapter, type SourceInaccessibleError } from "@/lib/pinterest/adapter";
import { validateInput, type ParsedSource } from "@/lib/pinterest/validator";
import { DownloadError, fetchBlob, saveBlob } from "@/lib/downloader/download";
import { buildFilename, extensionFromFile, extensionFromUrl } from "@/lib/downloader/filename";
import { addHistoryEntry, clearHistory, makeThumb, removeHistoryEntry } from "@/lib/storage/history";

export type ViewKind = "home" | "preview" | "history" | "settings";

export interface InputError {
  message: string;
  hint?: string;
}

export interface PinFetchSettings {
  /** Prefix prepended to every saved filename. */
  filenamePrefix: string;
  /** Master switch for interface motion (also respects system reduced-motion). */
  animations: boolean;
  /** Resolve and preview a link as soon as it is pasted. */
  autoResolvePaste: boolean;
}

interface PinFetchState {
  view: ViewKind;
  inputUrl: string;
  inputError: InputError | null;
  resolving: boolean;
  items: MediaItem[];
  activeId: string | null;
  selectedVariant: Record<string, string>;
  downloads: Record<string, DownloadState>;
  history: HistoryEntry[];
  historyLoaded: boolean;
  settings: PinFetchSettings;

  setView: (view: ViewKind) => void;
  setInputUrl: (url: string) => void;
  submitUrl: () => Promise<void>;
  resolveUrl: (raw: string, options?: { silent?: boolean }) => Promise<void>;
  resolveFiles: (files: File[]) => Promise<void>;
  loadSample: (sampleId: string) => Promise<void>;
  setActiveItem: (id: string) => void;
  selectVariant: (itemId: string, variantId: string) => void;
  startDownload: (itemId: string) => Promise<void>;
  downloadAll: () => Promise<void>;
  cancelDownload: (itemId: string) => void;
  removeItem: (itemId: string) => void;
  goHome: () => void;
  hydrateHistory: () => Promise<void>;
  clearAllHistory: () => Promise<void>;
  removeHistoryEntryById: (id: string) => Promise<void>;
  updateSettings: (partial: Partial<PinFetchSettings>) => void;
}

/** Abort controllers for in-flight downloads (module-level, never persisted). */
const controllers = new Map<string, AbortController>();

export function variantOf(item: MediaItem, variantId: string | undefined): MediaVariant {
  return item.variants.find((candidate) => candidate.id === variantId) ?? item.variants[0];
}

export function filenameForVariant(
  item: MediaItem,
  variant: MediaVariant | undefined,
  prefix: string,
): { filename: string; ext: string } {
  const ext =
    variant?.kind === "local" && variant.file
      ? extensionFromFile(variant.file)
      : extensionFromUrl(variant?.url, item.kind);
  const suffix =
    variant && !variant.isOriginal && variant.width && variant.height
      ? `-${variant.width}x${variant.height}`
      : "";
  const filename = buildFilename({
    base: `${item.title}${suffix}`,
    ext,
    prefix,
    kind: item.kind,
  });
  return { filename, ext };
}

function releaseItems(items: MediaItem[]): void {
  for (const item of items) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  }
}

function isSourceInaccessibleError(err: unknown): err is SourceInaccessibleError {
  return err instanceof Error && err.name === "SourceInaccessibleError";
}

export const usePinfetch = create<PinFetchState>()(
  persist(
    (set, get) => ({
      view: "home",
      inputUrl: "",
      inputError: null,
      resolving: false,
      items: [],
      activeId: null,
      selectedVariant: {},
      downloads: {},
      history: [],
      historyLoaded: false,
      settings: {
        filenamePrefix: "",
        animations: true,
        autoResolvePaste: true,
      },

      setView: (view) => set({ view }),

      setInputUrl: (url) => set({ inputUrl: url, inputError: null }),

      submitUrl: async () => {
        await get().resolveUrl(get().inputUrl);
      },

      resolveUrl: async (raw, options) => {
        const result = validateInput(raw);
        if (!result.ok) {
          set({ inputError: { message: result.error, hint: result.hint } });
          return;
        }
        set({ resolving: true, inputError: null });
        try {
          const items = await adapter.resolveUrl(result.source as ParsedSource);
          if (items.length === 0) {
            set({ resolving: false, inputError: { message: "No media found at that link." } });
            return;
          }
          const { items: oldItems } = get();
          releaseItems(oldItems);
          const activeId = items[0]?.id ?? null;
          const selectedVariant: Record<string, string> = {};
          for (const item of items) {
            selectedVariant[item.id] = item.variants[0]?.id ?? "";
          }
          set({
            resolving: false,
            items,
            activeId,
            selectedVariant,
            downloads: {},
            view: "preview",
          });
          if (!options?.silent) {
            toast.success(
              items.length > 1 ? `Found ${items.length} media items` : "Media found",
              { description: "Pick a quality and download the original." },
            );
          }
        } catch (err) {
          set({ resolving: false, items: [], activeId: null });
          if (isSourceInaccessibleError(err)) {
            set({ inputError: { message: err.message, hint: err.guidance } });
            if (!options?.silent) {
              toast.error(err.message, { description: err.guidance, duration: 9000 });
            }
          } else {
            set({ inputError: { message: "Something went wrong while reading that link." } });
          }
        }
      },

      resolveFiles: async (files) => {
        set({ resolving: true, inputError: null });
        try {
          const items = await adapter.resolveFiles(files);
          const { items: oldItems } = get();
          releaseItems(oldItems);
          const selectedVariant: Record<string, string> = {};
          for (const item of items) {
            selectedVariant[item.id] = item.variants[0]?.id ?? "";
          }
          set({
            resolving: false,
            items,
            activeId: items[0]?.id ?? null,
            selectedVariant,
            downloads: {},
            view: "preview",
          });
          toast.success(
            items.length > 1 ? `Added ${items.length} files` : "File added",
            { description: "Saved exactly as provided — no re-encoding." },
          );
        } catch (err) {
          set({ resolving: false });
          if (isSourceInaccessibleError(err)) {
            toast.error(err.message, { description: err.guidance, duration: 9000 });
          }
        }
      },

      loadSample: async (sampleId) => {
        set({ resolving: true, inputError: null });
        try {
          const items = await adapter.resolveSample(sampleId);
          const { items: oldItems } = get();
          releaseItems(oldItems);
          const selectedVariant: Record<string, string> = {};
          for (const item of items) {
            selectedVariant[item.id] = item.variants[0]?.id ?? "";
          }
          set({
            resolving: false,
            items,
            activeId: items[0]?.id ?? null,
            selectedVariant,
            downloads: {},
            view: "preview",
          });
        } catch {
          set({ resolving: false });
          toast.error("Couldn't load that sample.");
        }
      },

      setActiveItem: (id) => set({ activeId: id }),

      selectVariant: (itemId, variantId) =>
        set((state) => {
          const prevVariant = state.selectedVariant[itemId];
          const prevDownload = state.downloads[itemId];
          const downloads =
            prevVariant !== variantId &&
            prevDownload &&
            (prevDownload.phase === "complete" || prevDownload.phase === "error")
              ? { ...state.downloads, [itemId]: { phase: "idle" as const, progress: 0 } }
              : state.downloads;
          return {
            selectedVariant: { ...state.selectedVariant, [itemId]: variantId },
            downloads,
          };
        }),

      startDownload: async (itemId) => {
        const state = get();
        const item = state.items.find((candidate) => candidate.id === itemId);
        if (!item) return;
        const variant = variantOf(item, state.selectedVariant[itemId]);
        if (state.downloads[itemId]?.phase === "downloading") return;

        const { filename, ext } = filenameForVariant(item, variant, state.settings.filenamePrefix);

        const controller = new AbortController();
        controllers.set(itemId, controller);
        set((s) => ({
          downloads: {
            ...s.downloads,
            [itemId]: { phase: "downloading", progress: variant.kind === "local" ? 0 : -1 },
          },
        }));

        try {
          let blob: Blob;
          if (variant.kind === "local" && variant.file) {
            blob = variant.file;
          } else {
            blob = await fetchBlob(
              variant.url as string,
              (event) =>
                set((s) => ({
                  downloads: {
                    ...s.downloads,
                    [itemId]: { phase: "downloading", progress: event.fraction },
                  },
                })),
              controller.signal,
              filename,
            );
          }

          saveBlob(blob, filename);

          set((s) => ({
            downloads: { ...s.downloads, [itemId]: { phase: "complete", progress: 1 } },
          }));

          const thumbSource =
            item.kind === "image"
              ? (variant.url ?? item.previewUrl ?? item.sourceUrl)
              : item.posterUrl;
          const thumbUrl = thumbSource ? await makeThumb(thumbSource) : undefined;

          const entry: HistoryEntry = {
            id: `${itemId}-${Date.now().toString(36)}`,
            filename,
            kind: item.kind,
            format: ext,
            width: variant.width,
            height: variant.height,
            sizeBytes: variant.sizeBytes ?? blob.size,
            savedAt: Date.now(),
            source: item.source,
            sourceUrl: item.sourceUrl,
            thumbUrl,
          };
          const history = await addHistoryEntry(entry);
          set({ history });
          toast.success("Saved to your device", { description: filename });
        } catch (err) {
          if (err instanceof DownloadError) {
            set((s) => ({
              downloads: {
                ...s.downloads,
                [itemId]: {
                  phase: "error",
                  progress: 0,
                  error: err.message,
                  fallbackUrl: err.fallbackUrl,
                },
              },
            }));
            toast.error(err.message, { description: err.guidance, duration: 9000 });
          } else {
            set((s) => ({
              downloads: {
                ...s.downloads,
                [itemId]: { phase: "error", progress: 0, error: "The download failed unexpectedly." },
              },
            }));
          }
        } finally {
          controllers.delete(itemId);
        }
      },

      downloadAll: async () => {
        const { items } = get();
        for (const item of items) {
          if (get().downloads[item.id]?.phase === "error") continue;
          await get().startDownload(item.id);
        }
      },

      cancelDownload: (itemId) => {
        controllers.get(itemId)?.abort();
      },

      removeItem: (itemId) =>
        set((state) => {
          const item = state.items.find((candidate) => candidate.id === itemId);
          if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
          const items = state.items.filter((candidate) => candidate.id !== itemId);
          const downloads = { ...state.downloads };
          delete downloads[itemId];
          const selectedVariant = { ...state.selectedVariant };
          delete selectedVariant[itemId];
          const activeId =
            state.activeId === itemId ? (items[0]?.id ?? null) : state.activeId;
          return { items, downloads, selectedVariant, activeId, view: items.length === 0 ? "home" : state.view };
        }),

      goHome: () => set({ view: "home" }),

      hydrateHistory: async () => {
        if (get().historyLoaded) return;
        const { getHistory } = await import("@/lib/storage/history");
        const history = await getHistory();
        set({ history, historyLoaded: true });
      },

      clearAllHistory: async () => {
        const history = await clearHistory();
        set({ history });
        toast.success("History cleared");
      },

      removeHistoryEntryById: async (id) => {
        const history = await removeHistoryEntry(id);
        set({ history });
      },

      updateSettings: (partial) =>
        set((state) => ({ settings: { ...state.settings, ...partial } })),
    }),
    {
      name: "pinfetch:settings",
      skipHydration: true,
      partialize: (state) => ({ settings: state.settings }),
    },
  ),
);
