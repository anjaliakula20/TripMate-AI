# TripMate AI

Intelligent multi-agent travel planning workspace that transforms natural-language trip requests into structured flight options, hotel recommendations, day-by-day itineraries, itemized budget breakdowns, and personalized travel advice.

## Live Demo

- **Development Preview (AI Studio sign-in required):** [https://ais-dev-kzk5zbadjwfnkv626rclgy-1036285782391.asia-northeast1.run.app](https://ais-dev-kzk5zbadjwfnkv626rclgy-1036285782391.asia-northeast1.run.app)
- **Public URL (active after clicking Publish in AI Studio):** `https://ais-pre-kzk5zbadjwfnkv626rclgy-1036285782391.asia-northeast1.run.app`

> **Note:** If the public URL returns HTTP 404, open AI Studio, click **Publish** to deploy the app live, and confirm the final published URL shown in the Publish panel.

## Features

- **Natural-Language Trip Planner** — Enter a plain-language request (with optional structured overrides for origin, destination, dates, travelers, budget, and pace) and watch results stream live as each agent finishes.
- **Six-Agent Directed Workflow** — Coordinates specialized agents with parallel research fan-out:
  1. **Request Parser** — Extracts normalized trip dates, travelers, budget, interests, and explicit assumptions.
  2. **Flight Research** — Evaluates airlines, airport routes, durations, and estimated fares with Google Search grounding citations.
  3. **Hotel Research** — Compares neighborhoods, stay tiers, guest ratings, and nightly rates.
  4. **Itinerary Planner** — Builds a realistic, geographically clustered day-by-day schedule.
  5. **Budget Estimator** — Produces a balanced expense ledger across flights, accommodation, dining, activities, transit, and contingency reserves.
  6. **Final Advisor** — Selects top flight and hotel picks and adds practical tips, packing reminders, local etiquette, and AI verification guidance.
- **Thread-Based Session Checkpointing** — Every completed workflow node writes a checkpoint snapshot tied to a unique `tm_*` thread identifier. Saved sessions appear in the sidebar so you can resume and refine any itinerary (for example, lowering the budget or adjusting the pace).
- **Curriculum Blueprints** — Interactive reference across all 5 course objectives with copyable/downloadable Python, FastAPI, Pydantic, LangGraph (`PostgresSaver`), and Docker files.
- **System Validation Suite** — Live backend test runner verifying input validation, chronological date guards, budget bounds, thread ID sanitization, atomic checkpoint round-trips, agent graph topology, and API configuration.
- **Exportable Plans** — Download completed trips as formatted **Markdown** (`.md`) or full checkpoint state **JSON** (`.json`).

## Architecture

```text
User Request (React + Vite)
        |
        v  (Zod validation + SSE stream)
Express Backend (server.ts)
        |
        v
  [01] Request Parser
        |
   +----+----+  (Parallel fan-out)
   |         |
   v         v
[02A]      [02B]
Flights    Hotels
(Grounded Search)
   |         |
   +----+----+  (Fan-in merge)
        |
        v
  [03] Itinerary Planner
        |
        v
  [04] Budget Estimator
        |
        v
  [05] Final Advisor
        |
        v
Atomic Checkpoint Store (server/data/checkpoints.json)
```

## Course Curriculum Mapping

| Objective | Focus | Implementation in Repository |
| --- | --- | --- |
| **01** | Multi-agent requirements & architecture | `WorkflowView.tsx` DAG inspector and `src/data/curriculum.ts` |
| **02** | NLP request processing & structured LLM output | `TravelRequestSchema` (Zod) in `server/agents.ts` & Gemini JSON schemas |
| **03** | Multi-agent orchestration & session checkpointing | Parallel fan-out pipeline in `server/agents.ts` & `server/checkpoints.ts` |
| **04** | Web interface, REST/SSE integration & AI governance | `PlannerView.tsx`, streaming SSE endpoints, citation links & ethics note |
| **05** | Validation, testing & containerization | `POST /api/validation/run`, `ValidationView.tsx`, `Dockerfile`, `docker-compose.yml` |

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health and configuration check |
| `GET` | `/api/threads` | List saved checkpointed travel sessions |
| `GET` | `/api/threads/:threadId` | Fetch full thread state and checkpoint history |
| `DELETE` | `/api/threads/:threadId` | Delete a saved session thread |
| `POST` | `/api/plan/stream` | Validate input and stream a new 6-agent travel plan over SSE |
| `POST` | `/api/threads/:threadId/refine` | Resume an existing thread checkpoint and apply follow-up edits over SSE |
| `POST` | `/api/validation/run` | Execute the live 7-check system validation suite |

## Project Structure

```text
.
├── server.ts                  # Express + Vite server, SSE streams, validation routes
├── server/
│   ├── agents.ts              # Zod schemas & 6-agent parallel travel pipeline
│   ├── checkpoints.ts         # Atomic JSON thread checkpoint store
│   └── gemini.ts              # Server-side @google/genai client with timeouts & retries
├── src/
│   ├── App.tsx                # Workspace shell, sidebar threads, SSE consumer, exports
│   ├── components/
│   │   ├── PlannerView.tsx    # Composer, live progress, flights/hotels/itinerary/budget tabs
│   │   ├── WorkflowView.tsx   # Visual DAG state graph & checkpoint ledger
│   │   ├── CurriculumView.tsx # 5-objective syllabus & downloadable reference blueprints
│   │   └── ValidationView.tsx # Live backend test runner UI
│   ├── data/curriculum.ts     # Curriculum content & preset itineraries
│   ├── types/travel.ts        # Shared TypeScript interfaces
│   ├── utils/exportPlan.ts    # Formatting & Markdown/JSON export helpers
│   ├── assets/images/         # Editorial destination imagery
│   └── index.css              # Tailwind v4 design tokens & typography
├── Dockerfile                 # Multi-stage production container build
├── docker-compose.yml         # Local containerized deployment with persistent volume
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend:** Express 4, Server-Sent Events (SSE), Zod
- **AI & Grounding:** `@google/genai` (Interactions API with `gemini-helium`, structured JSON outputs, and Google Search grounding)
- **Persistence:** Atomic file-backed checkpoint store (`server/data/checkpoints.json`) with browser cache synchronization
- **Deployment:** Docker & Docker Compose (plus reference Python/FastAPI/LangGraph/PostgreSQL blueprints inside the Curriculum tab)

## Getting Started Locally

### Prerequisites

- Node.js 22+
- A Gemini API key

### Installation

```bash
npm install
cp .env.example .env
```

Set your `GEMINI_API_KEY` inside `.env`:

```env
GEMINI_API_KEY="your_api_key_here"
```

### Run in Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production Build

```bash
npm run build
npm run lint
npm start
```

### Docker Deployment

```bash
export GEMINI_API_KEY="your_api_key_here"
docker compose up --build
```

The application serves on port `3000` and persists saved session checkpoints inside the `tripmate_data` volume.

## Transparency & Verification Note

Flight prices, schedules, hotel nightly rates, and activity costs generated by AI agents are planning estimates. Travelers should verify live availability, pricing, visa rules, and opening hours directly with providers before booking.
