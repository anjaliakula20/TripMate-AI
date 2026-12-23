export interface CurriculumFileArtifact {
  filename: string;
  language: string;
  description: string;
  code: string;
}

export interface CurriculumObjective {
  number: string;
  title: string;
  description: string;
  skills: string[];
  deliverable: string;
  liveMapping: string;
  artifacts: CurriculumFileArtifact[];
}

export const CURRICULUM_OBJECTIVES: CurriculumObjective[] = [
  {
    number: '01',
    title: 'Analyse Travel Planning Requirements and Design Multi-Agent Architecture',
    description:
      'Break a complex travel query into isolated agent responsibilities, define shared state schemas, and map how external travel search, LLM reasoning, checkpoint persistence, and the web client communicate.',
    skills: ['Generative AI', 'Large Language Models', 'Google Cloud Platform', 'Vertex AI', 'Cloud Computing'],
    deliverable: 'Six-node directed acyclic workflow (Parser -> Flights & Hotels -> Itinerary -> Budget -> Advisor).',
    liveMapping: 'Inspect the live execution graph in the Workflow tab to see shared state updates across each agent.',
    artifacts: [
      {
        filename: 'architecture.md',
        language: 'markdown',
        description: 'System architecture connecting client, API server, agent graph, search grounding, and checkpoint store.',
        code: `# TripMate AI — Multi-Agent Architecture

## Directed State Graph
1. Request Parser Agent     -> Extracts origin, destination, dates, travelers, budget, interests
2. Flight Research Agent    -> Retrieves flight options (AviationStack / Search Grounding)
3. Hotel Research Agent     -> Researches stays near target neighborhoods (Tavily / Search Grounding)
4. Itinerary Planner Agent  -> Sequences realistic day-by-day schedules with transit buffers
5. Budget Estimator Agent   -> Reconciles flights, stays, dining, activities, and contingency
6. Final Advisor Agent      -> Synthesizes top picks, etiquette notes, and refinement guidance

## Shared State Schema (TypedDict / TypeScript)
- thread_id: unique session identifier for checkpoint recovery
- request: validated user input payload
- profile: normalized trip constraints & assumptions
- flights / hotels: grounded candidate options with source URLs
- itinerary: ordered day-by-day activity plan
- budget: itemized expense table & variance vs user budget
- recommendation: cohesive summary + ethical transparency note`,
      },
    ],
  },
  {
    number: '02',
    title: 'Implement Natural-Language Request Processing and LLM Integration',
    description:
      'Apply strict input validation and structured prompt engineering so free-form travel requests convert into typed JSON contracts before downstream agents execute.',
    skills: ['Prompt Engineering', 'Natural Language Processing', 'Problem Solving', 'Critical Thinking'],
    deliverable: 'Validated REST schemas (Zod in this live runtime, Pydantic in Python reference) with JSON output enforcement.',
    liveMapping: 'Every request sent from Planner runs through Zod validation and structured JSON schema generation.',
    artifacts: [
      {
        filename: 'schemas.py',
        language: 'python',
        description: 'Reference FastAPI + Pydantic v2 schemas for TripMate AI request processing.',
        code: `from datetime import date
from typing import List, Optional
from pydantic import BaseModel, Field, model_validator

class TravelRequestSchema(BaseModel):
    natural_prompt: str = Field(..., min_length=10, max_length=2000)
    origin: Optional[str] = Field(default=None, max_length=80)
    destination: Optional[str] = Field(default=None, max_length=80)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    travelers: int = Field(default=2, ge=1, le=12)
    budget_usd: Optional[float] = Field(default=None, gt=100, le=250000)
    travel_style: str = Field(default="balanced", pattern="^(relaxed|balanced|packed|luxury|budget)$")
    interests: List[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def verify_date_order(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self`,
      },
      {
        filename: 'prompts.py',
        language: 'python',
        description: 'Structured system prompt templates designed for deterministic multi-agent handoffs.',
        code: `from langchain_core.prompts import ChatPromptTemplate

PARSER_PROMPT = ChatPromptTemplate.from_messages([
    ("system", """You are the Request Parser Agent in TripMate AI.
Extract origin, destination, country, dates, days, travelers, budgetUsd,
travelStyle, and interests. State every assumption explicitly when fields
are omitted from the natural-language prompt."""),
    ("human", "Travel request: {natural_prompt}\\nHints: {hints}")
])

ADVISOR_PROMPT = ChatPromptTemplate.from_messages([
    ("system", """You are the Final Travel Advisor Agent.
Recommend one flight and one hotel using exact IDs from state. Include
practical tips, packing advice, local etiquette, and an explicit note
reminding users to verify live pricing before booking."""),
    ("human", "State summary: {state_json}")
])`,
      },
    ],
  },
  {
    number: '03',
    title: 'Develop and Orchestrate Multi-Agent Travel Planning Workflows',
    description:
      'Coordinate specialized agents over shared workflow state with parallel fan-out for research nodes and durable checkpointing keyed by unique thread identifiers.',
    skills: ['Python Programming', 'AI Solution Design', 'Google Cloud Platform', 'Machine Learning'],
    deliverable: 'Multi-agent state orchestrator with thread-scoped checkpoint history and follow-up refinement.',
    liveMapping: 'Resume any saved thread in the sidebar and submit follow-up edits (e.g., "Lower budget by $500").',
    artifacts: [
      {
        filename: 'graph.py',
        language: 'python',
        description: 'Reference LangGraph workflow using PostgresSaver for thread-based checkpointing.',
        code: `import os
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.postgres import PostgresSaver
from typing_extensions import TypedDict

class TripState(TypedDict):
    thread_id: str
    natural_prompt: str
    profile: dict
    flights: list[dict]
    hotels: list[dict]
    itinerary: list[dict]
    budget: dict
    recommendation: dict

def build_workflow(conn_uri: str):
    builder = StateGraph(TripState)
    builder.add_node("parser", parse_request_node)
    builder.add_node("flights", flight_agent_node)
    builder.add_node("hotels", hotel_agent_node)
    builder.add_node("itinerary", itinerary_agent_node)
    builder.add_node("budget", budget_agent_node)
    builder.add_node("advisor", advisor_agent_node)

    builder.add_edge(START, "parser")
    builder.add_edge("parser", "flights")
    builder.add_edge("parser", "hotels")
    builder.add_edge(["flights", "hotels"], "itinerary")
    builder.add_edge("itinerary", "budget")
    builder.add_edge("budget", "advisor")
    builder.add_edge("advisor", END)

    checkpointer = PostgresSaver.from_conn_string(conn_uri)
    checkpointer.setup()
    return builder.compile(checkpointer=checkpointer)`,
      },
    ],
  },
  {
    number: '04',
    title: 'Design and Integrate a Web-Based Travel Planning Application',
    description:
      'Deliver a clean, responsive web workspace connected to REST and Server-Sent Events (SSE) endpoints so travelers inspect live agent progress, flights, hotels, daily schedules, and expenses.',
    skills: ['AI Ethics and Governance', 'Critical Thinking', 'Communication'],
    deliverable: 'Interactive web planner with streaming progress, source citations, session history, and plan export.',
    liveMapping: 'You are interacting with the complete web client—complete with transparent price estimates and source links.',
    artifacts: [
      {
        filename: 'main.py',
        language: 'python',
        description: 'Reference FastAPI application exposing REST endpoints for trip generation and thread retrieval.',
        code: `from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from uuid import uuid4
from schemas import TravelRequestSchema
from graph import build_workflow

app = FastAPI(title="TripMate AI API", version="1.0.0")

@app.post("/api/plan/stream")
async def stream_trip_plan(payload: TravelRequestSchema):
    thread_id = f"tm_{uuid4().hex[:10]}"
    # Execute workflow nodes and emit SSE progress events
    async def event_generator():
        yield f"data: {{\\"type\\": \\"thread\\", \\"threadId\\": \\"{thread_id}\\"}}\\n\\n"
        # ... emit node_start, node_complete, checkpoint, and done events
    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.get("/api/threads/{thread_id}")
async def get_thread(thread_id: str):
    if not thread_id.startswith("tm_"):
        raise HTTPException(status_code=400, detail="Invalid thread identifier")
    return load_thread_from_checkpoint(thread_id)`,
      },
    ],
  },
  {
    number: '05',
    title: 'Evaluate, Test and Deploy the Intelligent Travel Planning System',
    description:
      'Validate input boundaries, API resilience, thread checkpoint continuity, and containerization readiness before presenting the final deployment.',
    skills: ['Testing & QA', 'Error Handling', 'Docker Containerization', 'Production Deployment'],
    deliverable: 'Live automated validation runner plus production-ready Dockerfile and docker-compose configuration.',
    liveMapping: 'Open the Validation tab to execute live backend checks against schema rules, checkpointing, and error paths.',
    artifacts: [
      {
        filename: 'Dockerfile',
        language: 'dockerfile',
        description: 'Multi-stage production container configuration.',
        code: `FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./
EXPOSE 3000
CMD ["npx", "tsx", "server.ts"]`,
      },
      {
        filename: 'docker-compose.yml',
        language: 'yaml',
        description: 'Reference local stack linking TripMate AI with PostgreSQL checkpoint storage.',
        code: `services:
  tripmate:
    build: .
    ports:
      - "3000:3000"
    environment:
      - GEMINI_API_KEY=\${GEMINI_API_KEY}
      - NODE_ENV=production
    depends_on:
      postgres:
        condition: service_healthy

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: tripmate_checkpoints
      POSTGRES_USER: tripmate
      POSTGRES_PASSWORD: change_me_locally
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U tripmate"]
      interval: 5s
      timeout: 5s
      retries: 5
    volumes:
      - pgdata:/var/lib/postgresql/data

volumes:
  pgdata:`,
      },
    ],
  },
];

export const INSPIRATION_PRESETS = [
  {
    id: 'kyoto-autumn',
    title: 'Kyoto & Uji Cultural Escape',
    subtitle: '5 days · 2 travelers · $3,400',
    image: '/src/assets/images/hero_kyoto_editorial_1798018526514.jpg',
    prompt:
      'Plan a 5-day balanced cultural trip to Kyoto, Japan for 2 travelers departing from San Francisco with a $3,400 total budget. We love historic temples, Uji matcha, neighborhood ramen, and staying near Gion or Higashiyama.',
    origin: 'San Francisco',
    destination: 'Kyoto, Japan',
    days: 5,
    travelers: 2,
    budgetUsd: 3400,
    travelStyle: 'balanced' as const,
  },
  {
    id: 'tokyo-design',
    title: 'Tokyo Design & Coffee Week',
    subtitle: '6 days · 1 traveler · $2,800',
    image: '/src/assets/images/dest_tokyo_skyline_1798018527025.jpg',
    prompt:
      'Plan a 6-day solo trip to Tokyo departing from London with a $2,800 budget. Focus on contemporary architecture in Aoyama, specialty coffee roasters, vintage bookshops in Jimbocho, and casual izakaya dining.',
    origin: 'London',
    destination: 'Tokyo, Japan',
    days: 6,
    travelers: 1,
    budgetUsd: 2800,
    travelStyle: 'balanced' as const,
  },
  {
    id: 'amalfi-coast',
    title: 'Amalfi Coast Slow Getaway',
    subtitle: '5 days · 2 travelers · $4,200',
    image: '/src/assets/images/dest_amalfi_coast_1798018527837.jpg',
    prompt:
      'Plan a relaxed 5-day coastal trip to the Amalfi Coast, Italy for 2 travelers from New York with a $4,200 budget. Prioritize scenic ferry hops, cliffside lemon groves, coastal walks, and family-run trattorias.',
    origin: 'New York',
    destination: 'Amalfi Coast, Italy',
    days: 5,
    travelers: 2,
    budgetUsd: 4200,
    travelStyle: 'relaxed' as const,
  },
  {
    id: 'swiss-alps',
    title: 'Swiss Alpine Rail Loop',
    subtitle: '4 days · 2 travelers · $3,900',
    image: '/src/assets/images/dest_swiss_alps_1798018527748.jpg',
    prompt:
      'Plan a 4-day scenic rail trip through Zurich, Lucerne, and Interlaken in Switzerland for 2 travelers departing from Paris with a $3,900 budget. Focus on panoramic trains, alpine lakes, moderate day hikes, and local bakeries.',
    origin: 'Paris',
    destination: 'Swiss Alps, Switzerland',
    days: 4,
    travelers: 2,
    budgetUsd: 3900,
    travelStyle: 'balanced' as const,
  },
];
