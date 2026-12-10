import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { ArrowLeft, ChevronRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/i18n";
import { AUTHOR, COPYRIGHT_YEAR, LICENSE_ID, REPO_URL } from "@/lib/appInfo";

interface LicenseText {
  id: string;
  source: "package" | "spdx-template";
  text: string;
}

interface Pkg {
  name: string;
  version: string;
  license: string;
  url?: string;
  licenses: LicenseText[];
}

interface ThirdPartyData {
  js: Pkg[];
  rust: Pkg[];
}

type View = "main" | "licenses";

interface AboutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AboutDialog({ open, onOpenChange }: AboutDialogProps) {
  const [view, setView] = useState<View>("main");

  const handleOpenChange = (next: boolean) => {
    if (!next) setView("main");
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={view === "main" ? "sm:max-w-sm" : "sm:max-w-2xl"}>
        {view === "main" ? (
          <AboutMain onShowLicenses={() => setView("licenses")} />
        ) : (
          <ThirdPartyLicenses onBack={() => setView("main")} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function AboutMain({ onShowLicenses }: { onShowLicenses: () => void }) {
  const m = useT();
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getVersion()
      .then((v) => { if (alive) setVersion(v); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // La URL es fija y Rust solo acepta el repo del autor; si `open` falla no hay nada útil que mostrar.
  const openRepo = () => { invoke("open_url", { url: REPO_URL }).catch(() => {}); };

  return (
    <div className="flex flex-col items-center gap-4 pt-2 text-center">
      <DialogTitle className="sr-only">{m.about.title}</DialogTitle>
      <img src="/app-icon.png" alt="" width={80} height={80} className="size-20" draggable={false} />
      <div className="grid gap-1">
        <p className="text-lg font-semibold text-foreground">Screen Sketch</p>
        <p className="h-5 text-sm text-muted-foreground">{version && m.about.version(version)}</p>
      </div>
      <div className="grid gap-0.5 text-sm text-foreground">
        <p>{`© ${COPYRIGHT_YEAR} ${AUTHOR}`}</p>
        <p>{m.about.license(LICENSE_ID)}</p>
      </div>
      <DialogDescription className="max-w-[18rem] text-xs leading-relaxed">{m.about.asIs}</DialogDescription>
      <div className="flex w-full flex-col items-center gap-2">
        <Button variant="link" size="sm" className="text-foreground" onClick={openRepo}>
          <ExternalLink />
          {m.about.sourceCode}
        </Button>
        <Button variant="outline" className="w-full" onClick={onShowLicenses}>
          {m.about.thirdParty}
        </Button>
      </div>
    </div>
  );
}

function ThirdPartyLicenses({ onBack }: { onBack: () => void }) {
  const m = useT();
  const [data, setData] = useState<ThirdPartyData | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  // Import dinámico: el JSON (~700 KB) queda en su propio chunk y solo se carga al abrir esta vista.
  useEffect(() => {
    let alive = true;
    import("@/assets/third-party-licenses.json")
      .then((mod) => { if (alive) setData(mod.default as ThirdPartyData); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  const sections = useMemo(() => {
    if (!data) return [];
    const q = deferredQuery.trim().toLowerCase();
    const match = (p: Pkg) => !q || p.name.toLowerCase().includes(q);
    return [
      { id: "js", title: m.about.sectionJs, pkgs: data.js.filter(match) },
      { id: "rust", title: m.about.sectionRust, pkgs: data.rust.filter(match) },
    ].filter((s) => s.pkgs.length > 0);
  }, [data, deferredQuery, m]);

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex items-center gap-2 pr-8">
        <Button variant="ghost" size="icon-sm" aria-label={m.about.back} onClick={onBack}>
          <ArrowLeft />
        </Button>
        <DialogTitle className="text-base">{m.about.thirdParty}</DialogTitle>
      </div>
      <DialogDescription>{m.about.thirdPartyDescription}</DialogDescription>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={m.about.search}
        placeholder={m.about.search}
        className="h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
      />
      <div className="h-[min(26rem,60vh)] overflow-y-auto pr-1">
        {failed ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{m.about.loadFailed}</p>
        ) : !data ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{m.about.loading}</p>
        ) : sections.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{m.about.noResults}</p>
        ) : (
          sections.map((s) => (
            <section key={s.id} className="mb-3 last:mb-0">
              <h3 className="sticky top-0 z-10 bg-background py-1 text-xs font-semibold text-muted-foreground">
                {s.title} · {s.pkgs.length}
              </h3>
              <ul className="divide-y divide-border">
                {s.pkgs.map((p) => (
                  <PackageItem key={`${p.name}@${p.version}`} pkg={p} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

/** Un paquete; los textos de licencia solo se montan mientras está desplegado. */
const PackageItem = memo(function PackageItem({ pkg }: { pkg: Pkg }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <li>
      <details className="group" onToggle={(e) => setExpanded(e.currentTarget.open)}>
        <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-sm py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 shrink-0 text-icon transition-transform group-open:rotate-90" aria-hidden />
          <span className="font-medium text-foreground">{pkg.name}</span>
          <span className="truncate text-xs text-muted-foreground">{`${pkg.version} · ${pkg.license}`}</span>
        </summary>
        {expanded && (
          <div className="grid gap-2 pb-2">
            {pkg.licenses.map((l, i) => (
              <div key={`${l.id}-${i}`} className="grid gap-1">
                {pkg.licenses.length > 1 && (
                  <span className="text-xs font-medium text-muted-foreground">{l.id}</span>
                )}
                <pre className="max-h-56 overflow-auto rounded-md border border-border bg-card p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-foreground">
                  {l.text}
                </pre>
              </div>
            ))}
          </div>
        )}
      </details>
    </li>
  );
});
