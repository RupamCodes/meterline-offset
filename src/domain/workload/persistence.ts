/**
 * Versioned localStorage persistence for Offset's workload data.
 *
 * Two independent, versioned keys:
 *
 *   drafts:    { app, storageVersion, document: { version, lines: LineDraft[] } }
 *   document:  { app, storageVersion, document: WorkloadDocument }
 *
 * The drafts key holds what the user has typed so far (numbers are strings,
 * possibly blank). The document key holds only fully validated workloads,
 * written when the user explicitly saves. Load order on page mount:
 *
 *   1. document key and drafts key are both read, when present and valid.
 *   2. A *newer* autosaved draft beats an older explicitly saved document:
 *      autosave happens on every keystroke, so whenever it exists it is the
 *      freshest state. When both exist and the draft is not newer than the
 *      document (equal or older timestamps, or no timestamp at all), the
 *      document wins — it is the last state the user explicitly saved and
 *      reviewed.
 *   3. Otherwise, whichever key is valid is used; otherwise start a fresh
 *      one-line draft. A corrupt or invalid stored value is reported as a
 *      load issue, never silently clobbered on the next autosave.
 *
 * Every storage operation reports success; a failure (quota, disabled
 * storage, SSR) must not surface to the UI as a "saved"/"cleared"
 * confirmation.
 */
import { workloadDocumentSchema, type WorkloadDocument } from "./schema";
import { draftDocumentSchema, type DraftDocument } from "./drafts-schema";

export const STORAGE_APP_ID = "offset-by-meterline";
export const STORAGE_VERSION = 1;
export const DRAFTS_KEY = "offset-by-meterline:workload-drafts";
export const DOCUMENT_KEY = "offset-by-meterline:workload-document";

type LoadStatus<T> =
  | { ok: true; document: T }
  | { ok: false; reason: "empty" }
  | { ok: false; reason: "unsupported-version"; foundVersion: unknown }
  | { ok: false; reason: "corrupt" }
  | { ok: false; reason: "invalid"; issues: string[] };

export interface StorageAdapter {
  read(key: string): string | null;
  write(key: string, value: string): boolean;
  clear(key: string): boolean;
}

export function createLocalStorageAdapter(): StorageAdapter {
  return {
    read(key) {
      try {
        return globalThis.localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    write(key, value) {
      try {
        globalThis.localStorage.setItem(key, value);
        return true;
      } catch {
        // Quota exceeded or storage disabled — caller reports failure.
        return false;
      }
    },
    clear(key) {
      try {
        globalThis.localStorage.removeItem(key);
        return true;
      } catch {
        return false;
      }
    },
  };
}

function issueSummary(error: import("zod").ZodError): string[] {
  return error.issues.map(
    (i) => `${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`,
  );
}

function loadEnvelope<T>(
  storage: StorageAdapter,
  key: string,
  docSchema: import("zod").ZodType<T>,
): LoadStatus<T> {
  const raw = storage.read(key);
  if (raw === null) return { ok: false, reason: "empty" };

  let envelope: { app?: unknown; storageVersion?: unknown; document?: unknown };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ok: false, reason: "corrupt" };
    }
    envelope = parsed as typeof envelope;
  } catch {
    return { ok: false, reason: "corrupt" };
  }

  if (envelope.app !== STORAGE_APP_ID) {
    return { ok: false, reason: "corrupt" };
  }
  if (envelope.storageVersion !== STORAGE_VERSION) {
    return { ok: false, reason: "unsupported-version", foundVersion: envelope.storageVersion };
  }

  const result = docSchema.safeParse(envelope.document);
  if (!result.success) {
    return { ok: false, reason: "invalid", issues: issueSummary(result.error) };
  }
  return { ok: true, document: result.data };
}

/** Load the last *validated, explicitly saved* workload. */
export function loadSavedDocument(
  storage: StorageAdapter,
): LoadStatus<WorkloadDocument> {
  return loadEnvelope(storage, DOCUMENT_KEY, workloadDocumentSchema);
}

/** Load an in-progress draft document (possibly incomplete lines). */
export function loadDrafts(
  storage: StorageAdapter,
): LoadStatus<DraftDocument> {
  return loadEnvelope(storage, DRAFTS_KEY, draftDocumentSchema);
}

/**
 * Pick the document to resume the editor with. A newer autosaved draft takes
 * precedence over an older explicitly saved document; when the draft's
 * timestamp is not strictly newer, the document wins. Both timestamps are
 * ISO-8601, so string comparison is chronological order.
 */
export function loadPriority(
  storage: StorageAdapter,
): {
  source: "drafts" | "document" | "none";
  drafts: LoadStatus<DraftDocument>;
  document: LoadStatus<WorkloadDocument>;
} {
  const drafts = loadDrafts(storage);
  const document = loadSavedDocument(storage);

  if (!document.ok && !drafts.ok) {
    return { source: "none", drafts, document };
  }
  if (!document.ok) {
    return { source: "drafts", drafts, document };
  }
  if (!drafts.ok) {
    return { source: "document", drafts, document };
  }

  // Strictly newer autosave wins; an equal or older autosave does not
  // displace the last explicit save.
  if (drafts.document.updatedAt > document.document.updatedAt) {
    return { source: "drafts", drafts, document };
  }
  return { source: "document", drafts, document };
}

/**
 * Persist an in-progress draft document. The document's `updatedAt` is
 * stamped with the supplied timestamp so the load-time priority rule
 * ("newer autosave beats older explicit save") is decidable. Success is
 * confirmed by a read-back: a write that storage did not actually keep
 * (corrupt backing store, quota) is reported as failure, not confirmed.
 */
export function saveDrafts(
  storage: StorageAdapter,
  document: Omit<DraftDocument, "updatedAt">,
  timestamp: string = new Date().toISOString(),
): boolean {
  const envelope = {
    app: STORAGE_APP_ID,
    storageVersion: STORAGE_VERSION,
    document: { ...document, updatedAt: timestamp },
  };
  const serialized = JSON.stringify(envelope);
  const written = storage.write(DRAFTS_KEY, serialized);
  // Read back exactly what we wrote: a write that storage did not actually
  // keep (quota, corrupt backing store) is reported as failure, not
  // confirmed — and a refused write leaves any existing stored value intact.
  return written && storage.read(DRAFTS_KEY) === serialized;
}

/**
 * Persist a fully validated workload document. On success the drafts key is
 * also cleared so a later reload starts from the saved document, not the
 * stale in-progress state. Success is confirmed by a read-back; a refused
 * write is reported as failure (the UI must not claim "saved").
 */
export function saveDocument(
  storage: StorageAdapter,
  document: WorkloadDocument,
): boolean {
  const envelope = {
    app: STORAGE_APP_ID,
    storageVersion: STORAGE_VERSION,
    document,
  };
  const written = storage.write(DOCUMENT_KEY, JSON.stringify(envelope));
  if (written && storage.read(DOCUMENT_KEY) === null) {
    return false;
  }
  if (written) {
    storage.clear(DRAFTS_KEY);
  }
  return written;
}

export function clearWorkload(storage: StorageAdapter): boolean {
  const okDrafts = storage.clear(DRAFTS_KEY);
  const okDoc = storage.clear(DOCUMENT_KEY);
  return okDrafts && okDoc;
}
