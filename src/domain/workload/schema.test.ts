/**
 * Workload schema tests. All fixtures are synthetic test data, clearly
 * identified as such — not real customer or workload values.
 */
import { describe, expect, it } from "vitest";
import {
  workloadDocumentSchema,
  workloadLineSchema,
  type WorkloadLine,
} from "./schema";

const LINE_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function validLine(overrides: Partial<WorkloadLine> = {}): WorkloadLine {
  // Synthetic test data only.
  return {
    id: LINE_ID,
    provider: "openai",
    model: "gpt-5.2",
    monthlyRequests: 150_000,
    inputTokensPerRequest: 1_200,
    outputTokensPerRequest: 400,
    taskType: "chat",
    qualityRequirement: "good_enough",
    repeatedInputPrefixPct: 70,
    batchEligiblePct: 40,
    ...overrides,
  };
}

describe("workloadLineSchema — valid data", () => {
  it("accepts a fully valid line", () => {
    const result = workloadLineSchema.safeParse(validLine());
    expect(result.success).toBe(true);
  });

  it("accepts numeric strings from input elements (coercion)", () => {
    const result = workloadLineSchema.safeParse({
      ...validLine(),
      monthlyRequests: "150000",
      inputTokensPerRequest: "1200",
      repeatedInputPrefixPct: "70.5",
    } as unknown as WorkloadLine);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.monthlyRequests).toBe(150_000);
      expect(result.data.repeatedInputPrefixPct).toBe(70.5);
    }
  });

  it("accepts zero for volume fields", () => {
    const result = workloadLineSchema.safeParse(
      validLine({
        monthlyRequests: 0,
        inputTokensPerRequest: 0,
        outputTokensPerRequest: 0,
        repeatedInputPrefixPct: 0,
        batchEligiblePct: 0,
      }),
    );
    expect(result.success).toBe(true);
  });

  it("accepts boundary percentages (0 and 100)", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ repeatedInputPrefixPct: 100 })).success,
    ).toBe(true);
    expect(
      workloadLineSchema.safeParse(validLine({ batchEligiblePct: 0 })).success,
    ).toBe(true);
  });
});

describe("workloadLineSchema — invalid numeric ranges", () => {
  it("rejects negative monthly requests", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ monthlyRequests: -1 })).success,
    ).toBe(false);
  });

  it("rejects negative token counts", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ inputTokensPerRequest: -5 })).success,
    ).toBe(false);
  });

  it("rejects percentages above 100", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ repeatedInputPrefixPct: 101 })).success,
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ batchEligiblePct: -0.1 })).success,
    ).toBe(false);
  });

  it("rejects non-finite numbers", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ monthlyRequests: NaN })).success,
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ inputTokensPerRequest: Infinity })).success,
    ).toBe(false);
  });

  it("rejects non-integer request and token counts (whole numbers only)", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ monthlyRequests: 10.5 })).success,
    ).toBe(false);
    expect(
      workloadLineSchema.safeParse(validLine({ outputTokensPerRequest: 12.25 })).success,
    ).toBe(false);
  });

  it("rejects non-numeric garbage strings", () => {
    expect(
      workloadLineSchema.safeParse({
        ...validLine(),
        monthlyRequests: "lots",
      } as unknown as WorkloadLine).success,
    ).toBe(false);
  });
});

describe("workloadLineSchema — required fields", () => {
  it("rejects an empty model", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ model: "" })).success,
    ).toBe(false);
  });

  it("rejects a missing UUID line id", () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { model, ...rest } = validLine();
    expect(workloadLineSchema.safeParse({ ...rest, id: "not-a-uuid" }).success).toBe(
      false,
    );
  });

  it("rejects an unknown provider", () => {
    expect(
      workloadLineSchema.safeParse({
        ...validLine(),
        provider: "cohere" as unknown as WorkloadLine["provider"],
      }).success,
    ).toBe(false);
  });

  it("rejects an unknown task type", () => {
    expect(
      workloadLineSchema.safeParse({
        ...validLine(),
        taskType: "poetry" as unknown as WorkloadLine["taskType"],
      }).success,
    ).toBe(false);
  });

  it("rejects a missing quality requirement", () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { qualityRequirement, ...rest } = validLine();
    expect(workloadLineSchema.safeParse(rest).success).toBe(false);
  });
});

describe("workloadLineSchema — provider/model combinations", () => {
  it("accepts a valid provider/model pair", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ provider: "deepseek", model: "deepseek-v4-pro" })).success,
    ).toBe(true);
  });

  it("rejects a model that the provider does not bill for", () => {
    // Synthetic: pairing an OpenAI model with DeepSeek billing.
    expect(
      workloadLineSchema.safeParse(validLine({ provider: "deepseek", model: "gpt-5.2" })).success,
    ).toBe(false);
  });

  it("rejects an unknown model under a valid provider", () => {
    expect(
      workloadLineSchema.safeParse(validLine({ provider: "openai", model: "gpt-9.9" })).success,
    ).toBe(false);
  });

  it("reports the combination error on the model path", () => {
    const result = workloadLineSchema.safeParse(
      validLine({ provider: "groq", model: "gpt-5.2" }),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("model");
    }
  });
});

describe("workloadDocumentSchema — multiple lines", () => {
  it("accepts a document with multiple valid lines", () => {
    const doc = {
      version: 1,
      updatedAt: "2026-12-17T12:00:00.000Z",
      lines: [
        validLine(),
        validLine({
          id: "1a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e",
          provider: "anthropic",
          model: "claude-haiku-5-5",
          taskType: "rag_qa",
        }),
        validLine({
          id: "2a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f",
          provider: "deepseek",
          model: "deepseek-flash",
          taskType: "agentic_multi_step",
        }),
      ],
    };
    expect(workloadDocumentSchema.safeParse(doc).success).toBe(true);
  });

  it("rejects an empty lines array", () => {
    expect(
      workloadDocumentSchema.safeParse({
        version: 1,
        updatedAt: "2026-12-17T12:00:00.000Z",
        lines: [],
      }).success,
    ).toBe(false);
  });

  it("rejects a line that is invalid inside a multi-line document", () => {
    const doc = {
      version: 1,
      updatedAt: "2026-12-17T12:00:00.000Z",
      lines: [
        validLine(),
        validLine({
          id: "1a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e",
          provider: "mistral",
          model: "gpt-5.2", // not a Mistral-billed model
        }),
      ],
    };
    const result = workloadDocumentSchema.safeParse(doc);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.path.join(".") === "lines.1.model")).toBe(true);
    }
  });

  it("rejects a wrong document version", () => {
    expect(
      workloadDocumentSchema.safeParse({
        version: 2,
        updatedAt: "2026-12-17T12:00:00.000Z",
        lines: [validLine()],
      }).success,
    ).toBe(false);
  });
});
