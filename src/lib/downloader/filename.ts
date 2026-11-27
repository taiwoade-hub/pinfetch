/**
 * PinFetch — filename policy.
 *
 * Filenames are built from a user prefix + a safe base + the *real* extension
 * of the source. Nothing is re-encoded, so what lands on disk is the original
 * bytes under an honest name.
 */

const UNSAFE_CHARS = /[^a-z0-9-_ .]+/gi;

export function sanitizeBase(input: string, fallback: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(UNSAFE_CHARS, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

export function extensionFromUrl(url: string | undefined, kind: "image" | "video"): string {
  if (url) {
    const ext = url.split(/[?#]/)[0].split(".").pop()?.toLowerCase();
    if (ext && /^[a-z0-9]{2,5}$/.test(ext) && ext !== "com") {
      return ext;
    }
  }
  return kind === "video" ? "mp4" : "jpg";
}

export function extensionFromFile(file: File): string {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]{2,5}$/.test(fromName) && fromName !== "com") return fromName;
  const fromType = file.type.split("/")[1]?.split(";")[0];
  if (fromType) return fromType;
  return file.type.startsWith("video/") ? "mp4" : "jpg";
}

export interface BuildFilenameInput {
  base: string;
  ext: string;
  prefix?: string;
  kind: "image" | "video";
}

export function buildFilename({ base, ext, prefix, kind }: BuildFilenameInput): string {
  const safeBase = sanitizeBase(base, `pinfetch-${Date.now().toString(36)}`);
  const safePrefix = prefix ? sanitizeBase(prefix, "") : "";
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, "") || (kind === "video" ? "mp4" : "jpg");
  return [safePrefix, safeBase].filter(Boolean).join("-") + "." + safeExt;
}

export function formatBytes(bytes: number | undefined): string | null {
  if (!bytes || bytes <= 0 || !Number.isFinite(bytes)) return null;
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export function formatDuration(seconds: number | undefined): string | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
