"use client";

import { ArrowLeft, Check, Clock, Copy, Download, ExternalLink, FileImage, FileVideo, Globe, HardDrive, Ruler, X } from "lucide-react";
import { useState } from "react";
import { filenameForVariant, usePinfetch } from "@/lib/store";
import { sourceLabel } from "@/lib/pinterest/adapter";
import { formatBytes, formatDuration } from "@/lib/downloader/filename";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MediaPreview } from "./media-preview";
import { QualitySelector } from "./quality-selector";
import { DownloadButton } from "./download-button";
import { UrlInput } from "./url-input";

export function PreviewView() {
  const items = usePinfetch((s) => s.items);
  const activeId = usePinfetch((s) => s.activeId);
  const setActiveItem = usePinfetch((s) => s.setActiveItem);
  const goHome = usePinfetch((s) => s.goHome);
  const removeItem = usePinfetch((s) => s.removeItem);
  const selectedVariantMap = usePinfetch((s) => s.selectedVariant);
  const settings = usePinfetch((s) => s.settings);
  const downloadAll = usePinfetch((s) => s.downloadAll);
  const [copiedName, setCopiedName] = useState(false);

  const item = items.find((candidate) => candidate.id === activeId) ?? items[0];
  if (!item) return null;

  const selectedVariantId = selectedVariantMap[item.id] ?? item.variants[0]?.id ?? "";
  const variant =
    item.variants.find((v) => v.id === selectedVariantId) ?? item.variants[0];
  const { filename, ext } = filenameForVariant(item, variant, settings.filenamePrefix);
  const durationLabel = item.kind === "video" ? formatDuration(item.durationSeconds) : null;

  const handleCopyFilename = () => {
    void navigator.clipboard?.writeText(filename);
    setCopiedName(true);
    window.setTimeout(() => setCopiedName(false), 1200);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Top action bar with inline quick-fetch input */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={goHome} className="h-10 rounded-xl px-3">
            <ArrowLeft className="size-3.5" />
            Home
          </Button>
          {items.length > 1 ? (
            <Badge variant="secondary" className="rounded-lg px-2.5 py-1 font-mono text-xs">
              {items.length} items
            </Badge>
          ) : null}
        </div>
        <div className="w-full sm:max-w-md">
          <UrlInput compact />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Media stage */}
        <div className="min-w-0 space-y-3">
          <MediaPreview item={item} />

          {/* Multi-item batch strip */}
          {items.length > 1 ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-card p-2">
              <div className="scrollbar-thin flex flex-1 gap-2 overflow-x-auto">
                {items.map((candidate) => {
                  const thumb =
                    candidate.kind === "image"
                      ? (candidate.previewUrl ?? candidate.variants[0]?.url ?? candidate.posterUrl)
                      : (candidate.posterUrl ?? undefined);
                  const active = candidate.id === item.id;
                  return (
                    <div key={candidate.id} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveItem(candidate.id)}
                        aria-label={`Select ${candidate.title}`}
                        className={`block h-14 w-11 overflow-hidden rounded-lg border transition-colors ${
                          active
                            ? "border-primary ring-1 ring-primary"
                            : "border-border opacity-70 hover:opacity-100"
                        }`}
                      >
                        {thumb ? (
                          <img src={thumb} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                        ) : (
                          <span className="grid h-full w-full place-items-center bg-secondary">
                            <FileVideo className="size-4 text-muted-foreground" />
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(candidate.id)}
                        aria-label={`Remove ${candidate.title}`}
                        className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full border border-border bg-background text-muted-foreground hover:text-destructive"
                      >
                        <X className="size-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <Button variant="outline" size="sm" className="shrink-0 rounded-lg" onClick={() => void downloadAll()}>
                <Download className="size-3.5" />
                Save all
              </Button>
            </div>
          ) : null}
        </div>

        {/* Inspector panel */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <p className="truncate font-mono text-xs font-medium text-foreground" title={filename}>
                {filename}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyFilename}
                  aria-label="Copy filename"
                  className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  {copiedName ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
                </button>
                {item.sourceUrl ? (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open original Pin"
                    className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                ) : null}
              </div>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-2">
              <StatTile
                icon={item.kind === "video" ? FileVideo : FileImage}
                label="Format"
                value={
                  item.kind === "video"
                    ? `Video · ${ext.toUpperCase()}`
                    : ext === "gif"
                      ? "Animated · GIF"
                      : `Image · ${ext.toUpperCase()}`
                }
              />
              <StatTile
                icon={Ruler}
                label="Resolution"
                value={
                  variant?.width && variant?.height
                    ? `${variant.width} × ${variant.height}`
                    : "Original"
                }
              />
              <StatTile
                icon={HardDrive}
                label="Size"
                value={formatBytes(variant?.sizeBytes) ?? "Auto"}
              />
              {durationLabel ? (
                <StatTile icon={Clock} label="Duration" value={durationLabel} />
              ) : (
                <StatTile icon={Globe} label="Source" value={sourceLabel(item.source)} />
              )}
            </dl>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Quality
            </p>
            <QualitySelector item={item} selectedVariantId={selectedVariantId} />
          </div>

          {/* Sticky above mobile bottom dock so Download is always one tap away */}
          <div className="sticky bottom-[76px] z-30 -mx-4 border-t border-border bg-background px-4 py-3 sm:static sm:mx-0 sm:border-t-0 sm:bg-transparent sm:p-0">
            <DownloadButton item={item} />
          </div>
        </div>
      </div>
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Globe;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-secondary/40 px-3 py-2">
      <dt className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="size-3" />
        {label}
      </dt>
      <dd className="mt-0.5 truncate text-xs font-semibold tabular-nums text-foreground">
        {value}
      </dd>
    </div>
  );
}
