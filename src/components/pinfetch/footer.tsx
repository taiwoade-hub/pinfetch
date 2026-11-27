import { PinGlyph } from "./logo";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-background">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 px-4 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-1.5">
          <PinGlyph className="size-3.5 text-primary" />
          <span>
            PinFetch — everything runs locally in your browser. No accounts, no
            tracking.
          </span>
        </p>
        <p className="shrink-0">
          Saves originals only · never re-encodes · v1.0
        </p>
      </div>
    </footer>
  );
}
