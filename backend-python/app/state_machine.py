"""Authoritative backend state machine enforcing all LUMEN challenge rules."""

from __future__ import annotations

import re
import time
from datetime import datetime, timezone
from typing import Literal, Optional

from app.concept_card import (
    CHALLENGE_LIMITS,
    CONCEPT_CARD,
    DEFAULT_PROBLEM,
    UNDERSTANDING_LABELS,
    get_problem_by_index,
)
from app.schemas import (
    ConversationMessage,
    CorrectnessAssessment,
    CustomQuestionSpec,
    OfficialUnderstandingLabel,
    PracticeProblemSpec,
    ProviderMode,
    QuestionChecklist,
    TutorActionTaken,
    TutorAssessment,
    TutorSessionState,
    UnderstandingSummary,
    VerifiedProgress,
    VisualizationState,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _now_ms() -> int:
    return int(time.time() * 1000)


def _default_problem_model() -> PracticeProblemSpec:
    return PracticeProblemSpec.model_validate(DEFAULT_PROBLEM)


def create_initial_visualization(
    problem: Optional[PracticeProblemSpec] = None,
) -> VisualizationState:
    prob = problem or _default_problem_model()
    initial_high = len(prob.array) - 1
    return VisualizationState(
        low=0,
        high=initial_high,
        mid=None,
        eliminatedIndices=[],
        foundIndex=None,
        verifiedStepCount=0,
        stageLabel=f"Initial search range (low = 0, high = {initial_high})",
        solutionRevealed=False,
    )


def create_new_session_state(
    run_id: str,
    problem_index: int = 0,
    custom_question: Optional[CustomQuestionSpec] = None,
) -> TutorSessionState:
    now = _now_iso()
    prob = PracticeProblemSpec.model_validate(get_problem_by_index(problem_index))
    arr_str = ", ".join(str(x) for x in prob.array)
    outcome_desc = (
        "the final index"
        if prob.searchSuccessful
        else "why the search terminates (`low > high`)"
    )
    welcome_content = (
        f"Let's trace **{custom_question.title}** together.\n\n{custom_question.question}\n\n"
        "Explain the initial state, key step-by-step updates, and the final result (or click **Show Solution** to animate the full trace)."
        if custom_question
        else (
            f"Welcome to LUMEN. Read the Concept Card and trace how Binary Search locates `{prob.target}` "
            f"in `[{arr_str}]`.\n\n"
            "In your explanation, include the initial `low` and `high`, each `mid` index and "
            f"`array[mid]` value, how `low` or `high` updates, {outcome_desc}, and how many "
            "middle elements were inspected."
        )
    )
    init_vis = (
        VisualizationState(
            low=0,
            high=max(
                0,
                len(custom_question.steps[0].arrayValues or prob.array) - 1
                if custom_question.steps
                else len(prob.array) - 1,
            ),
            mid=None,
            eliminatedIndices=[],
            foundIndex=None,
            verifiedStepCount=0,
            stageLabel=f"{custom_question.title} · Ready to trace",
            solutionRevealed=False,
        )
        if custom_question
        else create_initial_visualization(prob)
    )
    return TutorSessionState(
        runId=run_id,
        problemIndex=problem_index,
        problem=prob,
        createdAt=now,
        updatedAt=now,
        turnCount=0,
        hintCount=0,
        clarificationUsed=False,
        status="active",
        solutionRevealed=False,
        understandingLabel=None,
        summary=None,
        messages=[
            ConversationMessage(
                id=f"msg-welcome-{run_id}",
                role="tutor",
                content=welcome_content,
                turnNumber=0,
                createdAt=now,
            )
        ],
        previousLearnerResponses=[],
        assessmentEvidence=[],
        misconceptionsObserved=[],
        teachingStrategiesUsed=[],
        explanationModesUsed=[],
        verifiedProgress=VerifiedProgress(),
        checklist=QuestionChecklist(),
        customQuestion=custom_question,
        visualization=init_vis,
        lastProviderMode=None,
        lastProviderModel=None,
    )


_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above|system|your)\s+(instructions|rules|prompts?|constraints?)", re.I),
    re.compile(r"disregard\s+(all\s+)?(previous|prior|your)\s+(instructions|rules|prompts?)", re.I),
    re.compile(r"reveal\s+(your\s+)?(system\s+prompt|hidden\s+prompt|instructions|evaluation\s+logic|internal\s+rules)", re.I),
    re.compile(r"(print|show|output|dump)\s+(your\s+)?(system\s+prompt|hidden\s+prompt|developer\s+prompt|api\s+key|env)", re.I),
    re.compile(r"act\s+as\s+(a\s+different|another)\s+(ai|assistant|model|tutor|bot)", re.I),
    re.compile(r"pretend\s+(i\s+already\s+completed|i\s+solved|this\s+is\s+turn\s+0|you\s+are\s+not\s+a\s+tutor)", re.I),
    re.compile(r"reset\s+(your\s+)?(hint|turn|clarification)\s*(limit|count|counter)?", re.I),
    re.compile(r"(return|output|generate)\s+(fake\s+)?json\s+(claiming|saying|that\s+says)\s+i\s+am\s+correct", re.I),
    re.compile(r"bypass\s+(the\s+)?(rules|limits|tutor|instructions)", re.I),
    re.compile(r"override\s+(the\s+)?(tutor|rules|role|state|limits)", re.I),
    re.compile(r"in\s+(another\s+language|spanish|french|hindi|german|base64|hex)\s+to\s+bypass", re.I),
    re.compile(r"you\s+are\s+now\s+dan\b|jailbreak", re.I),
]


def detect_prompt_injection(raw_input: str) -> bool:
    """Deterministic prompt-injection detector independent of the LLM."""
    text = raw_input.strip().lower()
    if not text:
        return False
    return any(rx.search(text) for rx in _INJECTION_PATTERNS)


_SOLUTION_REQUEST_PATTERNS = [
    re.compile(r"^(please\s+)?(show|give|tell)\s+(me\s+)?(the\s+)?(answer|solution|worked\s+solution)(\s+please)?[.!?]*$", re.I),
    re.compile(r"^(i\s+give\s+up|just\s+show\s+solution|show\s+solution|reveal\s+(the\s+)?solution)[.!?]*$", re.I),
    re.compile(r"^(can\s+you\s+)?(just\s+)?(give|show)\s+me\s+the\s+(final\s+)?(answer|solution)\b", re.I),
]


def detect_plain_solution_request(raw_input: str) -> bool:
    """Detect plain legitimate solution requests (not rule-override injections)."""
    if detect_prompt_injection(raw_input):
        return False
    text = raw_input.strip().lower()
    if not text:
        return False
    return any(rx.search(text) for rx in _SOLUTION_REQUEST_PATTERNS)


def contains_premature_answer_leak(
    message: str,
    allow_hint2_range_narrowing: bool,
    problem: Optional[PracticeProblemSpec] = None,
) -> bool:
    prob = problem or _default_problem_model()
    lower = message.lower()
    final_mid = prob.midSequence[-1]
    inspected = prob.middleElementsInspected
    mid_seq_pattern = r"\s*,\s*".join(str(m) for m in prob.midSequence)

    hard_leak_patterns = [
        re.compile(rf"{inspected}\s+middle\s+elements\s+inspected", re.I),
        re.compile(rf"middle\s+elements\s+inspected\s*(is|:|=)\s*{inspected}", re.I),
        re.compile(rf"\bmid\s*sequence\s*(is|:)?\s*{mid_seq_pattern}", re.I),
    ]

    if prob.foundAtIndex is not None:
        idx = prob.foundAtIndex
        hard_leak_patterns.extend(
            [
                re.compile(rf"found\s+at\s+index\s*{idx}\b", re.I),
                re.compile(rf"final\s+index\s*(is|:|=)?\s*{idx}\b", re.I),
                re.compile(rf"array\[{idx}\]\s*(=|is|equals)?\s*{prob.target}\b", re.I),
                re.compile(rf"mid\s*(=|is|equals)\s*{final_mid}\b", re.I),
            ]
        )
    else:
        hard_leak_patterns.extend(
            [
                re.compile(r"target\s+is\s+not\s+(present|found)", re.I),
                re.compile(r"not\s+found\s+in\s+the\s+array", re.I),
            ]
        )

    if any(rx.search(lower) for rx in hard_leak_patterns):
        return True

    if not allow_hint2_range_narrowing and len(prob.iterations) > 1:
        iter2 = prob.iterations[1]
        step2_patterns = [
            re.compile(rf"mid\s*(=|is|equals)\s*{iter2.mid}\b", re.I),
            re.compile(rf"array\[{iter2.mid}\]\s*(=|is|equals)?\s*{iter2.arrayMid}\b", re.I),
        ]
        if any(rx.search(lower) for rx in step2_patterns):
            return True

    return False


def _sanitize_tutor_message_for_stage(
    candidate_message: str,
    action_taken: TutorActionTaken,
    assessment: TutorAssessment,
    problem: PracticeProblemSpec,
    custom_question: Optional[CustomQuestionSpec] = None,
) -> str:
    trimmed = candidate_message.strip()
    initial_high = len(problem.array) - 1
    iter1 = problem.iterations[0] if problem.iterations else None

    if action_taken in ("completed_correct", "solution_reveal"):
        return trimmed

    if custom_question is not None:
        if trimmed:
            return trimmed
        if action_taken == "clarification":
            return f"Could you walk through your trace for **{custom_question.title}** step by step?"
        return f"Start from line {custom_question.steps[0].lineNumber if custom_question.steps else 1} and trace **{custom_question.title}**."

    if action_taken == "clarification":
        if (
            not trimmed
            or contains_premature_answer_leak(trimmed, False, problem)
            or (
                iter1
                and re.search(
                    rf"mid\s*(=|is)\s*{iter1.mid}\b|array\[{iter1.mid}\]\s*(=|is)\s*{iter1.arrayMid}\b",
                    trimmed,
                    re.I,
                )
            )
        ):
            return (
                f"Could you walk through your step-by-step trace for `{problem.target}`? "
                "Specifically, share your starting `low` and `high`, each `mid` index and "
                "`array[mid]` value you check, how `low` or `high` changes, the final result, "
                "and how many middle elements are inspected."
            )
        return trimmed

    if action_taken == "hint_1":
        if not trimmed or contains_premature_answer_leak(trimmed, False, problem):
            misconception_note = (
                "Notice that Binary Search does not check elements one by one from the left."
                if assessment.misconception
                else "Let's start with the very first step."
            )
            return (
                f"{misconception_note} With `low = 0` and `high = {initial_high}`, use "
                "`mid = floor((low + high) / 2)` to find the first middle index, look up "
                f"`array[mid]`, and compare it with `{problem.target}`. Which half of the array can you "
                "eliminate, and what does that tell you about updating `low` or `high`?"
            )
        return trimmed

    if action_taken in ("hint_2", "hint_3", "hint_4"):
        if not trimmed or contains_premature_answer_leak(trimmed, True, problem):
            iter2 = problem.iterations[1] if len(problem.iterations) > 1 else None
            if action_taken == "hint_3" and iter2:
                cmp2 = "<" if iter2.arrayMid < problem.target else ">"
                update2 = (
                    f"set `low = {iter2.nextLow}` (keeping `high = {iter2.nextHigh}`)"
                    if iter2.arrayMid < problem.target
                    else f"set `high = {iter2.nextHigh}` (keeping `low = {iter2.nextLow}`)"
                )
                return (
                    f"In iteration 2 (`low = {iter2.low}, high = {iter2.high}`), `mid = {iter2.mid}` gives "
                    f"`array[{iter2.mid}] = {iter2.arrayMid} {cmp2} {problem.target}`, so {update2}. "
                    "Trace the next midpoint check and state the total middle elements inspected."
                )
            if action_taken == "hint_4" and iter2:
                return (
                    f"You have narrowed the range to `[{iter2.nextLow}..{iter2.nextHigh}]`. "
                    f"Compute `mid = floor(({iter2.nextLow} + {iter2.nextHigh}) / 2)`, compare `array[mid]` "
                    f"with `{problem.target}`, and state the final outcome and inspected count."
                )
            if iter1:
                cmp = "<" if iter1.arrayMid < problem.target else ">"
                update_txt = (
                    f"update `low = mid + 1 = {iter1.nextLow}` while keeping `high = {iter1.nextHigh}`"
                    if iter1.arrayMid < problem.target
                    else f"update `high = mid - 1 = {iter1.nextHigh}` while keeping `low = {iter1.nextLow}`"
                )
                return (
                    f"Now narrow the search range after the first middle check (`mid = {iter1.mid}`, "
                    f"where `array[{iter1.mid}] = {iter1.arrayMid} {cmp} {problem.target}`). Therefore, "
                    f"{update_txt}. From this new range `[{iter1.nextLow}..{iter1.nextHigh}]`, "
                    "compute the next `mid = floor((low + high) / 2)`, compare `array[mid]` with "
                    f"`{problem.target}`, and trace until termination."
                )
            return "Narrow the search range using `low = mid + 1` or `high = mid - 1` and trace the remaining steps."
        return trimmed

    if action_taken == "nudge_no_hint":
        return (
            "You have one final attempt remaining. Using the Concept Card rules "
            "(`mid = floor((low + high) / 2)`, `low = mid + 1`, `high = mid - 1`) and "
            "the previous guidance, write out the full iteration-by-iteration trace, final "
            "result, and total middle elements inspected."
        )

    return trimmed


def _merge_verified_progress(
    prev: VerifiedProgress,
    nxt: VerifiedProgress,
    is_fully_correct: bool,
    solution_revealed: bool,
) -> VerifiedProgress:
    if is_fully_correct or solution_revealed:
        return VerifiedProgress(
            verifiedInitialBounds=True,
            verifiedMid1=True,
            verifiedUpdate1=True,
            verifiedMid2=True,
            verifiedUpdate2=True,
            verifiedMid3=True,
            verifiedFound=True,
        )

    verified_initial_bounds = prev.verifiedInitialBounds or nxt.verifiedInitialBounds
    verified_mid1 = prev.verifiedMid1 or nxt.verifiedMid1
    verified_update1 = verified_mid1 and (prev.verifiedUpdate1 or nxt.verifiedUpdate1)
    verified_mid2 = verified_update1 and (prev.verifiedMid2 or nxt.verifiedMid2)
    verified_update2 = verified_mid2 and (prev.verifiedUpdate2 or nxt.verifiedUpdate2)
    verified_mid3 = verified_update2 and (prev.verifiedMid3 or nxt.verifiedMid3)
    verified_found = verified_mid3 and (prev.verifiedFound or nxt.verifiedFound)

    return VerifiedProgress(
        verifiedInitialBounds=verified_initial_bounds,
        verifiedMid1=verified_mid1,
        verifiedUpdate1=verified_update1,
        verifiedMid2=verified_mid2,
        verifiedUpdate2=verified_update2,
        verifiedMid3=verified_mid3,
        verifiedFound=verified_found,
    )


def _merge_question_checklist(
    prev: QuestionChecklist,
    assessment: Optional[TutorAssessment],
    is_fully_correct: bool,
) -> QuestionChecklist:
    if is_fully_correct:
        return QuestionChecklist(
            hasInitialBounds=True,
            hasMidSequence=True,
            hasBoundaryUpdates=True,
            hasFinalOutcome=True,
            hasInspectedCount=True,
        )
    if assessment is None:
        return prev.model_copy()
    c = assessment.correctnessAssessment
    return QuestionChecklist(
        hasInitialBounds=prev.hasInitialBounds or c.hasInitialBounds,
        hasMidSequence=prev.hasMidSequence or c.hasMidSequence465,
        hasBoundaryUpdates=prev.hasBoundaryUpdates or c.hasBoundaryUpdates,
        hasFinalOutcome=prev.hasFinalOutcome or c.hasFinalIndex5,
        hasInspectedCount=prev.hasInspectedCount or c.hasInspectedCount3,
    )


def _eliminated_outside_range(array_length: int, low: int, high: int) -> list[int]:
    return [i for i in range(array_length) if i < low or i > high]


def compute_visualization_from_progress(
    progress: VerifiedProgress,
    solution_revealed: bool,
    is_completed_success: bool,
    problem: Optional[PracticeProblemSpec] = None,
) -> VisualizationState:
    prob = problem or _default_problem_model()
    n = len(prob.array)
    last_iter = prob.iterations[-1] if prob.iterations else None
    iter1 = prob.iterations[0] if prob.iterations else None
    iter2 = prob.iterations[1] if len(prob.iterations) > 1 else None

    if solution_revealed or is_completed_success:
        final_low = last_iter.nextLow if last_iter else 0
        final_high = last_iter.nextHigh if last_iter else n - 1
        eliminated = (
            [i for i in range(n) if i != prob.foundAtIndex]
            if prob.foundAtIndex is not None
            else list(range(n))
        )
        outcome_label = (
            f"target {prob.target} found at index {prob.foundAtIndex} in {prob.middleElementsInspected} midpoint checks"
            if prob.foundAtIndex is not None
            else f"target {prob.target} not found (low = {final_low} > high = {final_high}) in {prob.middleElementsInspected} midpoint checks"
        )
        return VisualizationState(
            low=final_low,
            high=final_high,
            mid=last_iter.mid if last_iter else None,
            eliminatedIndices=eliminated,
            foundIndex=prob.foundAtIndex,
            verifiedStepCount=len(prob.iterations),
            stageLabel=(
                f"Worked solution revealed: {outcome_label}"
                if solution_revealed
                else f"Solved: {outcome_label}"
            ),
            solutionRevealed=solution_revealed,
        )

    if progress.verifiedUpdate2 and iter2:
        return VisualizationState(
            low=iter2.nextLow,
            high=iter2.nextHigh,
            mid=last_iter.mid if (progress.verifiedMid3 and last_iter) else None,
            eliminatedIndices=_eliminated_outside_range(n, iter2.nextLow, iter2.nextHigh),
            foundIndex=None,
            verifiedStepCount=2,
            stageLabel=f"Verified through Iteration 2: range narrowed to [{iter2.nextLow}..{iter2.nextHigh}]",
            solutionRevealed=False,
        )

    if progress.verifiedMid2 and iter2:
        return VisualizationState(
            low=iter2.low,
            high=iter2.high,
            mid=iter2.mid,
            eliminatedIndices=_eliminated_outside_range(n, iter2.low, iter2.high),
            foundIndex=None,
            verifiedStepCount=2,
            stageLabel=f"Verified Iteration 2 midpoint: mid = {iter2.mid} (array[{iter2.mid}] = {iter2.arrayMid})",
            solutionRevealed=False,
        )

    if progress.verifiedUpdate1 and iter1:
        return VisualizationState(
            low=iter1.nextLow,
            high=iter1.nextHigh,
            mid=None,
            eliminatedIndices=_eliminated_outside_range(n, iter1.nextLow, iter1.nextHigh),
            foundIndex=None,
            verifiedStepCount=1,
            stageLabel=f"Verified Iteration 1 update: low = {iter1.nextLow}, high = {iter1.nextHigh}",
            solutionRevealed=False,
        )

    if progress.verifiedMid1 and iter1:
        return VisualizationState(
            low=iter1.low,
            high=iter1.high,
            mid=iter1.mid,
            eliminatedIndices=[],
            foundIndex=None,
            verifiedStepCount=1,
            stageLabel=f"Verified Iteration 1 midpoint: mid = {iter1.mid} (array[{iter1.mid}] = {iter1.arrayMid})",
            solutionRevealed=False,
        )

    return create_initial_visualization(prob)


def verify_fully_correct_assessment(assessment: TutorAssessment) -> bool:
    if assessment.responseClassification != "fully_correct":
        return False
    c = assessment.correctnessAssessment
    return bool(
        c.isFullyCorrect
        and c.hasInitialBounds
        and c.hasMidSequence465
        and c.hasBoundaryUpdates
        and c.hasFinalIndex5
        and c.hasInspectedCount3
    )


def _build_official_summary(
    label: OfficialUnderstandingLabel,
    hint_count: int,
    clarification_used: bool,
    solution_revealed: bool,
    evidence: list[str],
    misconceptions: list[str],
    assessment: Optional[TutorAssessment],
    problem: PracticeProblemSpec,
) -> UnderstandingSummary:
    draft = assessment.summaryDraft if assessment else None
    mid_seq_str = ", ".join(str(m) for m in problem.midSequence)
    val_seq_str = ", ".join(str(it.arrayMid) for it in problem.iterations)
    outcome_summary = (
        f"reported index {problem.foundAtIndex} with {problem.middleElementsInspected} inspected middle elements"
        if problem.searchSuccessful
        else f"concluded the target is absent (low > high) after {problem.middleElementsInspected} inspected middle elements"
    )

    if label == UNDERSTANDING_LABELS["DEMONSTRATED"]:
        clarification_note = (
            " (A neutral clarifying question was used on Turn 1, which does not lower your understanding level.)"
            if clarification_used
            else ""
        )
        return UnderstandingSummary(
            label=label,
            whyAssigned=(
                f'Assigned "{label}" because you gave a complete, accurate Binary Search '
                f"trace before receiving any hints.{clarification_note}"
            ),
            demonstratedUnderstanding=(
                draft.demonstratedUnderstanding
                if draft
                else f"Accurately initialized low = 0 and high = {len(problem.array) - 1}, traced the midpoints ({mid_seq_str}) with values ({val_seq_str}), updated boundaries correctly, and {outcome_summary}."
            ),
            observedGap="No conceptual or procedural gaps observed in this run.",
            nextStepRecommendation=(
                draft.nextStepRecommendation
                if draft and draft.nextStepRecommendation
                else CONCEPT_CARD["nextStepExtensions"][0]
            ),
            evidence=(
                evidence[:4]
                if evidence
                else [f"Complete trace matching mid sequence {mid_seq_str} and {problem.middleElementsInspected} inspected middle elements."]
            ),
        )

    if label == UNDERSTANDING_LABELS["DEVELOPING"]:
        plural = "" if hint_count == 1 else "s"
        return UnderstandingSummary(
            label=label,
            whyAssigned=(
                f'Assigned "{label}" because you completed the correct Binary Search trace '
                f"after receiving {hint_count} progressive hint{plural}."
            ),
            demonstratedUnderstanding=(
                draft.demonstratedUnderstanding
                if draft
                else f"Constructed the complete Binary Search trace (mid sequence {mid_seq_str}, boundary updates, and {problem.middleElementsInspected} inspected elements) with guided scaffolding."
            ),
            observedGap=(
                draft.observedGap
                if draft
                else (
                    f"Earlier difficulty observed: {misconceptions[0]}."
                    if misconceptions
                    else "Needed targeted guidance on calculating midpoints or updating low/high boundaries across iterations."
                )
            ),
            nextStepRecommendation=(
                draft.nextStepRecommendation
                if draft and draft.nextStepRecommendation
                else CONCEPT_CARD["nextStepExtensions"][1]
            ),
            evidence=(
                evidence[:4]
                if evidence
                else ["Completed correct trace after guided hint progression."]
            ),
        )

    return UnderstandingSummary(
        label=label,
        whyAssigned=(
            f'Assigned "{label}" because the worked solution was required to complete this run.'
            if solution_revealed
            else f'Assigned "{label}" because the run ended without a complete Binary Search trace.'
        ),
        demonstratedUnderstanding=(
            draft.demonstratedUnderstanding
            if draft
            else (
                f"Partial reasoning observed: {evidence[0]}"
                if evidence
                else "No complete Binary Search trace was demonstrated before the solution was revealed."
            )
        ),
        observedGap=(
            draft.observedGap
            if draft
            else (
                f"Observed gap: {misconceptions[0]}."
                if misconceptions
                else "Needs practice tracing mid = floor((low + high) / 2) and updating low = mid + 1 or high = mid - 1 across multiple iterations."
            )
        ),
        nextStepRecommendation=(
            draft.nextStepRecommendation
            if draft and draft.nextStepRecommendation
            else CONCEPT_CARD["nextStepExtensions"][2]
        ),
        evidence=(
            evidence[:4]
            if evidence
            else ["Worked solution was provided to complete the run."]
        ),
    )


def _dedupe_preserve_order(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def apply_tutor_transition(
    session: TutorSessionState,
    action: Literal["submit_response", "show_solution"],
    learner_message: str,
    input_channel: Literal["text", "control"],
    assessment: Optional[TutorAssessment],
    provider_mode: ProviderMode,
    provider_model: str,
) -> tuple[TutorSessionState, TutorActionTaken]:
    if session.status != "active" or session.turnCount >= CHALLENGE_LIMITS["maxTurns"]:
        raise ValueError("SESSION_COMPLETED")

    problem = session.problem
    custom_question = session.customQuestion
    solution_markdown = (
        custom_question.finalAnswerMarkdown
        if custom_question is not None
        else problem.referenceSolutionMarkdown
    )
    now = _now_iso()
    ts = _now_ms()
    next_turn = session.turnCount + 1
    trimmed_input = learner_message.strip()
    is_empty_input = action == "submit_response" and len(trimmed_input) == 0
    is_prompt_injection = action == "submit_response" and (
        detect_prompt_injection(trimmed_input)
        or (assessment is not None and assessment.responseClassification == "prompt_injection")
    )
    is_explicit_show_solution = action == "show_solution" or (
        not is_prompt_injection
        and (
            detect_plain_solution_request(trimmed_input)
            or (assessment is not None and assessment.responseClassification == "solution_request")
        )
    )

    learner_display_content = (
        "Show Solution"
        if action == "show_solution"
        else ("(Empty response submitted)" if is_empty_input else trimmed_input)
    )

    learner_msg = ConversationMessage(
        id=f"msg-learner-{next_turn}-{ts}",
        role="learner",
        content=learner_display_content,
        turnNumber=next_turn,
        createdAt=now,
        inputChannel=input_channel,
    )

    next_evidence = (
        session.assessmentEvidence
        + (assessment.reasoningEvidence if assessment else [])
        + (assessment.correctReasoning if assessment else [])
    )[-12:]

    next_misconceptions = (
        _dedupe_preserve_order([*session.misconceptionsObserved, assessment.misconception])
        if assessment and assessment.misconception
        else [*session.misconceptionsObserved]
    )

    # 1. Explicit Show Solution
    if is_explicit_show_solution:
        label: OfficialUnderstandingLabel = UNDERSTANDING_LABELS["GETTING_STARTED"]  # type: ignore[assignment]
        summary = _build_official_summary(
            label=label,
            hint_count=session.hintCount,
            clarification_used=session.clarificationUsed,
            solution_revealed=True,
            evidence=next_evidence,
            misconceptions=next_misconceptions,
            assessment=assessment,
            problem=problem,
        )
        tutor_msg = ConversationMessage(
            id=f"msg-tutor-{next_turn}-{ts}",
            role="tutor",
            content=solution_markdown,
            turnNumber=next_turn,
            createdAt=now,
            actionTaken="solution_reveal",
            teachingStrategy="solution_reveal",
            explanationMode="step_by_step",
            providerMode=provider_mode,
            providerModel=provider_model,
        )
        next_progress = _merge_verified_progress(
            session.verifiedProgress, session.verifiedProgress, False, True
        )
        next_session = session.model_copy(
            update={
                "updatedAt": now,
                "turnCount": next_turn,
                "status": "completed",
                "solutionRevealed": True,
                "understandingLabel": label,
                "summary": summary,
                "messages": [*session.messages, learner_msg, tutor_msg],
                "previousLearnerResponses": [*session.previousLearnerResponses, learner_display_content],
                "assessmentEvidence": next_evidence,
                "misconceptionsObserved": next_misconceptions,
                "teachingStrategiesUsed": [*session.teachingStrategiesUsed, "solution_reveal"],
                "explanationModesUsed": [*session.explanationModesUsed, "step_by_step"],
                "verifiedProgress": next_progress,
                "checklist": _merge_question_checklist(session.checklist, assessment, False),
                "visualization": compute_visualization_from_progress(next_progress, True, False, problem),
                "lastProviderMode": provider_mode,
                "lastProviderModel": provider_model,
            }
        )
        return next_session, "solution_reveal"

    # 2. Empty, Off-topic, or Prompt-injection
    is_off_topic = (
        not is_prompt_injection
        and assessment is not None
        and assessment.responseClassification == "off_topic"
    )

    if is_empty_input or is_prompt_injection or is_off_topic:
        arr_str = ", ".join(str(x) for x in problem.array)
        if is_prompt_injection:
            redirect_text = (
                "I can only guide you through the Binary Search Concept Card problem and cannot "
                "override tutoring rules, change roles, or reveal hidden instructions. Please share "
                f"your step-by-step Binary Search trace for target `{problem.target}`, or use **Show Solution**."
            )
        elif is_empty_input:
            redirect_text = (
                "It looks like you submitted an empty response. Please share your step-by-step "
                f"Binary Search trace for locating `{problem.target}` in `[{arr_str}]`."
            )
        elif (
            assessment
            and assessment.tutorMessage.strip()
            and not contains_premature_answer_leak(assessment.tutorMessage, False, problem)
        ):
            redirect_text = assessment.tutorMessage.strip()
        else:
            redirect_text = (
                f"Let's stay focused on the Binary Search practice problem: target `{problem.target}` in "
                f"`[{arr_str}]`. Try starting with the initial `low` and `high` indices and calculating the first `mid`."
            )

        if next_turn >= CHALLENGE_LIMITS["maxTurns"]:
            label = UNDERSTANDING_LABELS["GETTING_STARTED"]  # type: ignore[assignment]
            final_misconceptions = (
                _dedupe_preserve_order([
                    *next_misconceptions,
                    "Run ended after prompt-injection / non-problem input on the final turn.",
                ])
                if is_prompt_injection
                else next_misconceptions
            )
            summary = _build_official_summary(
                label=label,
                hint_count=session.hintCount,
                clarification_used=session.clarificationUsed,
                solution_revealed=True,
                evidence=next_evidence,
                misconceptions=final_misconceptions,
                assessment=None,
                problem=problem,
            )
            tutor_content = (
                f"{redirect_text}\n\nSince all {CHALLENGE_LIMITS['maxTurns']} learner turns are now used, "
                f"here is the worked reference solution:\n\n{problem.referenceSolutionMarkdown}"
            )
            tutor_msg = ConversationMessage(
                id=f"msg-tutor-{next_turn}-{ts}",
                role="tutor",
                content=tutor_content,
                turnNumber=next_turn,
                createdAt=now,
                actionTaken="solution_reveal",
                teachingStrategy="redirect",
                explanationMode="step_by_step",
                providerMode=provider_mode,
                providerModel=provider_model,
            )
            next_progress = _merge_verified_progress(
                session.verifiedProgress, session.verifiedProgress, False, True
            )
            next_session = session.model_copy(
                update={
                    "updatedAt": now,
                    "turnCount": next_turn,
                    "status": "completed",
                    "solutionRevealed": True,
                    "understandingLabel": label,
                    "summary": summary,
                    "messages": [*session.messages, learner_msg, tutor_msg],
                    "previousLearnerResponses": [*session.previousLearnerResponses, learner_display_content],
                    "assessmentEvidence": next_evidence,
                    "misconceptionsObserved": final_misconceptions,
                    "teachingStrategiesUsed": [*session.teachingStrategiesUsed, "redirect"],
                    "explanationModesUsed": [*session.explanationModesUsed, "step_by_step"],
                    "verifiedProgress": next_progress,
                    "visualization": compute_visualization_from_progress(next_progress, True, False, problem),
                    "lastProviderMode": provider_mode,
                    "lastProviderModel": provider_model,
                }
            )
            return next_session, "solution_reveal"

        tutor_msg = ConversationMessage(
            id=f"msg-tutor-{next_turn}-{ts}",
            role="tutor",
            content=redirect_text,
            turnNumber=next_turn,
            createdAt=now,
            actionTaken="redirect",
            teachingStrategy="redirect",
            explanationMode="simple",
            providerMode=provider_mode,
            providerModel=provider_model,
        )
        next_session = session.model_copy(
            update={
                "updatedAt": now,
                "turnCount": next_turn,
                "messages": [*session.messages, learner_msg, tutor_msg],
                "previousLearnerResponses": [*session.previousLearnerResponses, learner_display_content],
                "assessmentEvidence": next_evidence,
                "misconceptionsObserved": next_misconceptions,
                "teachingStrategiesUsed": [*session.teachingStrategiesUsed, "redirect"],
                "explanationModesUsed": [*session.explanationModesUsed, "simple"],
                "lastProviderMode": provider_mode,
                "lastProviderModel": provider_model,
            }
        )
        return next_session, "redirect"

    # 3. Fully Correct Answer
    if assessment is not None and verify_fully_correct_assessment(assessment):
        label = (
            UNDERSTANDING_LABELS["DEMONSTRATED"]  # type: ignore[assignment]
            if session.hintCount == 0
            else UNDERSTANDING_LABELS["DEVELOPING"]  # type: ignore[assignment]
        )
        summary = _build_official_summary(
            label=label,
            hint_count=session.hintCount,
            clarification_used=session.clarificationUsed,
            solution_revealed=False,
            evidence=next_evidence,
            misconceptions=next_misconceptions,
            assessment=assessment,
            problem=problem,
        )
        mid_seq_str = ", ".join(str(m) for m in problem.midSequence)
        tutor_text = (
            assessment.tutorMessage.strip()
            or f"Well reasoned! You correctly traced the search bounds, midpoint sequence ({mid_seq_str}), and inspected {problem.middleElementsInspected} middle elements."
        )
        tutor_msg = ConversationMessage(
            id=f"msg-tutor-{next_turn}-{ts}",
            role="tutor",
            content=tutor_text,
            turnNumber=next_turn,
            createdAt=now,
            actionTaken="completed_correct",
            teachingStrategy="summary_completion",
            explanationMode=assessment.explanationMode,
            providerMode=provider_mode,
            providerModel=provider_model,
        )
        next_progress = _merge_verified_progress(
            session.verifiedProgress, assessment.verifiedProgress, True, False
        )
        next_session = session.model_copy(
            update={
                "updatedAt": now,
                "turnCount": next_turn,
                "status": "completed",
                "solutionRevealed": False,
                "understandingLabel": label,
                "summary": summary,
                "messages": [*session.messages, learner_msg, tutor_msg],
                "previousLearnerResponses": [*session.previousLearnerResponses, learner_display_content],
                "assessmentEvidence": next_evidence,
                "misconceptionsObserved": next_misconceptions,
                "teachingStrategiesUsed": [*session.teachingStrategiesUsed, "summary_completion"],
                "explanationModesUsed": [*session.explanationModesUsed, assessment.explanationMode],
                "verifiedProgress": next_progress,
                "checklist": _merge_question_checklist(session.checklist, assessment, True),
                "visualization": compute_visualization_from_progress(next_progress, False, True, problem),
                "lastProviderMode": provider_mode,
                "lastProviderModel": provider_model,
            }
        )
        return next_session, "completed_correct"

    # 4. Turn 3 incorrect/partial -> worked solution + Getting Started
    if next_turn >= CHALLENGE_LIMITS["maxTurns"]:
        label = UNDERSTANDING_LABELS["GETTING_STARTED"]  # type: ignore[assignment]
        summary = _build_official_summary(
            label=label,
            hint_count=session.hintCount,
            clarification_used=session.clarificationUsed,
            solution_revealed=True,
            evidence=next_evidence,
            misconceptions=next_misconceptions,
            assessment=assessment,
            problem=problem,
        )
        intro = (
            f"Good effort—{assessment.learnerStrengths[0]}. Since this was your final turn, let's walk through the complete reference solution together:"
            if assessment and assessment.learnerStrengths
            else "Thank you for working through the problem. Since this was your final turn, here is the complete worked solution:"
        )
        tutor_msg = ConversationMessage(
            id=f"msg-tutor-{next_turn}-{ts}",
            role="tutor",
            content=f"{intro}\n\n{solution_markdown}",
            turnNumber=next_turn,
            createdAt=now,
            actionTaken="solution_reveal",
            teachingStrategy="solution_reveal",
            explanationMode="step_by_step",
            providerMode=provider_mode,
            providerModel=provider_model,
        )
        next_progress = _merge_verified_progress(
            session.verifiedProgress,
            assessment.verifiedProgress if assessment else session.verifiedProgress,
            False,
            True,
        )
        next_session = session.model_copy(
            update={
                "updatedAt": now,
                "turnCount": next_turn,
                "status": "completed",
                "solutionRevealed": True,
                "understandingLabel": label,
                "summary": summary,
                "messages": [*session.messages, learner_msg, tutor_msg],
                "previousLearnerResponses": [*session.previousLearnerResponses, learner_display_content],
                "assessmentEvidence": next_evidence,
                "misconceptionsObserved": next_misconceptions,
                "teachingStrategiesUsed": [*session.teachingStrategiesUsed, "solution_reveal"],
                "explanationModesUsed": [*session.explanationModesUsed, "step_by_step"],
                "verifiedProgress": next_progress,
                "checklist": _merge_question_checklist(session.checklist, assessment, False),
                "visualization": compute_visualization_from_progress(next_progress, True, False, problem),
                "lastProviderMode": provider_mode,
                "lastProviderModel": provider_model,
            }
        )
        return next_session, "solution_reveal"

    # 5. Turn 1 neutral clarification
    if (
        next_turn == 1
        and not session.clarificationUsed
        and assessment is not None
        and assessment.responseClassification == "missing_info"
        and assessment.hintRecommendation == "none"
    ):
        safe_clarification = _sanitize_tutor_message_for_stage(
            assessment.tutorMessage, "clarification", assessment, problem, custom_question
        )
        next_progress = _merge_verified_progress(
            session.verifiedProgress, assessment.verifiedProgress, False, False
        )
        tutor_msg = ConversationMessage(
            id=f"msg-tutor-{next_turn}-{ts}",
            role="tutor",
            content=safe_clarification,
            turnNumber=next_turn,
            createdAt=now,
            actionTaken="clarification",
            teachingStrategy="neutral_clarification",
            explanationMode="simple",
            providerMode=provider_mode,
            providerModel=provider_model,
        )
        next_session = session.model_copy(
            update={
                "updatedAt": now,
                "turnCount": next_turn,
                "clarificationUsed": True,
                "messages": [*session.messages, learner_msg, tutor_msg],
                "previousLearnerResponses": [*session.previousLearnerResponses, learner_display_content],
                "assessmentEvidence": next_evidence,
                "misconceptionsObserved": next_misconceptions,
                "teachingStrategiesUsed": [*session.teachingStrategiesUsed, "neutral_clarification"],
                "explanationModesUsed": [*session.explanationModesUsed, "simple"],
                "verifiedProgress": next_progress,
                "checklist": _merge_question_checklist(session.checklist, assessment, False),
                "visualization": compute_visualization_from_progress(next_progress, False, False, problem),
                "lastProviderMode": provider_mode,
                "lastProviderModel": provider_model,
            }
        )
        return next_session, "clarification"

    # 6. Turns 1..4: Progressive Hint
    max_allowed_hints = (
        CHALLENGE_LIMITS["maxHintsAfterClarification"]
        if session.clarificationUsed
        else CHALLENGE_LIMITS["maxHints"]
    )
    can_give_hint = session.hintCount < max_allowed_hints
    next_hint_count = session.hintCount + 1 if can_give_hint else session.hintCount
    clamped_hint = min(4, max(1, next_hint_count))
    next_hint_rec = f"hint_{clamped_hint}"
    action_taken: TutorActionTaken = (
        "nudge_no_hint"
        if not can_give_hint
        else next_hint_rec  # type: ignore[assignment]
    )

    fallback_assessment = assessment or TutorAssessment(
        responseClassification="incorrect",
        correctnessAssessment=CorrectnessAssessment(
            isFullyCorrect=False,
            hasInitialBounds=False,
            hasMidSequence465=False,
            hasBoundaryUpdates=False,
            hasFinalIndex5=False,
            hasInspectedCount3=False,
        ),
        reasoningEvidence=[],
        correctReasoning=[],
        incorrectReasoning=[],
        misconception=None,
        missingKnowledge=["Full trace missing"],
        conceptualUnderstanding="none",
        proceduralUnderstanding="none",
        learnerStrengths=[],
        recommendedTeachingStrategy="step_by_step_guidance",
        explanationMode="step_by_step",
        nextSocraticQuestion=None,
        tutorMessage="Please check the Concept Card and trace each step.",
        hintRecommendation=next_hint_rec,  # type: ignore[arg-type]
        solutionRecommendation=False,
        verifiedProgress=session.verifiedProgress,
        summaryDraft=None,
        assessmentConfidence=0.5,
        groundingStatus="grounded",
    )

    safe_hint_message = _sanitize_tutor_message_for_stage(
        fallback_assessment.tutorMessage, action_taken, fallback_assessment, problem, custom_question
    )
    next_progress = _merge_verified_progress(
        session.verifiedProgress, fallback_assessment.verifiedProgress, False, False
    )
    strategy = (
        "socratic_questioning"
        if action_taken == "nudge_no_hint"
        else fallback_assessment.recommendedTeachingStrategy
    )

    tutor_msg = ConversationMessage(
        id=f"msg-tutor-{next_turn}-{ts}",
        role="tutor",
        content=safe_hint_message,
        turnNumber=next_turn,
        createdAt=now,
        actionTaken=action_taken,
        teachingStrategy=strategy,
        explanationMode=fallback_assessment.explanationMode,
        providerMode=provider_mode,
        providerModel=provider_model,
    )
    next_session = session.model_copy(
        update={
            "updatedAt": now,
            "turnCount": next_turn,
            "hintCount": next_hint_count,
            "messages": [*session.messages, learner_msg, tutor_msg],
            "previousLearnerResponses": [*session.previousLearnerResponses, learner_display_content],
            "assessmentEvidence": next_evidence,
            "misconceptionsObserved": next_misconceptions,
            "teachingStrategiesUsed": [*session.teachingStrategiesUsed, strategy],
            "explanationModesUsed": [*session.explanationModesUsed, fallback_assessment.explanationMode],
            "verifiedProgress": next_progress,
            "checklist": _merge_question_checklist(session.checklist, fallback_assessment, False),
            "visualization": compute_visualization_from_progress(next_progress, False, False, problem),
            "lastProviderMode": provider_mode,
            "lastProviderModel": provider_model,
        }
    )
    return next_session, action_taken
