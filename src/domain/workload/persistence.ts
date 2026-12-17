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
 *   1. document key  → if present and valid, show the saved workload;
 *      the drafts key is not read (the saved document is the source of truth).
 *   2. otherwise drafts key → if present and valid, resume the in-progress
 *      form (reload persistence).
 *   3. otherwise: start a fresh one-line draft.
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

/** Persist an in-progress draft document. Returns whether storage accepted it. */
export function saveDrafts(
  storage: StorageAdapter,
  document: DraftDocument,
): boolean {
  const envelope = {
    app: STORAGE_APP_ID,
    storageVersion: STORAGE_VERSION,
    document,
  };
  return storage.write(DRAFTS_KEY, JSON.stringify(envelope));
}

/**
 * Persist a fully validated workload document. On success the drafts key is
 * also cleared so a later reload shows the saved document, not the old
 * in-progress state.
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
  const ok = storage.write(DOCUMENT_KEY, JSON.stringify(envelope));
  if (ok) {
    storage.clear(DRAFTS_KEY);
  }
  return ok;
}

export function clearWorkload(storage: StorageAdapter): boolean {
  const okDrafts = storage.clear(DRAFTS_KEY);
  const okDoc = storage.clear(DOCUMENT_KEY);
  return okDrafts && okDoc;
}
