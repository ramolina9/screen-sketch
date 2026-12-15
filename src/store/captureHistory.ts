import { create } from "zustand";
import { useEditorStore } from "./useEditorStore";

export interface EditSession {
  frames: string[];
  index: number;
  nextStep: number;
}

export interface CaptureRecord {
  favorite?:boolean;
  id: string;
  imageData: string;
  preview: string;
  scale: number;
  edits: EditSession;
  savedSnapshot: string;
  capturedAt: number;
  width: number;
  height: number;
}

const MAX_CAPTURES = 20;
const MAX_CHARS = 128 * 1024 * 1024;

export function recentCaptures(records: CaptureRecord[]): CaptureRecord[] {
  const ids = new Set<string>();
  const result: CaptureRecord[] = [];
  let size = 0;
  for (const record of records) {
    if (ids.has(record.id)) continue;
    ids.add(record.id);
    size += record.imageData.length + record.preview.length + record.savedSnapshot.length +
      record.edits.frames.reduce((sum, frame) => sum + frame.length, 0);
    // Siempre conservar el documento más reciente, aunque sea muy grande.
    if (result.length && size > MAX_CHARS) break;
    result.push(record);
    if (result.length === MAX_CAPTURES) break;
  }
  return result;
}

interface HistoryState {
  entries: CaptureRecord[];
  persistent: boolean;
  ready: boolean;
  error: boolean;
  excludedId: string | null;
}

export const useCaptureHistory = create<HistoryState>(() => ({
  entries: [], persistent: false, ready: false, error: false, excludedId: null,
}));

// Una transacción por cambio. La lista de IDs y los documentos quedan sincronizados.
// En modo de sesión no se escriben imágenes en disco.
let database: IDBDatabase | undefined;
let opening: Promise<void> | undefined;

export function loadHistory(): Promise<void> {
  return opening ??= new Promise<void>((resolve) => {
    const finish = (error = false) => {
      useCaptureHistory.setState({ ready: true, error });
      resolve();
    };
    if (typeof indexedDB === "undefined") return finish();
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open("screen-sketch-recent", 1);
    } catch {
      return finish(true);
    }
    request.onupgradeneeded = () => request.result.createObjectStore("captures");
    request.onerror = () => finish(true);
    request.onsuccess = () => {
      database = request.result;
      const tx = database.transaction("captures");
      const store = tx.objectStore("captures");
      const order = store.get("order");
      const saved: CaptureRecord[] = [];
      order.onsuccess = () => {
        for (const id of order.result ?? []) {
          const read = store.get(id);
          read.onsuccess = () => { if (read.result) saved.push(read.result); };
        }
      };
      tx.onabort = () => finish(true);
      tx.oncomplete = () => {
        const { entries } = useCaptureHistory.getState();
        useCaptureHistory.setState({
          entries: recentCaptures([...entries, ...saved]),
          persistent: Array.isArray(order.result),
        });
        finish();
      };
    };
  });
}

function update(entries: CaptureRecord[], persistent: boolean, changed?: CaptureRecord) {
  const previous = useCaptureHistory.getState();
  useCaptureHistory.setState({ entries });
  if (!persistent && !previous.persistent) return;
  if (!database) {
    useCaptureHistory.setState({ error: true });
    return;
  }
  const failed = () => useCaptureHistory.setState({
    error: true,
    persistent: previous.persistent,
  });
  try {
    const tx = database.transaction("captures", "readwrite");
    const store = tx.objectStore("captures");
    tx.onabort = failed;
    if (!persistent || entries.length === 0) {
      store.clear();
      if (persistent) store.put([], "order");
    } else {
      const ids = entries.map(e => e.id);
      for (const old of previous.entries) if (!ids.includes(old.id)) store.delete(old.id);
      for (const entry of changed && !previous.error ? [changed] : entries) store.put(entry, entry.id);
      store.put(ids, "order");
    }
    useCaptureHistory.setState({ persistent, error: false });
  } catch {
    failed();
  }
}

export function setPersistence(enabled: boolean) {
  update(useCaptureHistory.getState().entries, enabled);
}

export function toggleFavorite(id:string){
  const {entries,persistent}=useCaptureHistory.getState();
  const next=entries.map(entry=>entry.id===id?{...entry,favorite:!entry.favorite}:entry);
  update(next,persistent,next.find(e=>e.id===id));
}

export function removeCapture(id?: string) {
  const { entries, persistent } = useCaptureHistory.getState();
  const active = useEditorStore.getState().captureId;
  if (!id || id === active) useCaptureHistory.setState({ excludedId: active });
  update(id ? entries.filter(e => e.id !== id) : [], persistent);
}

export function rememberCurrent(explicit = false): boolean {
  const { archiveFn, captureId, restoring, snapshot, savedSnapshot, nextStep, isTextEditing } = useEditorStore.getState();
  const { entries, persistent, excludedId } = useCaptureHistory.getState();
  if (!explicit && excludedId === captureId) return true;
  if (!archiveFn || restoring) return false;
  const latest = entries[0];
  if (!explicit && !isTextEditing && latest?.id === captureId &&
      latest.edits.frames[latest.edits.index] === snapshot && latest.savedSnapshot === savedSnapshot &&
      latest.edits.nextStep === nextStep) return true;
  let record: CaptureRecord | null;
  try {
    record = archiveFn();
  } catch {
    useCaptureHistory.setState({ error: true });
    return false;
  }
  if (!record) return false;
  if (explicit) useCaptureHistory.setState({ excludedId: null });
  record.favorite=entries.find(e=>e.id===captureId)?.favorite;
  update(recentCaptures([record, ...entries]), persistent, record);
  return true;
}
