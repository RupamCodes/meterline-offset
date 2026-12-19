import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getReport } from "@/app/api/reports/[id]/route";
import { POST as postReport } from "@/app/api/reports/route";
import { POST as postLead } from "@/app/api/leads/route";
import { POST as postIntake } from "@/app/api/intake/route";
import { callRpc } from "@/lib/supabase-rpc";

const VALID_UUID = "11111111-2222-3333-4444-555555555555";
const ORIGINAL_ENV = { ...process.env };

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getRpcNameFromUrl(input: RequestInfo | URL): string {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const parts = url.split("/rest/v1/rpc/");
  return parts[1] ?? "";
}

describe("Phase 4A API & RPC regression tests", () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key-placeholder";
    process.env.RATE_LIMIT_SECRET = "a".repeat(32);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...ORIGINAL_ENV };
  });

  describe("GET /api/reports/[id]", () => {
    it("rejects invalid UUID format with 400", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      const req = new NextRequest("http://localhost/api/reports/not-a-uuid");
      const res = await getReport(req, { params: Promise.resolve({ id: "not-a-uuid" }) });
      expect(res.status).toBe(400);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("returns 404 when report does not exist", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockJsonResponse(null, 200));
      const req = new NextRequest(`http://localhost/api/reports/${VALID_UUID}`);
      const res = await getReport(req, { params: Promise.resolve({ id: VALID_UUID }) });
      expect(res.status).toBe(404);
    });

    it("returns 503 on database timeout", async () => {
      vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
      const req = new NextRequest(`http://localhost/api/reports/${VALID_UUID}`);
      const res = await getReport(req, { params: Promise.resolve({ id: VALID_UUID }) });
      expect(res.status).toBe(503);
    });

    it("returns 500 on database error", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockJsonResponse({ message: "db error" }, 500));
      const req = new NextRequest(`http://localhost/api/reports/${VALID_UUID}`);
      const res = await getReport(req, { params: Promise.resolve({ id: VALID_UUID }) });
      expect(res.status).toBe(500);
    });
  });

  describe("POST /api/leads", () => {
    it("rejects invalid email and malformed reportId with 400", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        if (getRpcNameFromUrl(url) === "rate_limit_lead_create") {
          return mockJsonResponse({ allowed: true });
        }
        return mockJsonResponse(null);
      });

      const badEmailReq = new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
        body: JSON.stringify({ email: "not-an-email" }),
      });
      expect((await postLead(badEmailReq)).status).toBe(400);

      const badReportIdReq = new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
        body: JSON.stringify({ email: "user@example.com", reportId: "invalid-id" }),
      });
      expect((await postLead(badReportIdReq)).status).toBe(400);
    });

    it("returns 409 for duplicate lead detected by lead_duplicate_check", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const rpc = getRpcNameFromUrl(url);
        if (rpc === "rate_limit_lead_create") return mockJsonResponse({ allowed: true });
        if (rpc === "lead_duplicate_check") {
          return mockJsonResponse({ id: VALID_UUID, created_at: new Date().toISOString() });
        }
        return mockJsonResponse(null);
      });

      const req = new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.11" },
        body: JSON.stringify({ email: "User@Example.com", reportId: VALID_UUID }),
      });
      const res = await postLead(req);
      expect(res.status).toBe(409);
    });

    it("returns 409 when concurrent insert hits Postgres unique violation 23505", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const rpc = getRpcNameFromUrl(url);
        if (rpc === "rate_limit_lead_create") return mockJsonResponse({ allowed: true });
        if (rpc === "lead_duplicate_check") return mockJsonResponse(null);
        if (rpc === "lead_create") {
          return mockJsonResponse({ code: "23505", message: "duplicate key value violates unique constraint" }, 409);
        }
        return mockJsonResponse(null);
      });

      const req = new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.12" },
        body: JSON.stringify({ email: "race@example.com", reportId: VALID_UUID }),
      });
      const res = await postLead(req);
      expect(res.status).toBe(409);
    });

    it("returns 429 when lead rate limit is exceeded", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockJsonResponse({ allowed: false }));
      const req = new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.13" },
        body: JSON.stringify({ email: "limit@example.com" }),
      });
      expect((await postLead(req)).status).toBe(429);
    });

    it("returns 503 when lead rate-limit DB check fails", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockJsonResponse({ message: "down" }, 500));
      const req = new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.14" },
        body: JSON.stringify({ email: "err@example.com" }),
      });
      expect((await postLead(req)).status).toBe(503);
    });
  });

  describe("Independent rate-limit buckets & DB failure semantics", () => {
    it("calls distinct RPC functions for intake, reports, and leads", async () => {
      const calledRpcs: string[] = [];
      vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
        const rpc = getRpcNameFromUrl(url);
        calledRpcs.push(rpc);
        if (rpc === "intake_rate_limit_check_and_reserve") {
          return mockJsonResponse({ allowed: false, reason: "IP hourly rate limit exceeded", retry_after: 120 });
        }
        return mockJsonResponse({ allowed: false });
      });

      const intakeRes = await postIntake(new NextRequest("http://localhost/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.20" },
        body: JSON.stringify({ description: "test workload" }),
      }));
      const reportRes = await postReport(new NextRequest("http://localhost/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.20" },
        body: JSON.stringify({}),
      }));
      const leadRes = await postLead(new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.20" },
        body: JSON.stringify({ email: "a@b.com" }),
      }));

      expect(intakeRes.status).toBe(429);
      expect(reportRes.status).toBe(429);
      expect(leadRes.status).toBe(429);
      expect(calledRpcs).toEqual([
        "intake_rate_limit_check_and_reserve",
        "rate_limit_report_create",
        "rate_limit_lead_create",
      ]);
    });

    it("returns 503 on POST /api/intake when rate-limit RPC fails (not 429)", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockJsonResponse({ message: "db down" }, 500));
      const res = await postIntake(new NextRequest("http://localhost/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.21" },
        body: JSON.stringify({ description: "test workload" }),
      }));
      expect(res.status).toBe(503);
    });

    it("handles concurrent rate-limit requests without hanging", async () => {
      let count = 0;
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
        count += 1;
        return mockJsonResponse({ allowed: count <= 5 });
      });

      const responses = await Promise.all(
        Array.from({ length: 8 }, () =>
          postLead(new NextRequest("http://localhost/api/leads", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.22" },
            body: JSON.stringify({ email: "invalid-so-fast" }),
          })),
        ),
      );

      expect(responses.filter((r) => r.status === 429).length).toBe(3);
      expect(responses.filter((r) => r.status === 400).length).toBe(5);
    });
  });

  describe("callRpc timeout cancellation", () => {
    it("aborts an unresponsive fetch when timeout expires", async () => {
      let aborted = false;
      vi.spyOn(globalThis, "fetch").mockImplementationOnce((_url, init) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            aborted = true;
            reject(new DOMException("The operation was aborted.", "AbortError"));
          });
        });
      });

      const result = await callRpc("rate_limit_report_create", { p_ip_hash: "0123456789abcdef" }, { timeoutMs: 25 });
      expect(aborted).toBe(true);
      expect(result.data).toBeNull();
      expect(result.error?.isTimeout).toBe(true);
    });
  });
});
