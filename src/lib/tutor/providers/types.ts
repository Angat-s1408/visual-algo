import type {
  ProviderMode,
  TutorAssessment,
  TutorSessionState,
} from "@/lib/tutor/schemas";

export interface ProviderAssessInput {
  session: TutorSessionState;
  learnerMessage: string;
  nextTurnNumber: number;
}

export interface ProviderAssessOutput {
  assessment: TutorAssessment;
  providerMode: ProviderMode;
  providerModel: string;
}

export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  assessAndRespond(input: ProviderAssessInput): Promise<ProviderAssessOutput>;
}

export class ProviderError extends Error {
  readonly code:
    | "MISSING_API_KEY"
    | "TIMEOUT"
    | "RATE_LIMITED"
    | "INVALID_OUTPUT"
    | "UPSTREAM_ERROR";
  readonly status?: number;
  readonly retryable: boolean;

  constructor(
    message: string,
    code: ProviderError["code"],
    options?: { status?: number; retryable?: boolean; cause?: unknown }
  ) {
    super(message, { cause: options?.cause });
    this.name = "ProviderError";
    this.code = code;
    this.status = options?.status;
    this.retryable = options?.retryable ?? false;
  }
}
