/**
 * Regression tests for rate limiting and budget enforcement (Phase 3B).
 * Tests atomic rate limiting, token budgeting, and $5 daily ceiling.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

describe("Rate limiting - atomic operations", () => {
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
  });

  it("checks IP hourly limit atomically", async () => {
    const mockRpc = vi.fn()
      .mockResolvedValueOnce({ data: { allowed: true }, error: null }) // IP
      .mockResolvedValueOnce({ data: { allowed: true }, error: null }) // Global minute
      .mockResolvedValueOnce({ data: { allowed: true }, error: null }); // Global day

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(true);
    expect(result.retryAfter).toBe(0);
    expect(mockRpc).toHaveBeenCalledTimes(3);
  });

  it("rejects when IP hourly limit exceeded", async () => {
    const mockRpc = vi.fn()
      .mockResolvedValueOnce({
        data: { allowed: false, reset_at: Math.floor(Date.now() / 1000) + 3600 },
        error: null,
      })
      .mockResolvedValueOnce({ data: { allowed: true }, error: null })
      .mockResolvedValueOnce({ data: { allowed: true }, error: null });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("IP hourly rate limit exceeded");
    expect(result.retryAfter).toBeGreaterThan(0);
  });

  it("rejects when global minute limit exceeded", async () => {
    const mockRpc = vi.fn()
      .mockResolvedValueOnce({ data: { allowed: true }, error: null })
      .mockResolvedValueOnce({ data: { allowed: false }, error: null })
      .mockResolvedValueOnce({ data: { allowed: true }, error: null });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Global per-minute rate limit exceeded");
  });

  it("rejects when global daily limit exceeded", async () => {
    const mockRpc = vi.fn()
      .mockResolvedValueOnce({ data: { allowed: true }, error: null })
      .mockResolvedValueOnce({ data: { allowed: true }, error: null })
      .mockResolvedValueOnce({ data: { allowed: false }, error: null });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Global daily rate limit exceeded");
  });

  it("rejects invalid IP hash format", async () => {
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: vi.fn() }),
    }));

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("invalid");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Invalid IP hash format");
  });

  it("fails closed when Supabase returns error", async () => {
    const mockRpc = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "DB error" } });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { rateLimitCheck } = await import("./rate-limit");

    const result = await rateLimitCheck("a".repeat(16));
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("Rate limit check failed");
  });
});

describe("Budget reservation - $5 daily ceiling", () => {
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
  });

  it("reserves budget within daily ceiling", async () => {
    const mockRpc = vi.fn().mockResolvedValueOnce({ data: { reserved: true, spent: 0.1 }, error: null });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { reserveBudget } = await import("./rate-limit");

    const result = await reserveBudget(0.10);
    expect(result).toBe(true);
    expect(mockRpc).toHaveBeenCalledWith("budget_reserve", {
      p_day_key: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      p_amount: 0.10,
      p_daily_limit: 5.00,
    });
  });

  it("rejects reservation exceeding daily ceiling", async () => {
    const mockRpc = vi.fn().mockResolvedValueOnce({ data: { reserved: false, spent: 4.95 }, error: null });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { reserveBudget } = await import("./rate-limit");

    const result = await reserveBudget(0.10);
    expect(result).toBe(false);
  });

  it("rejects invalid reservation amounts", async () => {
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: vi.fn() }),
    }));

    const { reserveBudget } = await import("./rate-limit");

    expect(await reserveBudget(0)).toBe(false);
    expect(await reserveBudget(-0.01)).toBe(false);
    expect(await reserveBudget(0.11)).toBe(false); // Exceeds max request cost
    expect(await reserveBudget(NaN)).toBe(false);
    expect(await reserveBudget(Infinity)).toBe(false);
  });

  it("fails closed on Supabase error", async () => {
    const mockRpc = vi.fn().mockResolvedValueOnce({ data: null, error: { message: "DB error" } });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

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
  });

  it("returns all status metrics", async () => {
    const mockRpc = vi.fn()
      .mockResolvedValueOnce({ data: { used: 2, limit: 5, remaining: 3 }, error: null })
      .mockResolvedValueOnce({ data: { used: 1, limit: 5, remaining: 4 }, error: null })
      .mockResolvedValueOnce({ data: { used: 10, limit: 40, remaining: 30 }, error: null })
      .mockResolvedValueOnce({ data: { spent: 1.50 }, error: null });

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: mockRpc }),
    }));

    const { getRateLimitStatus } = await import("./rate-limit");

    const result = await getRateLimitStatus("a".repeat(16));

    expect(result.ipHourly).toEqual({ used: 2, limit: 5, remaining: 3 });
    expect(result.globalMinute).toEqual({ used: 1, limit: 5, remaining: 4 });
    expect(result.globalDay).toEqual({ used: 10, limit: 40, remaining: 30 });
    expect(result.budget).toEqual({ spent: 1.50, limit: 5.00, remaining: 3.50 });
  });

  it("throws on missing Supabase", async () => {
    vi.resetModules();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    const { getRateLimitStatus } = await import("./rate-limit");

    await expect(getRateLimitStatus("a".repeat(16))).rejects.toThrow("Rate limit storage unavailable");
  });
});

describe("isRateLimitStorageAvailable", () => {
  it("returns true when configured", async () => {
    vi.resetModules();
    process.env.SUPABASE_URL = "https://test.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-key";

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: vi.fn() }),
    }));

    const { isRateLimitStorageAvailable } = await import("./rate-limit");
    expect(isRateLimitStorageAvailable()).toBe(true);
  });

  it("returns false when not configured", async () => {
    vi.resetModules();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({ rpc: vi.fn() }),
    }));

    const { isRateLimitStorageAvailable } = await import("./rate-limit");
    expect(isRateLimitStorageAvailable()).toBe(false);
  });
});