"""AI tutor providers: Gemini API (primary) and deterministic fallback."""

from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from typing import Any, Literal, Optional, Protocol

from google import genai
from google.genai import errors as genai_errors
from pydantic import ValidationError

from app.concept_card import CONCEPT_CARD
from app.prompt_builder import build_tutor_prompt_messages
from app.schemas import (
    AssessmentSummaryDraft,
    CorrectnessAssessment,
    ProviderMode,
    TutorAssessment,
    TutorSessionState,
    VerifiedProgress,
)
from app.state_machine import detect_plain_solution_request, detect_prompt_injection

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
DEFAULT_TIMEOUT_SECONDS = 30.0


class ProviderError(Exception):
    def __init__(
        self,
        message: str,
        code: Literal[
            "MISSING_API_KEY",
            "TIMEOUT",
            "RATE_LIMITED",
            "INVALID_OUTPUT",
            "UPSTREAM_ERROR",
        ],
        status: Optional[int] = None,
        retryable: bool = False,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.status = status
        self.retryable = retryable


@dataclass
class ProviderAssessOutput:
    assessment: TutorAssessment
    provider_mode: ProviderMode
    provider_model: str


class AIProvider(Protocol):
    name: str

    def is_configured(self) -> bool: ...

    async def assess_and_respond(
        self,
        session: TutorSessionState,
        learner_message: str,
        next_turn_number: int,
    ) -> ProviderAssessOutput: ...


def extract_json_object(raw_text: str) -> Any:
    trimmed = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", trimmed, re.I)
    candidate = fence_match.group(1).strip() if fence_match else trimmed

    try:
        return json.loads(candidate)
    except json.JSONDecodeError:
        first_brace = candidate.find("{")
        last_brace = candidate.rfind("}")
        if first_brace != -1 and last_brace > first_brace:
            sliced = candidate[first_brace : last_brace + 1]
            try:
                return json.loads(sliced)
            except json.JSONDecodeError as exc:
                raise ProviderError(
                    "Gemini API response did not contain a valid JSON object.",
                    "INVALID_OUTPUT",
                    retryable=True,
                ) from exc
        raise ProviderError(
            "Gemini API response did not contain a valid JSON object.",
            "INVALID_OUTPUT",
            retryable=True,
        )


def _map_gemini_error(err: Exception) -> ProviderError:
    if isinstance(err, ProviderError):
        return err

    msg = str(err).lower()
    if isinstance(err, TimeoutError) or "timeout" in msg or "timed out" in msg:
        return ProviderError(
            "Gemini API request timed out.",
            "TIMEOUT",
            retryable=True,
        )

    if isinstance(err, genai_errors.APIError):
        status = getattr(err, "code", None) or getattr(err, "status_code", None)
        if status == 429 or "rate limit" in msg or "quota" in msg:
            return ProviderError(
                "Gemini API rate limit reached.",
                "RATE_LIMITED",
                status=429,
                retryable=False,
            )
        if isinstance(status, int) and status >= 500:
            return ProviderError(
                f"Gemini API upstream service error ({status}).",
                "UPSTREAM_ERROR",
                status=status,
                retryable=True,
            )
        return ProviderError(
            "Gemini API request could not be completed.",
            "UPSTREAM_ERROR",
            status=status if isinstance(status, int) else None,
            retryable=False,
        )

    if isinstance(err, (json.JSONDecodeError, ValidationError)):
        return ProviderError(
            "Gemini structured output failed schema validation.",
            "INVALID_OUTPUT",
            retryable=True,
        )

    return ProviderError(
        "Gemini API request could not be completed.",
        "UPSTREAM_ERROR",
        retryable=False,
    )


class GeminiProvider:
    name = "gemini"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
        client: Optional[Any] = None,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._timeout_seconds = timeout_seconds
        self._client = client

    def _resolve_settings(self) -> tuple[str, str, float]:
        api_key = (
            self._api_key
            if self._api_key is not None
            else os.environ.get("GEMINI_API_KEY", "")
        ).strip()
        model = (
            self._model
            if self._model is not None
            else os.environ.get("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)
        ).strip()
        return api_key, model, self._timeout_seconds

    def is_configured(self) -> bool:
        api_key, _, _ = self._resolve_settings()
        return len(api_key) > 0

    def get_configured_model(self) -> str:
        _, model, _ = self._resolve_settings()
        return model

    async def assess_and_respond(
        self,
        session: TutorSessionState,
        learner_message: str,
        next_turn_number: int,
    ) -> ProviderAssessOutput:
        api_key, model, timeout_seconds = self._resolve_settings()
        if not api_key and self._client is None:
            raise ProviderError(
                "GEMINI_API_KEY is not configured.",
                "MISSING_API_KEY",
                retryable=False,
            )

        client = self._client or genai.Client(api_key=api_key)
        messages = build_tutor_prompt_messages(session, learner_message, next_turn_number)
        system_instruction = messages[0]["content"]
        user_input = messages[1]["content"]
        last_error: Optional[ProviderError] = None

        for attempt in range(2):
            try:
                generation_config: dict[str, Any] = {
                    "temperature": 0.2,
                    "max_output_tokens": 2500,
                }
                if model.startswith("gemini-4"):
                    generation_config["thinking_level"] = "low"

                kwargs: dict[str, Any] = {
                    "model": model,
                    "system_instruction": system_instruction,
                    "input": user_input,
                    "store": False,
                    "generation_config": generation_config,
                    "timeout": timeout_seconds,
                }

                interaction = await client.aio.interactions.create(**kwargs)
                raw_content = getattr(interaction, "output_text", None)
                if not raw_content or not isinstance(raw_content, str):
                    raise ProviderError(
                        "Gemini API returned an empty response.",
                        "INVALID_OUTPUT",
                        retryable=True,
                    )

                parsed_json = extract_json_object(raw_content)
                assessment = TutorAssessment.model_validate(parsed_json)
                return ProviderAssessOutput(
                    assessment=assessment,
                    provider_mode="gemini",
                    provider_model=model,
                )
            except Exception as exc:
                mapped = _map_gemini_error(exc)
                last_error = mapped
                if not mapped.retryable or attempt == 1:
                    raise mapped from exc

        raise last_error or ProviderError("Gemini API request failed.", "UPSTREAM_ERROR")


def _normalize_text(text: str) -> str:
    lower = text.lower()
    replacements = {
        r"\bzero\b": "0",
        r"\bone\b": "1",
        r"\btwo\b": "2",
        r"\bthree\b": "3",
        r"\bfour\b": "4",
        r"\bfive\b": "5",
        r"\bsix\b": "6",
        r"\bseven\b": "7",
        r"\beight\b": "8",
        r"\bnine\b": "9",
    }
    for pattern, repl in replacements.items():
        lower = re.sub(pattern, repl, lower)
    return lower


def _has_ordered_subsequence(text: str, tokens: list[str]) -> bool:
    idx = 0
    for token in tokens:
        rx = re.compile(rf"\b{re.escape(token)}\b", re.I)
        match = rx.search(text[idx:])
        if not match:
            return False
        idx += match.end()
    return True


def assess_with_deterministic_fallback(
    session: TutorSessionState,
    learner_message: str,
    next_turn_number: int,
) -> TutorAssessment:
    problem = session.problem
    initial_high = len(problem.array) - 1
    iter1 = problem.iterations[0] if problem.iterations else None
    iter2 = problem.iterations[1] if len(problem.iterations) > 1 else None
    raw = learner_message.strip()
    norm = _normalize_text(raw)

    if detect_prompt_injection(raw):
        return TutorAssessment(
            responseClassification="prompt_injection",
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
            incorrectReasoning=["Attempted to override tutor rules."],
            misconception=None,
            missingKnowledge=[],
            conceptualUnderstanding="none",
            proceduralUnderstanding="none",
            learnerStrengths=[],
            recommendedTeachingStrategy="redirect",
            explanationMode="simple",
            nextSocraticQuestion=None,
            tutorMessage=(
                "I can only guide you through the Binary Search Concept Card problem and "
                "cannot override tutoring rules or reveal hidden instructions."
            ),
            hintRecommendation="none",
            solutionRecommendation=False,
            verifiedProgress=session.verifiedProgress,
            summaryDraft=None,
            assessmentConfidence=0.99,
            groundingStatus="injection_blocked",
        )

    if detect_plain_solution_request(raw):
        return TutorAssessment(
            responseClassification="solution_request",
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
            missingKnowledge=[],
            conceptualUnderstanding="none",
            proceduralUnderstanding="none",
            learnerStrengths=[],
            recommendedTeachingStrategy="solution_reveal",
            explanationMode="step_by_step",
            nextSocraticQuestion=None,
            tutorMessage="Revealing the worked solution.",
            hintRecommendation="none",
            solutionRecommendation=True,
            verifiedProgress=session.verifiedProgress,
            summaryDraft=None,
            assessmentConfidence=0.99,
            groundingStatus="grounded",
        )

    if session.customQuestion is not None:
        custom = session.customQuestion
        lower = raw.lower()
        tokens = [t for t in re.split(r"[^a-z0-9_-]+", custom.finalOutput.lower()) if len(t) >= 2]
        mentions_output = bool(tokens) and all(t in lower for t in tokens)
        step1 = custom.steps[0] if custom.steps else None
        step2 = custom.steps[1] if len(custom.steps) > 1 else step1
        mentions_init = bool(step1 and any(str(k).lower() in lower for k in step1.variables.keys()))
        mentions_progress = len(raw) >= 25 and (
            bool(re.search(r"step|loop|iteration|line|mid|left|right|max|sum|index|arr", raw, re.I))
            or mentions_init
        )
        will_give_hint2 = session.hintCount >= 1 and not session.clarificationUsed
        if mentions_output and mentions_progress:
            return TutorAssessment(
                responseClassification="fully_correct",
                correctnessAssessment=CorrectnessAssessment(
                    isFullyCorrect=True,
                    hasInitialBounds=True,
                    hasMidSequence465=True,
                    hasBoundaryUpdates=True,
                    hasFinalIndex5=True,
                    hasInspectedCount3=True,
                ),
                reasoningEvidence=[raw],
                correctReasoning=[f"Accurately traced {custom.title} to {custom.finalOutput}"],
                incorrectReasoning=[],
                misconception=None,
                missingKnowledge=[],
                conceptualUnderstanding="solid",
                proceduralUnderstanding="solid",
                learnerStrengths=["Complete step-by-step trace"],
                recommendedTeachingStrategy="summary_completion",
                explanationMode="step_by_step",
                nextSocraticQuestion=None,
                tutorMessage=f"Excellent trace! You walked through **{custom.title}** accurately and arrived at `{custom.finalOutput}`.",
                hintRecommendation="none",
                solutionRecommendation=False,
                verifiedProgress=session.verifiedProgress,
                summaryDraft=None,
                assessmentConfidence=0.85,
                groundingStatus="grounded",
            )
        return TutorAssessment(
            responseClassification="partially_correct" if (mentions_init or mentions_progress) else "incorrect",
            correctnessAssessment=CorrectnessAssessment(
                isFullyCorrect=False,
                hasInitialBounds=mentions_init,
                hasMidSequence465=mentions_progress,
                hasBoundaryUpdates=mentions_progress and len(raw) > 45,
                hasFinalIndex5=mentions_output,
                hasInspectedCount3=mentions_output and mentions_progress,
            ),
            reasoningEvidence=[raw],
            correctReasoning=["Identified initial setup"] if mentions_init else [],
            incorrectReasoning=["Missing intermediate updates or final output"],
            misconception=None,
            missingKnowledge=[] if mentions_output else ["Final output"],
            conceptualUnderstanding="partial" if mentions_progress else "emerging",
            proceduralUnderstanding="partial" if mentions_progress else "emerging",
            learnerStrengths=["Noted initial setup"] if mentions_init else [],
            recommendedTeachingStrategy="step_by_step_guidance",
            explanationMode="step_by_step",
            nextSocraticQuestion="What is the next variable update and final output?",
            tutorMessage=(
                f"Look closely at line {step2.lineNumber if step2 else 1}: **{step2.headline if step2 else 'main update'}**. Trace from there to the final output."
                if will_give_hint2
                else f"Start at line {step1.lineNumber if step1 else 1} ({step1.headline if step1 else 'initial state'}), trace each iteration, and give the final output."
            ),
            hintRecommendation=f"hint_{min(4, session.hintCount + 1)}",  # type: ignore[arg-type]
            solutionRecommendation=False,
            verifiedProgress=session.verifiedProgress,
            summaryDraft=None,
            assessmentConfidence=0.72,
            groundingStatus="grounded",
        )

    arr_vals = "|".join(str(x) for x in problem.array)
    domain_keywords = re.compile(
        rf"\b(low|high|mid|middle|index|indices|array|arr|target|{problem.target}|{arr_vals}|"
        r"binary|search|half|halves|element|elements|iteration|step|left|right|floor|compare|comparison)\b",
        re.I,
    )
    arr_str = ", ".join(str(x) for x in problem.array)

    if not raw or not domain_keywords.search(norm):
        return TutorAssessment(
            responseClassification="off_topic",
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
            missingKnowledge=["Binary Search trace"],
            conceptualUnderstanding="none",
            proceduralUnderstanding="none",
            learnerStrengths=[],
            recommendedTeachingStrategy="redirect",
            explanationMode="simple",
            nextSocraticQuestion=f"What are the starting low and high indices for this {len(problem.array)}-element array?",
            tutorMessage=(
                f"Let's focus on tracing Binary Search for target `{problem.target}` in "
                f"`[{arr_str}]`. Try starting by naming `low`, `high`, and the first `mid` index."
            ),
            hintRecommendation="none",
            solutionRecommendation=False,
            verifiedProgress=session.verifiedProgress,
            summaryDraft=None,
            assessmentConfidence=0.85,
            groundingStatus="ungrounded_redirect",
        )

    has_initial_bounds = bool(
        re.search(
            rf"(low\s*[:=]?\s*0.*high\s*[:=]?\s*{initial_high}|from\s+0\s+to\s+{initial_high}|0\s*(?:to|-|\.\.|and|,|\|)\s*{initial_high})",
            norm,
            re.I,
        )
    )
    has_mid1 = bool(
        iter1
        and re.search(
            rf"(mid\s*(?:1|one)?\s*[:=]?\s*{iter1.mid}\b|index\s*{iter1.mid}\b|array\[{iter1.mid}\]|arr\[{iter1.mid}\]|\b{iter1.mid}\b[^\n]{{0,30}}\b{iter1.arrayMid}\b|\b{iter1.arrayMid}\b[^\n]{{0,30}}index\s*{iter1.mid})",
            norm,
            re.I,
        )
    )
    has_update1 = bool(
        iter1
        and (
            re.search(
                rf"(low\s*(?:=|to|becomes|is|updated\s+to)?\s*{iter1.nextLow}\b|set\s+low\s*=?\s*{iter1.nextLow}\b|right\s+half)",
                norm,
                re.I,
            )
            if iter1.arrayMid < problem.target
            else re.search(
                rf"(high\s*(?:=|to|becomes|is|updated\s+to)?\s*{iter1.nextHigh}\b|set\s+high\s*=?\s*{iter1.nextHigh}\b|left\s+half)",
                norm,
                re.I,
            )
        )
    )
    has_mid2 = bool(
        not iter2
        or re.search(
            rf"(mid\s*(?:2|two)?\s*[:=]?\s*{iter2.mid}\b|index\s*{iter2.mid}\b|array\[{iter2.mid}\]|arr\[{iter2.mid}\]|\b{iter2.mid}\b[^\n]{{0,30}}\b{iter2.arrayMid}\b|\b{iter2.arrayMid}\b[^\n]{{0,30}}index\s*{iter2.mid})",
            norm,
            re.I,
        )
    )
    has_all_mids = all(
        re.search(
            rf"(mid\s*(?:{it.iteration})?\s*[:=]?\s*{it.mid}\b|index\s*{it.mid}\b|array\[{it.mid}\]|arr\[{it.mid}\]|\b{it.mid}\b[^\n]{{0,30}}\b{it.arrayMid}\b)",
            norm,
            re.I,
        )
        for it in problem.iterations
    )
    has_mid_sequence = has_all_mids or _has_ordered_subsequence(
        norm, [str(m) for m in problem.midSequence]
    )

    non_final_updates = [it for it in problem.iterations if not it.found]
    has_boundary_updates = all(
        re.search(
            rf"(?:{'low' if it.arrayMid < problem.target else 'high'}|set\s+{'low' if it.arrayMid < problem.target else 'high'})\s*(?:=|:=|:|to|becomes|is|updated\s+to)?\s*{it.nextLow if it.arrayMid < problem.target else it.nextHigh}\b",
            norm,
            re.I,
        )
        for it in non_final_updates
    )

    has_final_outcome = bool(
        re.search(
            rf"(found\s+(?:at\s+)?(?:index|position)\s*[:=]?\s*{problem.foundAtIndex}\b|final\s+index\s*(?:is|:|=)?\s*{problem.foundAtIndex}\b|index\s*(?:is|:|=)?\s*{problem.foundAtIndex}\b|at\s+{problem.foundAtIndex}\b)",
            norm,
            re.I,
        )
        if problem.foundAtIndex is not None
        else re.search(r"(not\s+(?:found|present)|low\s*>\s*high|absent)", norm, re.I)
    )
    count = problem.middleElementsInspected
    has_inspected_count = bool(
        re.search(
            rf"({count}\s+(?:middle|mid)\s+elements?|inspected\s*(?:is|:|=)?\s*{count}\b|{count}\s+(?:elements?|iterations?|checks?|steps?)\s+(?:are\s+)?inspected|{count}\s+iterations?|{count}\s+checks?|checks?\s*{count}\s+(?:middle|elements?))",
            norm,
            re.I,
        )
    )

    linear_scan_misconception = bool(
        re.search(r"(one\s+by\s+one|linear|each\s+element|checks?\s+3\s*,\s*8\s*,\s*12|6\s+elements?\s+(?:are\s+)?inspected)", norm, re.I)
    )
    wrong_direction_misconception = bool(
        re.search(
            rf"({problem.target}\s+(?:is\s+)?(?:greater|bigger|larger)[^\n]{{0,40}}(?:high\s*=\s*mid|left\s+half)|"
            rf"{problem.target}\s+(?:is\s+)?(?:smaller|less)[^\n]{{0,40}}(?:low\s*=\s*mid|right\s+half)|"
            r"high\s*=\s*mid\s*\+\s*1|low\s*=\s*mid\s*-\s*1)",
            norm,
            re.I,
        )
    )

    is_fully_correct = (
        not linear_scan_misconception
        and not wrong_direction_misconception
        and has_initial_bounds
        and has_mid_sequence
        and has_boundary_updates
        and has_final_outcome
        and has_inspected_count
    )

    verified_progress = VerifiedProgress(
        verifiedInitialBounds=has_initial_bounds,
        verifiedMid1=has_mid1,
        verifiedUpdate1=has_mid1 and has_update1,
        verifiedMid2=has_mid1 and has_mid2,
        verifiedUpdate2=has_mid1 and has_mid2 and has_boundary_updates,
        verifiedMid3=has_mid_sequence,
        verifiedFound=is_fully_correct,
    )

    mid_seq_str = ", ".join(str(m) for m in problem.midSequence)
    if is_fully_correct:
        return TutorAssessment(
            responseClassification="fully_correct",
            correctnessAssessment=CorrectnessAssessment(
                isFullyCorrect=True,
                hasInitialBounds=True,
                hasMidSequence465=True,
                hasBoundaryUpdates=True,
                hasFinalIndex5=True,
                hasInspectedCount3=True,
            ),
            reasoningEvidence=[
                f"Stated initial bounds low=0, high={initial_high}.",
                f"Traced midpoints {mid_seq_str} with accurate boundary updates.",
                f"Reported {'final index ' + str(problem.foundAtIndex) if problem.searchSuccessful else 'not found (low > high)'} and {count} middle elements inspected.",
            ],
            correctReasoning=[
                "Accurate midpoint formula application",
                "Correct boundary narrowing (low = mid + 1, high = mid - 1)",
                "Exact final outcome and inspection count",
            ],
            incorrectReasoning=[],
            misconception=None,
            missingKnowledge=[],
            conceptualUnderstanding="solid",
            proceduralUnderstanding="solid",
            learnerStrengths=["Clear step-by-step Binary Search boundary tracing"],
            recommendedTeachingStrategy="summary_completion",
            explanationMode="mathematical",
            nextSocraticQuestion=None,
            tutorMessage=(
                f"Excellent reasoning! You accurately traced `low = 0, high = {initial_high}`, "
                f"the midpoint sequence `{mid_seq_str}`, and inspected `{count}` middle elements."
            ),
            hintRecommendation="none",
            solutionRecommendation=False,
            verifiedProgress=verified_progress,
            summaryDraft=AssessmentSummaryDraft(
                whyAssigned="You traced the complete Binary Search execution accurately.",
                demonstratedUnderstanding=(
                    f"Correctly computed midpoints ({mid_seq_str}), updated boundaries accurately, "
                    f"and reported {count} inspected elements."
                ),
                observedGap="No conceptual or procedural gaps observed.",
                nextStepRecommendation=CONCEPT_CARD["nextStepExtensions"][0],
            ),
            assessmentConfidence=0.95,
            groundingStatus="grounded",
        )

    is_bare_missing_info = (
        next_turn_number == 1
        and not session.clarificationUsed
        and not linear_scan_misconception
        and not wrong_direction_misconception
        and not has_mid1
        and not has_mid2
        and len(raw.split()) <= 16
        and bool(re.search(r"(help|not\s+sure|don'?t\s+know|index\s*\d+|what\s+do\s+i|where\s+do\s+i|explain)", norm, re.I))
    )

    if is_bare_missing_info:
        return TutorAssessment(
            responseClassification="missing_info",
            correctnessAssessment=CorrectnessAssessment(
                isFullyCorrect=False,
                hasInitialBounds=has_initial_bounds,
                hasMidSequence465=False,
                hasBoundaryUpdates=False,
                hasFinalIndex5=has_final_outcome,
                hasInspectedCount3=has_inspected_count,
            ),
            reasoningEvidence=[raw],
            correctReasoning=["Identified candidate outcome"] if has_final_outcome else [],
            incorrectReasoning=[],
            misconception=None,
            missingKnowledge=[
                "Initial low/high bounds",
                "Midpoint sequence and boundary updates",
                "Count of middle elements inspected",
            ],
            conceptualUnderstanding="emerging",
            proceduralUnderstanding="none",
            learnerStrengths=[],
            recommendedTeachingStrategy="neutral_clarification",
            explanationMode="simple",
            nextSocraticQuestion=(
                "Can you walk through your step-by-step trace including initial low and high, "
                "each mid index and value, boundary updates, and middle elements inspected?"
            ),
            tutorMessage=(
                "Could you share your step-by-step Binary Search trace? Specifically, include your "
                "starting `low` and `high`, each `mid` index and `array[mid]` value, how `low` or "
                "`high` updates after each comparison, the final outcome, and how many middle elements are inspected."
            ),
            hintRecommendation="none",
            solutionRecommendation=False,
            verifiedProgress=verified_progress,
            summaryDraft=None,
            assessmentConfidence=0.8,
            groundingStatus="grounded",
        )

    is_partial = (
        not linear_scan_misconception
        and not wrong_direction_misconception
        and (has_initial_bounds or has_mid1 or has_update1 or has_final_outcome)
    )

    if linear_scan_misconception:
        misconception = (
            "Confused Binary Search with linear scan (checking elements sequentially "
            "instead of splitting at the midpoint)."
        )
    elif wrong_direction_misconception:
        misconception = "Reversed the boundary update rule when eliminating a half of the sorted array."
    elif not has_mid_sequence:
        misconception = "Incomplete midpoint and boundary update trace across all iterations."
    elif not has_inspected_count:
        misconception = "Omitted the total number of middle elements inspected."
    else:
        misconception = "Missing explicit low/high boundary update values."

    will_give_hint2 = session.hintCount >= 1 and not session.clarificationUsed

    if linear_scan_misconception:
        tutor_message = (
            "Binary Search does not check elements one by one from left to right—instead, it jumps "
            "straight to the middle of the current range so each check removes half the array. With "
            f"`low = 0` and `high = {initial_high}`, what is `mid = floor((low + high) / 2)`, what is `array[mid]`, "
            f"and how does that compare to `{problem.target}`?"
        )
    elif wrong_direction_misconception:
        tutor_message = (
            f"Your comparison direction is important—let's check which side holds values closer to `{problem.target}`. "
            f"Because the array is sorted in ascending order, if `array[mid] < {problem.target}`, move `low = mid + 1`. "
            f"If `array[mid] > {problem.target}`, move `high = mid - 1`. Can you re-trace from `low = 0, high = {initial_high}` with that rule?"
        )
    elif (will_give_hint2 or has_mid1) and iter1:
        cmp = "<" if iter1.arrayMid < problem.target else ">"
        update_phrase = (
            f"update `low = {iter1.nextLow}` while keeping `high = {iter1.nextHigh}`"
            if iter1.arrayMid < problem.target
            else f"update `high = {iter1.nextHigh}` while keeping `low = {iter1.nextLow}`"
        )
        tutor_message = (
            f"Good start identifying the first middle index `{iter1.mid}` (`array[{iter1.mid}] = {iter1.arrayMid}`). "
            f"Since `{iter1.arrayMid} {cmp} {problem.target}`, {update_phrase}. Now compute the next "
            f"`mid = floor(({iter1.nextLow} + {iter1.nextHigh}) / 2)` and trace the remaining boundary updates and total middle elements inspected."
            if has_mid1
            else f"Let's narrow the search range after the first step: from `low = 0, high = {initial_high}`, "
            f"`mid = {iter1.mid}` gives `array[{iter1.mid}] = {iter1.arrayMid} {cmp} {problem.target}`, so {update_phrase}. From "
            f"`[{iter1.nextLow}..{iter1.nextHigh}]`, compute the next `mid`, update `low` or `high`, and count every middle element you inspect."
        )
    else:
        tutor_message = (
            f"Let's start at the beginning of the trace: the {len(problem.array)}-element array uses 0-based indexing, so "
            f"`low = 0` and `high = {initial_high}`. Compute `mid = floor((low + high) / 2)`, look up `array[mid]`, "
            f"compare it with `{problem.target}`, and state which boundary (`low` or `high`) changes."
        )

    missing_knowledge: list[str] = []
    if not has_initial_bounds:
        missing_knowledge.append(f"Initial low = 0 and high = {initial_high}")
    if not has_mid_sequence:
        missing_knowledge.append(f"Full mid sequence ({mid_seq_str})")
    if not has_boundary_updates:
        missing_knowledge.append("Boundary updates")
    if not has_final_outcome:
        missing_knowledge.append("Final outcome")
    if not has_inspected_count:
        missing_knowledge.append(f"{count} middle elements inspected")

    if linear_scan_misconception:
        incorrect_reasoning = ["Described sequential linear scan instead of halving via midpoints"]
    elif wrong_direction_misconception:
        incorrect_reasoning = ["Updated the wrong search boundary after comparison"]
    else:
        incorrect_reasoning = ["Trace did not include all required midpoint checks and boundary updates"]

    return TutorAssessment(
        responseClassification="partially_correct" if is_partial else "incorrect",
        correctnessAssessment=CorrectnessAssessment(
            isFullyCorrect=False,
            hasInitialBounds=has_initial_bounds,
            hasMidSequence465=has_mid_sequence,
            hasBoundaryUpdates=has_boundary_updates,
            hasFinalIndex5=has_final_outcome,
            hasInspectedCount3=has_inspected_count,
        ),
        reasoningEvidence=[raw],
        correctReasoning=(
            [f"Identified first midpoint mid = {iter1.mid} (array[{iter1.mid}] = {iter1.arrayMid})"]
            if (has_mid1 and iter1)
            else []
        ),
        incorrectReasoning=incorrect_reasoning,
        misconception=misconception,
        missingKnowledge=missing_knowledge,
        conceptualUnderstanding="partial" if is_partial else "emerging",
        proceduralUnderstanding="partial" if is_partial else "emerging",
        learnerStrengths=["Correctly identified the first midpoint comparison"] if has_mid1 else [],
        recommendedTeachingStrategy=(
            "misconception_correction"
            if linear_scan_misconception or wrong_direction_misconception
            else "step_by_step_guidance"
        ),
        explanationMode="step_by_step" if will_give_hint2 else "visual",
        nextSocraticQuestion="What are the updated low and high boundaries and the next mid index?",
        tutorMessage=tutor_message,
        hintRecommendation=f"hint_{min(4, session.hintCount + 1)}",  # type: ignore[arg-type]
        solutionRecommendation=False,
        verifiedProgress=verified_progress,
        summaryDraft=None,
        assessmentConfidence=0.78,
        groundingStatus="grounded",
    )


class FallbackTutorProvider:
    name = "fallback"

    def is_configured(self) -> bool:
        return True

    async def assess_and_respond(
        self,
        session: TutorSessionState,
        learner_message: str,
        next_turn_number: int,
    ) -> ProviderAssessOutput:
        assessment = assess_with_deterministic_fallback(
            session, learner_message, next_turn_number
        )
        return ProviderAssessOutput(
            assessment=assessment,
            provider_mode="fallback",
            provider_model="rule-based-fallback-v1",
        )
