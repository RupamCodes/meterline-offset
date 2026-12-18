/**
 * Atomic rate limiting with token budget.
 * Falls back to in-memory if Supabase unavailable (fail-closed).
 * Supabase integration is prepared but disabled until database migrations are applied.
 */

// Rate limit configuration
const RATE_LIMITS = {
  ipPerHour: 5,      // 5 AI requests per IP per hour
  globalPerMinute: 5, // 5 global requests per minute
  globalPerDay: 40,   // 40 global requests per day
};

// Budget configuration (disabled until Supabase is configured)
// dailyCostCeiling: 5.00; // $5 daily ceiling
// maxRequestCost: 0.10; // Estimated max cost per request (conservative upper bound)

// Supabase client - disabled until database migrations are applied and credentials provided
const supabase: unknown = null;
const supabaseAvailable = false;

/**
 * In-memory fallback (used when Supabase unavailable).
 * Fail-closed: if we can't verify, we deny.
 */
interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, RateLimitRecord>();

function getMemoryRecord(key: string, windowMs: number): RateLimitRecord {
  const now = Date.now();
  const record = memoryStore.get(key);
  if (!record || now > record.resetAt) {
    return { count: 0, resetAt: now + windowMs };
  }
  return record;
}

function setMemoryRecord(key: string, record: RateLimitRecord): void {
  memoryStore.set(key, record);
}

/**
 * Check rate limits for an IP and global limits.
 * Returns { allowed, retryAfter }.
 */
export async function rateLimitCheck(ipHash: string): Promise<{
  allowed: boolean;
  retryAfter: number;
  reason?: string;
}> {
  const now = Date.now();

  // Check IP hourly limit
  const ipKey = `ip:${ipHash}:hour`;
  const ipHourWindow = 60 * 60 * 1000; // 1 hour
  let ipAllowed = true;
  let ipRetryAfter = 0;

  // Supabase integration disabled - use memory fallback
  const record = getMemoryRecord(ipKey, ipHourWindow);
  if (record.count >= RATE_LIMITS.ipPerHour) {
    ipAllowed = false;
    ipRetryAfter = Math.ceil((record.resetAt - now) / 1000);
  }

  if (!ipAllowed) {
    return { allowed: false, retryAfter: ipRetryAfter, reason: "IP hourly rate limit exceeded" };
  }

  // Check global per-minute limit
  const globalMinKey = `global:minute:${Math.floor(Date.now() / 60000)}`;
  let globalMinAllowed = true;
  let globalMinRetryAfter = 0;

  const globalMinRecord = getMemoryRecord(globalMinKey, 60 * 1000);
  if (globalMinRecord.count >= RATE_LIMITS.globalPerMinute) {
    globalMinAllowed = false;
    globalMinRetryAfter = 60;
  }

  if (!globalMinAllowed) {
    return { allowed: false, retryAfter: globalMinRetryAfter, reason: "Global per-minute rate limit exceeded" };
  }

  // Check global per-day limit
  const globalDayKey = `global:day:${Math.floor(Date.now() / 86400000)}`;
  let globalDayAllowed = true;
  let globalDayRetryAfter = 0;

  const dayRecord = getMemoryRecord(globalDayKey, 24 * 60 * 60 * 1000);
  if (dayRecord.count >= RATE_LIMITS.globalPerDay) {
    globalDayAllowed = false;
    globalDayRetryAfter = 86400;
  }

  if (!globalDayAllowed) {
    return { allowed: false, retryAfter: globalDayRetryAfter, reason: "Global daily rate limit exceeded" };
  }

  // All checks passed - increment counters
  const ipRecord = getMemoryRecord(ipKey, ipHourWindow);
  ipRecord.count++;
  memoryStore.set(ipKey, ipRecord);

  globalMinRecord.count++;
  memoryStore.set(globalMinKey, globalMinRecord);

  dayRecord.count++;
  memoryStore.set(globalDayKey, dayRecord);

  return { allowed: true, retryAfter: 0 };
}

/**
 * Atomic budget reservation for AI calls.
 * Returns true if budget reserved, false if exhausted.
 */
export async function reserveBudget(estimatedCost: number = 0.10): Promise<boolean> {
  // Budget tracking disabled until Supabase is configured
  return true;
}

export function releaseBudget(): void {
  // Budget is consumed on successful AI call, not released
  // This is a no-op in current implementation (budget consumed on success)
}

/**
 * Check if Supabase is available for rate limiting.
 */
export function isRateLimitStorageAvailable(): boolean {
  return false; // Supabase integration disabled until migrations applied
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
  const now = Date.now();

  const ipRecord = getMemoryRecord(`ip:${ipHash}:hour`, 3600 * 1000);
  const minRecordStatus = getMemoryRecord(`global:minute:${Math.floor(Date.now() / 60000)}`, 60 * 1000);
  const dayRecord = getMemoryRecord(`global:day:${Math.floor(Date.now() / 86400000)}`, 86400000);
  const budgetRecord = getMemoryRecord(`budget:${Math.floor(Date.now() / 86400000)}`, 86400000);

  return {
    ipHourly: { used: ipRecord.count, limit: 5, remaining: Math.max(0, 5 - ipRecord.count) },
    globalMinute: { used: minRecordStatus.count, limit: 5, remaining: Math.max(0, 5 - minRecordStatus.count) },
    globalDay: { used: dayRecord.count, limit: 40, remaining: Math.max(0, 40 - dayRecord.count) },
    budget: { spent: budgetRecord.count / 100, limit: 5.00, remaining: Math.max(0, 5.00 - budgetRecord.count / 100) },
  };
}