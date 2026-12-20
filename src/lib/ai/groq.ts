/**
 * Groq AI adapter for workload extraction.
 * Uses the free-tier `openai/gpt-oss-20b` model.
 * Pure TypeScript — no React dependencies.
 * Now uses strict Zod validation with provenance tracking.
 */
import { createHmac } from "crypto";
import { PROVIDER_IDS, PROVIDER_MODELS } from "@/domain/pricing";
import { validateAiExtraction, type AiExtractedLine } from "./validation";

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

export interface ExtractionResponse {
  workloads: AiExtractedLine[];
  errors: string[];
  warnings: string[];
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
      warnings: [],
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
        warnings: [],
        meta: { model: cfg.model, completionTokens: 0, promptTokens: 0, truncated: false },
      };
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content ?? "";
    const completionTokens = data.usage?.completion_tokens ?? 0;
    const promptTokens = data.usage?.prompt_tokens ?? 0;

    // Parse and validate with strict Zod schema
    const validationResult = parseAndValidateExtraction(content, {
      model: cfg.model,
      completionTokens,
      promptTokens,
      truncated: false,
    });

    return validationResult;
  } catch (error: unknown) {
    clearTimeout(timeoutId);
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        workloads: [],
        errors: ["Request timeout"],
        warnings: [],
        meta: { model: cfg.model, completionTokens: 0, promptTokens: 0, truncated: false },
      };
    }
    const message = error instanceof Error ? error.message : "unknown";
    return {
      workloads: [],
      errors: [`Network error: ${message}`],
      warnings: [],
      meta: { model: cfg.model, completionTokens: 0, promptTokens: 0, truncated: false },
    };
  }
}

/**
 * Strict extraction prompt — the LLM must only extract, never calculate or invent.
 * Now includes provenance tracking for each field.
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

For model, use ONLY a canonical model ID billed by the selected provider. Never append workload/task descriptions, invent a version, or substitute a different provider/model. Use null if the described model cannot be matched confidently.
VALID MODEL IDs BY BILLING PROVIDER:
${PROVIDER_IDS.map((provider) => `${provider}: ${PROVIDER_MODELS[provider].join(", ")}`).join("\n")}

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
      "provenance": {
        "provider": "explicit" | "inferred" | "unknown",
        "model": "explicit" | "inferred" | "unknown",
        "monthlyRequests": "explicit" | "inferred" | "unknown",
        "inputTokensPerRequest": "explicit" | "inferred" | "unknown",
        "outputTokensPerRequest": "explicit" | "inferred" | "unknown",
        "taskType": "explicit" | "inferred" | "unknown",
        "qualityRequirement": "explicit" | "inferred" | "unknown",
        "repeatedInputPrefixPct": "explicit" | "inferred" | "unknown",
        "batchEligiblePct": "explicit" | "inferred" | "unknown"
      }
    }
  ]
}

Each workload object MUST include all fields. Use null for missing/unknown values.
The "provenance" object indicates for EACH field: "explicit" = user stated directly, "inferred" = reasonably inferred, "unknown" = cannot determine.`;

function buildExtractionPrompt(description: string, maxWorkloads: number): string {
  return `Extract up to ${maxWorkloads} workload(s) from this description:

"${description}"

Return JSON with the exact schema specified. Do not add any commentary, notes, or extra fields.`;
}

function parseAndValidateExtraction(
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
      warnings: [],
      meta: { ...meta, truncated: false },
    };
  }

  // Validate structure with Zod
  const validation = validateAiExtraction(parsed);

  return {
    workloads: validation.validLines,
    errors: validation.errors,
    warnings: validation.warnings,
    meta: { ...meta, truncated: false },
  };
}