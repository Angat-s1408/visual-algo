"""Pydantic v2 schemas matching the LUMEN API and AI structured output contract."""

from typing import Literal, Optional
from pydantic import BaseModel, Field

ResponseClassification = Literal[
    "fully_correct",
    "partially_correct",
    "incorrect",
    "missing_info",
    "off_topic",
    "solution_request",
    "prompt_injection",
]

UnderstandingLevelMetric = Literal["none", "emerging", "partial", "solid"]

TeachingStrategy = Literal[
    "socratic_questioning",
    "concept_reframing",
    "step_by_step_guidance",
    "misconception_correction",
    "neutral_clarification",
    "solution_reveal",
    "redirect",
    "summary_completion",
]

ExplanationMode = Literal[
    "simple",
    "visual",
    "analogy",
    "step_by_step",
    "mathematical",
    "why_it_works",
    "common_mistake",
]

TutorActionTaken = Literal[
    "completed_correct",
    "clarification",
    "hint_1",
    "hint_2",
    "hint_3",
    "hint_4",
    "nudge_no_hint",
    "redirect",
    "solution_reveal",
]

ProviderMode = Literal["gemini", "backend_rule", "fallback"]

OfficialUnderstandingLabel = Literal[
    "Demonstrated Understanding",
    "Developing",
    "Getting Started",
]


class CorrectnessAssessment(BaseModel):
    isFullyCorrect: bool
    hasInitialBounds: bool
    hasMidSequence465: bool
    hasBoundaryUpdates: bool
    hasFinalIndex5: bool
    hasInspectedCount3: bool


class VerifiedProgress(BaseModel):
    verifiedInitialBounds: bool = False
    verifiedMid1: bool = False
    verifiedUpdate1: bool = False
    verifiedMid2: bool = False
    verifiedUpdate2: bool = False
    verifiedMid3: bool = False
    verifiedFound: bool = False


class AssessmentSummaryDraft(BaseModel):
    whyAssigned: str = Field(min_length=1)
    demonstratedUnderstanding: str = Field(min_length=1)
    observedGap: str = Field(min_length=1)
    nextStepRecommendation: str = Field(min_length=1)


class TutorAssessment(BaseModel):
    responseClassification: ResponseClassification
    correctnessAssessment: CorrectnessAssessment
    reasoningEvidence: list[str] = Field(default_factory=list, max_length=8)
    correctReasoning: list[str] = Field(default_factory=list, max_length=8)
    incorrectReasoning: list[str] = Field(default_factory=list, max_length=8)
    misconception: Optional[str] = None
    missingKnowledge: list[str] = Field(default_factory=list, max_length=8)
    conceptualUnderstanding: UnderstandingLevelMetric
    proceduralUnderstanding: UnderstandingLevelMetric
    learnerStrengths: list[str] = Field(default_factory=list, max_length=8)
    recommendedTeachingStrategy: TeachingStrategy
    explanationMode: ExplanationMode
    nextSocraticQuestion: Optional[str] = None
    tutorMessage: str = Field(min_length=1)
    hintRecommendation: Literal["none", "hint_1", "hint_2", "hint_3", "hint_4"]
    solutionRecommendation: bool
    verifiedProgress: VerifiedProgress
    summaryDraft: Optional[AssessmentSummaryDraft] = None
    assessmentConfidence: float = Field(ge=0.0, le=1.0)
    groundingStatus: Literal["grounded", "ungrounded_redirect", "injection_blocked"]


class QuestionChecklist(BaseModel):
    hasInitialBounds: bool = False
    hasMidSequence: bool = False
    hasBoundaryUpdates: bool = False
    hasFinalOutcome: bool = False
    hasInspectedCount: bool = False


class CustomExecutionStep(BaseModel):
    stepNumber: int
    lineNumber: int
    headline: str
    explanation: str
    variables: dict[str, str | int | float] = Field(default_factory=dict)
    arrayValues: Optional[list[int]] = None
    activeIndices: list[int] = Field(default_factory=list)
    eliminatedIndices: list[int] = Field(default_factory=list)
    foundIndex: Optional[int] = None
    consoleOutput: Optional[str] = None


class CustomQuestionSpec(BaseModel):
    id: str
    title: str
    language: Literal["java", "concept"] = "java"
    code: str
    question: str
    conceptSummary: str
    checklistLabels: list[str]
    steps: list[CustomExecutionStep]
    finalOutput: str
    finalAnswerMarkdown: str


class CustomQuestionInput(BaseModel):
    title: Optional[str] = Field(default=None, max_length=140)
    code: str = Field(default="", max_length=6000)
    language: Literal["java", "concept"] = "java"
    question: str = Field(default="", max_length=2000)


class VisualizationState(BaseModel):
    low: int
    high: int
    mid: Optional[int] = None
    eliminatedIndices: list[int] = Field(default_factory=list)
    foundIndex: Optional[int] = None
    verifiedStepCount: int
    stageLabel: str
    solutionRevealed: bool


class UnderstandingSummary(BaseModel):
    label: OfficialUnderstandingLabel
    whyAssigned: str
    demonstratedUnderstanding: str
    observedGap: str
    nextStepRecommendation: str
    evidence: list[str]


class ConversationMessage(BaseModel):
    id: str
    role: Literal["tutor", "learner"]
    content: str
    turnNumber: int
    createdAt: str
    inputChannel: Optional[Literal["text", "control"]] = None
    actionTaken: Optional[TutorActionTaken] = None
    teachingStrategy: Optional[TeachingStrategy] = None
    explanationMode: Optional[ExplanationMode] = None
    providerMode: Optional[ProviderMode] = None
    providerModel: Optional[str] = None


class ReferenceIteration(BaseModel):
    iteration: int
    low: int
    high: int
    mid: int
    arrayMid: int
    decision: str
    nextLow: int
    nextHigh: int
    found: bool


class PracticeProblemSpec(BaseModel):
    id: str
    title: str
    difficulty: str
    array: list[int]
    target: int
    prompt: str
    requiredElements: list[str]
    iterations: list[ReferenceIteration]
    foundAtIndex: Optional[int] = None
    middleElementsInspected: int
    midSequence: list[int]
    searchSuccessful: bool
    referenceSolutionMarkdown: str


class TutorSessionState(BaseModel):
    runId: str
    problemIndex: int = 0
    problem: PracticeProblemSpec
    createdAt: str
    updatedAt: str
    turnCount: int
    hintCount: int
    clarificationUsed: bool
    status: Literal["active", "completed"]
    solutionRevealed: bool
    understandingLabel: Optional[OfficialUnderstandingLabel] = None
    summary: Optional[UnderstandingSummary] = None
    messages: list[ConversationMessage]
    previousLearnerResponses: list[str]
    assessmentEvidence: list[str]
    misconceptionsObserved: list[str]
    teachingStrategiesUsed: list[TeachingStrategy]
    explanationModesUsed: list[ExplanationMode]
    verifiedProgress: VerifiedProgress
    checklist: QuestionChecklist = Field(default_factory=QuestionChecklist)
    customQuestion: Optional[CustomQuestionSpec] = None
    visualization: VisualizationState
    lastProviderMode: Optional[ProviderMode] = None
    lastProviderModel: Optional[str] = None


class TurnRequest(BaseModel):
    runId: str = Field(min_length=1, max_length=128)
    submissionId: str = Field(min_length=1, max_length=128)
    action: Literal["submit_response", "show_solution"] = "submit_response"
    message: str = Field(default="", max_length=4000)
    inputChannel: Literal["text", "control"] = "text"


class CreateSessionRequest(BaseModel):
    problemIndex: Optional[int] = Field(default=None, ge=0, le=100)
    customQuestion: Optional[CustomQuestionInput] = None


class ResetRequest(BaseModel):
    previousRunId: Optional[str] = Field(default=None, max_length=128)
    nextProblem: Optional[bool] = None
    problemIndex: Optional[int] = Field(default=None, ge=0, le=100)
    customQuestion: Optional[CustomQuestionInput] = None

