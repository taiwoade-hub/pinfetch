import { PinGlyph } from "./logo";

export function Footer() {
  return (
    <footer className="mt-auto hidden border-t border-border bg-background sm:block">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-1.5 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-1.5">
          <PinGlyph className="size-3.5 text-primary" />
          <span>PinFetch — clean, fast Pinterest media downloader.</span>
        </p>
        <p className="shrink-0 font-mono text-[11px]">
          Originals only · no re-encoding · no tracking
        </p>
      </div>
    </footer>
  );
}
