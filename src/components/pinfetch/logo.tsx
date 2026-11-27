import { cn } from "@/lib/utils";

export function PinGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-5", className)} aria-hidden="true">
      <path
        fill="currentColor"
        d="M16 6.5a5.7 5.7 0 0 0-5.7 5.7c0 .9.2 1.75.6 2.5L16 25.5l1.7-4.1-2.6-6.7h2l1.9 5 .8-2a5.7 5.7 0 0 0 .9-3.5A5.7 5.7 0 0 0 16 6.5Zm0 3a2.7 2.7 0 1 1 0 5.4 2.7 2.7 0 0 1 0-5.4Z"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <PinGlyph className="size-5" />
      </span>
      <span className="text-lg font-semibold tracking-tight text-foreground">
        PinFetch
      </span>
    </span>
  );
}
