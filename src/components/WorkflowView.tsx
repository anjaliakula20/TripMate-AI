import { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Loader2,
  Check,
} from 'lucide-react';
import type { AgentNodeState, TravelThread } from '../types/travel';
import { formatDurationMs } from '../utils/exportPlan';

interface WorkflowViewProps {
  thread: TravelThread | null;
  onStartNewTrip: () => void;
}

const DEFAULT_TOPOLOGY: AgentNodeState[] = [
  {
    id: 'parser',
    name: 'Request Parser',
    role: 'Extracts structured dates, budget, travelers, and constraints from natural language.',
    curriculumStack: 'FastAPI · Pydantic · NLP',
    status: 'idle',
  },
  {
    id: 'flights',
    name: 'Flight Research',
    role: 'Searches realistic flight corridors, carriers, durations, and estimated fares.',
    curriculumStack: 'AviationStack · Search Grounding',
    status: 'idle',
  },
  {
    id: 'hotels',
    name: 'Hotel Research',
    role: 'Evaluates neighborhoods and accommodation tiers matching trip style and budget.',
    curriculumStack: 'Tavily · Search Grounding',
    status: 'idle',
  },
  {
    id: 'itinerary',
    name: 'Itinerary Planner',
    role: 'Sequences realistic day-by-day activities with transit pacing and dining ideas.',
    curriculumStack: 'LangGraph · Prompt Engineering',
    status: 'idle',
  },
  {
    id: 'budget',
    name: 'Budget Estimator',
    role: 'Balances flights, stays, dining, activities, transit, and contingency reserves.',
    curriculumStack: 'LangChain · Expense Modeling',
    status: 'idle',
  },
  {
    id: 'advisor',
    name: 'Final Advisor',
    role: 'Synthesizes recommended picks, practical tips, etiquette, and transparency notes.',
    curriculumStack: 'Synthesis · AI Ethics & Governance',
    status: 'idle',
  },
];

function StatusLabel({ status }: { status: AgentNodeState['status'] }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        Completed
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
        Running
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap shrink-0">
        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
      Idle
    </span>
  );
}

function NodeCard({ agent, stepLabel }: { agent: AgentNodeState; stepLabel: string }) {
  const borderClass =
    agent.status === 'running'
      ? 'border-blue-400 bg-blue-50/40'
      : agent.status === 'completed'
        ? 'border-emerald-200 bg-white'
        : agent.status === 'error'
          ? 'border-red-300 bg-red-50/40'
          : 'border-slate-200 bg-white';

  return (
    <div className={`rounded-lg border p-5 transition-colors ${borderClass}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {stepLabel} · {agent.curriculumStack}
          </div>
          <h3 className="mt-1 text-base font-semibold text-slate-900">{agent.name}</h3>
        </div>
        <StatusLabel status={agent.status} />
      </div>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">{agent.role}</p>
      {(agent.summary || agent.durationMs !== undefined || agent.error) && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className={agent.error ? 'text-red-700' : 'text-slate-700'}>
            {agent.error || agent.summary}
          </span>
          {agent.durationMs !== undefined && (
            <span className="font-mono tabular-nums text-slate-500 shrink-0">
              {formatDurationMs(agent.durationMs)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function WorkflowView({ thread, onStartNewTrip }: WorkflowViewProps) {
  const [copiedId, setCopiedId] = useState(false);
  const agents = thread?.agents?.length === 6 ? thread.agents : DEFAULT_TOPOLOGY;
  const parser = agents[0];
  const flights = agents[1];
  const hotels = agents[2];
  const itinerary = agents[3];
  const budget = agents[4];
  const advisor = agents[5];

  const handleCopyThreadId = () => {
    if (!thread) return;
    navigator.clipboard?.writeText(thread.threadId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div className="max-w-6xl mx-auto px-6 lg:px-10 py-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Objectives 01 &amp; 03 · Shared State Orchestration
          </p>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Multi-Agent Workflow &amp; Checkpoints
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
            Every travel request traverses a six-node directed graph with parallel fan-out for
            flight and hotel research. Completed steps write durable checkpoint snapshots linked to
            the session thread identifier.
          </p>
        </div>
        {thread ? (
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-xs text-slate-600 bg-white border border-slate-200 px-3 py-2 rounded-lg">
              {thread.threadId}
            </span>
            <button
              type="button"
              onClick={handleCopyThreadId}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedId ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy ID
                </>
              )}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartNewTrip}
            className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Start Planning
          </button>
        )}
      </div>

      {/* Directed Graph */}
      <section aria-label="Multi-agent state graph" className="space-y-4">
        <div className="max-w-2xl mx-auto">
          <NodeCard agent={parser} stepLabel="Node 01" />
        </div>

        <div className="flex flex-col items-center py-1 text-slate-400">
          <ArrowDown className="w-4 h-4" aria-hidden="true" />
          <span className="mt-1 text-xs text-slate-500">Parallel research fan-out</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          <NodeCard agent={flights} stepLabel="Node 02A" />
          <NodeCard agent={hotels} stepLabel="Node 02B" />
        </div>

        <div className="flex flex-col items-center py-1 text-slate-400">
          <ArrowDown className="w-4 h-4" aria-hidden="true" />
          <span className="mt-1 text-xs text-slate-500">Shared state merge (fan-in)</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          <NodeCard agent={itinerary} stepLabel="Node 03" />
          <NodeCard agent={budget} stepLabel="Node 04" />
          <NodeCard agent={advisor} stepLabel="Node 05" />
        </div>
      </section>

      {/* Checkpoint Ledger */}
      <section className="pt-4 border-t border-slate-200 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-slate-900">Session Checkpoint Ledger</h2>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {thread ? `${thread.checkpoints.length} snapshots saved` : 'No active thread'}
          </span>
        </div>

        {!thread || thread.checkpoints.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
            <p className="text-sm text-slate-600">
              Run a travel request in the Planner tab to inspect live state snapshots written after
              each workflow node.
            </p>
            <button
              type="button"
              onClick={onStartNewTrip}
              className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
            >
              Open Planner
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Step</th>
                  <th className="py-3 px-4">Checkpoint ID</th>
                  <th className="py-3 px-4">Node</th>
                  <th className="py-3 px-4">Snapshot Summary</th>
                  <th className="py-3 px-4 text-right">Recorded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {thread.checkpoints.map((cp) => (
                  <tr key={cp.checkpointId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {String(cp.stepNumber).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-800 whitespace-nowrap">
                      {cp.checkpointId}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {cp.nodeName}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{cp.note}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(cp.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
