import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { buildDeterministicCustomQuestion } from "@/lib/challenge/java-analyzer";
import { buildTutorPromptMessages } from "@/lib/tutor/prompt-builder";
import {
  TutorAssessmentSchema,
  type CustomQuestionInput,
  type CustomQuestionSpec,
  type TutorAssessment,
} from "@/lib/tutor/schemas";
import {
  ProviderError,
  type AIProvider,
  type ProviderAssessInput,
  type ProviderAssessOutput,
} from "@/lib/tutor/providers/types";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_TIMEOUT_MS = 30_000;

export function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const sliced = candidate.slice(firstBrace, lastBrace + 1);
      return JSON.parse(sliced);
    }
    throw new ProviderError(
      "Gemini API response did not contain a valid JSON object.",
      "INVALID_OUTPUT",
      { retryable: true }
    );
  }
}

export interface GeminiClientLike {
  interactions: {
    create: (params: Record<string, unknown>) => Promise<{
      output_text?: string | null;
    }>;
  };
}

export interface GeminiProviderConfig {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  clientFactory?: (config: {
    apiKey: string;
    timeoutMs: number;
  }) => GeminiClientLike;
}

/**
 * Gemini API tutor provider using the official @google/genai Interactions API.
 */
export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  private readonly config: GeminiProviderConfig;

  constructor(config: GeminiProviderConfig = {}) {
    this.config = config;
  }

  private resolveSettings() {
    const apiKey = (
      this.config.apiKey ??
      process.env.GEMINI_API_KEY ??
      ""
    ).trim();
    const model = (
      this.config.model ??
      process.env.GEMINI_MODEL ??
      DEFAULT_GEMINI_MODEL
    ).trim();
    const timeoutMs = this.config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    return { apiKey, model, timeoutMs };
  }

  isConfigured(): boolean {
    return this.resolveSettings().apiKey.length > 0;
  }

  getConfiguredModel(): string {
    return this.resolveSettings().model;
  }

  async assessAndRespond(
    input: ProviderAssessInput
  ): Promise<ProviderAssessOutput> {
    const { apiKey, model, timeoutMs } = this.resolveSettings();
    if (!apiKey) {
      throw new ProviderError(
        "GEMINI_API_KEY is not configured.",
        "MISSING_API_KEY",
        { retryable: false }
      );
    }

    const client: GeminiClientLike = this.config.clientFactory
      ? this.config.clientFactory({ apiKey, timeoutMs })
      : (new GoogleGenAI({
          apiKey,
          httpOptions: { timeout: timeoutMs },
        }) as unknown as GeminiClientLike);

    const [systemMsg, userMsg] = buildTutorPromptMessages(input);
    let lastError: ProviderError | null = null;

    // Allow at most 1 retry for transient upstream errors or malformed JSON
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const generationConfig: Record<string, unknown> = {
          temperature: 0.2,
          max_output_tokens: 2500,
        };
        if (model.startsWith("gemini-4")) {
          generationConfig.thinking_level = "low";
        }

        const interaction = await client.interactions.create({
          model,
          system_instruction: systemMsg.content,
          input: userMsg.content,
          store: false,
          generation_config: generationConfig,
        });

        const rawContent = interaction.output_text;
        if (!rawContent || typeof rawContent !== "string") {
          throw new ProviderError(
            "Gemini API returned an empty response.",
            "INVALID_OUTPUT",
            { retryable: true }
          );
        }

        const parsedJson = extractJsonObject(rawContent);
        const validated = TutorAssessmentSchema.safeParse(parsedJson);
        if (!validated.success) {
          throw new ProviderError(
            "Gemini structured output failed schema validation.",
            "INVALID_OUTPUT",
            { retryable: true, cause: validated.error }
          );
        }

        const assessment: TutorAssessment = validated.data;
        return {
          assessment,
          providerMode: "gemini",
          providerModel: model,
        };
      } catch (err) {
        const mapped = mapGeminiError(err);
        lastError = mapped;
        if (!mapped.retryable || attempt === 1) {
          throw mapped;
        }
      }
    }

    throw (
      lastError ??
      new ProviderError("Gemini API request failed.", "UPSTREAM_ERROR")
    );
  }

  /**
   * Uses Gemini to analyze an arbitrary Java code snippet or custom question
   * into an animated step-by-step execution trace, falling back cleanly to the
   * deterministic Java analyzer when unavailable or unconfigured.
   */
  async analyzeCustomQuestion(
    input: CustomQuestionInput
  ): Promise<CustomQuestionSpec> {
    const fallbackSpec = buildDeterministicCustomQuestion(input);
    const { apiKey, model, timeoutMs } = this.resolveSettings();
    if (!apiKey) {
      return fallbackSpec;
    }

    const client: GeminiClientLike = this.config.clientFactory
      ? this.config.clientFactory({ apiKey, timeoutMs })
      : (new GoogleGenAI({
          apiKey,
          httpOptions: { timeout: timeoutMs },
        }) as unknown as GeminiClientLike);

    const CustomSpecSchema = z.object({
      title: z.string().min(1),
      conceptSummary: z.string().min(1),
      checklistLabels: z.array(z.string().min(1)).min(3).max(5),
      finalOutput: z.string().min(1),
      finalAnswerMarkdown: z.string().min(1),
      steps: z
        .array(
          z.object({
            stepNumber: z.number().int().min(1),
            lineNumber: z.number().int().min(1),
            headline: z.string().min(1),
            explanation: z.string().min(1),
            variables: z.record(z.string(), z.union([z.string(), z.number()])),
            arrayValues: z.array(z.number()).optional(),
            activeIndices: z.array(z.number().int()).optional(),
            eliminatedIndices: z.array(z.number().int()).optional(),
            foundIndex: z.number().int().nullable().optional(),
            consoleOutput: z.string().optional(),
          })
        )
        .min(1)
        .max(14),
    });

    const numberedCode = (input.code.trim() || fallbackSpec.code)
      .split("\n")
      .map((line, idx) => `${idx + 1}: ${line}`)
      .join("\n");

    try {
      const interaction = await client.interactions.create({
        model,
        system_instruction:
          "You are a precise Java execution tracer. Return ONLY valid JSON matching the requested schema.",
        input: `Trace this ${input.language === "concept" ? "concept question" : "Java snippet"} line by line for interactive visualization.
Question: ${input.question.trim() || fallbackSpec.question}
Numbered Code:
${numberedCode}

Return ONLY JSON:
{
  "title": string,
  "conceptSummary": string,
  "checklistLabels": string[] (5 items),
  "finalOutput": string,
  "finalAnswerMarkdown": string (concise markdown explanation),
  "steps": [{ "stepNumber": 1..N, "lineNumber": 1-based line number, "headline": string, "explanation": string, "variables": { "name": value }, "arrayValues"?: number[], "activeIndices"?: number[], "eliminatedIndices"?: number[], "foundIndex"?: number|null, "consoleOutput"?: string }]
}`,
        store: false,
        generation_config: { temperature: 0.1, max_output_tokens: 2500 },
      });

      if (!interaction.output_text) return fallbackSpec;
      const parsed = CustomSpecSchema.safeParse(
        extractJsonObject(interaction.output_text)
      );
      if (!parsed.success) return fallbackSpec;

      return {
        ...fallbackSpec,
        title: input.title?.trim() || parsed.data.title,
        conceptSummary: parsed.data.conceptSummary,
        checklistLabels: parsed.data.checklistLabels.slice(0, 5),
        finalOutput: parsed.data.finalOutput,
        finalAnswerMarkdown: parsed.data.finalAnswerMarkdown,
        steps: parsed.data.steps,
      };
    } catch {
      return fallbackSpec;
    }
  }
}

function mapGeminiError(err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;

  const anyErr = err as {
    status?: number;
    statusCode?: number;
    code?: string;
    name?: string;
    message?: string;
  };
  const status = anyErr?.status ?? anyErr?.statusCode;
  const name = anyErr?.name ?? "";
  const msg = (anyErr?.message ?? "").toLowerCase();

  if (
    name === "AbortError" ||
    name === "TimeoutError" ||
    msg.includes("timed out") ||
    msg.includes("timeout") ||
    anyErr?.code === "ETIMEDOUT"
  ) {
    return new ProviderError("Gemini API request timed out.", "TIMEOUT", {
      status,
      retryable: true,
      cause: err,
    });
  }

  if (
    status === 429 ||
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("quota")
  ) {
    return new ProviderError(
      "Gemini API rate limit reached.",
      "RATE_LIMITED",
      { status: 429, retryable: false, cause: err }
    );
  }

  if (status && status >= 500) {
    return new ProviderError(
      `Gemini API upstream service error (${status}).`,
      "UPSTREAM_ERROR",
      { status, retryable: true, cause: err }
    );
  }

  if (err instanceof SyntaxError) {
    return new ProviderError(
      "Gemini API returned malformed JSON.",
      "INVALID_OUTPUT",
      { retryable: true, cause: err }
    );
  }

  return new ProviderError(
    "Gemini API request could not be completed.",
    "UPSTREAM_ERROR",
    { status, retryable: false, cause: err }
  );
}
