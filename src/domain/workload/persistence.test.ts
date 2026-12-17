/**
 * Persistence tests using a fake in-memory StorageAdapter.
 * All documents are synthetic test data.
 */
import { describe, expect, it } from "vitest";
import {
  STORAGE_APP_ID,
  STORAGE_KEY,
  STORAGE_VERSION,
  clearWorkload,
  loadWorkload,
  saveWorkload,
  type LoadStatus,
  type StorageAdapter,
} from "./persistence";
import { workloadDocumentSchema, type WorkloadDocument } from "./schema";

class FakeStorage implements StorageAdapter {
  private map = new Map<string, string>();
  read() {
    return this.map.has(STORAGE_KEY) ? this.map.get(STORAGE_KEY)! : null;
  }
  write(value: string) {
    this.map.set(STORAGE_KEY, value);
  }
  clear() {
    this.map.delete(STORAGE_KEY);
  }
  raw() {
    return this.map.get(STORAGE_KEY) ?? null;
  }
  setRaw(value: string | null) {
    if (value === null) this.map.delete(STORAGE_KEY);
    else this.map.set(STORAGE_KEY, value);
  }
}

function document(): WorkloadDocument {
  return {
    version: 1,
    updatedAt: "2026-12-17T09:00:00.000Z",
    lines: [
      {
        id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
        provider: "openai",
        model: "gpt-5.2",
        monthlyRequests: 10_000,
        inputTokensPerRequest: 800,
        outputTokensPerRequest: 200,
        taskType: "chat",
        qualityRequirement: "good_enough",
        repeatedInputPrefixPct: 50,
        batchEligiblePct: 25,
      },
    ],
  };
}

describe("loadWorkload", () => {
  it("reports empty when nothing is stored", () => {
    const storage = new FakeStorage();
    expect(loadWorkload(storage)).toEqual({ ok: false, reason: "empty" });
  });

  it("round-trips a saved document", () => {
    const storage = new FakeStorage();
    const doc = document();
    saveWorkload(storage, doc);
    const loaded = loadWorkload(storage);
    expect(loaded).toEqual({ ok: true, document: doc });
  });

  it("the stored envelope is self-describing and versioned", () => {
    const storage = new FakeStorage();
    saveWorkload(storage, document());
    const raw = JSON.parse(storage.raw()!) as {
      app: string;
      storageVersion: number;
      document: WorkloadDocument;
    };
    expect(raw.app).toBe(STORAGE_APP_ID);
    expect(raw.storageVersion).toBe(STORAGE_VERSION);
    expect(workloadDocumentSchema.safeParse(raw.document).success).toBe(true);
  });

  it("rejects corrupt JSON without throwing", () => {
    const storage = new FakeStorage();
    storage.setRaw("{ not valid json ]");
    expect(loadWorkload(storage)).toEqual({ ok: false, reason: "corrupt-json" });
  });

  it("rejects a non-object stored value", () => {
    const storage = new FakeStorage();
    storage.setRaw(JSON.stringify(["an", "array"]));
    expect(loadWorkload(storage)).toEqual({ ok: false, reason: "corrupt-json" });
  });

  it("rejects a value from another app", () => {
    const storage = new FakeStorage();
    storage.setRaw(
      JSON.stringify({ app: "some-other-app", storageVersion: 1, document: document() }),
    );
    expect(loadWorkload(storage)).toEqual({ ok: false, reason: "corrupt-json" });
  });

  it("rejects an unsupported storage version and reports the found one", () => {
    const storage = new FakeStorage();
    storage.setRaw(
      JSON.stringify({ app: STORAGE_APP_ID, storageVersion: 99, document: document() }),
    );
    expect(loadWorkload(storage)).toEqual({
      ok: false,
      reason: "unsupported-version",
      foundVersion: 99,
    });
  });

  it("rejects a document with an invalid provider/model pair", () => {
    const storage = new FakeStorage();
    const bad = { ...document(), lines: [{ ...document().lines[0]!, model: "gpt-9.9" }] };
    storage.setRaw(
      JSON.stringify({ app: STORAGE_APP_ID, storageVersion: STORAGE_VERSION, document: bad }),
    );
    const loaded = loadWorkload(storage);
    expect(loaded.ok).toBe(false);
    if (!loaded.ok && loaded.reason === "invalid-document") {
      expect(loaded.issues.some((i) => i.includes("model"))).toBe(true);
    } else {
      throw new Error(`expected invalid-document, got ${JSON.stringify(loaded)}`);
    }
  });

  it("rejects a document with out-of-range percentages", () => {
    const storage = new FakeStorage();
    const bad = {
      ...document(),
      lines: [{ ...document().lines[0]!, repeatedInputPrefixPct: 140 }],
    };
    storage.setRaw(
      JSON.stringify({ app: STORAGE_APP_ID, storageVersion: STORAGE_VERSION, document: bad }),
    );
    const loaded: LoadStatus = loadWorkload(storage);
    expect(loaded).toMatchObject({ ok: false, reason: "invalid-document" });
  });

  it("clearWorkload makes the next load report empty", () => {
    const storage = new FakeStorage();
    saveWorkload(storage, document());
    clearWorkload(storage);
    expect(loadWorkload(storage)).toEqual({ ok: false, reason: "empty" });
  });
});
