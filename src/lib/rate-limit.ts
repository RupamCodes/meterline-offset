/**
 * Atomic rate limiting with token budget.
 * Uses consolidated Supabase RPC via typed fetch + AbortController helper.
 * Fail-closed behavior with bounded execution time.
 * No in-memory fallback in production.
 */

import { callRpc, isSupabaseConfigured } from "@/lib/supabase-rpc";

// Rate limit configuration
const RATE_LIMITS = {
  ipPerHour: 5,       // 5 AI requests per IP per hour
  globalPerMinute: 5, // 5 global requests per minute
  globalPerDay: 40,   // 40 global requests per day
};

// Budget configuration
const DAILY_COST_CEILING = 5.00; // $5 daily ceiling
const MAX_REQUEST_COST = 0.10;   // Estimated max cost per request (conservative upper bound)

/**
 * Check if Supabase is available for rate limiting.
 */
export function isRateLimitStorageAvailable(): boolean {
  return isSupabaseConfigured();
}

/**
 * Check all rate limits and reserve budget in a single atomic RPC call.
 * Returns { allowed, retryAfter, reason, unavailable, budgetSpent, budgetRemaining }.
 */
export async function rateLimitCheck(ipHash: string): Promise<{
  allowed: boolean;
  retryAfter: number;
  reason?: string;
  unavailable?: boolean;
  budgetSpent?: number;
  budgetRemaining?: number;
}> {
  // Validate IP hash format
  if (!ipHash || typeof ipHash !== "string" || ipHash.length !== 16) {
    return { allowed: false, retryAfter: 0, reason: "Invalid IP hash format" };
  }

  const result = await callRpc("intake_rate_limit_check_and_reserve", {
    p_ip_hash: ipHash,
    p_ip_limit: RATE_LIMITS.ipPerHour,
    p_global_minute_limit: RATE_LIMITS.globalPerMinute,
    p_global_day_limit: RATE_LIMITS.globalPerDay,
    p_budget_amount: MAX_REQUEST_COST,
    p_budget_daily_limit: DAILY_COST_CEILING,
  });

  if (result.error) {
    console.error("Consolidated rate limit check error:", result.error.message);
    // Fail closed - deny on any error and signal backend unavailability (HTTP 503)
    return {
      allowed: false,
      retryAfter: 60,
      reason: "Rate limit check failed",
      unavailable: true,
    };
  }

  const data = result.data;
  if (!data) {
    return {
      allowed: false,
      retryAfter: 60,
      reason: "Rate limit check failed",
      unavailable: true,
    };
  }

  return {
    allowed: data.allowed ?? false,
    retryAfter: data.retry_after ? Math.max(1, data.retry_after) : 0,
    reason: data.reason,
    budgetSpent: data.budget_spent,
    budgetRemaining: data.budget_remaining,
  };
}

/**
 * Release budget reservation (for failed AI calls).
 * The consolidated RPC handles rollback internally on failure.
 * This remains a no-op for backwards compatibility.
 */
export async function releaseBudget(): Promise<void> {
  // Budget is consumed on successful AI call.
  // The consolidated RPC handles rollback internally on failure.
}

/**
 * Reserve budget separately (legacy compatibility).
 * The consolidated RPC handles budget atomically; this is kept for other callers.
 */
export async function reserveBudget(estimatedCost: number = MAX_REQUEST_COST): Promise<boolean> {
  // Validate reservation amount
  if (!Number.isFinite(estimatedCost) || estimatedCost <= 0 || estimatedCost > MAX_REQUEST_COST) {
    console.error("Invalid budget reservation amount:", estimatedCost);
    return false;
  }

  const result = await callRpc("budget_reserve", {
    p_day_key: new Date().toISOString().slice(0, 10),
    p_amount: estimatedCost,
    p_daily_limit: DAILY_COST_CEILING,
  });

  if (result.error) {
    console.error("Budget reserve error:", result.error.message);
    return false;
  }

  return result.data?.reserved ?? false;
}

/**
 * Get current rate limit status for monitoring (uses parallel RPCs for status only).
 */
export async function getRateLimitStatus(ipHash: string): Promise<{
  ipHourly: { used: number; limit: number; remaining: number };
  globalMinute: { used: number; limit: number; remaining: number };
  globalDay: { used: number; limit: number; remaining: number };
  budget: { spent: number; limit: number; remaining: number };
}> {
  // Validate IP hash format
  if (!ipHash || typeof ipHash !== "string" || ipHash.length !== 16) {
    throw new Error("Invalid IP hash format");
  }

  const [ipResult, globalMinResult, globalDayResult, budgetResult] = await Promise.all([
    callRpc("rate_limit_status_ip_hour", { p_ip_hash: ipHash }),
    callRpc("rate_limit_status_global_minute", {}),
    callRpc("rate_limit_status_global_day", {}),
    callRpc("budget_status", {}),
  ]);

  const ipData = ipResult.data;
  const globalMinData = globalMinResult.data;
  const globalDayData = globalDayResult.data;
  const budgetData = budgetResult.data;

  if (!ipData || !globalMinData || !globalDayData || !budgetData) {
    throw new Error("Failed to get rate limit status");
  }

  return {
    ipHourly: ipData,
    globalMinute: globalMinData,
    globalDay: globalDayData,
    budget: {
      spent: budgetData.spent,
      limit: DAILY_COST_CEILING,
      remaining: Math.max(0, DAILY_COST_CEILING - budgetData.spent),
    },
  };
}
