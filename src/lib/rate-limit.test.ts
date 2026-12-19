/**
 * Regression tests for rate limiting and budget enforcement (Phase 3B/4).
 * Tests consolidated atomic rate limiting, token budgeting, and $5 daily ceiling.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("Consolidated rate limiting - atomic operations", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.SUPABASE_URL = "https://test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
    process.env.RATE_LIMIT_SECRET = "a".repeat(32);
  });

  afterEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.RATE_LIMIT_SECRET;
    vi.restoreAllMocks();
  });

  it("allows request when all limits pass", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ allowed: true, budget_spent: 0.10, budget_remaining: 4.90 }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(true);
    expect(result.retryAfter).toBe(0);
    expect(result.budgetSpent).toBe(0.10);
    expect(result.budgetRemaining).toBe(4.90);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      "https://test.supabase.co/rest/v1/rpc/intake_rate_limit_check_and_reserve",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Authorization": "Bearer test-key",
          "apikey": "test-key",
        }),
        body: JSON.stringify({
          p_ip_hash: "a".repeat(16),
          p_ip_limit: 5,
          p_global_minute_limit: 5,
          p_global_day_limit: 40,
          p_budget_amount: 0.10,
          p_budget_daily_limit: 5.00,
        }),
      })
    );
  });

  it("rejects when IP hourly limit exceeded", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        allowed: false,
        reason: "IP hourly rate limit exceeded",
        retry_after: 3600,
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("IP hourly rate limit exceeded");
    expect(result.retryAfter).toBeGreaterThan(0);
  });

  it("rejects when global minute limit exceeded", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        allowed: false,
        reason: "Global per-minute rate limit exceeded",
        retry_after: 60,
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Global per-minute rate limit exceeded");
  });

  it("rejects when global daily limit exceeded", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        allowed: false,
        reason: "Global daily rate limit exceeded",
        retry_after: 86400,
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Global daily rate limit exceeded");
  });

  it("rejects when daily budget exhausted", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        allowed: false,
        reason: "Daily AI budget exhausted",
        retry_after: 86400,
        budget_spent: 5.00,
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Daily AI budget exhausted");
  });

  it("rejects invalid IP hash format", async () => {
    vi.stubGlobal("fetch", vi.fn());

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("invalid");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Invalid IP hash format");
  });

  it("fails closed when Supabase returns error", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "DB error",
    });
    vi.stubGlobal("fetch", mockFetch);

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Rate limit check failed");
  });

  it("fails closed on RPC timeout", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError"));
    vi.stubGlobal("fetch", mockFetch);

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Rate limit check failed");
  });
});

describe("Budget reservation - $5 daily ceiling (legacy function)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.SUPABASE_URL = "https://test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
    process.env.RATE_LIMIT_SECRET = "a".repeat(32);
  });

  afterEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.RATE_LIMIT_SECRET;
    vi.restoreAllMocks();
  });

  it("reserves budget within daily ceiling", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reserved: true, spent: 0.1 }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { reserveBudget } = await import("./rate-limit");

    const result = await reserveBudget(0.10);
    expect(result).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const callArgs = mockFetch.mock.calls[0];
    if (!callArgs) throw new Error("Expected fetch to be called");
    expect(callArgs[0]).toBe("https://test.supabase.co/rest/v1/rpc/budget_reserve");
    const body = JSON.parse(callArgs[1].body as string);
    expect(body.p_amount).toBe(0.10);
    expect(body.p_daily_limit).toBe(5.00);
    expect(body.p_day_key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("rejects reservation exceeding daily ceiling", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reserved: false, spent: 4.95 }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const { reserveBudget } = await import("./rate-limit");

    const result = await reserveBudget(0.10);
    expect(result).toBe(false);
  });

  it("rejects invalid reservation amounts", async () => {
    vi.stubGlobal("fetch", vi.fn());

    const { reserveBudget } = await import("./rate-limit");

    expect(await reserveBudget(0)).toBe(false);
    expect(await reserveBudget(-0.01)).toBe(false);
    expect(await reserveBudget(0.11)).toBe(false); // Exceeds max request cost
    expect(await reserveBudget(NaN)).toBe(false);
    expect(await reserveBudget(Infinity)).toBe(false);
  });

  it("fails closed on Supabase error", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "DB error",
    });
    vi.stubGlobal("fetch", mockFetch);

    const { reserveBudget } = await import("./rate-limit");

    const result = await reserveBudget(0.10);
    expect(result).toBe(false);
  });
});

describe("Rate limit status", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    process.env.SUPABASE_URL = "https://test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";
    process.env.RATE_LIMIT_SECRET = "a".repeat(32);
  });

  afterEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.RATE_LIMIT_SECRET;
    vi.restoreAllMocks();
  });

  it("returns all status metrics", async () => {
    const mockFetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ used: 2, limit: 5, remaining: 3 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ used: 1, limit: 5, remaining: 4 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ used: 10, limit: 40, remaining: 30 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ spent: 1.50 }) });
    vi.stubGlobal("fetch", mockFetch);

    const { getRateLimitStatus } = await import("./rate-limit");

    const result = await getRateLimitStatus("a".repeat(16));

    expect(result.ipHourly).toEqual({ used: 2, limit: 5, remaining: 3 });
    expect(result.globalMinute).toEqual({ used: 1, limit: 5, remaining: 4 });
    expect(result.globalDay).toEqual({ used: 10, limit: 40, remaining: 30 });
    expect(result.budget).toEqual({ spent: 1.50, limit: 5.00, remaining: 3.50 });
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it("throws on missing Supabase", async () => {
    vi.resetModules();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const { getRateLimitStatus } = await import("./rate-limit");

    await expect(getRateLimitStatus("a".repeat(16))).rejects.toThrow("Failed to get rate limit status");
  });
});

describe("isRateLimitStorageAvailable", () => {
  it("returns true when configured", async () => {
    vi.resetModules();
    process.env.SUPABASE_URL = "https://test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";

    const { isRateLimitStorageAvailable } = await import("./rate-limit");
    expect(isRateLimitStorageAvailable()).toBe(true);
  });

  it("returns false when not configured", async () => {
    vi.resetModules();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const { isRateLimitStorageAvailable } = await import("./rate-limit");
    expect(isRateLimitStorageAvailable()).toBe(false);
  });
});