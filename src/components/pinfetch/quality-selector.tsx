"use client";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import type { MediaItem, MediaVariant } from "@/lib/pinterest/types";
import { formatBytes } from "@/lib/downloader/filename";
import { usePinfetch } from "@/lib/store";
import { cn } from "@/lib/utils";

export function QualitySelector({
  item,
  selectedVariantId,
}: {
  item: MediaItem;
  selectedVariantId: string;
}) {
  const selectVariant = usePinfetch((s) => s.selectVariant);

  if (item.variants.length <= 1) {
    const only = item.variants[0];
    return (
      <div className="flex items-center justify-between rounded-xl border border-border bg-card px-3.5 py-2.5 sm:px-4 sm:py-3">
        <span className="flex items-center gap-2 text-sm font-medium text-foreground">
          {only?.label ?? "Original"}
          <Badge variant="secondary" className="rounded-md font-mono text-[10px] font-medium">
            Source
          </Badge>
        </span>
        <VariantMeta variant={only} />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* Compact 2-col pill grid on mobile, crisp vertical radio stack on sm+ */}
      <RadioGroup
        value={selectedVariantId}
        onValueChange={(value) => selectVariant(item.id, value)}
        className="grid grid-cols-2 gap-2 sm:grid-cols-1"
        aria-label="Quality"
      >
        {item.variants.map((variant) => {
          const selected = variant.id === selectedVariantId;
          const size = formatBytes(variant.sizeBytes);
          return (
            <label
              key={variant.id}
              className={cn(
                "flex cursor-pointer flex-col justify-between gap-1 rounded-xl border bg-card px-3 py-2.5 transition-colors sm:flex-row sm:items-center sm:gap-3 sm:px-4 sm:py-3",
                selected
                  ? "border-foreground bg-secondary/40"
                  : "border-border hover:border-foreground/30",
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <RadioGroupItem value={variant.id} className="shrink-0 data-[state=checked]:border-primary" />
                <span className="truncate text-xs font-semibold text-foreground sm:text-sm sm:font-medium">
                  {variant.label}
                </span>
                {variant.isOriginal ? (
                  <Badge variant="secondary" className="hidden rounded-md font-mono text-[10px] font-medium sm:inline-flex">
                    Source
                  </Badge>
                ) : null}
              </span>
              <span className="pl-6 text-[11px] tabular-nums text-muted-foreground sm:pl-0 sm:text-xs">
                <span className="sm:hidden">{size ?? (variant.isOriginal ? "Original" : "CDN")}</span>
                <span className="hidden sm:inline">
                  <VariantMeta variant={variant} />
                </span>
              </span>
            </label>
          );
        })}
      </RadioGroup>
    </div>
  );
}

function VariantMeta({ variant }: { variant?: MediaVariant }) {
  if (!variant) return null;
  const dims =
    variant.width && variant.height ? `${variant.width} × ${variant.height}` : null;
  const size = formatBytes(variant.sizeBytes);
  return (
    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
      {[dims, size].filter(Boolean).join(" · ") || "Original"}
    </span>
  );
}
