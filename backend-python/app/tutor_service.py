"""TutorService orchestrating session storage, Gemini evaluation, fallback, and state machine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.java_analyzer import build_deterministic_custom_question
from app.providers import (
    AIProvider,
    FallbackTutorProvider,
    GeminiProvider,
    ProviderAssessOutput,
    ProviderError,
)
from app.schemas import (
    CustomQuestionInput,
    CustomQuestionSpec,
    TurnRequest,
    TutorActionTaken,
    TutorSessionState,
)
from app.session_store import InMemorySessionStore
from app.state_machine import (
    apply_tutor_transition,
    detect_plain_solution_request,
    detect_prompt_injection,
)


@dataclass
class ProcessTurnResponse:
    session: TutorSessionState
    action_taken: TutorActionTaken
    deduplicated: bool
    fallback_reason: Optional[str] = None


class TutorService:
    def __init__(
        self,
        session_store: Optional[InMemorySessionStore] = None,
        primary_provider: Optional[AIProvider] = None,
        fallback_provider: Optional[AIProvider] = None,
        allow_fallback_on_provider_failure: bool = True,
    ) -> None:
        self.session_store = session_store or InMemorySessionStore()
        self.primary_provider = primary_provider or GeminiProvider()
        self.fallback_provider = fallback_provider or FallbackTutorProvider()
        self.allow_fallback_on_provider_failure = allow_fallback_on_provider_failure

    def create_run(
        self,
        problem_index: int = 0,
        custom_question: Optional[CustomQuestionSpec] = None,
    ) -> TutorSessionState:
        return self.session_store.create_session(problem_index, custom_question)

    async def create_custom_run(
        self,
        inp: CustomQuestionInput,
        previous_run_id: Optional[str] = None,
    ) -> TutorSessionState:
        if previous_run_id:
            self.session_store.delete_session(previous_run_id)
        spec = build_deterministic_custom_question(inp)
        return self.session_store.create_session(0, spec)

    def get_run(self, run_id: str) -> TutorSessionState | None:
        return self.session_store.get_session(run_id)

    def reset_run(
        self,
        previous_run_id: Optional[str] = None,
        next_problem: Optional[bool] = None,
        problem_index: Optional[int] = None,
    ) -> TutorSessionState:
        target_problem_index = problem_index if problem_index is not None else 0
        if previous_run_id:
            prev = self.session_store.get_session(previous_run_id)
            if prev is not None and problem_index is None:
                solved_prev = prev.status == "completed" and not prev.solutionRevealed
                if next_problem is True or (solved_prev and next_problem is not False):
                    target_problem_index = prev.problemIndex + 1
                else:
                    target_problem_index = prev.problemIndex
            self.session_store.delete_session(previous_run_id)
        return self.session_store.create_session(target_problem_index)

    def get_provider_status(self) -> dict[str, object]:
        gemini_configured = self.primary_provider.is_configured()
        gemini_model = (
            self.primary_provider.get_configured_model()
            if isinstance(self.primary_provider, GeminiProvider)
            else self.primary_provider.name
        )
        return {
            "geminiConfigured": gemini_configured,
            "geminiModel": gemini_model,
        }

    async def process_turn(self, request: TurnRequest) -> ProcessTurnResponse:
        fallback_reason: Optional[str] = None

        async def _handle(
            current_session: TutorSessionState,
        ) -> tuple[TutorSessionState, TutorActionTaken]:
            nonlocal fallback_reason

            if current_session.status != "active":
                raise ValueError("SESSION_COMPLETED")

            next_turn_number = current_session.turnCount + 1
            trimmed_message = request.message.strip()
            is_empty = request.action == "submit_response" and len(trimmed_message) == 0
            is_injection = request.action == "submit_response" and detect_prompt_injection(
                trimmed_message
            )
            is_show_solution = request.action == "show_solution" or (
                not is_injection and detect_plain_solution_request(trimmed_message)
            )

            provider_output: ProviderAssessOutput

            if is_show_solution or is_empty or is_injection:
                fallback_out = await self.fallback_provider.assess_and_respond(
                    current_session, trimmed_message, next_turn_number
                )
                provider_output = ProviderAssessOutput(
                    assessment=fallback_out.assessment,
                    provider_mode="backend_rule",
                    provider_model="deterministic-backend-guard",
                )
            elif self.primary_provider.is_configured():
                try:
                    provider_output = await self.primary_provider.assess_and_respond(
                        current_session, trimmed_message, next_turn_number
                    )
                except Exception as exc:
                    if not self.allow_fallback_on_provider_failure:
                        raise
                    err_msg = str(exc) or "Gemini API unavailable"
                    fallback_reason = (
                        f"Primary Gemini tutor encountered an issue ({err_msg}); "
                        "served via clearly labelled challenge-compliant fallback."
                    )
                    provider_output = await self.fallback_provider.assess_and_respond(
                        current_session, trimmed_message, next_turn_number
                    )
            else:
                if not self.allow_fallback_on_provider_failure:
                    raise ProviderError(
                        "GEMINI_API_KEY is not configured.",
                        "MISSING_API_KEY",
                        retryable=False,
                    )
                fallback_reason = (
                    "GEMINI_API_KEY is not configured; using clearly labelled fallback tutor."
                )
                provider_output = await self.fallback_provider.assess_and_respond(
                    current_session, trimmed_message, next_turn_number
                )

            return apply_tutor_transition(
                session=current_session,
                action=request.action,
                learner_message=trimmed_message,
                input_channel=request.inputChannel,
                assessment=provider_output.assessment,
                provider_mode=provider_output.provider_mode,
                provider_model=provider_output.provider_model,
            )

        result = await self.session_store.with_run_lock(
            request.runId, request.submissionId, _handle
        )

        return ProcessTurnResponse(
            session=result.session,
            action_taken=result.action_taken,
            deduplicated=result.deduplicated,
            fallback_reason=fallback_reason,
        )
