/**
 * Regression tests for AI validation (Phase 3B).
 * Tests strict Zod validation with provenance tracking.
 */

import { describe, it, expect } from "vitest";
import {
  validateAiExtraction,
  isLineComplete,
  getUnknownFields,
  aiLineToWorkloadInput,
  type AiExtractedLine,
} from "./validation";

describe("AI validation - strict extraction", () => {
  type ProvenanceField = "explicit" | "inferred" | "unknown";
  type Provenance = {
    provider: ProvenanceField;
    model: ProvenanceField;
    monthlyRequests: ProvenanceField;
    inputTokensPerRequest: ProvenanceField;
    outputTokensPerRequest: ProvenanceField;
    taskType: ProvenanceField;
    qualityRequirement: ProvenanceField;
    repeatedInputPrefixPct: ProvenanceField;
    batchEligiblePct: ProvenanceField;
  };

  const baseProvenance: Provenance = {
    provider: "explicit",
    model: "explicit",
    monthlyRequests: "explicit",
    inputTokensPerRequest: "explicit",
    outputTokensPerRequest: "explicit",
    taskType: "explicit",
    qualityRequirement: "explicit",
    repeatedInputPrefixPct: "explicit",
    batchEligiblePct: "explicit",
  };

  const createLine = (overrides: Partial<{
    provider: "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq" | "together" | null;
    model: string | null;
    monthlyRequests: number | null;
    inputTokensPerRequest: number | null;
    outputTokensPerRequest: number | null;
    taskType: "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step" | null;
    qualityRequirement: "frontier_only" | "good_enough" | "cheapest_that_works" | null;
    repeatedInputPrefixPct: number | null;
    batchEligiblePct: number | null;
    provenance: Provenance;
  }> = {}) => ({
    provider: "openai" as const,
    model: "gpt-5.2" as const,
    monthlyRequests: 100000,
    inputTokensPerRequest: 1000,
    outputTokensPerRequest: 500,
    taskType: "chat" as const,
    qualityRequirement: "good_enough" as const,
    repeatedInputPrefixPct: 50,
    batchEligiblePct: 25,
    provenance: baseProvenance,
    ...overrides,
  });

  describe("validateAiExtraction", () => {
    it("accepts valid complete extraction with explicit provenance", () => {
      const input = {
        workloads: [createLine()],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(1);
      expect(result.errors).toHaveLength(0);
      expect(isLineComplete(result.validLines[0]!)).toBe(true);
    });

    it("accepts valid extraction with unknown optional fields", () => {
      // repeatedInputPrefixPct and batchEligiblePct are optional fields
      const input = {
        workloads: [
          createLine({
            repeatedInputPrefixPct: null,
            batchEligiblePct: null,
            provenance: {
              ...baseProvenance,
              repeatedInputPrefixPct: "unknown",
              batchEligiblePct: "unknown",
            },
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(1);
      expect(result.errors).toHaveLength(0);
      // Optional fields don't affect isLineComplete
      expect(isLineComplete(result.validLines[0]!)).toBe(true);
    });

    it("normalizes exact display names within the verified billing provider", () => {
      const result = validateAiExtraction({ workloads: [
        createLine({ model: " GPT-5.2 " }),
        createLine({ provider: "anthropic", model: "Claude Sonnet 5.5" }),
        createLine({ provider: "anthropic", model: "Opus 5.5" }),
      ] });
      expect(result.errors).toEqual([]);
      expect(result.validLines.map((line) => line.model)).toEqual([
        "gpt-5.2", "claude-sonnet-5-5", "claude-opus-5-5",
      ]);
    });

    it("preserves valid rows while rejecting invented or wrong-provider IDs", () => {
      const result = validateAiExtraction({ workloads: [
        createLine({ model: "GPT-4o RAG Q&A" }),
        createLine({ provider: "anthropic", model: "Claude Sonnet 5.5" }),
        createLine({ provider: "openai", model: "Opus 5.5" }),
        createLine({ provider: "anthropic", model: "claude-3-sonnet-5.5" }),
      ] });
      expect(result.validLines).toHaveLength(1);
      expect(result.validLines[0]?.model).toBe("claude-sonnet-5-5");
      expect(result.errors).toHaveLength(3);
    });

    it("rejects invented provider", () => {
      const input = {
        workloads: [
          createLine({
            provider: "invented-provider" as unknown as "openai" | "anthropic" | "google" | "mistral" | "deepseek" | "groq" | "together" | null,
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(0);
      // Zod enum validation will catch this with its own message
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("rejects invented model for valid provider", () => {
      const input = {
        workloads: [
          createLine({
            model: "gpt-invented",
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(0);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("rejects missing required numeric fields", () => {
      const input = {
        workloads: [
          createLine({
            monthlyRequests: null,
            provenance: {
              ...baseProvenance,
              monthlyRequests: "unknown",
            },
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(0);
      expect(result.errors.some((e) => e.includes("missing monthlyRequests"))).toBe(true);
    });

    it("rejects percentage > 100", () => {
      const input = {
        workloads: [
          createLine({
            repeatedInputPrefixPct: 150,
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(0);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("limits workload count to 20", () => {
      const workloads = Array(21).fill(createLine());

      const input = { workloads };
      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(0);
      expect(result.errors.some((e) => e.includes("Too many workloads"))).toBe(true);
    });

    it("tracks inferred provenance warnings", () => {
      const input = {
        workloads: [
          createLine({
            provenance: {
              ...baseProvenance,
              monthlyRequests: "inferred",
              inputTokensPerRequest: "inferred",
              outputTokensPerRequest: "inferred",
            },
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(1);
      expect(result.warnings.some((w) => w.includes("was inferred"))).toBe(true);
    });

    it("returns valid incomplete extractions for user review", () => {
      const input = {
        workloads: [
          createLine({
            repeatedInputPrefixPct: null,
            batchEligiblePct: null,
            provenance: {
              ...baseProvenance,
              repeatedInputPrefixPct: "unknown",
              batchEligiblePct: "unknown",
            },
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(1);
      const line = result.validLines[0];
      if (!line) throw new Error("Expected valid line");
      expect(line.repeatedInputPrefixPct).toBeNull();
      expect(line.batchEligiblePct).toBeNull();
      expect(getUnknownFields(line)).toContain("repeatedInputPrefixPct");
      expect(getUnknownFields(line)).toContain("batchEligiblePct");
    });

    it("rejects invalid taskType", () => {
      const input = {
        workloads: [
          createLine({
            taskType: "invalid_task" as unknown as "chat" | "classification_extraction" | "summarisation" | "code_generation" | "rag_qa" | "agentic_multi_step" | null,
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(0);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it("rejects invalid qualityRequirement", () => {
      const input = {
        workloads: [
          createLine({
            qualityRequirement: "super_premium" as unknown as "frontier_only" | "good_enough" | "cheapest_that_works" | null,
          }),
        ],
      };

      const result = validateAiExtraction(input);
      expect(result.validLines).toHaveLength(0);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe("getUnknownFields", () => {
    it("returns all unknown fields", () => {
      const line: AiExtractedLine = {
        provider: "openai",
        model: "gpt-5.2",
        monthlyRequests: 100000,
        inputTokensPerRequest: null,
        outputTokensPerRequest: 500,
        taskType: "chat",
        qualityRequirement: null,
        repeatedInputPrefixPct: 50,
        batchEligiblePct: null,
        provenance: {
          provider: "explicit",
          model: "explicit",
          monthlyRequests: "explicit",
          inputTokensPerRequest: "unknown",
          outputTokensPerRequest: "explicit",
          taskType: "explicit",
          qualityRequirement: "unknown",
          repeatedInputPrefixPct: "explicit",
          batchEligiblePct: "unknown",
        },
      };

      const unknowns = getUnknownFields(line);
      expect(unknowns).toContain("inputTokensPerRequest");
      expect(unknowns).toContain("qualityRequirement");
      expect(unknowns).toContain("batchEligiblePct");
      expect(unknowns).not.toContain("provider");
    });
  });

  describe("aiLineToWorkloadInput", () => {
    it("converts with defaults for optional fields", () => {
      const line = createLine({
        repeatedInputPrefixPct: null,
        batchEligiblePct: null,
        provenance: {
          ...baseProvenance,
          repeatedInputPrefixPct: "unknown",
          batchEligiblePct: "unknown",
        },
      });

      const result = aiLineToWorkloadInput(line);
      expect(result.provider).toBe("openai");
      expect(result.model).toBe("gpt-5.2");
      expect(result.repeatedInputPrefixPct).toBe(0);
      expect(result.batchEligiblePct).toBe(0);
      expect(result.id).toBeDefined();
    });
  });
});