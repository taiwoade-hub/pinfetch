"use client";


import { ArrowLeft, Download, FileImage, FileVideo, Globe, Ruler, X } from "lucide-react";
import type { MediaItem } from "@/lib/pinterest/types";
import { usePinfetch } from "@/lib/store";
import { sourceLabel } from "@/lib/pinterest/adapter";
import { buildFilename, extensionFromUrl, extensionFromFile, formatBytes } from "@/lib/downloader/filename";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MediaPreview } from "./media-preview";
import { QualitySelector } from "./quality-selector";
import { DownloadButton } from "./download-button";

export function PreviewView() {
  const items = usePinfetch((s) => s.items);
  const activeId = usePinfetch((s) => s.activeId);
  const setActiveItem = usePinfetch((s) => s.setActiveItem);
  const goHome = usePinfetch((s) => s.goHome);
  const removeItem = usePinfetch((s) => s.removeItem);
  const selectedVariantMap = usePinfetch((s) => s.selectedVariant);
  const settings = usePinfetch((s) => s.settings);
  const downloadAll = usePinfetch((s) => s.downloadAll);

  const item = items.find((candidate) => candidate.id === activeId) ?? items[0];
  if (!item) return null;

  const selectedVariantId = selectedVariantMap[item.id] ?? item.variants[0]?.id ?? "";
  const variant =
    item.variants.find((v) => v.id === selectedVariantId) ?? item.variants[0];
  const ext =
    variant?.kind === "local" && variant.file
      ? extensionFromFile(variant.file)
      : extensionFromUrl(variant?.url, item.kind);
  const filename = buildFilename({
    base: item.title,
    ext,
    prefix: settings.filenamePrefix,
    kind: item.kind,
  });

  return (
    <div className="pb-4">
      {/* Header row */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={goHome} className="-ml-2 rounded-lg">
          <ArrowLeft className="size-4" />
          Back
        </Button>
        {items.length > 1 ? (
          <Badge variant="secondary" className="rounded-full font-medium">
            {items.length} items
          </Badge>
        ) : null}
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_320px] md:items-start">
        {/* Media column */}
        <div className="min-w-0 space-y-4">
          <MediaPreview item={item} />

          {/* Batch strip */}
          {items.length > 1 ? (
            <div className="flex items-center gap-2">
              <div className="scrollbar-thin flex flex-1 gap-2 overflow-x-auto pb-1">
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
                        className={`block h-16 w-12 overflow-hidden rounded-lg border transition-all ${
                          active
                            ? "border-primary ring-1 ring-primary/30"
                            : "border-border opacity-70 hover:opacity-100"
                        }`}
                      >
                        {thumb ? (
                          <img src={thumb} alt="" className="h-full w-full object-cover" />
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
                        className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border border-border bg-background text-muted-foreground shadow-xs transition-colors hover:text-destructive"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
              <Button variant="outline" size="sm" className="shrink-0 rounded-lg" onClick={() => void downloadAll()}>
                <Download className="size-3.5" />
                All
              </Button>
            </div>
          ) : null}
        </div>

        {/* Details column */}
        <div className="space-y-6">
          <div className="space-y-3 rounded-xl border border-border bg-card p-5">
            <p className="truncate text-sm font-semibold text-foreground" title={filename}>
              {filename}
            </p>
            <dl className="space-y-2.5 text-sm">
              <InfoRow
                icon={item.kind === "video" ? FileVideo : FileImage}
                label="Type"
                value={`${item.kind === "video" ? "Video" : "Image"} · ${ext.toUpperCase()}`}
              />
              <InfoRow
                icon={Globe}
                label="Source"
                value={sourceLabel(item.source)}
              />
              <InfoRow
                icon={Ruler}
                label="Dimensions"
                value={
                  variant?.width && variant?.height
                    ? `${variant.width} × ${variant.height}`
                    : "Unknown"
                }
              />
              <InfoRow
                icon={Download}
                label="File size"
                value={formatBytes(variant?.sizeBytes) ?? "Shown after download"}
              />
            </dl>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Quality
            </p>
            <QualitySelector item={item} selectedVariantId={selectedVariantId} />
          </div>

          <DownloadButton item={item} />
        </div>
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Globe;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </dt>
      <dd className="truncate text-foreground">{value}</dd>
    </div>
  );
}
