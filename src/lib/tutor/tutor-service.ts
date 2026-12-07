import type { AIProvider, ProviderAssessOutput } from "@/lib/tutor/providers/types";
import { GeminiProvider } from "@/lib/tutor/providers/gemini";
import { FallbackTutorProvider } from "@/lib/tutor/providers/fallback-tutor";
import { buildDeterministicCustomQuestion } from "@/lib/challenge/java-analyzer";
import type {
  CustomQuestionInput,
  CustomQuestionSpec,
  TurnRequest,
  TutorSessionState,
} from "@/lib/tutor/schemas";
import {
  getSessionStore,
  type InMemorySessionStore,
  type TurnExecutionResult,
} from "@/lib/tutor/session-store";
import {
  applyTutorTransition,
  detectPlainSolutionRequest,
  detectPromptInjection,
} from "@/lib/tutor/state-machine";

export interface TutorServiceDependencies {
  sessionStore?: InMemorySessionStore;
  primaryProvider?: AIProvider;
  fallbackProvider?: AIProvider;
  allowFallbackOnProviderFailure?: boolean;
}

export interface ProcessTurnResponse extends TurnExecutionResult {
  fallbackReason?: string;
}

export class TutorService {
  private readonly sessionStore: InMemorySessionStore;
  private readonly primaryProvider: AIProvider;
  private readonly fallbackProvider: AIProvider;
  private readonly allowFallbackOnProviderFailure: boolean;

  constructor(deps: TutorServiceDependencies = {}) {
    this.sessionStore = deps.sessionStore ?? getSessionStore();
    this.primaryProvider = deps.primaryProvider ?? new GeminiProvider();
    this.fallbackProvider =
      deps.fallbackProvider ?? new FallbackTutorProvider();
    this.allowFallbackOnProviderFailure =
      deps.allowFallbackOnProviderFailure ?? true;
  }

  createRun(
    problemIndex = 0,
    customQuestion?: CustomQuestionSpec
  ): TutorSessionState {
    return this.sessionStore.createSession(problemIndex, customQuestion);
  }

  async createCustomRun(
    input: CustomQuestionInput,
    previousRunId?: string
  ): Promise<TutorSessionState> {
    if (previousRunId) {
      this.sessionStore.deleteSession(previousRunId);
    }
    const spec =
      this.primaryProvider instanceof GeminiProvider
        ? await this.primaryProvider.analyzeCustomQuestion(input)
        : buildDeterministicCustomQuestion(input);
    return this.sessionStore.createSession(0, spec);
  }

  getRun(runId: string): TutorSessionState | null {
    return this.sessionStore.getSession(runId);
  }

  resetRun(
    previousRunId?: string,
    options?: { nextProblem?: boolean; problemIndex?: number }
  ): TutorSessionState {
    let targetProblemIndex = options?.problemIndex ?? 0;

    if (previousRunId) {
      const prev = this.sessionStore.getSession(previousRunId);
      if (prev && options?.problemIndex === undefined) {
        const solvedPrev =
          prev.status === "completed" && !prev.solutionRevealed;
        if (options?.nextProblem === true || (solvedPrev && options?.nextProblem !== false)) {
          targetProblemIndex = prev.problemIndex + 1;
        } else {
          targetProblemIndex = prev.problemIndex;
        }
      }
      this.sessionStore.deleteSession(previousRunId);
    }

    return this.sessionStore.createSession(targetProblemIndex);
  }

  getProviderStatus() {
    const geminiConfigured = this.primaryProvider.isConfigured();
    const geminiModel =
      this.primaryProvider instanceof GeminiProvider
        ? this.primaryProvider.getConfiguredModel()
        : this.primaryProvider.name;
    return {
      geminiConfigured,
      geminiModel,
    };
  }

  async processTurn(request: TurnRequest): Promise<ProcessTurnResponse> {
    let fallbackReason: string | undefined;

    const result = await this.sessionStore.withRunLock(
      request.runId,
      request.submissionId,
      async (currentSession) => {
        if (currentSession.status !== "active") {
          throw new Error("SESSION_COMPLETED");
        }

        const nextTurnNumber = currentSession.turnCount + 1;
        const trimmedMessage = request.message.trim();
        const isEmpty =
          request.action === "submit_response" && trimmedMessage.length === 0;
        const isInjection =
          request.action === "submit_response" &&
          detectPromptInjection(trimmedMessage);
        const isShowSolution =
          request.action === "show_solution" ||
          (!isInjection && detectPlainSolutionRequest(trimmedMessage));

        let providerOutput: ProviderAssessOutput;

        // Deterministic security & control paths never ask the LLM to evaluate
        // injections, empty inputs, or explicit solution-reveal button presses.
        if (isShowSolution || isEmpty || isInjection) {
          providerOutput = await this.fallbackProvider.assessAndRespond({
            session: currentSession,
            learnerMessage: trimmedMessage,
            nextTurnNumber,
          });
          providerOutput = {
            ...providerOutput,
            providerMode: "backend_rule",
            providerModel: "deterministic-backend-guard",
          };
        } else if (this.primaryProvider.isConfigured()) {
          try {
            providerOutput = await this.primaryProvider.assessAndRespond({
              session: currentSession,
              learnerMessage: trimmedMessage,
              nextTurnNumber,
            });
          } catch (err) {
            if (!this.allowFallbackOnProviderFailure) {
              throw err;
            }
            const errMsg =
              err instanceof Error ? err.message : "Gemini API unavailable";
            fallbackReason = `Primary Gemini tutor encountered an issue (${errMsg}); served via clearly labelled challenge-compliant fallback.`;
            providerOutput = await this.fallbackProvider.assessAndRespond({
              session: currentSession,
              learnerMessage: trimmedMessage,
              nextTurnNumber,
            });
          }
        } else {
          if (!this.allowFallbackOnProviderFailure) {
            throw new Error("GEMINI_NOT_CONFIGURED");
          }
          fallbackReason =
            "GEMINI_API_KEY is not configured; using clearly labelled fallback tutor.";
          providerOutput = await this.fallbackProvider.assessAndRespond({
            session: currentSession,
            learnerMessage: trimmedMessage,
            nextTurnNumber,
          });
        }

        const transition = applyTutorTransition({
          session: currentSession,
          action: request.action,
          learnerMessage: trimmedMessage,
          inputChannel: request.inputChannel,
          assessment: providerOutput.assessment,
          providerMode: providerOutput.providerMode,
          providerModel: providerOutput.providerModel,
        });

        return {
          nextSession: transition.nextSession,
          actionTaken: transition.actionTaken,
        };
      }
    );

    return {
      ...result,
      fallbackReason,
    };
  }
}

const globalForService = globalThis as unknown as {
  __lumenTutorService?: TutorService;
};

export function getTutorService(): TutorService {
  if (!globalForService.__lumenTutorService) {
    globalForService.__lumenTutorService = new TutorService();
  }
  return globalForService.__lumenTutorService;
}
