/**
 * Typed server-side Supabase RPC helper using native fetch + AbortController.
 *
 * - Bounded request timeouts with real network cancellation.
 * - Strongly typed against Database["public"]["Functions"].
 * - Never logs API credentials, PII, or full RPC payloads/responses.
 */
import type { Database } from "@/types/supabase";

export const RPC_TIMEOUT_MS = 5000;

type RpcFunctions = Database["public"]["Functions"];
export type RpcName = keyof RpcFunctions;
export type RpcArgs<K extends RpcName> = RpcFunctions[K]["Args"];
export type RpcReturn<K extends RpcName> = RpcFunctions[K]["Returns"];

export interface RpcError {
  message: string;
  status?: number;
  code?: string;
  isTimeout?: boolean;
  isUnconfigured?: boolean;
}

export interface RpcResult<T> {
  data: T | null;
  error: RpcError | null;
}

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return null;
  }
  return { url: url.replace(/\/+$/, ""), key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

/**
 * Call a Supabase Postgres RPC function via PostgREST with cancellation-backed timeout.
 */
export async function callRpc<K extends RpcName>(
  fn: K,
  args: RpcArgs<K>,
  options?: { timeoutMs?: number },
): Promise<RpcResult<RpcReturn<K>>> {
  const config = getSupabaseConfig();
  if (!config) {
    return {
      data: null,
      error: { message: "Supabase not configured", isUnconfigured: true },
    };
  }

  const timeoutMs = options?.timeoutMs ?? RPC_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${config.url}/rest/v1/rpc/${encodeURIComponent(String(fn))}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.key}`,
        apikey: config.key,
        Prefer: "return=representation",
      },
      body: JSON.stringify(args),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
      // Extract structured Postgres error code if present without logging full row/payload data
      let pgCode: string | undefined;
      try {
        const parsed = JSON.parse(errorText) as { code?: unknown };
        if (typeof parsed.code === "string") {
          pgCode = parsed.code;
        }
      } catch {
        // Ignore non-JSON error body
      }
      return {
        data: null,
        error: {
          message: `RPC ${String(fn)} failed with HTTP ${response.status}`,
          status: response.status,
          code: pgCode,
        },
      };
    }

    if (typeof response.text === "function") {
      const rawText = await response.text();
      if (!rawText) {
        return { data: null, error: null };
      }
      const parsed = JSON.parse(rawText) as RpcReturn<K>;
      return { data: parsed, error: null };
    }

    const parsed = (await response.json()) as RpcReturn<K>;
    return { data: parsed, error: null };
  } catch (error: unknown) {
    const isAbort =
      (error instanceof DOMException && error.name === "AbortError") ||
      (error instanceof Error && error.name === "AbortError");
    if (isAbort) {
      return {
        data: null,
        error: { message: "RPC timeout", isTimeout: true },
      };
    }
    const message = error instanceof Error ? error.message : "Unknown RPC error";
    return {
      data: null,
      error: { message },
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
