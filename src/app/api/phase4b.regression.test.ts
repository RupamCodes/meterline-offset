import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as postLead } from "@/app/api/leads/route";
import { GET as getReport } from "@/app/api/reports/[id]/route";
import { classifyConversionIntent } from "@/lib/conversion";
import { buildReportEmailContent, sendReportEmail } from "@/lib/email/resend";

const VALID_REPORT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const VALID_LEAD_ID = "12345678-1234-4123-8123-1234567890ab";
const ORIGINAL_ENV = { ...process.env };

function mockJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function urlStr(input: RequestInfo | URL): string {
  return typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
}

const SAMPLE_REPORT = {
  id: VALID_REPORT_ID,
  version: 1,
  catalog_version: "2",
  catalog_verified_at: "2026-12-17",
  workload: [],
  analysis: { lines: [], totals: {} },
  totals: {
    baselineMonthly: 2400,
    optimizedMonthly: 1100,
    monthlySavings: 1300,
    annualSavings: 15600,
    meterlineSavingsMonthly: 220,
  },
  created_at: "2026-12-19T00:00:00.000Z",
};

describe("Phase 4B regression tests", () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key-placeholder";
    process.env.RATE_LIMIT_SECRET = "a".repeat(32);
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    delete process.env.APP_URL;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...ORIGINAL_ENV };
  });

  describe("CTA threshold boundaries", () => {
    it("classifies exact boundaries consistently", () => {
      expect(classifyConversionIntent(null)).toBe("report_email");
      expect(classifyConversionIntent(Number.NaN)).toBe("report_email");
      expect(classifyConversionIntent(0)).toBe("price_alerts");
      expect(classifyConversionIntent(49.99)).toBe("price_alerts");
      expect(classifyConversionIntent(50)).toBe("report_email");
      expect(classifyConversionIntent(1000)).toBe("report_email");
      expect(classifyConversionIntent(1000.01)).toBe("committed_capacity");
    });
  });

  describe("Lead persistence, validation & oversized requests", () => {
    it("rejects oversized request bodies with 413", async () => {
      const req = new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.1" },
        body: JSON.stringify({ email: "a@b.com", company: "x".repeat(5000) }),
      });
      const res = await postLead(req);
      expect(res.status).toBe(413);
    });

    it("rejects invalid spend band and conversion intent with 400", async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async () => mockJson({ allowed: true }));

      const badBand = await postLead(new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.2" },
        body: JSON.stringify({ email: "ok@example.com", monthlySpendBand: "millions" }),
      }));
      expect(badBand.status).toBe(400);

      const badIntent = await postLead(new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.2" },
        body: JSON.stringify({ email: "ok@example.com", conversionIntent: "invalid_intent" }),
      }));
      expect(badIntent.status).toBe(400);
    });

    it("persists all optional fields via lead_create_v2 and skips email when unconfigured", async () => {
      let capturedArgs: Record<string, unknown> | null = null;
      let updatedStatus: string | null = null;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const url = urlStr(input);
        if (url.endsWith("/rate_limit_lead_create")) return mockJson({ allowed: true });
        if (url.endsWith("/lead_create_v2")) {
          capturedArgs = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return mockJson({ id: VALID_LEAD_ID, created_at: "2026-12-19T00:00:00Z", duplicate: false });
        }
        if (url.endsWith("/lead_update_email_status")) {
          const body = JSON.parse(String(init?.body)) as { p_status: string };
          updatedStatus = body.p_status;
          return mockJson({ id: VALID_LEAD_ID, email_status: body.p_status });
        }
        return mockJson(null);
      });

      const res = await postLead(new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.3" },
        body: JSON.stringify({
          email: "  Alex@Example.com ",
          company: "Acme AI",
          role: "Staff Engineer",
          monthlySpendBand: "10k_to_50k",
          conversionIntent: "committed_capacity",
          reportId: VALID_REPORT_ID,
          sendEmail: true,
        }),
      }));

      expect(res.status).toBe(201);
      const body = (await res.json()) as { emailStatus: string; reportUrl: string };
      expect(body.emailStatus).toBe("skipped_unconfigured");
      expect(body.reportUrl).toBe(`/report/${VALID_REPORT_ID}`);
      expect(updatedStatus).toBe("skipped_unconfigured");
      expect(capturedArgs).toMatchObject({
        p_email: "alex@example.com",
        p_company: "Acme AI",
        p_role: "Staff Engineer",
        p_monthly_spend_band: "10k_to_50k",
        p_conversion_intent: "committed_capacity",
        p_report_id: VALID_REPORT_ID,
        p_initial_email_status: "pending",
      });
    });
  });

  describe("Transactional email delivery & quota handling", () => {
    it("renders HTML and plain-text content with disclaimers and report link", () => {
      const content = buildReportEmailContent({
        to: "alex@example.com",
        reportUrl: `https://offset.example/report/${VALID_REPORT_ID}`,
        baselineMonthly: 2400,
        optimizedMonthly: 1100,
        monthlySavings: 1300,
        annualSavings: 15600,
        meterlineSavingsMonthly: 220,
        catalogVersion: "2",
        catalogVerifiedAt: "2026-12-17",
      });
      expect(content.subject).toContain("$1,300.00/mo");
      expect(content.text).toContain("fictional");
      expect(content.text).toContain(VALID_REPORT_ID);
      expect(content.html).toContain("$2,400.00");
      expect(content.html).toContain("$1,100.00");
      expect(content.html).toContain("hypothetical");
    });

    it("records provider_accepted on Resend 200 and distinguishes from inbox delivery", async () => {
      process.env.RESEND_API_KEY = "re_test_key";
      process.env.EMAIL_FROM = "Offset <reports@example.com>";
      process.env.APP_URL = "https://offset.example";

      let recordedStatus: string | null = null;
      let sentIdempotencyKey: string | undefined;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
        const url = urlStr(input);
        if (url.endsWith("/rate_limit_lead_create")) return mockJson({ allowed: true });
        if (url.endsWith("/lead_create_v2")) {
          return mockJson({ id: VALID_LEAD_ID, created_at: "2026-12-19T00:00:00Z", duplicate: false });
        }
        if (url.endsWith("/report_get")) return mockJson(SAMPLE_REPORT);
        if (url.endsWith("/email_quota_reserve")) return mockJson({ allowed: true, daily_used: 1, daily_remaining: 49 });
        if (url === "https://api.resend.com/emails") {
          const headers = init?.headers as Record<string, string> | undefined;
          sentIdempotencyKey = headers?.["Idempotency-Key"];
          return mockJson({ id: "email_123" }, 200);
        }
        if (url.endsWith("/lead_update_email_status")) {
          recordedStatus = (JSON.parse(String(init?.body)) as { p_status: string }).p_status;
          return mockJson({ id: VALID_LEAD_ID, email_status: recordedStatus });
        }
        return mockJson(null);
      });

      const res = await postLead(new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.4" },
        body: JSON.stringify({ email: "alex@example.com", reportId: VALID_REPORT_ID, sendEmail: true }),
      }));

      expect(res.status).toBe(201);
      const data = (await res.json()) as { emailStatus: string; emailMessage: string };
      expect(data.emailStatus).toBe("provider_accepted");
      expect(recordedStatus).toBe("provider_accepted");
      expect(sentIdempotencyKey).toBe(`lead:${VALID_LEAD_ID}`);
      expect(data.emailMessage).toMatch(/accepted by the delivery provider/i);
    });

    it("preserves lead and report link when email quota is exhausted", async () => {
      process.env.RESEND_API_KEY = "re_test_key";
      process.env.EMAIL_FROM = "Offset <reports@example.com>";
      process.env.APP_URL = "https://offset.example";

      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = urlStr(input);
        if (url.endsWith("/rate_limit_lead_create")) return mockJson({ allowed: true });
        if (url.endsWith("/lead_create_v2")) {
          return mockJson({ id: VALID_LEAD_ID, created_at: "2026-12-19T00:00:00Z", duplicate: false });
        }
        if (url.endsWith("/report_get")) return mockJson(SAMPLE_REPORT);
        if (url.endsWith("/email_quota_reserve")) {
          return mockJson({ allowed: false, reason: "daily_quota_exceeded" });
        }
        if (url.endsWith("/lead_update_email_status")) {
          return mockJson({ id: VALID_LEAD_ID, email_status: "quota_exceeded" });
        }
        return mockJson(null);
      });

      const res = await postLead(new NextRequest("http://localhost/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ email: "alex@example.com", reportId: VALID_REPORT_ID, sendEmail: true }),
      }));

      expect(res.status).toBe(201);
      const data = (await res.json()) as { emailStatus: string; reportUrl: string };
      expect(data.emailStatus).toBe("quota_exceeded");
      expect(data.reportUrl).toContain(VALID_REPORT_ID);
    });

    it("handles Resend rejection and timeout cleanly", async () => {
      process.env.RESEND_API_KEY = "re_test_key";
      process.env.EMAIL_FROM = "Offset <reports@example.com>";
      process.env.APP_URL = "https://offset.example";

      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockJson({ message: "domain unverified" }, 403));
      const rejected = await sendReportEmail({
        to: "alex@example.com",
        reportUrl: `https://offset.example/report/${VALID_REPORT_ID}`,
        baselineMonthly: 100,
        optimizedMonthly: 50,
        monthlySavings: 50,
        annualSavings: 600,
        catalogVersion: "2",
        catalogVerifiedAt: "2026-12-17",
      });
      expect(rejected.status).toBe("failed");

      vi.spyOn(globalThis, "fetch").mockImplementationOnce((_url, init) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        });
      });
      const timedOut = await sendReportEmail(
        {
          to: "alex@example.com",
          reportUrl: `https://offset.example/report/${VALID_REPORT_ID}`,
          baselineMonthly: 100,
          optimizedMonthly: 50,
          monthlySavings: 50,
          annualSavings: 600,
          catalogVersion: "2",
          catalogVerifiedAt: "2026-12-17",
        },
        { timeoutMs: 20 },
      );
      expect(timedOut.status).toBe("failed");
      if (timedOut.status === "failed") {
        expect(timedOut.isTimeout).toBe(true);
      }
    });

    it("suppresses duplicate email sends on concurrent duplicate submission", async () => {
      process.env.RESEND_API_KEY = "re_test_key";
      process.env.EMAIL_FROM = "Offset <reports@example.com>";
      process.env.APP_URL = "https://offset.example";

      let resendCalls = 0;
      let createdOnce = false;
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = urlStr(input);
        if (url.endsWith("/rate_limit_lead_create")) return mockJson({ allowed: true });
        if (url.endsWith("/lead_create_v2")) {
          if (!createdOnce) {
            createdOnce = true;
            return mockJson({ id: VALID_LEAD_ID, created_at: "2026-12-19T00:00:00Z", duplicate: false });
          }
          return mockJson({ id: VALID_LEAD_ID, created_at: "2026-12-19T00:00:00Z", duplicate: true });
        }
        if (url.endsWith("/report_get")) return mockJson(SAMPLE_REPORT);
        if (url.endsWith("/email_quota_reserve")) return mockJson({ allowed: true, daily_used: 1, daily_remaining: 49 });
        if (url === "https://api.resend.com/emails") {
          resendCalls += 1;
          return mockJson({ id: "email_once" }, 200);
        }
        if (url.endsWith("/lead_update_email_status")) return mockJson({ id: VALID_LEAD_ID, email_status: "provider_accepted" });
        return mockJson(null);
      });

      const makeReq = () =>
        postLead(new NextRequest("http://localhost/api/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.6" },
          body: JSON.stringify({ email: "dup@example.com", reportId: VALID_REPORT_ID, sendEmail: true }),
        }));

      const [r1, r2] = await Promise.all([makeReq(), makeReq()]);
      const statuses = [r1.status, r2.status].sort();
      expect(statuses).toEqual([201, 409]);
      expect(resendCalls).toBe(1);
    });
  });

  describe("Public report privacy", () => {
    it("excludes lead email, company, and raw descriptions from GET /api/reports/[id]", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(mockJson(SAMPLE_REPORT));
      const res = await getReport(new NextRequest(`http://localhost/api/reports/${VALID_REPORT_ID}`), {
        params: Promise.resolve({ id: VALID_REPORT_ID }),
      });
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).not.toMatch(/email|company|lead|description/i);
    });
  });
});
