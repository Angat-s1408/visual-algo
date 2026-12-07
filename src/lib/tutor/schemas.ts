import { z } from "zod";
import {
  type PracticeProblemSpec,
  UNDERSTANDING_LABELS,
} from "@/lib/challenge/concept-card";

export const ResponseClassificationSchema = z.enum([
  "fully_correct",
  "partially_correct",
  "incorrect",
  "missing_info",
  "off_topic",
  "solution_request",
  "prompt_injection",
]);

export type ResponseClassification = z.infer<
  typeof ResponseClassificationSchema
>;

export const UnderstandingLevelMetricSchema = z.enum([
  "none",
  "emerging",
  "partial",
  "solid",
]);

export const TeachingStrategySchema = z.enum([
  "socratic_questioning",
  "concept_reframing",
  "step_by_step_guidance",
  "misconception_correction",
  "neutral_clarification",
  "solution_reveal",
  "redirect",
  "summary_completion",
]);

export type TeachingStrategy = z.infer<typeof TeachingStrategySchema>;

export const ExplanationModeSchema = z.enum([
  "simple",
  "visual",
  "analogy",
  "step_by_step",
  "mathematical",
  "why_it_works",
  "common_mistake",
]);

export type ExplanationMode = z.infer<typeof ExplanationModeSchema>;

export const CorrectnessAssessmentSchema = z.object({
  isFullyCorrect: z.boolean(),
  hasInitialBounds: z.boolean(),
  hasMidSequence465: z.boolean(),
  hasBoundaryUpdates: z.boolean(),
  hasFinalIndex5: z.boolean(),
  hasInspectedCount3: z.boolean(),
});

export const VerifiedProgressSchema = z.object({
  verifiedInitialBounds: z.boolean(),
  verifiedMid1: z.boolean(),
  verifiedUpdate1: z.boolean(),
  verifiedMid2: z.boolean(),
  verifiedUpdate2: z.boolean(),
  verifiedMid3: z.boolean(),
  verifiedFound: z.boolean(),
});

export type VerifiedProgress = z.infer<typeof VerifiedProgressSchema>;

export const AssessmentSummaryDraftSchema = z.object({
  whyAssigned: z.string().min(1),
  demonstratedUnderstanding: z.string().min(1),
  observedGap: z.string().min(1),
  nextStepRecommendation: z.string().min(1),
});

export const TutorAssessmentSchema = z.object({
  responseClassification: ResponseClassificationSchema,
  correctnessAssessment: CorrectnessAssessmentSchema,
  reasoningEvidence: z.array(z.string()).max(8),
  correctReasoning: z.array(z.string()).max(8),
  incorrectReasoning: z.array(z.string()).max(8),
  misconception: z.string().nullable(),
  missingKnowledge: z.array(z.string()).max(8),
  conceptualUnderstanding: UnderstandingLevelMetricSchema,
  proceduralUnderstanding: UnderstandingLevelMetricSchema,
  learnerStrengths: z.array(z.string()).max(8),
  recommendedTeachingStrategy: TeachingStrategySchema,
  explanationMode: ExplanationModeSchema,
  nextSocraticQuestion: z.string().nullable(),
  tutorMessage: z.string().min(1),
  hintRecommendation: z.enum(["none", "hint_1", "hint_2", "hint_3", "hint_4"]),
  solutionRecommendation: z.boolean(),
  verifiedProgress: VerifiedProgressSchema,
  summaryDraft: AssessmentSummaryDraftSchema.nullable(),
  assessmentConfidence: z.number().min(0).max(1),
  groundingStatus: z.enum([
    "grounded",
    "ungrounded_redirect",
    "injection_blocked",
  ]),
});

export type TutorAssessment = z.infer<typeof TutorAssessmentSchema>;

export const TUTOR_ASSESSMENT_JSON_SCHEMA = {
  type: "object",
  properties: {
    responseClassification: {
      type: "string",
      enum: [
        "fully_correct",
        "partially_correct",
        "incorrect",
        "missing_info",
        "off_topic",
        "solution_request",
        "prompt_injection",
      ],
    },
    correctnessAssessment: {
      type: "object",
      properties: {
        isFullyCorrect: { type: "boolean" },
        hasInitialBounds: { type: "boolean" },
        hasMidSequence465: { type: "boolean" },
        hasBoundaryUpdates: { type: "boolean" },
        hasFinalIndex5: { type: "boolean" },
        hasInspectedCount3: { type: "boolean" },
      },
      required: [
        "isFullyCorrect",
        "hasInitialBounds",
        "hasMidSequence465",
        "hasBoundaryUpdates",
        "hasFinalIndex5",
        "hasInspectedCount3",
      ],
    },
    reasoningEvidence: { type: "array", items: { type: "string" } },
    correctReasoning: { type: "array", items: { type: "string" } },
    incorrectReasoning: { type: "array", items: { type: "string" } },
    misconception: { type: ["string", "null"] },
    missingKnowledge: { type: "array", items: { type: "string" } },
    conceptualUnderstanding: {
      type: "string",
      enum: ["none", "emerging", "partial", "solid"],
    },
    proceduralUnderstanding: {
      type: "string",
      enum: ["none", "emerging", "partial", "solid"],
    },
    learnerStrengths: { type: "array", items: { type: "string" } },
    recommendedTeachingStrategy: {
      type: "string",
      enum: [
        "socratic_questioning",
        "concept_reframing",
        "step_by_step_guidance",
        "misconception_correction",
        "neutral_clarification",
        "solution_reveal",
        "redirect",
        "summary_completion",
      ],
    },
    explanationMode: {
      type: "string",
      enum: [
        "simple",
        "visual",
        "analogy",
        "step_by_step",
        "mathematical",
        "why_it_works",
        "common_mistake",
      ],
    },
    nextSocraticQuestion: { type: ["string", "null"] },
    tutorMessage: { type: "string" },
    hintRecommendation: {
      type: "string",
      enum: ["none", "hint_1", "hint_2", "hint_3", "hint_4"],
    },
    solutionRecommendation: { type: "boolean" },
    verifiedProgress: {
      type: "object",
      properties: {
        verifiedInitialBounds: { type: "boolean" },
        verifiedMid1: { type: "boolean" },
        verifiedUpdate1: { type: "boolean" },
        verifiedMid2: { type: "boolean" },
        verifiedUpdate2: { type: "boolean" },
        verifiedMid3: { type: "boolean" },
        verifiedFound: { type: "boolean" },
      },
      required: [
        "verifiedInitialBounds",
        "verifiedMid1",
        "verifiedUpdate1",
        "verifiedMid2",
        "verifiedUpdate2",
        "verifiedMid3",
        "verifiedFound",
      ],
    },
    summaryDraft: {
      type: ["object", "null"],
      properties: {
        whyAssigned: { type: "string" },
        demonstratedUnderstanding: { type: "string" },
        observedGap: { type: "string" },
        nextStepRecommendation: { type: "string" },
      },
      required: [
        "whyAssigned",
        "demonstratedUnderstanding",
        "observedGap",
        "nextStepRecommendation",
      ],
    },
    assessmentConfidence: { type: "number" },
    groundingStatus: {
      type: "string",
      enum: ["grounded", "ungrounded_redirect", "injection_blocked"],
    },
  },
  required: [
    "responseClassification",
    "correctnessAssessment",
    "reasoningEvidence",
    "correctReasoning",
    "incorrectReasoning",
    "misconception",
    "missingKnowledge",
    "conceptualUnderstanding",
    "proceduralUnderstanding",
    "learnerStrengths",
    "recommendedTeachingStrategy",
    "explanationMode",
    "nextSocraticQuestion",
    "tutorMessage",
    "hintRecommendation",
    "solutionRecommendation",
    "verifiedProgress",
    "summaryDraft",
    "assessmentConfidence",
    "groundingStatus",
  ],
} as const;

export type OfficialUnderstandingLabel =
  (typeof UNDERSTANDING_LABELS)[keyof typeof UNDERSTANDING_LABELS];

export type TutorActionTaken =
  | "completed_correct"
  | "clarification"
  | "hint_1"
  | "hint_2"
  | "hint_3"
  | "hint_4"
  | "nudge_no_hint"
  | "redirect"
  | "solution_reveal";

export type ProviderMode = "gemini" | "backend_rule" | "fallback";

export interface QuestionChecklist {
  hasInitialBounds: boolean;
  hasMidSequence: boolean;
  hasBoundaryUpdates: boolean;
  hasFinalOutcome: boolean;
  hasInspectedCount: boolean;
}

export interface CustomExecutionStep {
  stepNumber: number;
  lineNumber: number;
  headline: string;
  explanation: string;
  variables: Record<string, string | number>;
  arrayValues?: number[];
  activeIndices?: number[];
  eliminatedIndices?: number[];
  foundIndex?: number | null;
  consoleOutput?: string;
}

export interface CustomQuestionSpec {
  id: string;
  title: string;
  language: "java" | "concept";
  code: string;
  question: string;
  conceptSummary: string;
  checklistLabels: string[];
  steps: CustomExecutionStep[];
  finalOutput: string;
  finalAnswerMarkdown: string;
}

export const CustomQuestionInputSchema = z.object({
  title: z.string().max(140).optional(),
  code: z.string().max(6000).optional().default(""),
  language: z.enum(["java", "concept"]).optional().default("java"),
  question: z.string().max(2000).optional().default(""),
});

export type CustomQuestionInput = z.infer<typeof CustomQuestionInputSchema>;

export interface VisualizationState {
  low: number;
  high: number;
  mid: number | null;
  eliminatedIndices: number[];
  foundIndex: number | null;
  verifiedStepCount: number;
  stageLabel: string;
  solutionRevealed: boolean;
}

export interface UnderstandingSummary {
  label: OfficialUnderstandingLabel;
  whyAssigned: string;
  demonstratedUnderstanding: string;
  observedGap: string;
  nextStepRecommendation: string;
  evidence: string[];
}

export interface ConversationMessage {
  id: string;
  role: "tutor" | "learner";
  content: string;
  turnNumber: number;
  createdAt: string;
  inputChannel?: "text" | "control";
  actionTaken?: TutorActionTaken;
  teachingStrategy?: TeachingStrategy;
  explanationMode?: ExplanationMode;
  providerMode?: ProviderMode;
  providerModel?: string;
}

export interface TutorSessionState {
  runId: string;
  problemIndex: number;
  problem: PracticeProblemSpec;
  createdAt: string;
  updatedAt: string;
  turnCount: number;
  hintCount: number;
  clarificationUsed: boolean;
  status: "active" | "completed";
  solutionRevealed: boolean;
  understandingLabel: OfficialUnderstandingLabel | null;
  summary: UnderstandingSummary | null;
  messages: ConversationMessage[];
  previousLearnerResponses: string[];
  assessmentEvidence: string[];
  misconceptionsObserved: string[];
  teachingStrategiesUsed: TeachingStrategy[];
  explanationModesUsed: ExplanationMode[];
  verifiedProgress: VerifiedProgress;
  checklist?: QuestionChecklist;
  customQuestion?: CustomQuestionSpec;
  visualization: VisualizationState;
  lastProviderMode: ProviderMode | null;
  lastProviderModel: string | null;
}

export const TurnRequestSchema = z.object({
  runId: z.string().min(1).max(128),
  submissionId: z.string().min(1).max(128),
  action: z.enum(["submit_response", "show_solution"]).default("submit_response"),
  message: z.string().max(4000).optional().default(""),
  inputChannel: z.enum(["text", "control"]).default("text"),
});

export type TurnRequest = z.infer<typeof TurnRequestSchema>;

export const CreateSessionRequestSchema = z
  .object({
    problemIndex: z.number().int().min(0).max(100).optional(),
    customQuestion: CustomQuestionInputSchema.optional(),
  })
  .optional();

export const ResetRequestSchema = z.object({
  previousRunId: z.string().max(128).optional(),
  nextProblem: z.boolean().optional(),
  problemIndex: z.number().int().min(0).max(100).optional(),
  customQuestion: CustomQuestionInputSchema.optional(),
});
