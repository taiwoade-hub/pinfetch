/**
 * PinFetch — shared media types.
 *
 * These types are deliberately framework-agnostic so the same contract can be
 * reused by the web app today and a Chrome extension later.
 */

export type MediaKind = "image" | "video";

/** Where a media item came from. */
export type SourceKind =
  | "pinimg" // direct i.pinimg.com / v*.pinimg.com media URL
  | "pin-page" // pinterest.com pin page
  | "pin-it" // pin.it short link expanded to a Pin
  | "local" // a file the user dragged / picked on their device
  | "sample"; // same-origin sample hosted by PinFetch (demo of the full flow)

export type VariantKind = "remote" | "local";

export interface MediaVariant {
  id: string;
  /** Display label, e.g. "Original" or "564 × 846". */
  label: string;
  kind: VariantKind;
  url?: string;
  file?: File;
  width?: number;
  height?: number;
  sizeBytes?: number;
  isOriginal: boolean;
}

export interface MediaItem {
  id: string;
  kind: MediaKind;
  source: SourceKind;
  /** Base name (without prefix/extension) used when saving. */
  title: string;
  sourceUrl?: string;
  /** Poster frame for videos. */
  posterUrl?: string;
  /** Duration in seconds for videos. */
  durationSeconds?: number;
  /** In-page preview URL for local files (object URL, revoked after use). */
  previewUrl?: string;
  variants: MediaVariant[];
  resolvedAt: number;
}

export interface HistoryEntry {
  id: string;
  filename: string;
  kind: MediaKind;
  format: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  savedAt: number;
  source: SourceKind;
  sourceUrl?: string;
  /** Small data-URL thumbnail or remote URL — never a temporary blob URL. */
  thumbUrl?: string;
}

export type DownloadPhase = "idle" | "downloading" | "complete" | "error";

export interface DownloadState {
  phase: DownloadPhase;
  /** 0..1, -1 when total size is unknown (indeterminate). */
  progress: number;
  message?: string;
  error?: string;
  /** Offered when a direct fetch was blocked but the source permits navigation. */
  fallbackUrl?: string;
}
