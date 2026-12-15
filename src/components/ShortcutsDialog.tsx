import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "./ui/button";
import { TOOL_DEFINITIONS, type Tool } from "@/types";
import { useLocaleStore, useT, type LocalePreference } from "@/i18n";
import {
  blockSizes,
  actions,
  chord,
  defaults,
  syncKeys,
  update,
  usePrefs,
  validChord,
  type Action,
} from "@/store/preferences";
import { setPersistence, useCaptureHistory } from "@/store/captureHistory";
import type { ThemePreference } from "@/hooks/useTheme";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  general?: boolean;
  theme?: ThemePreference;
  onThemeChange?: (p: ThemePreference) => void;
}

function General({ theme, onThemeChange }: Props) {
  const m = useT(),
    p = usePrefs(),
    lang = useLocaleStore();
  const { persistent, ready } = useCaptureHistory();
  const choice = (
    title: string,
    value: string | number,
    options: [string, string][],
    change: (v: string) => void,
  ) => (
    <label className="flex items-center justify-between">
      {title}
      <select
        className="rounded-lg border bg-background p-2"
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {options.map(([v, label]) => (
          <option value={v} key={v}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="grid gap-3 text-sm">
      {choice(
        m.topBar.theme,
        theme ?? "system",
        [
          ["system", m.topBar.themeSystem],
          ["light", m.topBar.themeLight],
          ["dark", m.topBar.themeDark],
        ],
        (v) => onThemeChange?.(v as ThemePreference),
      )}
      {choice(
        m.language.label,
        lang.preference,
        [["system", m.language.system], ...(Object.entries(m.language.names) as [string, string][])],
        (v) => lang.setPreference(v as LocalePreference),
      )}
      {choice(
        m.extra.tool,
        p.tool,
        TOOL_DEFINITIONS.map((t) => [t.id, m.tools[t.id]]),
        (v) => update({ tool: v as Tool }),
      )}
      {choice(
        m.timer.title,
        p.delay,
        ["3", "5", "10"].map((s) => [s, s + " s"]),
        (delay) => update({ delay }),
      )}
      {choice(
        m.extra.block,
        p.block,
        blockSizes.map(String).map((s) => [s, s + " px"]),
        (s) => update({ block: Number(s) }),
      )}
      {choice(
        m.extra.stepSize,
        p.stepSize,
        ["0.75", "1", "1.5", "2"].map((s) => [s, Number(s) * 100 + "%"]),
        (s) => update({ stepSize: Number(s) }),
      )}
      <label className="flex items-center justify-between">
        {m.extra.start}
        <input
          type="number"
          className="w-20 rounded-lg border p-2"
          min={1}
          max={999}
          defaultValue={p.start}
          onChange={(e) => {
            if (e.target.value && e.target.validity.valid) update({ start: e.target.valueAsNumber });
          }}
          onBlur={(e) => (e.target.value = String(p.start))}
        />
      </label>
      {(["autoCopy", "quick", "remember"] as const).map((k) => (
        <label key={k} className="flex gap-2">
          <input
            type="checkbox"
            checked={p[k]}
            onChange={(e) =>
              update(k === "remember" ? { remember: e.target.checked, folder: "" } : { [k]: e.target.checked })
            }
          />
          {m.extra[k]}
        </label>
      ))}
      <div className="border-t pt-3 font-semibold">{m.history.title}</div>
      <label className="flex gap-2">
        <input
          type="checkbox"
          disabled={!ready}
          checked={persistent}
          onChange={(e) => setPersistence(e.target.checked)}
        />
        {m.history.persist}
      </label>
      <p className="text-xs text-muted-foreground">{m.history.privacy}</p>
    </div>
  );
}

export default function ShortcutsDialog(props: Props) {
  const { open, onOpenChange, general } = props;
  const m = useT(),
    p = usePrefs();
  const [settings, setSettings] = useState(general);
  const [keys, setKeys] = useState(p.keys);
  const [active, record] = useState<Action | null>(null);
  const [error, warn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setSettings(general);
      setKeys(usePrefs.getState().keys);
      record(null);
      warn(false);
    }
  }, [open, general]);
  useEffect(() => {
    if (!open || !active || !("__TAURI_INTERNALS__" in window)) return;
    const stop = listen("shortcut-conflict", () => warn(true));
    void invoke("recording_shortcut", { active: true });
    return () => {
      void invoke("recording_shortcut", { active: false });
      void stop.then((fn) => fn());
    };
  }, [open, active]);
  const label = (a: Action) => ({ ...m.tools, ...m.common, ...m.panel, ...m.shortcuts, ...m.extra })[a];
  const apply = async () => {
    setBusy(true);
    try {
      await syncKeys(keys);
      try {
        update({ keys });
      } catch (e) {
        await syncKeys(p.keys);
        throw e;
      }
      onOpenChange(false);
    } catch {
      warn(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!busy) onOpenChange(v);
      }}
    >
      <DialogContent
        className="flex max-h-[88vh] flex-col sm:max-w-lg"
        onEscapeKeyDown={(e) => {
          if (active) {
            e.preventDefault();
            record(null);
          }
        }}
        onKeyDownCapture={(e) => {
          if (!active || e.key === "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          if (["Meta", "Control", "Alt", "Shift"].includes(e.key)) return;
          const key = chord(e.nativeEvent);
          if (!validChord(active, key) || actions.some((a) => a !== active && keys[a] === key)) {
            warn(true);
            return;
          }
          setKeys({ ...keys, [active]: key });
          warn(false);
          record(null);
        }}
      >
        <DialogHeader>
          <DialogTitle>{settings ? m.extra.prefs : m.shortcuts.title}</DialogTitle>
          <DialogDescription>
            {settings ? m.topBar.theme + " · " + m.language.label + " · " + m.history.short : m.extra.record}
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-1 rounded-xl bg-muted p-1">
          {[true, false].map((v) => (
            <Button
              key={String(v)}
              variant={!!settings === v ? "outline" : "ghost"}
              size="sm"
              className="flex-1"
              onClick={() => {
                record(null);
                warn(false);
                setSettings(v);
              }}
            >
              {v ? m.extra.prefs : m.topBar.keyboardShortcuts}
            </Button>
          ))}
        </div>
        <div className="min-h-0 overflow-y-auto pr-2">
          {settings ? (
            <General {...props} />
          ) : (
            <ul>
              {actions.map((a) => (
                <li key={a} className="flex items-center justify-between border-b py-1 text-sm">
                  <span>{label(a)}</span>
                  <Button
                    size="sm"
                    variant={active === a ? "default" : "outline"}
                    aria-label={label(a) + " " + keys[a]}
                    disabled={busy}
                    onClick={() => {
                      warn(false);
                      record(active === a ? null : a);
                    }}
                  >
                    <kbd>{active === a ? m.extra.press : keys[a]}</kbd>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {m.extra.conflict}
          </p>
        )}
        {!settings && (
          <div className="flex justify-between">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setKeys(defaults);
                record(null);
                warn(false);
              }}
            >
              {m.extra.reset}
            </Button>
            <Button disabled={busy || !!active} onClick={apply}>
              {m.extra.apply}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
