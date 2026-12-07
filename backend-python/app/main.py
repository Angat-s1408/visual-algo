"""Standalone FastAPI application exposing all LUMEN backend endpoints."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from app.providers import ProviderError
from app.schemas import CreateSessionRequest, ResetRequest, TurnRequest
from app.tutor_service import TutorService

_REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(_REPO_ROOT / ".env.local")
load_dotenv(_REPO_ROOT / ".env")


def create_app(tutor_service: Optional[TutorService] = None) -> FastAPI:
    app = FastAPI(
        title="LUMEN Python Backend",
        description="Standalone FastAPI backend for LUMEN AI Learning Companion (Gemini API)",
        version="1.0.0",
    )

    cors_raw = os.environ.get(
        "CORS_ORIGIN",
        "http://localhost:3005,http://127.0.0.1:3005,http://localhost:3000,http://127.0.0.1:3000",
    )
    allowed_origins = [o.strip() for o in cors_raw.split(",") if o.strip()]

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    service = tutor_service or TutorService()

    @app.get("/api/health")
    async def health() -> dict[str, object]:
        status = service.get_provider_status()
        return {
            "ok": True,
            "service": "lumen",
            "runtime": "python-fastapi",
            "providers": {
                "geminiConfigured": status["geminiConfigured"],
                "geminiModel": status["geminiModel"],
            },
        }

    @app.post("/api/session", status_code=201)
    async def create_session(request: Request) -> JSONResponse:
        raw_body = await request.body()
        custom_input = None
        problem_index = 0
        if raw_body:
            try:
                payload = json.loads(raw_body)
            except json.JSONDecodeError:
                return JSONResponse(status_code=400, content={"error": "Malformed JSON request body."})
            try:
                parsed = CreateSessionRequest.model_validate(payload if isinstance(payload, dict) else {})
            except ValidationError:
                return JSONResponse(status_code=400, content={"error": "Invalid session creation payload."})
            custom_input = parsed.customQuestion
            problem_index = parsed.problemIndex if parsed.problemIndex is not None else 0

        session = (
            await service.create_custom_run(custom_input)
            if custom_input is not None
            else service.create_run(problem_index)
        )
        providers = service.get_provider_status()
        return JSONResponse(
            status_code=201,
            content={
                "session": session.model_dump(mode="json"),
                "providers": providers,
            },
        )

    @app.get("/api/session")
    async def get_session(runId: Optional[str] = Query(default=None)) -> JSONResponse:
        if not runId:
            return JSONResponse(
                status_code=400,
                content={"error": "Missing required query parameter: runId"},
            )
        session = service.get_run(runId)
        if session is None:
            return JSONResponse(
                status_code=404,
                content={"error": "Session not found or expired. Please start a new run."},
            )
        return JSONResponse(
            status_code=200,
            content={
                "session": session.model_dump(mode="json"),
                "providers": service.get_provider_status(),
            },
        )

    @app.post("/api/session/reset")
    async def reset_session(request: Request) -> JSONResponse:
        raw_body = await request.body()
        if raw_body:
            try:
                payload = json.loads(raw_body)
            except json.JSONDecodeError:
                payload = {}
        else:
            payload = {}

        try:
            parsed = ResetRequest.model_validate(payload if isinstance(payload, dict) else {})
        except ValidationError:
            return JSONResponse(
                status_code=400,
                content={"error": "Invalid reset request payload."},
            )

        session = (
            await service.create_custom_run(parsed.customQuestion, parsed.previousRunId)
            if parsed.customQuestion is not None
            else service.reset_run(
                parsed.previousRunId,
                next_problem=parsed.nextProblem,
                problem_index=parsed.problemIndex,
            )
        )
        return JSONResponse(
            status_code=200,
            content={
                "session": session.model_dump(mode="json"),
                "providers": service.get_provider_status(),
            },
        )

    @app.post("/api/tutor/turn")
    async def submit_turn(request: Request) -> JSONResponse:
        try:
            body = await request.json()
        except Exception:
            return JSONResponse(
                status_code=400,
                content={"error": "Malformed JSON request body."},
            )

        try:
            parsed = TurnRequest.model_validate(body)
        except ValidationError as exc:
            return JSONResponse(
                status_code=400,
                content={
                    "error": "Invalid turn request.",
                    "issues": [err["msg"] for err in exc.errors()],
                },
            )

        try:
            result = await service.process_turn(parsed)
            return JSONResponse(
                status_code=200,
                content={
                    "session": result.session.model_dump(mode="json"),
                    "actionTaken": result.action_taken,
                    "deduplicated": result.deduplicated,
                    "fallbackReason": result.fallback_reason,
                },
            )
        except ValueError as err:
            msg = str(err)
            if msg == "SESSION_NOT_FOUND":
                return JSONResponse(
                    status_code=404,
                    content={"error": "Session not found or expired. Please start a new run."},
                )
            if msg == "SESSION_COMPLETED":
                return JSONResponse(
                    status_code=409,
                    content={
                        "error": (
                            "This run is already completed. Click Start New Run to begin a fresh attempt."
                        )
                    },
                )
            return JSONResponse(
                status_code=500,
                content={
                    "error": "An unexpected server error occurred. Your turn was not consumed.",
                    "turnConsumed": False,
                },
            )
        except ProviderError as err:
            status = (
                429
                if err.code == "RATE_LIMITED"
                else (504 if err.code == "TIMEOUT" else 503)
            )
            return JSONResponse(
                status_code=status,
                content={
                    "error": str(err),
                    "retryable": err.retryable,
                    "turnConsumed": False,
                },
            )
        except Exception:
            return JSONResponse(
                status_code=500,
                content={
                    "error": "An unexpected server error occurred. Your turn was not consumed.",
                    "turnConsumed": False,
                },
            )

    return app


app = create_app()
