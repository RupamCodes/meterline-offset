/**
 * Atomic rate limiting with token budget.
 * Uses Supabase RPC for atomic operations with fail-closed behavior.
 * No in-memory fallback in production.
 */

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";

// Rate limit configuration
const RATE_LIMITS = {
  ipPerHour: 5,      // 5 AI requests per IP per hour
  globalPerMinute: 5, // 5 global requests per minute
  globalPerDay: 40,   // 40 global requests per day
};

// Budget configuration
const DAILY_COST_CEILING = 5.00; // $5 daily ceiling
const MAX_REQUEST_COST = 0.10; // Estimated max cost per request (conservative upper bound)

// Supabase client - requires credentials
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

let supabase: SupabaseClient<Database> | null = null;
if (supabaseUrl && supabaseServiceKey) {
  supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false },
  });
}

/**
 * Check if Supabase is available for rate limiting.
 */
export function isRateLimitStorageAvailable(): boolean {
  return !!supabase;
}

function getClient(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error("Rate limit storage unavailable");
  }
  return supabase;
}

// Type definitions for RPC responses
type IPHourResult = { allowed: boolean; reset_at?: number };
type GlobalResult = { allowed: boolean };
type BudgetResult = { reserved: boolean; spent?: number; error?: string };
type BudgetStatusResult = { spent: number };
type StatusResult = { used: number; limit: number; remaining: number };

// Helper to cast RPC results
function rpcResult<T>(result: { data: unknown | null; error: unknown | null }): T | null {
  return result.data as T | null;
}

/**
 * Check rate limits for an IP and global limits using atomic RPC.
 * Returns { allowed, retryAfter, reason }.
 */
export async function rateLimitCheck(ipHash: string): Promise<{
  allowed: boolean;
  retryAfter: number;
  reason?: string;
}> {
  const client = getClient();

  // Validate IP hash format
  if (!ipHash || typeof ipHash !== "string" || ipHash.length !== 16) {
    return { allowed: false, retryAfter: 0, reason: "Invalid IP hash format" };
  }

  // 1. Check IP hourly limit (atomic)
  const ipResult = await client.rpc("rate_limit_check_and_increment_ip_hour", {
    p_ip_hash: ipHash,
    p_limit: RATE_LIMITS.ipPerHour,
  } as never);

  if (ipResult.error) {
    console.error("Rate limit IP check error:", ipResult.error);
    return { allowed: false, retryAfter: 3600, reason: "Rate limit check failed" };
  }

  const ipData = rpcResult<IPHourResult>(ipResult);
  if (!ipData?.allowed) {
    const retryAfter = ipData?.reset_at ? Math.ceil((ipData.reset_at * 1000 - Date.now()) / 1000) : 3600;
    return { allowed: false, retryAfter: Math.max(1, retryAfter), reason: "IP hourly rate limit exceeded" };
  }

  // 2. Check global per-minute limit (atomic)
  const globalMinResult = await client.rpc("rate_limit_check_and_increment_global_minute", {
    p_limit: RATE_LIMITS.globalPerMinute,
  } as never);

  if (globalMinResult.error) {
    console.error("Rate limit global minute check error:", globalMinResult.error);
    return { allowed: false, retryAfter: 60, reason: "Rate limit check failed" };
  }

  const globalMinData = rpcResult<GlobalResult>(globalMinResult);
  if (!globalMinData?.allowed) {
    return { allowed: false, retryAfter: 60, reason: "Global per-minute rate limit exceeded" };
  }

  // 3. Check global per-day limit (atomic)
  const globalDayResult = await client.rpc("rate_limit_check_and_increment_global_day", {
    p_limit: RATE_LIMITS.globalPerDay,
  } as never);

  if (globalDayResult.error) {
    console.error("Rate limit global day check error:", globalDayResult.error);
    return { allowed: false, retryAfter: 86400, reason: "Rate limit check failed" };
  }

  const globalDayData = rpcResult<GlobalResult>(globalDayResult);
  if (!globalDayData?.allowed) {
    return { allowed: false, retryAfter: 86400, reason: "Global daily rate limit exceeded" };
  }

  return { allowed: true, retryAfter: 0 };
}

/**
 * Atomic budget reservation for AI calls.
 * Returns true if budget reserved, false if exhausted.
 */
export async function reserveBudget(estimatedCost: number = MAX_REQUEST_COST): Promise<boolean> {
  const client = getClient();

  // Validate reservation amount
  if (!Number.isFinite(estimatedCost) || estimatedCost <= 0 || estimatedCost > MAX_REQUEST_COST) {
    console.error("Invalid budget reservation amount:", estimatedCost);
    return false;
  }

  const result = await client.rpc("budget_reserve", {
    p_day_key: new Date().toISOString().split("T")[0], // YYYY-MM-DD
    p_amount: estimatedCost,
    p_daily_limit: DAILY_COST_CEILING,
  } as never);

  if (result.error) {
    console.error("Budget reserve error:", result.error);
    return false;
  }

  const data = rpcResult<BudgetResult>(result);
  return data?.reserved ?? false;
}

export function releaseBudget(): void {
  // Budget is consumed on successful AI call, not released
  // This is a no-op in current implementation (budget consumed on success)
}

/**
 * Get current rate limit status for monitoring.
 */
export async function getRateLimitStatus(ipHash: string): Promise<{
  ipHourly: { used: number; limit: number; remaining: number };
  globalMinute: { used: number; limit: number; remaining: number };
  globalDay: { used: number; limit: number; remaining: number };
  budget: { spent: number; limit: number; remaining: number };
}> {
  const client = getClient();

  // Validate IP hash format
  if (!ipHash || typeof ipHash !== "string" || ipHash.length !== 16) {
    throw new Error("Invalid IP hash format");
  }

  const [ipResult, globalMinResult, globalDayResult, budgetResult] = await Promise.all([
    client.rpc("rate_limit_status_ip_hour", { p_ip_hash: ipHash } as never),
    client.rpc("rate_limit_status_global_minute", {} as never),
    client.rpc("rate_limit_status_global_day", {} as never),
    client.rpc("budget_status", {} as never),
  ]);

  const ipData = rpcResult<StatusResult>(ipResult);
  const globalMinData = rpcResult<StatusResult>(globalMinResult);
  const globalDayData = rpcResult<StatusResult>(globalDayResult);
  const budgetData = rpcResult<BudgetStatusResult>(budgetResult);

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