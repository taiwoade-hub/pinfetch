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
      <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
        <span className="text-sm font-medium text-foreground">
          {only?.label ?? "Original"}
        </span>
        <VariantMeta variant={only} />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <RadioGroup
        value={selectedVariantId}
        onValueChange={(value) => selectVariant(item.id, value)}
        className="gap-2"
        aria-label="Quality"
      >
        {item.variants.map((variant) => {
          const selected = variant.id === selectedVariantId;
          return (
            <label
              key={variant.id}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 transition-colors",
                selected
                  ? "border-primary/60 ring-1 ring-primary/20"
                  : "border-border hover:border-input",
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <RadioGroupItem value={variant.id} className="data-[state=checked]:border-primary" />
                <span className="shrink-0 text-sm font-medium text-foreground">
                  {variant.label}
                </span>
                {variant.isOriginal ? (
                  <Badge variant="secondary" className="hidden rounded-full text-[10px] font-medium sm:inline-flex">
                    Source file
                  </Badge>
                ) : null}
              </span>
              <VariantMeta variant={variant} />
            </label>
          );
        })}
      </RadioGroup>
      <p className="text-xs text-muted-foreground">
        Real variants the source serves — nothing is re-encoded or upscaled.
      </p>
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
      {[dims, size].filter(Boolean).join(" · ") || "unknown size"}
    </span>
  );
}
