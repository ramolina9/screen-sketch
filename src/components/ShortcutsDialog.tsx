import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TOOL_DEFINITIONS } from "@/types";
import { useT, type Messages } from "@/i18n";

const actions = (m: Messages): { label: string; keys: string }[] => [
  { label: m.common.copy, keys: "⌘C" },
  { label: m.common.copyAllText, keys: "⌘⇧C" },
  { label: m.common.paste, keys: "⌘V" },
  { label: m.common.save, keys: "⌘S" },
  { label: m.shortcuts.undo, keys: "⌘Z" },
  { label: m.shortcuts.redo, keys: "⇧⌘Z" },
  { label: m.shortcuts.delete, keys: "⌫" },
  { label: m.shortcuts.captureAreaGlobal, keys: "⌃⇧C" },
  { label: m.shortcuts.captureTextGlobal, keys: "⌃⇧T" },
];

function Row({ label, keys }: { label: string; keys: string }) {
  return (
    <li className="flex items-center justify-between py-1.5 text-sm">
      <span>{label}</span>
      <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-sans text-xs text-muted-foreground">
        {keys}
      </kbd>
    </li>
  );
}

interface ShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ShortcutsDialog({ open, onOpenChange }: ShortcutsDialogProps) {
  const m = useT();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{m.shortcuts.title}</DialogTitle>
          <DialogDescription>{m.shortcuts.description}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <section>
            <h3 className="mb-1 text-xs font-semibold text-muted-foreground">{m.shortcuts.tools}</h3>
            <ul className="divide-y divide-border">
              {TOOL_DEFINITIONS.map((t) => (
                <Row key={t.id} label={m.tools[t.id]} keys={t.shortcut} />
              ))}
            </ul>
          </section>
          <section>
            <h3 className="mb-1 text-xs font-semibold text-muted-foreground">{m.shortcuts.actions}</h3>
            <ul className="divide-y divide-border">
              {actions(m).map((a) => (
                <Row key={a.label} {...a} />
              ))}
            </ul>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
