/**
 * Versioned localStorage persistence for the workload document.
 *
 * The stored value is a self-describing envelope:
 *   { app: "offset-by-meterline", storageVersion: 1, document: WorkloadDocument }
 *
 * On load we validate the envelope AND the document with Zod. Anything that
 * fails (corrupted JSON, missing version, schema mismatch, unknown provider,
 * …) is reported via a LoadResult with a reason — never merged, never
 * partially trusted, and never crashes the app.
 */
import { workloadDocumentSchema, type WorkloadDocument } from "./schema";

export const STORAGE_KEY = "offset-by-meterline:workload";
export const STORAGE_APP_ID = "offset-by-meterline";
export const STORAGE_VERSION = 1;

export type LoadStatus =
  | { ok: true; document: WorkloadDocument }
  | { ok: false; reason: "empty" }
  | { ok: false; reason: "unsupported-version"; foundVersion: unknown }
  | { ok: false; reason: "corrupt-json" }
  | { ok: false; reason: "invalid-document"; issues: string[] };

export interface StorageAdapter {
  read(): string | null;
  write(value: string): void;
  clear(): void;
}

/** Test/diagnostic adapter; the app uses createLocalStorageAdapter(). */
export function createLocalStorageAdapter(key: string = STORAGE_KEY): StorageAdapter {
  return {
    read() {
      try {
        return globalThis.localStorage.getItem(key);
      } catch {
        // storage disabled (private mode, quota, SSR) → treat as empty
        return null;
      }
    },
    write(value: string) {
      try {
        globalThis.localStorage.setItem(key, value);
      } catch {
        // quota exceeded or storage unavailable: the app keeps working in-memory
      }
    },
    clear() {
      try {
        globalThis.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}

function issueSummary(error: import("zod").ZodError): string[] {
  return error.issues.map(
    (i) => `${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`,
  );
}

export function loadWorkload(storage: StorageAdapter, parseDocument: typeof workloadDocumentSchema = workloadDocumentSchema): LoadStatus {
  const raw = storage.read();
  if (raw === null) return { ok: false, reason: "empty" };

  let envelope: { app?: unknown; storageVersion?: unknown; document?: unknown };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ok: false, reason: "corrupt-json" };
    }
    envelope = parsed as typeof envelope;
  } catch {
    return { ok: false, reason: "corrupt-json" };
  }

  if (envelope.app !== STORAGE_APP_ID) {
    return { ok: false, reason: "corrupt-json" };
  }
  if (envelope.storageVersion !== STORAGE_VERSION) {
    return { ok: false, reason: "unsupported-version", foundVersion: envelope.storageVersion };
  }

  const result = parseDocument.safeParse(envelope.document);
  if (!result.success) {
    return { ok: false, reason: "invalid-document", issues: issueSummary(result.error) };
  }
  return { ok: true, document: result.data };
}

export function saveWorkload(storage: StorageAdapter, document: WorkloadDocument): void {
  const envelope = {
    app: STORAGE_APP_ID,
    storageVersion: STORAGE_VERSION,
    document,
  };
  storage.write(JSON.stringify(envelope));
}

export function clearWorkload(storage: StorageAdapter): void {
  storage.clear();
}
