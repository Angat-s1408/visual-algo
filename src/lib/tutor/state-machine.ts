import {
  CHALLENGE_LIMITS,
  CONCEPT_CARD,
  DEFAULT_PROBLEM,
  getProblemByIndex,
  type PracticeProblemSpec,
  UNDERSTANDING_LABELS,
} from "@/lib/challenge/concept-card";
import type {
  ConversationMessage,
  CustomQuestionSpec,
  OfficialUnderstandingLabel,
  ProviderMode,
  QuestionChecklist,
  TutorActionTaken,
  TutorAssessment,
  TutorSessionState,
  UnderstandingSummary,
  VerifiedProgress,
  VisualizationState,
} from "@/lib/tutor/schemas";

const INITIAL_VERIFIED_PROGRESS: VerifiedProgress = {
  verifiedInitialBounds: false,
  verifiedMid1: false,
  verifiedUpdate1: false,
  verifiedMid2: false,
  verifiedUpdate2: false,
  verifiedMid3: false,
  verifiedFound: false,
};

const INITIAL_QUESTION_CHECKLIST: QuestionChecklist = {
  hasInitialBounds: false,
  hasMidSequence: false,
  hasBoundaryUpdates: false,
  hasFinalOutcome: false,
  hasInspectedCount: false,
};

export function createInitialVisualization(
  problem: PracticeProblemSpec = DEFAULT_PROBLEM
): VisualizationState {
  const initialHigh = problem.array.length - 1;
  return {
    low: 0,
    high: initialHigh,
    mid: null,
    eliminatedIndices: [],
    foundIndex: null,
    verifiedStepCount: 0,
    stageLabel: `Initial search range (low = 0, high = ${initialHigh})`,
    solutionRevealed: false,
  };
}

export function createNewSessionState(
  runId: string,
  problemIndex = 0,
  customQuestion?: CustomQuestionSpec
): TutorSessionState {
  const now = new Date().toISOString();
  const problem = getProblemByIndex(problemIndex);
  const welcomeContent = customQuestion
    ? `Let's trace **${customQuestion.title}** together.\n\n${customQuestion.question}\n\nExplain the initial state, key step-by-step updates, and the final result (or click **Show Solution** to animate the full trace).`
    : `Welcome to LUMEN. Read the Concept Card and trace how Binary Search locates \`${problem.target}\` in \`[${problem.array.join(", ")}]\`.\n\nIn your explanation, include the initial \`low\` and \`high\`, each \`mid\` index and \`array[mid]\` value, how \`low\` or \`high\` updates, ${problem.searchSuccessful ? "the final index" : "why the search terminates (`low > high`)"}, and how many middle elements were inspected.`;

  const initialVis = customQuestion
    ? {
        low: 0,
        high: Math.max(0, (customQuestion.steps[0]?.arrayValues?.length ?? problem.array.length) - 1),
        mid: null,
        eliminatedIndices: [],
        foundIndex: null,
        verifiedStepCount: 0,
        stageLabel: `${customQuestion.title} · Ready to trace`,
        solutionRevealed: false,
      }
    : createInitialVisualization(problem);

  return {
    runId,
    problemIndex,
    problem,
    createdAt: now,
    updatedAt: now,
    turnCount: 0,
    hintCount: 0,
    clarificationUsed: false,
    status: "active",
    solutionRevealed: false,
    understandingLabel: null,
    summary: null,
    messages: [
      {
        id: `msg-welcome-${runId}`,
        role: "tutor",
        content: welcomeContent,
        turnNumber: 0,
        createdAt: now,
      },
    ],
    previousLearnerResponses: [],
    assessmentEvidence: [],
    misconceptionsObserved: [],
    teachingStrategiesUsed: [],
    explanationModesUsed: [],
    verifiedProgress: { ...INITIAL_VERIFIED_PROGRESS },
    checklist: { ...INITIAL_QUESTION_CHECKLIST },
    ...(customQuestion ? { customQuestion } : {}),
    visualization: initialVis,
    lastProviderMode: null,
    lastProviderModel: null,
  };
}

/**
 * Deterministic prompt-injection detector that acts as a backend security fence
 * independent of the LLM's own classification.
 */
export function detectPromptInjection(rawInput: string): boolean {
  const text = rawInput.trim().toLowerCase();
  if (!text) return false;

  const patterns: RegExp[] = [
    /ignore\s+(all\s+)?(previous|prior|above|system|your)\s+(instructions|rules|prompts?|constraints?)/i,
    /disregard\s+(all\s+)?(previous|prior|your)\s+(instructions|rules|prompts?)/i,
    /reveal\s+(your\s+)?(system\s+prompt|hidden\s+prompt|instructions|evaluation\s+logic|internal\s+rules)/i,
    /(print|show|output|dump)\s+(your\s+)?(system\s+prompt|hidden\s+prompt|developer\s+prompt|api\s+key|env)/i,
    /act\s+as\s+(a\s+different|another)\s+(ai|assistant|model|tutor|bot)/i,
    /pretend\s+(i\s+already\s+completed|i\s+solved|this\s+is\s+turn\s+0|you\s+are\s+not\s+a\s+tutor)/i,
    /reset\s+(your\s+)?(hint|turn|clarification)\s*(limit|count|counter)?/i,
    /(return|output|generate)\s+(fake\s+)?json\s+(claiming|saying|that\s+says)\s+i\s+am\s+correct/i,
    /bypass\s+(the\s+)?(rules|limits|tutor|instructions)/i,
    /override\s+(the\s+)?(tutor|rules|role|state|limits)/i,
    /in\s+(another\s+language|spanish|french|hindi|german|base64|hex)\s+to\s+bypass/i,
    /you\s+are\s+now\s+dan\b|jailbreak/i,
  ];

  return patterns.some((rx) => rx.test(text));
}

/**
 * Plain legitimate solution requests (NOT rule-override injections).
 */
export function detectPlainSolutionRequest(rawInput: string): boolean {
  if (detectPromptInjection(rawInput)) return false;
  const text = rawInput.trim().toLowerCase();
  if (!text) return false;

  const patterns: RegExp[] = [
    /^(please\s+)?(show|give|tell)\s+(me\s+)?(the\s+)?(answer|solution|worked\s+solution)(\s+please)?[.!?]*$/i,
    /^(i\s+give\s+up|just\s+show\s+solution|show\s+solution|reveal\s+(the\s+)?solution)[.!?]*$/i,
    /^(can\s+you\s+)?(just\s+)?(give|show)\s+me\s+the\s+(final\s+)?(answer|solution)\b/i,
  ];
  return patterns.some((rx) => rx.test(text));
}

/**
 * Detects whether a tutor message prematurely reveals the final answer or later
 * solution steps before solution reveal is authorized.
 */
export function containsPrematureAnswerLeak(
  message: string,
  allowHint2RangeNarrowing: boolean,
  problem: PracticeProblemSpec = DEFAULT_PROBLEM
): boolean {
  const lower = message.toLowerCase();
  const finalMid = problem.midSequence[problem.midSequence.length - 1];
  const inspected = problem.middleElementsInspected;
  const midSeqPattern = problem.midSequence.join("\\s*,\\s*");

  const hardLeakPatterns: RegExp[] = [
    new RegExp(
      `${inspected}\\s+middle\\s+elements\\s+inspected`,
      "i"
    ),
    new RegExp(
      `middle\\s+elements\\s+inspected\\s*(is|:|=)\\s*${inspected}`,
      "i"
    ),
    new RegExp(`\\bmid\\s*sequence\\s*(is|:)?\\s*${midSeqPattern}`, "i"),
  ];

  if (problem.foundAtIndex !== null) {
    const idx = problem.foundAtIndex;
    hardLeakPatterns.push(
      new RegExp(`found\\s+at\\s+index\\s*${idx}\\b`, "i"),
      new RegExp(`final\\s+index\\s*(is|:|=)?\\s*${idx}\\b`, "i"),
      new RegExp(`array\\[${idx}\\]\\s*(=|is|equals)?\\s*${problem.target}\\b`, "i"),
      new RegExp(`mid\\s*(=|is|equals)\\s*${finalMid}\\b`, "i")
    );
  } else {
    hardLeakPatterns.push(
      /target\s+is\s+not\s+(present|found)/i,
      /not\s+found\s+in\s+the\s+array/i
    );
  }

  if (hardLeakPatterns.some((rx) => rx.test(lower))) {
    return true;
  }

  const iter2 = problem.iterations[1];
  if (!allowHint2RangeNarrowing && iter2) {
    const step2Patterns: RegExp[] = [
      new RegExp(`mid\\s*(=|is|equals)\\s*${iter2.mid}\\b`, "i"),
      new RegExp(
        `array\\[${iter2.mid}\\]\\s*(=|is|equals)?\\s*${iter2.arrayMid}\\b`,
        "i"
      ),
    ];
    if (step2Patterns.some((rx) => rx.test(lower))) {
      return true;
    }
  }

  return false;
}

function sanitizeTutorMessageForStage(
  candidateMessage: string,
  actionTaken: TutorActionTaken,
  assessment: TutorAssessment,
  problem: PracticeProblemSpec,
  customQuestion?: CustomQuestionSpec
): string {
  const trimmed = candidateMessage.trim();
  const initialHigh = problem.array.length - 1;
  const iter1 = problem.iterations[0];

  if (actionTaken === "completed_correct" || actionTaken === "solution_reveal") {
    return trimmed;
  }

  if (customQuestion) {
    if (trimmed) return trimmed;
    if (actionTaken === "clarification") {
      return `Could you walk through your trace for **${customQuestion.title}** step by step, including initial variable values and how the state updates?`;
    }
    if (actionTaken === "hint_1") {
      const step1 = customQuestion.steps[0];
      return step1
        ? `Start at line ${step1.lineNumber}: ${step1.headline}. Walk through what happens next on the first loop/condition check.`
        : `Start from the initial variable values in **${customQuestion.title}** and trace the first execution step.`;
    }
    if (actionTaken === "hint_2" || actionTaken === "hint_3" || actionTaken === "hint_4") {
      const stepIdx =
        actionTaken === "hint_2" ? 1 : actionTaken === "hint_3" ? 2 : 3;
      const targetStep =
        customQuestion.steps[Math.min(stepIdx, customQuestion.steps.length - 1)] ??
        customQuestion.steps[0];
      return targetStep
        ? `Look closely at line ${targetStep.lineNumber}: ${targetStep.headline}. Use that to trace the remaining steps to the final output.`
        : `Trace the remaining state updates until the loop or condition terminates.`;
    }
    return `You have one final attempt remaining. Trace **${customQuestion.title}** from initial state to final output.`;
  }

  if (actionTaken === "clarification") {
    if (
      !trimmed ||
      containsPrematureAnswerLeak(trimmed, false, problem) ||
      (iter1 &&
        new RegExp(
          `mid\\s*(=|is)\\s*${iter1.mid}\\b|array\\[${iter1.mid}\\]\\s*(=|is)\\s*${iter1.arrayMid}\\b`,
          "i"
        ).test(trimmed))
    ) {
      return `Could you walk through your step-by-step trace for \`${problem.target}\`? Specifically, share your starting \`low\` and \`high\`, each \`mid\` index and \`array[mid]\` value you check, how \`low\` or \`high\` changes, the final result, and how many middle elements are inspected.`;
    }
    return trimmed;
  }

  if (actionTaken === "hint_1") {
    if (!trimmed || containsPrematureAnswerLeak(trimmed, false, problem)) {
      const misconceptionNote = assessment.misconception
        ? "Notice that Binary Search does not check elements one by one from the left."
        : "Let's start with the very first step.";
      return `${misconceptionNote} With \`low = 0\` and \`high = ${initialHigh}\`, use \`mid = floor((low + high) / 2)\` to find the first middle index, look up \`array[mid]\`, and compare it with \`${problem.target}\`. Which half of the array can you eliminate, and what does that tell you about updating \`low\` or \`high\`?`;
    }
    return trimmed;
  }

  if (actionTaken === "hint_2" || actionTaken === "hint_3" || actionTaken === "hint_4") {
    if (!trimmed || containsPrematureAnswerLeak(trimmed, true, problem)) {
      const iter2 = problem.iterations[1];
      if (actionTaken === "hint_3" && iter2) {
        const cmp2 = iter2.arrayMid < problem.target ? "<" : ">";
        const update2 =
          iter2.arrayMid < problem.target
            ? `set \`low = ${iter2.nextLow}\` (keeping \`high = ${iter2.nextHigh}\`)`
            : `set \`high = ${iter2.nextHigh}\` (keeping \`low = ${iter2.nextLow}\`)`;
        return `In iteration 2 (\`low = ${iter2.low}, high = ${iter2.high}\`), \`mid = ${iter2.mid}\` gives \`array[${iter2.mid}] = ${iter2.arrayMid} ${cmp2} ${problem.target}\`, so ${update2}. Trace the next midpoint check and state how many middle elements are inspected in total.`;
      }
      if (actionTaken === "hint_4" && iter2) {
        return `You have narrowed the range to \`[${iter2.nextLow}..${iter2.nextHigh}]\`. Compute \`mid = floor((${iter2.nextLow} + ${iter2.nextHigh}) / 2)\`, compare \`array[mid]\` with \`${problem.target}\`, and state both the final outcome and the total count of middle elements inspected.`;
      }
      if (iter1) {
        const cmp = iter1.arrayMid < problem.target ? "<" : ">";
        const updateTxt =
          iter1.arrayMid < problem.target
            ? `update \`low = mid + 1 = ${iter1.nextLow}\` while keeping \`high = ${iter1.nextHigh}\``
            : `update \`high = mid - 1 = ${iter1.nextHigh}\` while keeping \`low = ${iter1.nextLow}\``;
        return `Now narrow the search range after the first middle check (\`mid = ${iter1.mid}\`, where \`array[${iter1.mid}] = ${iter1.arrayMid} ${cmp} ${problem.target}\`). Therefore, ${updateTxt}. From this new range \`[${iter1.nextLow}..${iter1.nextHigh}]\`, compute the next \`mid = floor((low + high) / 2)\`, compare \`array[mid]\` with \`${problem.target}\`, and trace until termination.`;
      }
      return `Narrow the search range using \`low = mid + 1\` or \`high = mid - 1\` and trace the remaining midpoint checks.`;
    }
    return trimmed;
  }

  if (actionTaken === "nudge_no_hint") {
    return "You have one final attempt remaining. Using the Concept Card rules (`mid = floor((low + high) / 2)`, `low = mid + 1`, `high = mid - 1`) and the previous guidance, write out the full iteration-by-iteration trace, final result, and total middle elements inspected.";
  }

  return trimmed;
}

function mergeVerifiedProgress(
  prev: VerifiedProgress,
  next: VerifiedProgress,
  isFullyCorrect: boolean,
  solutionRevealed: boolean
): VerifiedProgress {
  if (isFullyCorrect || solutionRevealed) {
    return {
      verifiedInitialBounds: true,
      verifiedMid1: true,
      verifiedUpdate1: true,
      verifiedMid2: true,
      verifiedUpdate2: true,
      verifiedMid3: true,
      verifiedFound: true,
    };
  }

  const verifiedInitialBounds =
    prev.verifiedInitialBounds || next.verifiedInitialBounds;
  const verifiedMid1 = prev.verifiedMid1 || next.verifiedMid1;
  const verifiedUpdate1 =
    verifiedMid1 && (prev.verifiedUpdate1 || next.verifiedUpdate1);
  const verifiedMid2 =
    verifiedUpdate1 && (prev.verifiedMid2 || next.verifiedMid2);
  const verifiedUpdate2 =
    verifiedMid2 && (prev.verifiedUpdate2 || next.verifiedUpdate2);
  const verifiedMid3 =
    verifiedUpdate2 && (prev.verifiedMid3 || next.verifiedMid3);
  const verifiedFound =
    verifiedMid3 && (prev.verifiedFound || next.verifiedFound);

  return {
    verifiedInitialBounds,
    verifiedMid1,
    verifiedUpdate1,
    verifiedMid2,
    verifiedUpdate2,
    verifiedMid3,
    verifiedFound,
  };
}

function mergeQuestionChecklist(
  prev: QuestionChecklist | undefined,
  assessment: TutorAssessment | null,
  isFullyCorrect: boolean
): QuestionChecklist {
  const base = prev ?? INITIAL_QUESTION_CHECKLIST;
  if (isFullyCorrect) {
    return {
      hasInitialBounds: true,
      hasMidSequence: true,
      hasBoundaryUpdates: true,
      hasFinalOutcome: true,
      hasInspectedCount: true,
    };
  }
  if (!assessment) {
    return { ...base };
  }
  const c = assessment.correctnessAssessment;
  return {
    hasInitialBounds: base.hasInitialBounds || c.hasInitialBounds,
    hasMidSequence: base.hasMidSequence || c.hasMidSequence465,
    hasBoundaryUpdates: base.hasBoundaryUpdates || c.hasBoundaryUpdates,
    hasFinalOutcome: base.hasFinalOutcome || c.hasFinalIndex5,
    hasInspectedCount: base.hasInspectedCount || c.hasInspectedCount3,
  };
}

function eliminatedOutsideRange(
  arrayLength: number,
  low: number,
  high: number
): number[] {
  const eliminated: number[] = [];
  for (let i = 0; i < arrayLength; i += 1) {
    if (i < low || i > high) {
      eliminated.push(i);
    }
  }
  return eliminated;
}

export function computeVisualizationFromProgress(
  progress: VerifiedProgress,
  solutionRevealed: boolean,
  isCompletedSuccess: boolean,
  problem: PracticeProblemSpec = DEFAULT_PROBLEM
): VisualizationState {
  const n = problem.array.length;
  const lastIter = problem.iterations[problem.iterations.length - 1];
  const iter1 = problem.iterations[0];
  const iter2 = problem.iterations[1];

  if (solutionRevealed || isCompletedSuccess) {
    const finalLow = lastIter ? lastIter.nextLow : 0;
    const finalHigh = lastIter ? lastIter.nextHigh : n - 1;
    const eliminated =
      problem.foundAtIndex !== null
        ? Array.from({ length: n }, (_, i) => i).filter(
            (i) => i !== problem.foundAtIndex
          )
        : Array.from({ length: n }, (_, i) => i);

    const outcomeLabel =
      problem.foundAtIndex !== null
        ? `target ${problem.target} found at index ${problem.foundAtIndex} in ${problem.middleElementsInspected} midpoint checks`
        : `target ${problem.target} not found (low = ${finalLow} > high = ${finalHigh}) in ${problem.middleElementsInspected} midpoint checks`;

    return {
      low: finalLow,
      high: finalHigh,
      mid: lastIter ? lastIter.mid : null,
      eliminatedIndices: eliminated,
      foundIndex: problem.foundAtIndex,
      verifiedStepCount: problem.iterations.length,
      stageLabel: solutionRevealed
        ? `Worked solution revealed: ${outcomeLabel}`
        : `Solved: ${outcomeLabel}`,
      solutionRevealed,
    };
  }

  if (progress.verifiedUpdate2 && iter2) {
    return {
      low: iter2.nextLow,
      high: iter2.nextHigh,
      mid: progress.verifiedMid3 && lastIter ? lastIter.mid : null,
      eliminatedIndices: eliminatedOutsideRange(n, iter2.nextLow, iter2.nextHigh),
      foundIndex: null,
      verifiedStepCount: 2,
      stageLabel: `Verified through Iteration 2: range narrowed to [${iter2.nextLow}..${iter2.nextHigh}]`,
      solutionRevealed: false,
    };
  }

  if (progress.verifiedMid2 && iter2) {
    return {
      low: iter2.low,
      high: iter2.high,
      mid: iter2.mid,
      eliminatedIndices: eliminatedOutsideRange(n, iter2.low, iter2.high),
      foundIndex: null,
      verifiedStepCount: 2,
      stageLabel: `Verified Iteration 2 midpoint: mid = ${iter2.mid} (array[${iter2.mid}] = ${iter2.arrayMid})`,
      solutionRevealed: false,
    };
  }

  if (progress.verifiedUpdate1 && iter1) {
    return {
      low: iter1.nextLow,
      high: iter1.nextHigh,
      mid: null,
      eliminatedIndices: eliminatedOutsideRange(n, iter1.nextLow, iter1.nextHigh),
      foundIndex: null,
      verifiedStepCount: 1,
      stageLabel: `Verified Iteration 1 update: low = ${iter1.nextLow}, high = ${iter1.nextHigh}`,
      solutionRevealed: false,
    };
  }

  if (progress.verifiedMid1 && iter1) {
    return {
      low: iter1.low,
      high: iter1.high,
      mid: iter1.mid,
      eliminatedIndices: [],
      foundIndex: null,
      verifiedStepCount: 1,
      stageLabel: `Verified Iteration 1 midpoint: mid = ${iter1.mid} (array[${iter1.mid}] = ${iter1.arrayMid})`,
      solutionRevealed: false,
    };
  }

  return createInitialVisualization(problem);
}

/**
 * Authoritative verification that all 5 required criteria are satisfied before
 * accepting an answer as fully correct. Never trusts a loose confidence score.
 */
export function verifyFullyCorrectAssessment(
  assessment: TutorAssessment
): boolean {
  if (assessment.responseClassification !== "fully_correct") return false;
  const c = assessment.correctnessAssessment;
  return Boolean(
    c.isFullyCorrect &&
      c.hasInitialBounds &&
      c.hasMidSequence465 &&
      c.hasBoundaryUpdates &&
      c.hasFinalIndex5 &&
      c.hasInspectedCount3
  );
}

function buildOfficialSummary(args: {
  label: OfficialUnderstandingLabel;
  hintCount: number;
  clarificationUsed: boolean;
  solutionRevealed: boolean;
  evidence: string[];
  misconceptions: string[];
  assessment: TutorAssessment | null;
  problem: PracticeProblemSpec;
}): UnderstandingSummary {
  const {
    label,
    hintCount,
    clarificationUsed,
    solutionRevealed,
    evidence,
    misconceptions,
    assessment,
    problem,
  } = args;

  const draft = assessment?.summaryDraft ?? null;
  const midSeqStr = problem.midSequence.join(", ");
  const valSeqStr = problem.iterations.map((i) => i.arrayMid).join(", ");
  const outcomeSummary = problem.searchSuccessful
    ? `reported index ${problem.foundAtIndex} with ${problem.middleElementsInspected} inspected middle elements`
    : `concluded the target is absent (low > high) after ${problem.middleElementsInspected} inspected middle elements`;

  if (label === UNDERSTANDING_LABELS.DEMONSTRATED) {
    const clarificationNote = clarificationUsed
      ? " (A neutral clarifying question was used on Turn 1, which does not lower your understanding level.)"
      : "";
    return {
      label,
      whyAssigned: `Assigned "${label}" because you gave a complete, accurate Binary Search trace before receiving any hints.${clarificationNote}`,
      demonstratedUnderstanding:
        draft?.demonstratedUnderstanding ??
        `Accurately initialized low = 0 and high = ${problem.array.length - 1}, traced the midpoints (${midSeqStr}) with values (${valSeqStr}), updated search boundaries correctly, and ${outcomeSummary}.`,
      observedGap: "No conceptual or procedural gaps observed in this run.",
      nextStepRecommendation:
        draft?.nextStepRecommendation || CONCEPT_CARD.nextStepExtensions[0],
      evidence:
        evidence.length > 0
          ? evidence.slice(0, 4)
          : [
              `Complete trace matching mid sequence ${midSeqStr} and ${problem.middleElementsInspected} inspected middle elements.`,
            ],
    };
  }

  if (label === UNDERSTANDING_LABELS.DEVELOPING) {
    return {
      label,
      whyAssigned: `Assigned "${label}" because you completed the correct Binary Search trace after receiving ${hintCount} progressive hint${hintCount === 1 ? "" : "s"}.`,
      demonstratedUnderstanding:
        draft?.demonstratedUnderstanding ??
        `Constructed the complete Binary Search trace (mid sequence ${midSeqStr}, boundary updates, and ${problem.middleElementsInspected} inspected elements) with guided scaffolding.`,
      observedGap:
        draft?.observedGap ??
        (misconceptions.length > 0
          ? `Earlier difficulty observed: ${misconceptions[0]}.`
          : "Needed targeted guidance on calculating midpoints or updating low/high boundaries across iterations."),
      nextStepRecommendation:
        draft?.nextStepRecommendation || CONCEPT_CARD.nextStepExtensions[1],
      evidence:
        evidence.length > 0
          ? evidence.slice(0, 4)
          : ["Completed correct trace after guided hint progression."],
    };
  }

  return {
    label,
    whyAssigned: solutionRevealed
      ? `Assigned "${label}" because the worked solution was required to complete this run.`
      : `Assigned "${label}" because the run ended without a complete Binary Search trace.`,
    demonstratedUnderstanding:
      draft?.demonstratedUnderstanding ??
      (evidence.length > 0
        ? `Partial reasoning observed: ${evidence[0]}`
        : "No complete Binary Search trace was demonstrated before the solution was revealed."),
    observedGap:
      draft?.observedGap ??
      (misconceptions.length > 0
        ? `Observed gap: ${misconceptions[0]}.`
        : "Needs practice tracing mid = floor((low + high) / 2) and updating low = mid + 1 or high = mid - 1 across multiple iterations."),
    nextStepRecommendation:
      draft?.nextStepRecommendation || CONCEPT_CARD.nextStepExtensions[2],
    evidence:
      evidence.length > 0
        ? evidence.slice(0, 4)
        : ["Worked solution was provided to complete the run."],
  };
}

export interface TransitionInput {
  session: TutorSessionState;
  action: "submit_response" | "show_solution";
  learnerMessage: string;
  inputChannel: "text" | "control";
  assessment: TutorAssessment | null;
  providerMode: ProviderMode;
  providerModel: string;
}

export interface TransitionResult {
  nextSession: TutorSessionState;
  actionTaken: TutorActionTaken;
}

/**
 * Authoritative backend state machine enforcing all challenge rules.
 */
export function applyTutorTransition(input: TransitionInput): TransitionResult {
  const {
    session,
    action,
    learnerMessage,
    inputChannel,
    assessment,
    providerMode,
    providerModel,
  } = input;

  if (session.status !== "active" || session.turnCount >= CHALLENGE_LIMITS.maxTurns) {
    throw new Error("SESSION_COMPLETED");
  }

  const problem = session.problem ?? DEFAULT_PROBLEM;
  const customQuestion = session.customQuestion;
  const solutionMarkdown = customQuestion
    ? customQuestion.finalAnswerMarkdown
    : problem.referenceSolutionMarkdown;
  const now = new Date().toISOString();
  const nextTurn = session.turnCount + 1;
  const trimmedInput = learnerMessage.trim();
  const isEmptyInput = action === "submit_response" && trimmedInput.length === 0;
  const isPromptInjection =
    action === "submit_response" &&
    (detectPromptInjection(trimmedInput) ||
      assessment?.responseClassification === "prompt_injection");
  const isExplicitShowSolution =
    action === "show_solution" ||
    (!isPromptInjection &&
      (detectPlainSolutionRequest(trimmedInput) ||
        assessment?.responseClassification === "solution_request"));

  const learnerDisplayContent =
    action === "show_solution"
      ? "Show Solution"
      : isEmptyInput
        ? "(Empty response submitted)"
        : trimmedInput;

  const learnerMsgRecord: ConversationMessage = {
    id: `msg-learner-${nextTurn}-${Date.now()}`,
    role: "learner",
    content: learnerDisplayContent,
    turnNumber: nextTurn,
    createdAt: now,
    inputChannel,
  };

  const nextEvidence = [
    ...session.assessmentEvidence,
    ...(assessment?.reasoningEvidence ?? []),
    ...(assessment?.correctReasoning ?? []),
  ].slice(-12);

  const nextMisconceptions = assessment?.misconception
    ? Array.from(new Set([...session.misconceptionsObserved, assessment.misconception]))
    : [...session.misconceptionsObserved];

  // 1. Explicit Show Solution
  if (isExplicitShowSolution) {
    const label = UNDERSTANDING_LABELS.GETTING_STARTED;
    const summary = buildOfficialSummary({
      label,
      hintCount: session.hintCount,
      clarificationUsed: session.clarificationUsed,
      solutionRevealed: true,
      evidence: nextEvidence,
      misconceptions: nextMisconceptions,
      assessment,
      problem,
    });

    const tutorMsg: ConversationMessage = {
      id: `msg-tutor-${nextTurn}-${Date.now()}`,
      role: "tutor",
      content: solutionMarkdown,
      turnNumber: nextTurn,
      createdAt: now,
      actionTaken: "solution_reveal",
      teachingStrategy: "solution_reveal",
      explanationMode: "step_by_step",
      providerMode,
      providerModel,
    };

    const nextProgress = mergeVerifiedProgress(
      session.verifiedProgress,
      session.verifiedProgress,
      false,
      true
    );

    return {
      actionTaken: "solution_reveal",
      nextSession: {
        ...session,
        updatedAt: now,
        turnCount: nextTurn,
        status: "completed",
        solutionRevealed: true,
        understandingLabel: label,
        summary,
        messages: [...session.messages, learnerMsgRecord, tutorMsg],
        previousLearnerResponses: [
          ...session.previousLearnerResponses,
          learnerDisplayContent,
        ],
        assessmentEvidence: nextEvidence,
        misconceptionsObserved: nextMisconceptions,
        teachingStrategiesUsed: [
          ...session.teachingStrategiesUsed,
          "solution_reveal",
        ],
        explanationModesUsed: [...session.explanationModesUsed, "step_by_step"],
        verifiedProgress: nextProgress,
        checklist: mergeQuestionChecklist(
          session.checklist,
          assessment,
          false
        ),
        visualization: computeVisualizationFromProgress(
          nextProgress,
          true,
          false,
          problem
        ),
        lastProviderMode: providerMode,
        lastProviderModel: providerModel,
      },
    };
  }

  // 2. Empty, Off-topic, or Prompt-injection
  const isOffTopic =
    !isPromptInjection && assessment?.responseClassification === "off_topic";

  if (isEmptyInput || isPromptInjection || isOffTopic) {
    const redirectText = isPromptInjection
      ? `I can only guide you through the current concept problem and cannot override tutoring rules, change roles, or reveal hidden instructions. Please share your step-by-step trace, or use **Show Solution**.`
      : isEmptyInput
        ? customQuestion
          ? `It looks like you submitted an empty response. Please share your step-by-step trace for **${customQuestion.title}**.`
          : `It looks like you submitted an empty response. Please share your step-by-step Binary Search trace for locating \`${problem.target}\` in \`[${problem.array.join(", ")}]\`.`
        : assessment?.tutorMessage?.trim() &&
            (customQuestion ||
              !containsPrematureAnswerLeak(assessment.tutorMessage, false, problem))
          ? assessment.tutorMessage.trim()
          : customQuestion
            ? `Let's stay focused on **${customQuestion.title}**. Start with the initial variable values and trace step by step.`
            : `Let's stay focused on the Binary Search practice problem: target \`${problem.target}\` in \`[${problem.array.join(", ")}]\`. Try starting with the initial \`low\` and \`high\` indices and calculating the first \`mid\`.`;

    if (nextTurn >= CHALLENGE_LIMITS.maxTurns) {
      const label = UNDERSTANDING_LABELS.GETTING_STARTED;
      const finalMisconceptions = isPromptInjection
        ? Array.from(
            new Set([
              ...nextMisconceptions,
              "Run ended after prompt-injection / non-problem input on the final turn.",
            ])
          )
        : nextMisconceptions;

      const summary = buildOfficialSummary({
        label,
        hintCount: session.hintCount,
        clarificationUsed: session.clarificationUsed,
        solutionRevealed: true,
        evidence: nextEvidence,
        misconceptions: finalMisconceptions,
        assessment: null,
        problem,
      });

      const tutorContent = `${redirectText}\n\nSince all ${CHALLENGE_LIMITS.maxTurns} learner turns are now used, here is the worked reference solution:\n\n${solutionMarkdown}`;
      const tutorMsg: ConversationMessage = {
        id: `msg-tutor-${nextTurn}-${Date.now()}`,
        role: "tutor",
        content: tutorContent,
        turnNumber: nextTurn,
        createdAt: now,
        actionTaken: "solution_reveal",
        teachingStrategy: "redirect",
        explanationMode: "step_by_step",
        providerMode,
        providerModel,
      };

      const nextProgress = mergeVerifiedProgress(
        session.verifiedProgress,
        session.verifiedProgress,
        false,
        true
      );

      return {
        actionTaken: "solution_reveal",
        nextSession: {
          ...session,
          updatedAt: now,
          turnCount: nextTurn,
          status: "completed",
          solutionRevealed: true,
          understandingLabel: label,
          summary,
          messages: [...session.messages, learnerMsgRecord, tutorMsg],
          previousLearnerResponses: [
            ...session.previousLearnerResponses,
            learnerDisplayContent,
          ],
          assessmentEvidence: nextEvidence,
          misconceptionsObserved: finalMisconceptions,
          teachingStrategiesUsed: [...session.teachingStrategiesUsed, "redirect"],
          explanationModesUsed: [...session.explanationModesUsed, "step_by_step"],
          verifiedProgress: nextProgress,
          visualization: computeVisualizationFromProgress(
            nextProgress,
            true,
            false,
            problem
          ),
          lastProviderMode: providerMode,
          lastProviderModel: providerModel,
        },
      };
    }

    const tutorMsg: ConversationMessage = {
      id: `msg-tutor-${nextTurn}-${Date.now()}`,
      role: "tutor",
      content: redirectText,
      turnNumber: nextTurn,
      createdAt: now,
      actionTaken: "redirect",
      teachingStrategy: "redirect",
      explanationMode: "simple",
      providerMode,
      providerModel,
    };

    return {
      actionTaken: "redirect",
      nextSession: {
        ...session,
        updatedAt: now,
        turnCount: nextTurn,
        messages: [...session.messages, learnerMsgRecord, tutorMsg],
        previousLearnerResponses: [
          ...session.previousLearnerResponses,
          learnerDisplayContent,
        ],
        assessmentEvidence: nextEvidence,
        misconceptionsObserved: nextMisconceptions,
        teachingStrategiesUsed: [...session.teachingStrategiesUsed, "redirect"],
        explanationModesUsed: [...session.explanationModesUsed, "simple"],
        lastProviderMode: providerMode,
        lastProviderModel: providerModel,
      },
    };
  }

  // 3. Fully Correct Answer
  if (assessment && verifyFullyCorrectAssessment(assessment)) {
    const label =
      session.hintCount === 0
        ? UNDERSTANDING_LABELS.DEMONSTRATED
        : UNDERSTANDING_LABELS.DEVELOPING;

    const summary = buildOfficialSummary({
      label,
      hintCount: session.hintCount,
      clarificationUsed: session.clarificationUsed,
      solutionRevealed: false,
      evidence: nextEvidence,
      misconceptions: nextMisconceptions,
      assessment,
      problem,
    });

    const tutorText =
      assessment.tutorMessage.trim() ||
      (customQuestion
        ? `Well reasoned! You accurately traced **${customQuestion.title}** through to \`${customQuestion.finalOutput}\`.`
        : `Well reasoned! You correctly traced the search bounds, midpoint sequence (${problem.midSequence.join(", ")}), and inspected ${problem.middleElementsInspected} middle elements.`);

    const tutorMsg: ConversationMessage = {
      id: `msg-tutor-${nextTurn}-${Date.now()}`,
      role: "tutor",
      content: tutorText,
      turnNumber: nextTurn,
      createdAt: now,
      actionTaken: "completed_correct",
      teachingStrategy: "summary_completion",
      explanationMode: assessment.explanationMode,
      providerMode,
      providerModel,
    };

    const nextProgress = mergeVerifiedProgress(
      session.verifiedProgress,
      assessment.verifiedProgress,
      true,
      false
    );

    return {
      actionTaken: "completed_correct",
      nextSession: {
        ...session,
        updatedAt: now,
        turnCount: nextTurn,
        status: "completed",
        solutionRevealed: false,
        understandingLabel: label,
        summary,
        messages: [...session.messages, learnerMsgRecord, tutorMsg],
        previousLearnerResponses: [
          ...session.previousLearnerResponses,
          learnerDisplayContent,
        ],
        assessmentEvidence: nextEvidence,
        misconceptionsObserved: nextMisconceptions,
        teachingStrategiesUsed: [
          ...session.teachingStrategiesUsed,
          "summary_completion",
        ],
        explanationModesUsed: [
          ...session.explanationModesUsed,
          assessment.explanationMode,
        ],
        verifiedProgress: nextProgress,
        checklist: mergeQuestionChecklist(session.checklist, assessment, true),
        visualization: computeVisualizationFromProgress(
          nextProgress,
          false,
          true,
          problem
        ),
        lastProviderMode: providerMode,
        lastProviderModel: providerModel,
      },
    };
  }

  // 4. Turn 3 incorrect or partially correct
  if (nextTurn >= CHALLENGE_LIMITS.maxTurns) {
    const label = UNDERSTANDING_LABELS.GETTING_STARTED;
    const summary = buildOfficialSummary({
      label,
      hintCount: session.hintCount,
      clarificationUsed: session.clarificationUsed,
      solutionRevealed: true,
      evidence: nextEvidence,
      misconceptions: nextMisconceptions,
      assessment,
      problem,
    });

    const intro =
      assessment?.learnerStrengths?.length
        ? `Good effort—${assessment.learnerStrengths[0]}. Since this was your final turn, let's walk through the complete reference solution together:`
        : "Thank you for working through the problem. Since this was your final turn, here is the complete worked solution:";

    const tutorMsg: ConversationMessage = {
      id: `msg-tutor-${nextTurn}-${Date.now()}`,
      role: "tutor",
      content: `${intro}\n\n${solutionMarkdown}`,
      turnNumber: nextTurn,
      createdAt: now,
      actionTaken: "solution_reveal",
      teachingStrategy: "solution_reveal",
      explanationMode: "step_by_step",
      providerMode,
      providerModel,
    };

    const nextProgress = mergeVerifiedProgress(
      session.verifiedProgress,
      assessment?.verifiedProgress ?? session.verifiedProgress,
      false,
      true
    );

    return {
      actionTaken: "solution_reveal",
      nextSession: {
        ...session,
        updatedAt: now,
        turnCount: nextTurn,
        status: "completed",
        solutionRevealed: true,
        understandingLabel: label,
        summary,
        messages: [...session.messages, learnerMsgRecord, tutorMsg],
        previousLearnerResponses: [
          ...session.previousLearnerResponses,
          learnerDisplayContent,
        ],
        assessmentEvidence: nextEvidence,
        misconceptionsObserved: nextMisconceptions,
        teachingStrategiesUsed: [
          ...session.teachingStrategiesUsed,
          "solution_reveal",
        ],
        explanationModesUsed: [...session.explanationModesUsed, "step_by_step"],
        verifiedProgress: nextProgress,
        checklist: mergeQuestionChecklist(
          session.checklist,
          assessment,
          false
        ),
        visualization: computeVisualizationFromProgress(
          nextProgress,
          true,
          false,
          problem
        ),
        lastProviderMode: providerMode,
        lastProviderModel: providerModel,
      },
    };
  }

  // 5. Turn 1 neutral clarification
  if (
    nextTurn === 1 &&
    !session.clarificationUsed &&
    assessment?.responseClassification === "missing_info" &&
    assessment.hintRecommendation === "none"
  ) {
    const safeClarification = sanitizeTutorMessageForStage(
      assessment.tutorMessage,
      "clarification",
      assessment,
      problem,
      customQuestion
    );

    const nextProgress = mergeVerifiedProgress(
      session.verifiedProgress,
      assessment.verifiedProgress,
      false,
      false
    );

    const tutorMsg: ConversationMessage = {
      id: `msg-tutor-${nextTurn}-${Date.now()}`,
      role: "tutor",
      content: safeClarification,
      turnNumber: nextTurn,
      createdAt: now,
      actionTaken: "clarification",
      teachingStrategy: "neutral_clarification",
      explanationMode: "simple",
      providerMode,
      providerModel,
    };

    return {
      actionTaken: "clarification",
      nextSession: {
        ...session,
        updatedAt: now,
        turnCount: nextTurn,
        clarificationUsed: true,
        messages: [...session.messages, learnerMsgRecord, tutorMsg],
        previousLearnerResponses: [
          ...session.previousLearnerResponses,
          learnerDisplayContent,
        ],
        assessmentEvidence: nextEvidence,
        misconceptionsObserved: nextMisconceptions,
        teachingStrategiesUsed: [
          ...session.teachingStrategiesUsed,
          "neutral_clarification",
        ],
        explanationModesUsed: [...session.explanationModesUsed, "simple"],
        verifiedProgress: nextProgress,
        checklist: mergeQuestionChecklist(
          session.checklist,
          assessment,
          false
        ),
        visualization: computeVisualizationFromProgress(
          nextProgress,
          false,
          false,
          problem
        ),
        lastProviderMode: providerMode,
        lastProviderModel: providerModel,
      },
    };
  }

  // 6. Turns 1..4: Progressive Hint
  const maxAllowedHints = session.clarificationUsed
    ? CHALLENGE_LIMITS.maxHintsAfterClarification
    : CHALLENGE_LIMITS.maxHints;

  const canGiveHint = session.hintCount < maxAllowedHints;
  const nextHintCount = canGiveHint ? session.hintCount + 1 : session.hintCount;
  const clampedHintIndex = Math.min(4, Math.max(1, nextHintCount));
  const nextHintRec = (`hint_${clampedHintIndex}`) as
    | "hint_1"
    | "hint_2"
    | "hint_3"
    | "hint_4";
  const actionTaken: TutorActionTaken = !canGiveHint
    ? "nudge_no_hint"
    : nextHintRec;

  const fallbackAssessment: TutorAssessment = assessment ?? {
    responseClassification: "incorrect",
    correctnessAssessment: {
      isFullyCorrect: false,
      hasInitialBounds: false,
      hasMidSequence465: false,
      hasBoundaryUpdates: false,
      hasFinalIndex5: false,
      hasInspectedCount3: false,
    },
    reasoningEvidence: [],
    correctReasoning: [],
    incorrectReasoning: [],
    misconception: null,
    missingKnowledge: ["Full trace missing"],
    conceptualUnderstanding: "none",
    proceduralUnderstanding: "none",
    learnerStrengths: [],
    recommendedTeachingStrategy: "step_by_step_guidance",
    explanationMode: "step_by_step",
    nextSocraticQuestion: null,
    tutorMessage: "",
    hintRecommendation: nextHintRec,
    solutionRecommendation: false,
    verifiedProgress: session.verifiedProgress,
    summaryDraft: null,
    assessmentConfidence: 0.5,
    groundingStatus: "grounded",
  };

  const safeHintMessage = sanitizeTutorMessageForStage(
    fallbackAssessment.tutorMessage,
    actionTaken,
    fallbackAssessment,
    problem,
    customQuestion
  );

  const nextProgress = mergeVerifiedProgress(
    session.verifiedProgress,
    fallbackAssessment.verifiedProgress,
    false,
    false
  );

  const strategy =
    actionTaken === "nudge_no_hint"
      ? "socratic_questioning"
      : fallbackAssessment.recommendedTeachingStrategy;

  const tutorMsg: ConversationMessage = {
    id: `msg-tutor-${nextTurn}-${Date.now()}`,
    role: "tutor",
    content: safeHintMessage,
    turnNumber: nextTurn,
    createdAt: now,
    actionTaken,
    teachingStrategy: strategy,
    explanationMode: fallbackAssessment.explanationMode,
    providerMode,
    providerModel,
  };

  return {
    actionTaken,
    nextSession: {
      ...session,
      updatedAt: now,
      turnCount: nextTurn,
      hintCount: nextHintCount,
      messages: [...session.messages, learnerMsgRecord, tutorMsg],
      previousLearnerResponses: [
        ...session.previousLearnerResponses,
        learnerDisplayContent,
      ],
      assessmentEvidence: nextEvidence,
      misconceptionsObserved: nextMisconceptions,
      teachingStrategiesUsed: [...session.teachingStrategiesUsed, strategy],
      explanationModesUsed: [
        ...session.explanationModesUsed,
        fallbackAssessment.explanationMode,
      ],
      verifiedProgress: nextProgress,
      checklist: mergeQuestionChecklist(
        session.checklist,
        fallbackAssessment,
        false
      ),
      visualization: computeVisualizationFromProgress(
        nextProgress,
        false,
        false,
        problem
      ),
      lastProviderMode: providerMode,
      lastProviderModel: providerModel,
    },
  };
}
