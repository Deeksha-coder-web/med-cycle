"use client";

import { Download, Moon, Sun, Trash2, Wind } from "lucide-react";
import { InstallCard } from "@/components/Pwa";
import { Button, Card, PageHeader } from "@/components/ui";
import { useHydrated, useStore } from "@/lib/store";
import type { Settings } from "@/lib/types";
import { cn, downloadText } from "@/lib/utils";

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-slate-700">{label}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-sm px-2 text-sm font-bold ring-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal-500",
              value === o.value
                ? "bg-teal-50 text-teal-900 ring-teal-500"
                : "bg-white ring-slate-200 hover:ring-slate-300",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={label}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.icon}
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
  icon,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  icon: React.ReactNode;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-sm p-2 hover:bg-slate-50">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-slate-100 text-slate-700">
        {icon}
      </span>
      <span className="flex-1">
        <span className="block font-bold">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-teal-600 peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal-500"
      />
    </label>
  );
}

export default function SettingsPage() {
  const hydrated = useHydrated();
  const [settings, setSettings] = useStore("settings");
  if (!hydrated) return null;
  const set = (patch: Partial<Settings>) => setSettings({ ...settings, ...patch });

  function exportData() {
    const data: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith("medcycle:")) data[k] = JSON.parse(localStorage.getItem(k) ?? "null");
    }
    downloadText(
      `medcycle-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(data, null, 2),
      "application/json",
    );
  }

  function wipe() {
    if (
      !confirm(
        "Delete ALL your MedCycle data from this device? Medicines, doses and records will be gone. This can't be undone.",
      )
    )
      return;
    Object.keys(localStorage)
      .filter((k) => k.startsWith("medcycle:"))
      .forEach((k) => localStorage.removeItem(k));
    indexedDB.deleteDatabase("medcycle-files");
    // Full reload (not router.push) so every in-memory copy of the data is dropped too.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.href = "/";
  }

  return (
    <div className="space-y-6">
      <PageHeader art="gear" title="Settings & accessibility" subtitle="Make MedCycle comfortable for you." />

      <Card className="space-y-6">
        <h2 className="text-lg font-semibold">Look & feel</h2>
        <Segmented
          label="Theme"
          value={settings.theme === "dark" ? "dark" : "light"}
          onChange={(theme) => set({ theme })}
          options={[
            { value: "light", label: "Light", icon: <Sun size={16} aria-hidden /> },
            { value: "dark", label: "Dark", icon: <Moon size={16} aria-hidden /> },
          ]}
        />
        <Segmented
          label="Text size"
          value={settings.textSize}
          onChange={(textSize) => set({ textSize })}
          options={[
            { value: "normal", label: "Aa" },
            { value: "large", label: "Aa+" },
            { value: "xl", label: "Aa++" },
          ]}
        />
        <p className="-mt-3 text-sm text-slate-600">Preview: this is how text will look across the app.</p>
        <Segmented
          label="Motion & animations"
          value={settings.motion}
          onChange={(motion) => set({ motion })}
          options={[
            { value: "system", label: "Follow device" },
            { value: "reduce", label: "Reduce" },
            { value: "full", label: "Full" },
          ]}
        />
      </Card>

      <InstallCard />

      <Card>
        <h2 className="mb-2 text-lg font-semibold">Notifications</h2>
        <Toggle
          icon={<Wind size={20} aria-hidden />}
          label="Dose reminders"
          hint="Notifications while MedCycle is open or installed"
          checked={settings.remindersOn}
          onChange={async (on) => {
            if (on && typeof Notification !== "undefined" && (await Notification.requestPermission()) !== "granted")
              return;
            set({ remindersOn: on });
          }}
        />
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Your data</h2>
        <p className="mb-4 text-sm text-slate-600">
          Your medicines, doses and records are stored only on this device. Medicine returns and pickups are shared with
          your campus MedCycle server.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={exportData}>
            <Download size={16} aria-hidden /> Download a backup
          </Button>
          <Button variant="danger" onClick={wipe}>
            <Trash2 size={16} aria-hidden /> Delete everything
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-semibold">Accessibility</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>
            Works with screen readers (VoiceOver, TalkBack) and keyboard only. Press Tab to move and Enter to select,
            and use the &quot;Skip to content&quot; link.
          </li>
          <li>Colours are never the only signal: every status also has text or an icon.</li>
          <li>Buttons are at least 44 pixels tall for easy tapping.</li>
        </ul>
      </Card>
    </div>
  );
}
