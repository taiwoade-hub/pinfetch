import { z } from "zod";

/**
 * PinFetch — Pinterest URL classification.
 *
 * The validator answers one question: "is this a link PinFetch is allowed to
 * look at, and which kind of link is it?" It never pretends a page URL is a
 * media URL — that distinction is made explicit here.
 */

const urlSchema = z
  .string()
  .trim()
  .min(1, "Paste a Pinterest link first.")
  .transform((value) => {
    // Accept links pasted without a scheme.
    const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    return candidate;
  })
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }, "That doesn't look like a valid link.")
  .transform((value) => new URL(value).toString());

export type ParsedSource =
  | { kind: "pin-page"; url: string; pinId?: string }
  | { kind: "pinimg-image"; url: string; fileBase: string; ext: string; sizeSegment: string }
  | { kind: "pinimg-video"; url: string; fileBase: string; ext: string }
  | { kind: "pin-it"; url: string };

export type ValidationResult =
  | { ok: true; source: ParsedSource }
  | { ok: false; error: string; hint?: string };

const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "gif"] as const;
const PIN_HOST_RE = /^(?:[a-z]{2}\.|www\.)?pinterest\.[a-z]{2,3}(?:\.[a-z]{2})?$/i;
const PINIMG_IMAGE_HOST_RE = /^i\.pinimg\.com$/i;
const PINIMG_VIDEO_HOST_RE = /^v\.pinimg\.com$/i;

function classify(raw: string): ValidationResult {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "That doesn't look like a valid link." };
  }

  const host = url.hostname.toLowerCase();

  // pin.it short links require a redirect the browser can't follow from JS.
  if (host === "pin.it") {
    return {
      ok: false,
      error: "Short pin.it links can't be expanded in the browser.",
      hint: "Open the Pin on Pinterest, then copy the media address (i.pinimg.com or v.pinimg.com link) instead.",
    };
  }

  if (PIN_HOST_RE.test(host)) {
    const pinMatch = url.pathname.match(/^\/pin\/(\d+)/);
    if (pinMatch) {
      return { ok: true, source: { kind: "pin-page", url: url.toString(), pinId: pinMatch[1] } };
    }
    // /<user>/<slug>/ style pin URLs are valid pin pages too.
    const slugMatch = url.pathname.match(/^\/[^/]+\/[^/]+\/?$/);
    if (slugMatch) {
      return { ok: true, source: { kind: "pin-page", url: url.toString() } };
    }
    return {
      ok: false,
      error: "That's a Pinterest page, but not a single Pin.",
      hint: "Open the Pin itself, then paste its link here.",
    };
  }

  if (PINIMG_IMAGE_HOST_RE.test(host)) {
    const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    if (!IMAGE_EXT.includes(ext as (typeof IMAGE_EXT)[number])) {
      return {
        ok: false,
        error: "Unsupported i.pinimg.com file type.",
        hint: "PinFetch saves images (JPG, PNG, WebP, GIF) and MP4 videos in their original form.",
      };
    }
    const segments = url.pathname.split("/").filter(Boolean);
    const fileBase = (segments.pop() ?? "pin").replace(/\.[a-z0-9]+$/i, "");
    const sizeSegment = segments.pop() ?? "originals";
    return { ok: true, source: { kind: "pinimg-image", url: url.toString(), fileBase, ext, sizeSegment } };
  }

  if (PINIMG_VIDEO_HOST_RE.test(host)) {
    const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    if (ext !== "mp4") {
      return {
        ok: false,
        error: "Unsupported video stream format.",
        hint: "Streams like HLS can't be saved as a single file. PinFetch handles direct MP4 video links.",
      };
    }
    const segments = url.pathname.split("/").filter(Boolean);
    const fileBase = (segments.pop() ?? "pin-video").replace(/\.[a-z0-9]+$/i, "");
    return { ok: true, source: { kind: "pinimg-video", url: url.toString(), fileBase, ext } };
  }

  return {
    ok: false,
    error: "Only Pinterest links are supported.",
    hint: "Paste a pinterest.com Pin link, or a direct i.pinimg.com / v.pinimg.com media address.",
  };
}

/** Validate + classify a pasted/dropped string. */
export function validateInput(raw: string): ValidationResult {
  const parsed = urlSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "That doesn't look like a valid link.", hint: undefined };
  }
  return classify(parsed.data as string);
}

/** Extract the first http(s) URL from free text (drag payloads, clipboard). */
export function extractUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0] : null;
}
