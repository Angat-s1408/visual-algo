"""In-memory session store with per-run asyncio locks, TTL cleanup, and idempotency."""

from __future__ import annotations

import asyncio
import time
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Awaitable, Callable, Optional

from app.schemas import CustomQuestionSpec, TutorActionTaken, TutorSessionState
from app.state_machine import create_new_session_state

SESSION_TTL_SECONDS = 2 * 60 * 60
MAX_IDEMPOTENCY_ENTRIES = 32


@dataclass
class TurnExecutionResult:
    session: TutorSessionState
    action_taken: TutorActionTaken
    deduplicated: bool


@dataclass
class _SessionBucket:
    session: TutorSessionState
    expires_at: float
    idempotency_cache: OrderedDict[str, TurnExecutionResult] = field(default_factory=OrderedDict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class InMemorySessionStore:
    def __init__(self) -> None:
        self._buckets: dict[str, _SessionBucket] = {}

    def _cleanup_expired(self) -> None:
        now = time.monotonic()
        expired_keys = [k for k, b in self._buckets.items() if b.expires_at <= now]
        for key in expired_keys:
            self._buckets.pop(key, None)

    def create_session(
        self,
        problem_index: int = 0,
        custom_question: Optional[CustomQuestionSpec] = None,
    ) -> TutorSessionState:
        self._cleanup_expired()
        run_id = f"run_{uuid.uuid4()}"
        session = create_new_session_state(run_id, problem_index, custom_question)
        self._buckets[run_id] = _SessionBucket(
            session=session,
            expires_at=time.monotonic() + SESSION_TTL_SECONDS,
        )
        return session.model_copy(deep=True)

    def get_session(self, run_id: str) -> TutorSessionState | None:
        self._cleanup_expired()
        bucket = self._buckets.get(run_id)
        if bucket is None:
            return None
        bucket.expires_at = time.monotonic() + SESSION_TTL_SECONDS
        return bucket.session.model_copy(deep=True)

    def delete_session(self, run_id: str) -> None:
        self._buckets.pop(run_id, None)

    async def with_run_lock(
        self,
        run_id: str,
        submission_id: str,
        handler: Callable[
            [TutorSessionState], Awaitable[tuple[TutorSessionState, TutorActionTaken]]
        ],
    ) -> TurnExecutionResult:
        self._cleanup_expired()
        bucket = self._buckets.get(run_id)
        if bucket is None:
            raise ValueError("SESSION_NOT_FOUND")

        async with bucket.lock:
            bucket.expires_at = time.monotonic() + SESSION_TTL_SECONDS
            cached = bucket.idempotency_cache.get(submission_id)
            if cached is not None:
                return TurnExecutionResult(
                    session=cached.session.model_copy(deep=True),
                    action_taken=cached.action_taken,
                    deduplicated=True,
                )

            snapshot = bucket.session.model_copy(deep=True)
            next_session, action_taken = await handler(snapshot)

            bucket.session = next_session.model_copy(deep=True)
            result = TurnExecutionResult(
                session=next_session.model_copy(deep=True),
                action_taken=action_taken,
                deduplicated=False,
            )

            if len(bucket.idempotency_cache) >= MAX_IDEMPOTENCY_ENTRIES:
                bucket.idempotency_cache.popitem(last=False)
            bucket.idempotency_cache[submission_id] = result

            return result

