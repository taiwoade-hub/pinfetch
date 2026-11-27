"use client";

import { useTheme } from "next-themes";
import { FileText, Gauge, History, Lock, Palette, Trash2 } from "lucide-react";
import { usePinfetch } from "@/lib/store";
import { buildFilename } from "@/lib/downloader/filename";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function SettingsCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof Palette;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-foreground">
          <Icon className="size-4" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function SettingsView() {
  const settings = usePinfetch((s) => s.settings);
  const updateSettings = usePinfetch((s) => s.updateSettings);
  const historyCount = usePinfetch((s) => s.history.length);
  const clearAllHistory = usePinfetch((s) => s.clearAllHistory);
  const { theme, setTheme } = useTheme();

  const previewName = buildFilename({
    base: "scandinavian-bedroom",
    ext: "jpg",
    prefix: settings.filenamePrefix,
    kind: "image",
  });

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-4">
      <SettingsCard
        icon={Palette}
        title="Appearance"
        description="Light, dark, or follow your system."
      >
        <RadioGroup
          value={theme ?? "system"}
          onValueChange={setTheme}
          className="grid grid-cols-3 gap-2"
          aria-label="Theme"
        >
          {(["light", "dark", "system"] as const).map((option) => (
            <label
              key={option}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-border px-3 py-2.5 text-sm font-medium capitalize transition-colors hover:border-input data-[state=checked]:border-primary"
            >
              <RadioGroupItem value={option} id={`theme-${option}`} />
              {option}
            </label>
          ))}
        </RadioGroup>
      </SettingsCard>

      <SettingsCard
        icon={FileText}
        title="Filenames"
        description="A prefix is added to every file you save."
      >
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="filename-prefix">Prefix</Label>
            <Input
              id="filename-prefix"
              value={settings.filenamePrefix}
              placeholder="e.g. pin-"
              onChange={(e) => updateSettings({ filenamePrefix: e.target.value })}
              className="rounded-lg"
            />
          </div>
          <div className="rounded-xl bg-secondary px-4 py-3">
            <p className="text-xs text-muted-foreground">Example</p>
            <p className="mt-0.5 truncate font-mono text-sm text-foreground">{previewName}</p>
          </div>
        </div>
      </SettingsCard>

      <SettingsCard
        icon={Gauge}
        title="Behaviour & motion"
        description="How PinFetch reacts to you."
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Resolve pasted links immediately</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Skip the button press when a Pinterest link is pasted.
              </p>
            </div>
            <Switch
              checked={settings.autoResolvePaste}
              onCheckedChange={(checked) => updateSettings({ autoResolvePaste: checked })}
              aria-label="Resolve pasted links immediately"
            />
          </div>
          <div className="h-px bg-border" aria-hidden="true" />
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Interface animations</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Your system's reduced-motion setting is always respected too.
              </p>
            </div>
            <Switch
              checked={settings.animations}
              onCheckedChange={(checked) => updateSettings({ animations: checked })}
              aria-label="Interface animations"
            />
          </div>
        </div>
      </SettingsCard>

      <SettingsCard
        icon={History}
        title="History"
        description="Download metadata lives in this browser's IndexedDB."
      >
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            {historyCount} {historyCount === 1 ? "entry" : "entries"} stored locally.
          </p>
          {historyCount > 0 ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-lg text-destructive hover:bg-destructive/5 hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  Clear history
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="rounded-2xl">
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear download history?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Removes the local list only — files on your device stay.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="rounded-lg">Keep it</AlertDialogCancel>
                  <AlertDialogAction
                    className="rounded-lg bg-destructive text-white hover:bg-destructive/90"
                    onClick={() => void clearAllHistory()}
                  >
                    Clear history
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : null}
        </div>
      </SettingsCard>

      <SettingsCard
        icon={Lock}
        title="Privacy & source policy"
        description="What PinFetch does and doesn't do."
      >
        <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
          <li>
            Runs entirely in your browser — no accounts, no tracking, no server
            sees your links.
          </li>
          <li>
            Downloads only from sources your browser is permitted to access
            (Pinterest's public CDN, oEmbed when allowed, and your own files).
          </li>
          <li>
            Saves the original bytes — never re-encodes, never labels anything
            "HD" that isn't.
          </li>
          <li>
            If a source is inaccessible, PinFetch tells you honestly instead of
            faking a result.
          </li>
          <li>
            Temporary blob URLs are revoked after use; history keeps metadata
            only.
          </li>
        </ul>
      </SettingsCard>
    </div>
  );
}
