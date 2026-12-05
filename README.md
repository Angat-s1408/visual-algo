# LUMEN — AI Learning Companion

**Teach, Don’t Tell. Think It Through. Discover the Answer.**

LUMEN is an adaptive Socratic AI learning companion built for the *AI Learning Companion — Teach, Don't Tell* challenge. Instead of handing learners immediate answers, LUMEN evaluates natural-language mathematical reasoning via the **Gemini API**, identifies specific misconceptions, delivers progressive hints, and guides learners step by step through the Binary Search Concept Card.

---

## Technology Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Design System:** Pure white (`#FFFFFF`) canvas, deep maroon (`#4A1028` / `#641B38`) primary cards & CTAs, soft rose (`#C58A9F`) accents, charcoal (`#202124`) text, light gray (`#EAEAEA`) borders
- **Standalone Backends (choose either):**
  - **Node.js (Express):** `backend-node/` (`http://127.0.0.1:4000`), `@google/genai` Interactions API + Zod v4 strict schema validation
  - **Python (FastAPI):** `backend-python/` (`http://127.0.0.1:8001`), `google-genai` Interactions API + Pydantic v2 strict schema validation
- **Primary AI Tutoring Intelligence:** Gemini API (`gemini-4-hydrogen` via `@google/genai` / `google-genai` Interactions API)
- **Testing:** Vitest, Supertest, React Testing Library, jsdom, Pytest

---

## Setup Instructions

```bash
npm install
npm --prefix backend-node install
cp .env.example .env
```

Configure server-side environment variables in `.env`:

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for live Gemini AI) | — | Server-side Google Gemini API key. Never prefixed with `NEXT_PUBLIC_`. |
| `GEMINI_MODEL` | No | `gemini-4-hydrogen` | Gemini model used with `interactions.create()`. |
| `BACKEND_URL` | No | `http://127.0.0.1:4000` | Standalone backend URL proxied by Next.js `/api/*`. |
| `NODE_BACKEND_PORT` | No | `4000` | Port for standalone Node.js Express backend. |
| `PYTHON_BACKEND_PORT` | No | `8001` | Port for standalone Python FastAPI backend. |

Run locally with the **Node.js (Express)** backend (`http://127.0.0.1:4000`) + Next.js frontend (`http://localhost:3005`):

```bash
# Terminal 1: Node.js Express backend
npm run dev:node

# Terminal 2: Next.js frontend proxying /api/* -> http://127.0.0.1:4000
npm run dev:with-node
```

Or run locally with the **Python (FastAPI)** backend (`http://127.0.0.1:8002`) + Next.js frontend (`http://localhost:3005`):

```bash
# One-time Python setup
python3 -m venv backend-python/.venv
backend-python/.venv/bin/pip install -r backend-python/requirements.txt

# Terminal 1: Python FastAPI backend
npm run dev:python

# Terminal 2: Next.js frontend proxying /api/* -> http://127.0.0.1:8001
npm run dev:with-python
```

Run tests, typecheck, and production build:

```bash
npm test
npm run test:node
npm run test:python
npm run typecheck
npm --prefix backend-node run typecheck
npm run build
```

---

## Gemini API Integration & Structured Output

1. `TutorPromptBuilder` (`src/lib/tutor/prompt-builder.ts` and `backend-python/app/prompt_builder.py`) embeds the authoritative Binary Search Concept Card, the fixed problem (`[3, 8, 12, 17, 23, 31, 38, 42, 56]`, target `31`), the internal reference trace, current session limits (turns, hints, clarification flag, prior misconceptions, prior strategies), and `<learner_input>` isolation tags.
2. `GeminiProvider` (`src/lib/tutor/providers/gemini.ts` and `backend-python/app/providers.py`) invokes the Gemini Interactions API (`interactions.create`) with `model="gemini-4-hydrogen"`, `store: false`, `response_format` JSON Schema enforcement, a 20-second timeout, and at most one safe retry on transient errors or malformed JSON.
3. `TutorAssessmentSchema` (`src/lib/tutor/schemas.ts` / `backend-python/app/schemas.py`) validates every field strictly at runtime before passing the assessment to the deterministic state machine.

---

## State Machine & Challenge Compliance

`TutorStateMachine` (`src/lib/tutor/state-machine.ts` / `backend-python/app/state_machine.py`) is the sole authority over application state—model outputs are treated as recommendations, never trusted directly:

- **Maximum 3 learner turns:** Every submitted response consumes 1 turn (including empty, off-topic, and prompt-injection messages). No responses accepted after Turn 3.
- **Maximum 2 progressive hints:** Hint 1 guides toward the first midpoint and comparison; Hint 2 narrows the remaining range without leaking the final answer.
- **Maximum 1 neutral clarification:** Permitted only on Turn 1 when essential trace details are missing without a conceptual error; never reveals a clue. If a clarification is used in Turn 1, at most **1 hint** may be given during the run.
- **Official Understanding Labels:** Computed strictly by backend rules (`Demonstrated Understanding`, `Developing`, `Getting Started`).
- **Anti-Spoiler Visualization:** `ArrayVisualizer` displays only verified midpoints; future midpoints and `foundIndex = 5` remain hidden until verified or authorized.
- **Show Solution & Start New Run:** Instant `Show Solution` control (or plain `"Show me the answer"`) ends the run with `Getting Started`. `Start New Run` resets all counters, context, misconceptions, and visualization.

---

## Deployment

- **Next.js + Node.js:** Deploy the Next.js app (e.g., Vercel) with `GEMINI_API_KEY` set as a server-side environment secret, or deploy `backend-node/` to Render/Fly.io/Railway and set `BACKEND_URL` on the frontend.
- **Python FastAPI:** Deploy `backend-python/` (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`) with `GEMINI_API_KEY` configured in the host environment.

---

## Known Limitations

- **Session Persistence:** `InMemorySessionStore` stores active runs in server memory with a 2-hour TTL; server restarts or multi-instance scaling without sticky routing or an external store (e.g., Redis) will not share in-memory runs across instances.
- **Live Gemini Evaluation:** Live Gemini reasoning requires setting `GEMINI_API_KEY` in `.env` (or runtime environment). Without a key, LUMEN clearly labels and operates in its challenge-compliant rule-based fallback mode.
