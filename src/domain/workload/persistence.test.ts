/**
 * Persistence tests using a fake in-memory StorageAdapter.
 * All documents are synthetic test data.
 */
import { describe, expect, it } from "vitest";
import {
  DRAFTS_KEY,
  DOCUMENT_KEY,
  STORAGE_APP_ID,
  STORAGE_VERSION,
  clearWorkload,
  loadDrafts,
  loadPriority,
  loadSavedDocument,
  saveDrafts,
  saveDocument,
  type StorageAdapter,
} from "./persistence";
import {
  draftDocumentSchema,
  type DraftDocument,
  type LineDraft,
} from "./drafts-schema";
import { type WorkloadDocument } from "./schema";

class FakeStorage implements StorageAdapter {
  private map = new Map<string, string>();
  failWrites = false;
  read(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  write(key: string, value: string) {
    if (this.failWrites) return false;
    this.map.set(key, value);
    return true;
  }
  clear(key: string) {
    this.map.delete(key);
    return true;
  }
  raw(key: string) {
    return this.map.get(key) ?? null;
  }
  setRaw(key: string, value: string | null) {
    if (value === null) this.map.delete(key);
    else this.map.set(key, value);
  }
}

const LINE_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function lineDraft(): LineDraft {
  return {
    id: LINE_ID,
    provider: "openai",
    model: "gpt-5.2",
    monthlyRequests: "10000",
    inputTokensPerRequest: "800",
    outputTokensPerRequest: "200",
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedInputPrefixPct: "50",
    batchEligiblePct: "25",
  };
}

function savedDocument(): WorkloadDocument {
  // WorkloadDocument lines use numbers (not the string-based LineDraft).
  return {
    version: 1,
    updatedAt: "2026-12-17T09:00:00.000Z",
    lines: [
      {
        id: LINE_ID,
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

function draftDoc(timestamp: string = "2026-12-17T09:30:00.000Z"): DraftDocument {
  return { version: 1, updatedAt: timestamp, lines: [lineDraft()] };
}

describe("loadSavedDocument", () => {
  it("reports empty when nothing is stored", () => {
    const s = new FakeStorage();
    expect(loadSavedDocument(s)).toEqual({ ok: false, reason: "empty" });
  });

  it("round-trips a saved document", () => {
    const s = new FakeStorage();
    const doc = savedDocument();
    expect(saveDocument(s, doc)).toBe(true);
    expect(loadSavedDocument(s)).toEqual({ ok: true, document: doc });
  });

  it("rejects corrupt JSON without throwing", () => {
    const s = new FakeStorage();
    s.setRaw(DOCUMENT_KEY, "{ not valid json ]");
    expect(loadSavedDocument(s)).toEqual({ ok: false, reason: "corrupt" });
  });

  it("rejects a value from another app", () => {
    const s = new FakeStorage();
    s.setRaw(
      DOCUMENT_KEY,
      JSON.stringify({ app: "some-other-app", storageVersion: 1, document: savedDocument() }),
    );
    expect(loadSavedDocument(s)).toEqual({ ok: false, reason: "corrupt" });
  });

  it("rejects an unsupported storage version and reports the found one", () => {
    const s = new FakeStorage();
    s.setRaw(
      DOCUMENT_KEY,
      JSON.stringify({ app: STORAGE_APP_ID, storageVersion: 99, document: savedDocument() }),
    );
    expect(loadSavedDocument(s)).toEqual({
      ok: false,
      reason: "unsupported-version",
      foundVersion: 99,
    });
  });

  it("rejects a document with an invalid provider/model pair", () => {
    const s = new FakeStorage();
    const bad = { ...savedDocument(), lines: [{ ...lineDraft(), model: "gpt-9.9" }] };
    s.setRaw(DOCUMENT_KEY, JSON.stringify({ app: STORAGE_APP_ID, storageVersion: 1, document: bad }));
    const loaded = loadSavedDocument(s);
    expect(loaded).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("loadDrafts", () => {
  it("round-trips an in-progress (partially completed) draft document", () => {
    const s = new FakeStorage();
    const stamp = "2026-12-18T12:00:00.000Z";
    const partial: DraftDocument = {
      version: 1,
      updatedAt: stamp,
      lines: [
        lineDraft(),
        { ...lineDraft(), id: "1a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e", monthlyRequests: "" },
      ],
    };
    expect(draftDocumentSchema.safeParse(partial).success).toBe(true);
    expect(saveDrafts(s, { version: 1, lines: partial.lines }, stamp)).toBe(true);
    expect(loadDrafts(s)).toEqual({ ok: true, document: partial });
  });

  it("rejects a draft line that is not a UUID id", () => {
    const s = new FakeStorage();
    s.setRaw(
      DRAFTS_KEY,
      JSON.stringify({
        app: STORAGE_APP_ID,
        storageVersion: STORAGE_VERSION,
        document: {
          version: 1,
          updatedAt: "2026-12-18T12:00:00.000Z",
          lines: [{ ...lineDraft(), id: "line-0" }],
        },
      }),
    );
    expect(loadDrafts(s)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("rejects a stored draft without the required autosave timestamp", () => {
    const s = new FakeStorage();
    s.setRaw(
      DRAFTS_KEY,
      JSON.stringify({
        app: STORAGE_APP_ID,
        storageVersion: STORAGE_VERSION,
        document: { version: 1, lines: [lineDraft()] },
      }),
    );
    expect(loadDrafts(s)).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("rejects corrupt JSON", () => {
    const s = new FakeStorage();
    s.setRaw(DRAFTS_KEY, "%%%");
    expect(loadDrafts(s)).toEqual({ ok: false, reason: "corrupt" });
  });
});

describe("save → edit → refresh priority (regression)", () => {
  function editedLine(): LineDraft {
    return { ...lineDraft(), monthlyRequests: "20000" };
  }

  it("a NEWER autosave takes precedence over an older explicit save after refresh", () => {
    const s = new FakeStorage();
    // User explicitly saves at 09:00.
    expect(saveDocument(s, { ...savedDocument(), updatedAt: "2026-12-17T09:00:00.000Z" })).toBe(true);
    // Then edits without saving; autosave at 09:30 persists the newer draft.
    expect(saveDrafts(s, { version: 1, lines: [editedLine()] }, "2026-12-17T09:30:00.000Z")).toBe(true);

    // Refresh: loadPriority must pick the newer draft, not the older save.
    const p = loadPriority(s);
    expect(p.source).toBe("drafts");
    expect(p.drafts.ok).toBe(true);
    if (p.drafts.ok) {
      expect(p.drafts.document.lines[0]!.monthlyRequests).toBe("20000");
    }
  });

  it("an OLDER or equal-timestamp autosave does not displace an explicit save", () => {
    const s = new FakeStorage();
    // Explicit save at 09:30 — later than the autosave at 09:00.
    expect(saveDocument(s, { ...savedDocument(), updatedAt: "2026-12-17T09:30:00.000Z" })).toBe(true);
    // Simulate a stale autosave that was not cleaned up (equal timestamp).
    s.setRaw(
      DRAFTS_KEY,
      JSON.stringify({
        app: STORAGE_APP_ID,
        storageVersion: STORAGE_VERSION,
        document: draftDoc("2026-12-17T09:30:00.000Z"),
      }),
    );

    const p = loadPriority(s);
    expect(p.source).toBe("document");
    expect(p.document.ok).toBe(true);
  });

  it("refresh after save → edit → refresh (no re-save) resumes the edit", () => {
    const s = new FakeStorage();
    expect(saveDocument(s, savedDocument())).toBe(true);
    // Edit without saving again: autosave persists the change.
    expect(saveDrafts(s, { version: 1, lines: [editedLine()] }, "2026-12-17T09:45:00.000Z")).toBe(true);
    // Reload (second "refresh"): still the edit.
    const p1 = loadPriority(s);
    expect(p1.source).toBe("drafts");
    // And a third reload: still the edit, not the original save.
    const p2 = loadPriority(s);
    expect(p2.source).toBe("drafts");
    if (p2.drafts.ok) {
      expect(p2.drafts.document.lines[0]!.monthlyRequests).toBe("20000");
    }
  });

  it("a failed autosave does not overwrite corrupt stored drafts and is reported as failure", () => {
    const s = new FakeStorage();
    // Seed the drafts key with corrupt data.
    s.setRaw(DRAFTS_KEY, "{ corrupt ]");
    // A refused write must not clobber it.
    s.failWrites = true;
    expect(saveDrafts(s, { version: 1, lines: [editedLine()] })).toBe(false);
    // Corrupt value is still there — it was NOT overwritten by the failed write.
    expect(s.read(DRAFTS_KEY)).toBe("{ corrupt ]");
    // loadDrafts still reports corrupt (nothing claims preservation of valid data).
    expect(loadDrafts(s)).toEqual({ ok: false, reason: "corrupt" });
  });

  it("a successful autosave on a previously corrupt drafts key replaces it, and is confirmed by read-back", () => {
    const s = new FakeStorage();
    s.setRaw(DRAFTS_KEY, "{ corrupt ]");
    expect(saveDrafts(s, { version: 1, lines: [editedLine()] }, "2026-12-17T10:00:00.000Z")).toBe(true);
    const p = loadPriority(s);
    expect(p.source).toBe("drafts");
    if (p.drafts.ok) {
      expect(p.drafts.document.updatedAt).toBe("2026-12-17T10:00:00.000Z");
    }
  });

  it("saveDrafts without a timestamp still stamps the current time (default argument)", () => {
    const s = new FakeStorage();
    expect(saveDrafts(s, { version: 1, lines: [editedLine()] })).toBe(true);
    const loaded = loadDrafts(s);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      // An ISO datetime string, parseable.
      expect(Number.isNaN(Date.parse(loaded.document.updatedAt))).toBe(false);
    }
  });
});

describe("save/clear operations report storage success honestly", () => {
  it("saveDocument writes the document key and clears the drafts key", () => {
    const s = new FakeStorage();
    expect(saveDrafts(s, { version: 1, lines: [lineDraft()] })).toBe(true);
    expect(s.raw(DRAFTS_KEY)).not.toBeNull();
    expect(saveDocument(s, savedDocument())).toBe(true);
    expect(s.raw(DOCUMENT_KEY)).not.toBeNull();
    expect(s.raw(DRAFTS_KEY)).toBeNull();
  });

  it("returns false when storage refuses the write (no false confirmation)", () => {
    const s = new FakeStorage();
    s.failWrites = true;
    expect(saveDocument(s, savedDocument())).toBe(false);
    expect(saveDrafts(s, { version: 1, lines: [lineDraft()] })).toBe(false);
  });

  it("clearWorkload removes both keys and reports success", () => {
    const s = new FakeStorage();
    saveDrafts(s, { version: 1, lines: [lineDraft()] });
    s.failWrites = false;
    expect(saveDocument(s, savedDocument())).toBe(true);
    expect(clearWorkload(s)).toBe(true);
    expect(s.raw(DOCUMENT_KEY)).toBeNull();
    expect(s.raw(DRAFTS_KEY)).toBeNull();
    expect(loadSavedDocument(s)).toEqual({ ok: false, reason: "empty" });
    expect(loadDrafts(s)).toEqual({ ok: false, reason: "empty" });
  });
});
