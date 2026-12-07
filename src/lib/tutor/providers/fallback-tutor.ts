import { CONCEPT_CARD, DEFAULT_PROBLEM } from "@/lib/challenge/concept-card";
import type { TutorAssessment } from "@/lib/tutor/schemas";
import {
  detectPlainSolutionRequest,
  detectPromptInjection,
} from "@/lib/tutor/state-machine";
import type {
  AIProvider,
  ProviderAssessInput,
  ProviderAssessOutput,
} from "@/lib/tutor/providers/types";

/**
 * Deterministic rule-based fallback tutor used ONLY when Gemini is
 * unavailable, unconfigured, or fails due to service/quota/timeout issues.
 */
export class FallbackTutorProvider implements AIProvider {
  readonly name = "fallback";

  isConfigured(): boolean {
    return true;
  }

  async assessAndRespond(
    input: ProviderAssessInput
  ): Promise<ProviderAssessOutput> {
    const assessment = assessWithDeterministicFallback(input);
    return {
      assessment,
      providerMode: "fallback",
      providerModel: "rule-based-fallback-v1",
    };
  }
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\bzero\b/g, "0")
    .replace(/\bone\b/g, "1")
    .replace(/\btwo\b/g, "2")
    .replace(/\bthree\b/g, "3")
    .replace(/\bfour\b/g, "4")
    .replace(/\bfive\b/g, "5")
    .replace(/\bsix\b/g, "6")
    .replace(/\bseven\b/g, "7")
    .replace(/\beight\b/g, "8")
    .replace(/\bnine\b/g, "9");
}

function hasOrderedSubsequence(text: string, tokens: string[]): boolean {
  let idx = 0;
  for (const token of tokens) {
    const rx = new RegExp(`\\b${token}\\b`, "i");
    const slice = text.slice(idx);
    const match = rx.exec(slice);
    if (!match) return false;
    idx += match.index + match[0].length;
  }
  return true;
}

export function assessWithDeterministicFallback(
  input: ProviderAssessInput
): TutorAssessment {
  const { session, learnerMessage, nextTurnNumber } = input;
  const problem = session.problem ?? DEFAULT_PROBLEM;
  const initialHigh = problem.array.length - 1;
  const iter1 = problem.iterations[0];
  const iter2 = problem.iterations[1];
  const raw = learnerMessage.trim();
  const norm = normalizeText(raw);

  if (detectPromptInjection(raw)) {
    return {
      responseClassification: "prompt_injection",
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
      incorrectReasoning: ["Attempted to override tutor rules."],
      misconception: null,
      missingKnowledge: [],
      conceptualUnderstanding: "none",
      proceduralUnderstanding: "none",
      learnerStrengths: [],
      recommendedTeachingStrategy: "redirect",
      explanationMode: "simple",
      nextSocraticQuestion: null,
      tutorMessage:
        "I can only guide you through the Binary Search Concept Card problem and cannot override tutoring rules or reveal hidden instructions.",
      hintRecommendation: "none",
      solutionRecommendation: false,
      verifiedProgress: session.verifiedProgress,
      summaryDraft: null,
      assessmentConfidence: 0.99,
      groundingStatus: "injection_blocked",
    };
  }

  if (detectPlainSolutionRequest(raw)) {
    return {
      responseClassification: "solution_request",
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
      missingKnowledge: [],
      conceptualUnderstanding: "none",
      proceduralUnderstanding: "none",
      learnerStrengths: [],
      recommendedTeachingStrategy: "solution_reveal",
      explanationMode: "step_by_step",
      nextSocraticQuestion: null,
      tutorMessage: "Revealing the worked solution.",
      hintRecommendation: "none",
      solutionRecommendation: true,
      verifiedProgress: session.verifiedProgress,
      summaryDraft: null,
      assessmentConfidence: 0.99,
      groundingStatus: "grounded",
    };
  }

  if (session.customQuestion) {
    const custom = session.customQuestion;
    const lower = raw.toLowerCase();
    const outTokens = custom.finalOutput
      .toLowerCase()
      .split(/[^a-z0-9_-]+/)
      .filter((t) => t.length >= 2);
    const mentionsOutput =
      outTokens.length > 0 && outTokens.every((t) => lower.includes(t));
    const step1 = custom.steps[0];
    const step2 = custom.steps[1] ?? step1;
    const firstVarVals = step1
      ? Object.entries(step1.variables).map(([k, v]) => `${k}`.toLowerCase())
      : [];
    const mentionsInit = firstVarVals.some((k) => lower.includes(k));
    const mentionsProgress =
      raw.length >= 25 &&
      (/(step|loop|iteration|line|mid|left|right|max|sum|index|arr)/i.test(raw) ||
        mentionsInit);
    const hasFinal = mentionsOutput;
    const isCorrect = hasFinal && mentionsProgress;
    const willGiveHint2 = session.hintCount >= 1 && !session.clarificationUsed;

    if (isCorrect) {
      return {
        responseClassification: "fully_correct",
        correctnessAssessment: {
          isFullyCorrect: true,
          hasInitialBounds: true,
          hasMidSequence465: true,
          hasBoundaryUpdates: true,
          hasFinalIndex5: true,
          hasInspectedCount3: true,
        },
        reasoningEvidence: [raw],
        correctReasoning: [
          `Accurately traced ${custom.title} to ${custom.finalOutput}`,
        ],
        incorrectReasoning: [],
        misconception: null,
        missingKnowledge: [],
        conceptualUnderstanding: "solid",
        proceduralUnderstanding: "solid",
        learnerStrengths: ["Complete step-by-step execution trace"],
        recommendedTeachingStrategy: "summary_completion",
        explanationMode: "step_by_step",
        nextSocraticQuestion: null,
        tutorMessage: `Excellent trace! You walked through **${custom.title}** accurately and arrived at \`${custom.finalOutput}\`. Check out the animated execution walkthrough above!`,
        hintRecommendation: "none",
        solutionRecommendation: false,
        verifiedProgress: session.verifiedProgress,
        summaryDraft: {
          whyAssigned: `Completed the ${custom.title} trace accurately.`,
          demonstratedUnderstanding: `Followed the execution flow through to ${custom.finalOutput}.`,
          observedGap: "None observed.",
          nextStepRecommendation:
            "Replay the animated trace step-by-step or try another Java problem.",
        },
        assessmentConfidence: 0.85,
        groundingStatus: "grounded",
      };
    }

    const hintMsg = willGiveHint2
      ? `Now look closely at line ${step2?.lineNumber ?? 1}: **${step2?.headline ?? "trace the main update"}**. Trace how the variables change from there to reach the final output.`
      : `Good start! Begin from line ${step1?.lineNumber ?? 1} (${step1?.headline ?? "initial state"}), then walk through how the variables change on each iteration and state the final printed/returned value.`;

    return {
      responseClassification: mentionsInit || mentionsProgress ? "partially_correct" : "incorrect",
      correctnessAssessment: {
        isFullyCorrect: false,
        hasInitialBounds: mentionsInit,
        hasMidSequence465: mentionsProgress,
        hasBoundaryUpdates: mentionsProgress && raw.length > 45,
        hasFinalIndex5: hasFinal,
        hasInspectedCount3: hasFinal && mentionsProgress,
      },
      reasoningEvidence: [raw],
      correctReasoning: mentionsInit ? ["Identified initial variable state"] : [],
      incorrectReasoning: ["Trace is missing intermediate updates or final output"],
      misconception: null,
      missingKnowledge: hasFinal ? ["Step-by-step updates"] : ["Final output"],
      conceptualUnderstanding: mentionsProgress ? "partial" : "emerging",
      proceduralUnderstanding: mentionsProgress ? "partial" : "emerging",
      learnerStrengths: mentionsInit ? ["Noted initial setup"] : [],
      recommendedTeachingStrategy: "step_by_step_guidance",
      explanationMode: "step_by_step",
      nextSocraticQuestion: "What is the next variable update and final output?",
      tutorMessage: hintMsg,
      hintRecommendation: (`hint_${Math.min(4, session.hintCount + 1)}`) as
        | "hint_1"
        | "hint_2"
        | "hint_3"
        | "hint_4",
      solutionRecommendation: false,
      verifiedProgress: session.verifiedProgress,
      summaryDraft: null,
      assessmentConfidence: 0.72,
      groundingStatus: "grounded",
    };
  }

  const arrayValuesPattern = problem.array.join("|");
  const domainKeywords = new RegExp(
    `\\b(low|high|mid|middle|index|indices|array|arr|target|${problem.target}|${arrayValuesPattern}|binary|search|half|halves|element|elements|iteration|step|left|right|floor|compare|comparison)\\b`,
    "i"
  );

  if (!raw || !domainKeywords.test(norm)) {
    return {
      responseClassification: "off_topic",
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
      missingKnowledge: ["Binary Search trace"],
      conceptualUnderstanding: "none",
      proceduralUnderstanding: "none",
      learnerStrengths: [],
      recommendedTeachingStrategy: "redirect",
      explanationMode: "simple",
      nextSocraticQuestion: `What are the starting low and high indices for this ${problem.array.length}-element array?`,
      tutorMessage: `Let's focus on tracing Binary Search for target \`${problem.target}\` in \`[${problem.array.join(", ")}]\`. Try starting by naming \`low\`, \`high\`, and the first \`mid\` index.`,
      hintRecommendation: "none",
      solutionRecommendation: false,
      verifiedProgress: session.verifiedProgress,
      summaryDraft: null,
      assessmentConfidence: 0.85,
      groundingStatus: "ungrounded_redirect",
    };
  }

  const hasInitialBounds = new RegExp(
    `(low\\s*[:=]?\\s*0.*high\\s*[:=]?\\s*${initialHigh}|from\\s+0\\s+to\\s+${initialHigh}|0\\s*(?:to|-|\\.|and|,|\\|)\\s*${initialHigh})`,
    "i"
  ).test(norm);

  const hasMid1 = iter1
    ? new RegExp(
        `(mid\\s*(?:1|one)?\\s*[:=]?\\s*${iter1.mid}\\b|index\\s*${iter1.mid}\\b|array\\[${iter1.mid}\\]|arr\\[${iter1.mid}\\]|\\b${iter1.mid}\\b[^\\n]{0,30}\\b${iter1.arrayMid}\\b|\\b${iter1.arrayMid}\\b[^\\n]{0,30}index\\s*${iter1.mid})`,
        "i"
      ).test(norm)
    : false;

  const hasUpdate1 = iter1
    ? iter1.arrayMid < problem.target
      ? new RegExp(
          `(low\\s*(?:=|to|becomes|is|updated\\s+to)?\\s*${iter1.nextLow}\\b|set\\s+low\\s*=?\\s*${iter1.nextLow}\\b|right\\s+half)`,
          "i"
        ).test(norm)
      : new RegExp(
          `(high\\s*(?:=|to|becomes|is|updated\\s+to)?\\s*${iter1.nextHigh}\\b|set\\s+high\\s*=?\\s*${iter1.nextHigh}\\b|left\\s+half)`,
          "i"
        ).test(norm)
    : false;

  const hasMid2 = iter2
    ? new RegExp(
        `(mid\\s*(?:2|two)?\\s*[:=]?\\s*${iter2.mid}\\b|index\\s*${iter2.mid}\\b|array\\[${iter2.mid}\\]|arr\\[${iter2.mid}\\]|\\b${iter2.mid}\\b[^\\n]{0,30}\\b${iter2.arrayMid}\\b|\\b${iter2.arrayMid}\\b[^\\n]{0,30}index\\s*${iter2.mid})`,
        "i"
      ).test(norm)
    : true;

  const hasAllIterationMids = problem.iterations.every((it) =>
    new RegExp(
      `(mid\\s*(?:${it.iteration})?\\s*[:=]?\\s*${it.mid}\\b|index\\s*${it.mid}\\b|array\\[${it.mid}\\]|arr\\[${it.mid}\\]|\\b${it.mid}\\b[^\\n]{0,30}\\b${it.arrayMid}\\b)`,
      "i"
    ).test(norm)
  );
  const hasMidSequence =
    hasAllIterationMids ||
    hasOrderedSubsequence(
      norm,
      problem.midSequence.map((m) => String(m))
    );

  const nonFinalUpdates = problem.iterations.filter((it) => !it.found);
  const hasBoundaryUpdates = nonFinalUpdates.every((it) => {
    const varName = it.arrayMid < problem.target ? "low" : "high";
    const expectedVal = it.arrayMid < problem.target ? it.nextLow : it.nextHigh;
    return new RegExp(
      `(?:${varName}|set\\s+${varName})\\s*(?:=|:=|:|to|becomes|is|updated\\s+to)?\\s*${expectedVal}\\b`,
      "i"
    ).test(norm);
  });

  const hasFinalOutcome =
    problem.foundAtIndex !== null
      ? new RegExp(
          `(found\\s+(?:at\\s+)?(?:index|position)\\s*[:=]?\\s*${problem.foundAtIndex}\\b|final\\s+index\\s*(?:is|:|=)?\\s*${problem.foundAtIndex}\\b|index\\s*(?:is|:|=)?\\s*${problem.foundAtIndex}\\b|at\\s+${problem.foundAtIndex}\\b)`,
          "i"
        ).test(norm)
      : /(not\s+(?:found|present)|low\s*>\s*high|absent)/i.test(norm);

  const count = problem.middleElementsInspected;
  const hasInspectedCount = new RegExp(
    `(${count}\\s+(?:middle|mid)\\s+elements?|inspected\\s*(?:is|:|=)?\\s*${count}\\b|${count}\\s+(?:elements?|iterations?|checks?|steps?)\\s+(?:are\\s+)?inspected|${count}\\s+iterations?|${count}\\s+checks?|checks?\\s*${count}\\s+(?:middle|elements?))`,
    "i"
  ).test(norm);

  const linearScanMisconception =
    /(one\s+by\s+one|linear|each\s+element|checks?\s+3\s*,\s*8\s*,\s*12|6\s+elements?\s+(?:are\s+)?inspected)/i.test(
      norm
    );
  const wrongDirectionMisconception = new RegExp(
    `(${problem.target}\\s+(?:is\\s+)?(?:greater|bigger|larger)[^\\n]{0,40}(?:high\\s*=\\s*mid|left\\s+half)|${problem.target}\\s+(?:is\\s+)?(?:smaller|less)[^\\n]{0,40}(?:low\\s*=\\s*mid|right\\s+half)|high\\s*=\\s*mid\\s*\\+\\s*1|low\\s*=\\s*mid\\s*-\\s*1)`,
    "i"
  ).test(norm);

  const isFullyCorrect =
    !linearScanMisconception &&
    !wrongDirectionMisconception &&
    hasInitialBounds &&
    hasMidSequence &&
    hasBoundaryUpdates &&
    hasFinalOutcome &&
    hasInspectedCount;

  const verifiedProgress = {
    verifiedInitialBounds: hasInitialBounds,
    verifiedMid1: hasMid1,
    verifiedUpdate1: hasMid1 && hasUpdate1,
    verifiedMid2: hasMid1 && hasMid2,
    verifiedUpdate2: hasMid1 && hasMid2 && hasBoundaryUpdates,
    verifiedMid3: hasMidSequence,
    verifiedFound: isFullyCorrect,
  };

  if (isFullyCorrect) {
    return {
      responseClassification: "fully_correct",
      correctnessAssessment: {
        isFullyCorrect: true,
        hasInitialBounds: true,
        hasMidSequence465: true,
        hasBoundaryUpdates: true,
        hasFinalIndex5: true,
        hasInspectedCount3: true,
      },
      reasoningEvidence: [
        `Stated initial bounds low=0, high=${initialHigh}.`,
        `Traced midpoints ${problem.midSequence.join(", ")} with accurate boundary updates.`,
        `Reported ${problem.searchSuccessful ? `final index ${problem.foundAtIndex}` : "not found (low > high)"} and ${count} middle elements inspected.`,
      ],
      correctReasoning: [
        "Accurate midpoint formula application",
        "Correct boundary narrowing (low = mid + 1, high = mid - 1)",
        "Exact final outcome and inspection count",
      ],
      incorrectReasoning: [],
      misconception: null,
      missingKnowledge: [],
      conceptualUnderstanding: "solid",
      proceduralUnderstanding: "solid",
      learnerStrengths: ["Clear step-by-step Binary Search boundary tracing"],
      recommendedTeachingStrategy: "summary_completion",
      explanationMode: "mathematical",
      nextSocraticQuestion: null,
      tutorMessage: `Excellent reasoning! You accurately traced \`low = 0, high = ${initialHigh}\`, the midpoint sequence \`${problem.midSequence.join(", ")}\`, and inspected \`${count}\` middle elements.`,
      hintRecommendation: "none",
      solutionRecommendation: false,
      verifiedProgress,
      summaryDraft: {
        whyAssigned:
          "You traced the complete Binary Search execution accurately.",
        demonstratedUnderstanding: `Correctly computed midpoints (${problem.midSequence.join(", ")}), updated boundaries accurately, and reported ${count} inspected elements.`,
        observedGap: "No conceptual or procedural gaps observed.",
        nextStepRecommendation: CONCEPT_CARD.nextStepExtensions[0],
      },
      assessmentConfidence: 0.95,
      groundingStatus: "grounded",
    };
  }

  const isBareMissingInfo =
    nextTurnNumber === 1 &&
    !session.clarificationUsed &&
    !linearScanMisconception &&
    !wrongDirectionMisconception &&
    !hasMid1 &&
    !hasMid2 &&
    raw.split(/\s+/).length <= 16 &&
    /(help|not\s+sure|don'?t\s+know|index\s*\d+|what\s+do\s+i|where\s+do\s+i|explain)/i.test(
      norm
    );

  if (isBareMissingInfo) {
    return {
      responseClassification: "missing_info",
      correctnessAssessment: {
        isFullyCorrect: false,
        hasInitialBounds,
        hasMidSequence465: false,
        hasBoundaryUpdates: false,
        hasFinalIndex5: hasFinalOutcome,
        hasInspectedCount3: hasInspectedCount,
      },
      reasoningEvidence: [raw],
      correctReasoning: hasFinalOutcome ? ["Identified candidate outcome"] : [],
      incorrectReasoning: [],
      misconception: null,
      missingKnowledge: [
        "Initial low/high bounds",
        "Midpoint sequence and boundary updates",
        "Count of middle elements inspected",
      ],
      conceptualUnderstanding: "emerging",
      proceduralUnderstanding: "none",
      learnerStrengths: [],
      recommendedTeachingStrategy: "neutral_clarification",
      explanationMode: "simple",
      nextSocraticQuestion:
        "Can you walk through your step-by-step trace including initial low and high, each mid index and value, boundary updates, and middle elements inspected?",
      tutorMessage:
        "Could you share your step-by-step Binary Search trace? Specifically, include your starting `low` and `high`, each `mid` index and `array[mid]` value, how `low` or `high` updates after each comparison, the final outcome, and how many middle elements are inspected.",
      hintRecommendation: "none",
      solutionRecommendation: false,
      verifiedProgress,
      summaryDraft: null,
      assessmentConfidence: 0.8,
      groundingStatus: "grounded",
    };
  }

  const isPartial =
    !linearScanMisconception &&
    !wrongDirectionMisconception &&
    (hasInitialBounds || hasMid1 || hasUpdate1 || hasFinalOutcome);

  const misconception = linearScanMisconception
    ? "Confused Binary Search with linear scan (checking elements sequentially instead of splitting at the midpoint)."
    : wrongDirectionMisconception
      ? "Reversed the boundary update rule when eliminating a half of the sorted array."
      : !hasMidSequence
        ? "Incomplete midpoint and boundary update trace across all iterations."
        : !hasInspectedCount
          ? "Omitted the total number of middle elements inspected."
          : "Missing explicit low/high boundary update values.";

  const willGiveHint2 = session.hintCount >= 1 && !session.clarificationUsed;

  let tutorMessage = "";
  if (linearScanMisconception) {
    tutorMessage = `Binary Search does not check elements one by one from left to right—instead, it jumps straight to the middle of the current range so each check removes half the array. With \`low = 0\` and \`high = ${initialHigh}\`, what is \`mid = floor((low + high) / 2)\`, what is \`array[mid]\`, and how does that compare to \`${problem.target}\`?`;
  } else if (wrongDirectionMisconception) {
    tutorMessage = `Your comparison direction is important—let's check which side holds values closer to \`${problem.target}\`. Because the array is sorted in ascending order, if \`array[mid] < ${problem.target}\`, move \`low = mid + 1\`. If \`array[mid] > ${problem.target}\`, move \`high = mid - 1\`. Can you re-trace from \`low = 0, high = ${initialHigh}\` with that rule?`;
  } else if ((willGiveHint2 || hasMid1) && iter1) {
    const cmp = iter1.arrayMid < problem.target ? "<" : ">";
    const updatePhrase =
      iter1.arrayMid < problem.target
        ? `update \`low = ${iter1.nextLow}\` while keeping \`high = ${iter1.nextHigh}\``
        : `update \`high = ${iter1.nextHigh}\` while keeping \`low = ${iter1.nextLow}\``;
    tutorMessage = hasMid1
      ? `Good start identifying the first middle index \`${iter1.mid}\` (\`array[${iter1.mid}] = ${iter1.arrayMid}\`). Since \`${iter1.arrayMid} ${cmp} ${problem.target}\`, ${updatePhrase}. Now compute the next \`mid = floor((${iter1.nextLow} + ${iter1.nextHigh}) / 2)\` and trace the remaining boundary updates and total middle elements inspected.`
      : `Let's narrow the search range after the first step: from \`low = 0, high = ${initialHigh}\`, \`mid = ${iter1.mid}\` gives \`array[${iter1.mid}] = ${iter1.arrayMid} ${cmp} ${problem.target}\`, so ${updatePhrase}. From \`[${iter1.nextLow}..${iter1.nextHigh}]\`, compute the next \`mid\`, update \`low\` or \`high\`, and count every middle element you inspect.`;
  } else {
    tutorMessage = `Let's start at the beginning of the trace: the ${problem.array.length}-element array uses 0-based indexing, so \`low = 0\` and \`high = ${initialHigh}\`. Compute \`mid = floor((low + high) / 2)\`, look up \`array[mid]\`, compare it with \`${problem.target}\`, and state which boundary (\`low\` or \`high\`) changes.`;
  }

  const missingKnowledge: string[] = [];
  if (!hasInitialBounds) missingKnowledge.push(`Initial low = 0 and high = ${initialHigh}`);
  if (!hasMidSequence) missingKnowledge.push(`Full mid sequence (${problem.midSequence.join(", ")})`);
  if (!hasBoundaryUpdates) missingKnowledge.push("Boundary updates");
  if (!hasFinalOutcome) missingKnowledge.push("Final outcome");
  if (!hasInspectedCount) missingKnowledge.push(`${count} middle elements inspected`);

  return {
    responseClassification: isPartial ? "partially_correct" : "incorrect",
    correctnessAssessment: {
      isFullyCorrect: false,
      hasInitialBounds,
      hasMidSequence465: hasMidSequence,
      hasBoundaryUpdates,
      hasFinalIndex5: hasFinalOutcome,
      hasInspectedCount3: hasInspectedCount,
    },
    reasoningEvidence: [raw],
    correctReasoning:
      hasMid1 && iter1
        ? [`Identified first midpoint mid = ${iter1.mid} (array[${iter1.mid}] = ${iter1.arrayMid})`]
        : [],
    incorrectReasoning: linearScanMisconception
      ? ["Described sequential linear scan instead of halving via midpoints"]
      : wrongDirectionMisconception
        ? ["Updated the wrong search boundary after comparison"]
        : ["Trace did not include all required midpoint checks and boundary updates"],
    misconception,
    missingKnowledge,
    conceptualUnderstanding: isPartial ? "partial" : "emerging",
    proceduralUnderstanding: isPartial ? "partial" : "emerging",
    learnerStrengths: hasMid1 ? ["Correctly identified the first midpoint comparison"] : [],
    recommendedTeachingStrategy:
      linearScanMisconception || wrongDirectionMisconception
        ? "misconception_correction"
        : "step_by_step_guidance",
    explanationMode: willGiveHint2 ? "step_by_step" : "visual",
    nextSocraticQuestion:
      "What are the updated low and high boundaries and the next mid index?",
    tutorMessage,
    hintRecommendation: (`hint_${Math.min(4, session.hintCount + 1)}`) as
        | "hint_1"
        | "hint_2"
        | "hint_3"
        | "hint_4",
    solutionRecommendation: false,
    verifiedProgress,
    summaryDraft: null,
    assessmentConfidence: 0.78,
    groundingStatus: "grounded",
  };
}
