import { z } from "zod";

/**
 * PinFetch — Pinterest URL classification.
 *
 * Validates whether a pasted or dropped string is a supported Pinterest link
 * (pin.it short links, pinterest.* Pin pages, i.pinimg.com images, and
 * v*.pinimg.com videos) and classifies its kind.
 */

const urlSchema = z
  .string()
  .trim()
  .min(1, "Paste a Pinterest link first.")
  .transform((value) => {
    // Strip trailing punctuation accidentally copied from prose.
    const trimmed = value.replace(/[.,;)!?\]>]+$/, "");
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  })
  .refine((value) => {
    try {
      const url = new URL(value);
      return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "That doesn't look like a valid link.")
  .transform((value) => new URL(value).toString());

export type ParsedSource =
  | { kind: "pin-page"; url: string; pinId?: string }
  | { kind: "pinimg-image"; url: string; fileBase: string; ext: string; sizeSegment: string }
  | { kind: "pinimg-video"; url: string; fileBase: string; ext: string }
  | { kind: "pin-it"; url: string; code: string };

export type ValidationResult =
  | { ok: true; source: ParsedSource }
  | { ok: false; error: string; hint?: string };

export const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "gif", "avif"] as const;
export const VIDEO_EXT = ["mp4", "m4v", "mov", "webm"] as const;

export const PIN_SHORT_HOST_RE = /^(?:www\.)?pin\.it$/i;
export const PIN_HOST_RE = /^(?:[a-z0-9-]+\.)?pinterest\.[a-z]{2,3}(?:\.[a-z]{2})?$/i;
export const PINIMG_IMAGE_HOST_RE = /^i\.pinimg\.com$/i;
export const PINIMG_VIDEO_HOST_RE = /^v\d*\.pinimg\.com$/i;

const RESERVED_PIN_PATHS_RE =
  /^\/(?:search|ideas|today|settings|business|login|signup|password|about|_|pin\/?$)(\/|$)/i;

/** Extract numeric Pin ID from paths like /pin/12345/, /pin/12345/sent/, or /pin/slug-title--12345/. */
export function extractPinIdFromPath(pathname: string): string | undefined {
  const direct = pathname.match(/^\/pin\/(\d+)(?:\/|$)/i);
  if (direct) return direct[1];
  const slugged = pathname.match(/^\/pin\/[^/]*?--(\d+)(?:\/|$)/i);
  if (slugged) return slugged[1];
  const trailingDigits = pathname.match(/^\/pin\/[^/]*?-(\d{10,})(?:\/|$)/i);
  if (trailingDigits) return trailingDigits[1];
  return undefined;
}

function classify(raw: string): ValidationResult {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "That doesn't look like a valid link." };
  }

  const host = url.hostname.toLowerCase();

  // pin.it short links (expanded server-side via /api/resolve).
  if (PIN_SHORT_HOST_RE.test(host)) {
    const codeMatch = url.pathname.match(/^\/([a-zA-Z0-9_-]{3,})/);
    if (!codeMatch) {
      return {
        ok: false,
        error: "That pin.it short link is incomplete.",
        hint: "Copy the full pin.it link (for example, https://pin.it/29J5SmjmA).",
      };
    }
    return {
      ok: true,
      source: { kind: "pin-it", url: url.toString(), code: codeMatch[1] },
    };
  }

  if (PIN_HOST_RE.test(host)) {
    // Unwrap Pinterest login redirect URLs (?next=/pin/12345/...) if pasted directly.
    if (/^\/login\/?$/i.test(url.pathname) && url.searchParams.get("next")) {
      try {
        const unwrapped = new URL(url.searchParams.get("next")!, `${url.protocol}//${url.host}`);
        return classify(unwrapped.toString());
      } catch {
        // Fall through to standard error below.
      }
    }

    const pinId = extractPinIdFromPath(url.pathname);
    if (pinId) {
      return { ok: true, source: { kind: "pin-page", url: url.toString(), pinId } };
    }

    // Non-numeric /pin/<shortcode>/ URLs.
    const genericPinMatch = url.pathname.match(/^\/pin\/([a-zA-Z0-9_-]+)\/?/);
    if (genericPinMatch) {
      return { ok: true, source: { kind: "pin-page", url: url.toString() } };
    }

    // /<user>/<slug>/ style pin URLs when not a reserved site section.
    if (!RESERVED_PIN_PATHS_RE.test(url.pathname) && /^\/[^/]+\/[^/]+\/?$/.test(url.pathname)) {
      return { ok: true, source: { kind: "pin-page", url: url.toString() } };
    }

    return {
      ok: false,
      error: "That's a Pinterest page, but not a single Pin.",
      hint: "Open the Pin itself (or copy its pin.it share link), then paste it here.",
    };
  }

  if (PINIMG_IMAGE_HOST_RE.test(host)) {
    const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    if (!IMAGE_EXT.includes(ext as (typeof IMAGE_EXT)[number])) {
      return {
        ok: false,
        error: "Unsupported i.pinimg.com file type.",
        hint: "PinFetch saves images (JPG, PNG, WebP, GIF, AVIF) and MP4 videos in their original form.",
      };
    }
    const segments = url.pathname.split("/").filter(Boolean);
    const fileBase = (segments.pop() ?? "pin").replace(/\.[a-z0-9]+$/i, "");
    const sizeSegment = segments.pop() ?? "originals";
    return {
      ok: true,
      source: { kind: "pinimg-image", url: url.toString(), fileBase, ext, sizeSegment },
    };
  }

  if (PINIMG_VIDEO_HOST_RE.test(host)) {
    const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    if (!VIDEO_EXT.includes(ext as (typeof VIDEO_EXT)[number])) {
      return {
        ok: false,
        error: "Unsupported video stream format.",
        hint: "HLS (.m3u8) manifests aren't single files. Paste the Pin link or direct MP4 video link instead.",
      };
    }
    const segments = url.pathname.split("/").filter(Boolean);
    const fileBase = (segments.pop() ?? "pin-video").replace(/\.[a-z0-9]+$/i, "");
    return { ok: true, source: { kind: "pinimg-video", url: url.toString(), fileBase, ext } };
  }

  return {
    ok: false,
    error: "Only Pinterest links are supported.",
    hint: "Paste a pin.it link, a pinterest.com Pin link, or a direct pinimg.com media address.",
  };
}

/** Validate + classify a pasted/dropped string. */
export function validateInput(raw: string): ValidationResult {
  const parsed = urlSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "That doesn't look like a valid link.", hint: undefined };
  }
  return classify(parsed.data);
}

/** Extract the first http(s) URL from free text (drag payloads, clipboard). */
export function extractUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  if (!match) return null;
  return match[0].replace(/[.,;)!?\]>]+$/, "");
}
