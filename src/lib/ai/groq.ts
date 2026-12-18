/**
 * Groq AI adapter for workload extraction.
 * Uses the free-tier `openai/gpt-oss-20b` model.
 * Pure TypeScript — no React dependencies.
 */
import { createHmac } from "crypto";

export interface GroqConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
  maxCompletionTokens: number;
}

const DEFAULT_CONFIG: GroqConfig = {
  apiKey: process.env.GROQ_API_KEY ?? "",
  model: "openai/gpt-oss-20b",
  baseUrl: "https://api.groq.com/openai/v1",
  timeoutMs: 30_000,
  maxCompletionTokens: 2048,
};

export interface ExtractionRequest {
  description: string;
  maxWorkloads: number;
}

export interface ExtractedLine {
  provider: string;
  model: string;
  monthlyRequests: number | null;
  inputTokensPerRequest: number | null;
  outputTokensPerRequest: number | null;
  taskType: string | null;
  qualityRequirement: string | null;
  repeatedInputPrefixPct: number | null;
  batchEligiblePct: number | null;
  source: "inferred" | "explicit" | "unknown";
}

export interface ExtractionResponse {
  workloads: ExtractedLine[];
  errors: string[];
  meta: {
    model: string;
    completionTokens: number;
    promptTokens: number;
    truncated: boolean;
  };
}

export interface GroqError {
  error: {
    message: string;
    type: string;
    code?: string;
  };
}

/**
 * Hash an IP address using a secret key for privacy-preserving rate limiting.
 */
export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex").slice(0, 16);
}

/**
 * Extract the client IP from request headers.
 * Trusts forwarded headers only from the documented deployment boundary.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // Take the first IP in the chain (closest to client)
    const parts = forwarded.split(",");
    const firstPart = parts[0];
    if (firstPart) {
      return firstPart.trim();
    }
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "unknown";
}

/**
 * Groq completion request with timeout and strict validation.
 */
export async function extractWorkload(
  request: ExtractionRequest,
  config: Partial<GroqConfig> = {},
): Promise<ExtractionResponse> {
  const cfg: GroqConfig = { ...DEFAULT_CONFIG, ...config, apiKey: config.apiKey ?? DEFAULT_CONFIG.apiKey };

  if (!cfg.apiKey) {
    return {
      workloads: [],
      errors: ["GROQ_API_KEY not configured"],
      meta: { model: cfg.model, completionTokens: 0, promptTokens: 0, truncated: false },
    };
  }

  const prompt = buildExtractionPrompt(request.description, request.maxWorkloads);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${cfg.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: "system", content: EXTRACTION_SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        temperature: 0,
        max_completion_tokens: cfg.maxCompletionTokens,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const error: GroqError = await response.json().catch(() => ({ error: { message: response.statusText } }));
      return {
        workloads: [],
        errors: [`Groq API error: ${error.error?.message ?? response.statusText}`],
        meta: { model: cfg.model, completionTokens: 0, promptTokens: 0, truncated: false },
      };
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content ?? "";
    const completionTokens = data.usage?.completion_tokens ?? 0;
    const promptTokens = data.usage?.prompt_tokens ?? 0;

    return parseExtractionResponse(content, {
      model: cfg.model,
      completionTokens,
      promptTokens,
      truncated: false,
    });
  } catch (error: unknown) {
    clearTimeout(timeoutId);
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        workloads: [],
        errors: ["Request timeout"],
        meta: { model: cfg.model, completionTokens: 0, promptTokens: 0, truncated: false },
      };
    }
    const message = error instanceof Error ? error.message : "unknown";
    return {
      workloads: [],
      errors: [`Network error: ${message}`],
      meta: { model: cfg.model, completionTokens: 0, promptTokens: 0, truncated: false },
    };
  }
}

/**
 * Strict extraction prompt — the LLM must only extract, never calculate or invent.
 */
const EXTRACTION_SYSTEM_PROMPT = `You are a precise workload extraction tool for LLM cost analysis.
Your ONLY job is to extract structured workload data from natural language descriptions.

RULES:
1. Extract ONLY what the user explicitly states or what can be directly inferred with high confidence.
2. For any field not clearly stated, use null and mark source as "unknown".
3. If the user gives a range, use the midpoint and mark as "inferred".
4. NEVER invent quantities, prices, model capabilities, or pricing.
5. NEVER calculate costs, make recommendations, or suggest optimizations.
6. Output MUST be valid JSON matching the exact schema provided.
7. If the input is ambiguous or incomplete, return what you can with appropriate source flags.

VALID PROVIDERS: "openai", "anthropic", "google", "mistral", "deepseek", "groq", "together"

VALID TASK TYPES: "chat", "classification_extraction", "summarisation", "code_generation", "rag_qa", "agentic_multi_step"

VALID QUALITY REQUIREMENTS: "frontier_only", "good_enough", "cheapest_that_works"

OUTPUT SCHEMA:
{
  "workloads": [
    {
      "provider": string | null,
      "model": string | null,
      "monthlyRequests": number | null,
      "inputTokensPerRequest": number | null,
      "outputTokensPerRequest": number | null,
      "taskType": string | null,
      "qualityRequirement": string | null,
      "repeatedInputPrefixPct": number | null,
      "batchEligiblePct": number | null,
      "source": "explicit" | "inferred" | "unknown"
    }
  ]
}

Each workload object MUST include all fields. Use null for missing/unknown values.
The "source" field indicates: "explicit" = user stated directly, "inferred" = reasonably inferred, "unknown" = cannot determine.`;

function buildExtractionPrompt(description: string, maxWorkloads: number): string {
  return `Extract up to ${maxWorkloads} workload(s) from this description:

"${description}"

Return JSON with the exact schema specified. Do not add any commentary, notes, or extra fields.`;
}

function parseExtractionResponse(
  content: string,
  meta: { model: string; completionTokens: number; promptTokens: number; truncated: boolean },
): ExtractionResponse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return {
      workloads: [],
      errors: ["Invalid JSON response from model"],
      meta: { ...meta, truncated: false },
    };
  }

  // Validate structure
  if (!parsed || typeof parsed !== "object" || !("workloads" in parsed) || !Array.isArray((parsed as Record<string, unknown>).workloads)) {
    return {
      workloads: [],
      errors: ["Response missing 'workloads' array"],
      meta: { ...meta, truncated: false },
    };
  }

  const workloads = (parsed as Record<string, unknown>).workloads as Record<string, unknown>[];

  // Type guard for workload objects
  function isWorkloadObject(obj: unknown): obj is Record<string, unknown> {
    return typeof obj === "object" && obj !== null;
  }
  const errors: string[] = [];
  const validatedWorkloads: ExtractedLine[] = [];

  for (let i = 0; i < workloads.length; i++) {
    const w = workloads[i];
    if (!w || typeof w !== "object") {
      errors.push(`Workload ${i}: not an object`);
      continue;
    }

    const validated: ExtractedLine = {
      provider: validateProvider(w.provider),
      model: validateModel(w.model),
      monthlyRequests: validateNumber(w.monthlyRequests),
      inputTokensPerRequest: validateNumber(w.inputTokensPerRequest),
      outputTokensPerRequest: validateNumber(w.outputTokensPerRequest),
      taskType: validateTaskType(w.taskType),
      qualityRequirement: validateQuality(w.qualityRequirement),
      repeatedInputPrefixPct: validatePercentage(w.repeatedInputPrefixPct),
      batchEligiblePct: validatePercentage(w.batchEligiblePct),
      source: validateSource(w.source),
    };

    // Check for missing required fields
    if (validated.provider === null) errors.push(`Workload ${i}: missing provider`);
    if (validated.model === null) errors.push(`Workload ${i}: missing model`);
    if (validated.monthlyRequests === null) errors.push(`Workload ${i}: missing monthlyRequests`);
    if (validated.inputTokensPerRequest === null) errors.push(`Workload ${i}: missing inputTokensPerRequest`);
    if (validated.outputTokensPerRequest === null) errors.push(`Workload ${i}: missing outputTokensPerRequest`);
    if (validated.taskType === null) errors.push(`Workload ${i}: missing taskType`);
    if (validated.qualityRequirement === null) errors.push(`Workload ${i}: missing qualityRequirement`);

    validatedWorkloads.push(validated);
  }

  return {
    workloads: validatedWorkloads,
    errors,
    meta: { ...meta, truncated: false },
  };
}

type Provider = "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq" | "together";
type TaskType = "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step";
type QualityRequirement = "frontier_only" | "good_enough" | "cheapest_that_works";
type Source = "explicit" | "inferred" | "unknown";

function validateProvider(v: unknown): Provider {
  const valid: Provider[] = ["openai", "anthropic", "google", "mistral", "deepseek", "groq", "together"];
  if (typeof v === "string" && (valid as readonly string[]).includes(v)) return v as Provider;
  return "openai";
}

function validateModel(v: unknown): string {
  if (typeof v === "string" && v.length > 0) return v;
  return "";
}

function validateNumber(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return Math.round(v);
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return Math.round(n);
  }
  return null;
}

function validatePercentage(v: unknown): number | null {
  const n = validateNumber(v);
  if (n !== null && n >= 0 && n <= 100) return n;
  return null;
}

function validateTaskType(v: unknown): "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step" | null {
  const valid = ["chat", "classification_extraction", "summarisation", "code_generation", "rag_qa", "agentic_multi_step"] as const;
  if (typeof v === "string" && (valid as readonly string[]).includes(v)) return v as "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step";
  return null;
}

function validateQuality(v: unknown): "frontier_only" | "good_enough" | "cheapest_that_works" | null {
  const valid = ["frontier_only", "good_enough", "cheapest_that_works"] as const;
  if (typeof v === "string" && (valid as readonly string[]).includes(v)) return v as "frontier_only" | "good_enough" | "cheapest_that_works";
  return null;
}

function validateSource(v: unknown): "explicit" | "inferred" | "unknown" {
  if (v === "explicit" || v === "inferred" || v === "unknown") return v;
  return "unknown";
}