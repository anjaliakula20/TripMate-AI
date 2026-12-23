import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Download,
  GitBranch,
  Menu,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CurriculumView } from './components/CurriculumView';
import { PlannerView } from './components/PlannerView';
import { ValidationView } from './components/ValidationView';
import { WorkflowView } from './components/WorkflowView';
import type { TravelRequest, TravelThread, WorkspaceTab } from './types/travel';
import { exportThreadAsJson, exportThreadAsMarkdown } from './utils/exportPlan';

const STORAGE_KEY = 'tripmate_threads_cache_v1';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof Compass }> = [
  { id: 'planner', label: 'Planner', icon: Compass },
  { id: 'workflow', label: 'Workflow', icon: GitBranch },
  { id: 'curriculum', label: 'Curriculum', icon: BookOpen },
  { id: 'validation', label: 'Validation', icon: ShieldCheck },
];

async function consumeSseStream(
  response: Response,
  handlers: {
    onThread?: (thread: TravelThread) => void;
    onUpdate?: (thread: TravelThread) => void;
    onDone?: (thread: TravelThread) => void;
    onError?: (error: string, thread?: TravelThread) => void;
  }
) {
  if (!response.body) {
    throw new Error('Server did not return a readable event stream.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventName = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(dataStr);
      } catch {
        continue;
      }

      if (eventName === 'thread' && payload.thread) {
        handlers.onThread?.(payload.thread as TravelThread);
      } else if ((eventName === 'agent_update' || eventName === 'checkpoint') && payload.thread) {
        handlers.onUpdate?.(payload.thread as TravelThread);
      } else if (eventName === 'done' && payload.thread) {
        handlers.onDone?.(payload.thread as TravelThread);
      } else if (eventName === 'error') {
        handlers.onError?.(
          typeof payload.error === 'string' ? payload.error : 'Workflow encountered an error.',
          payload.thread as TravelThread | undefined
        );
      }
    }
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('planner');
  const [threads, setThreads] = useState<TravelThread[]>(() => {
    try {
      const cached = localStorage.getItem(STORAGE_KEY);
      return cached ? (JSON.parse(cached) as TravelThread[]) : [];
    } catch {
      return [];
    }
  });
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const activeThread = threads.find((t) => t.threadId === activeThreadId) ?? null;

  const persistCache = useCallback((list: TravelThread[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 20)));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const upsertThread = useCallback(
    (incoming: TravelThread) => {
      setThreads((prev) => {
        const exists = prev.some((t) => t.threadId === incoming.threadId);
        const next = exists
          ? prev.map((t) => (t.threadId === incoming.threadId ? incoming : t))
          : [incoming, ...prev];
        next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        persistCache(next);
        return next;
      });
    },
    [persistCache]
  );

  // Sync saved threads from Express checkpoint store on load
  useEffect(() => {
    fetch('/api/threads')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.threads)) {
          setThreads(data.threads);
          persistCache(data.threads);
        }
      })
      .catch(() => {
        // Keep local cache if offline
      });
  }, [persistCache]);

  const handleStartPlan = async (request: TravelRequest) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreamError(null);
    setIsStreaming(true);
    setActiveTab('planner');

    try {
      const response = await fetch('/api/plan/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `Request failed with status ${response.status}`);
      }

      await consumeSseStream(response, {
        onThread: (t) => {
          setActiveThreadId(t.threadId);
          upsertThread(t);
        },
        onUpdate: (t) => {
          upsertThread(t);
        },
        onDone: (t) => {
          upsertThread(t);
        },
        onError: (msg, t) => {
          setStreamError(msg);
          if (t) upsertThread(t);
        },
      });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setStreamError(err instanceof Error ? err.message : 'Unable to complete travel planning.');
      }
    } finally {
      setIsStreaming(false);
    }
  };

  const handleRefinePlan = async (threadId: string, instruction: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreamError(null);
    setIsStreaming(true);

    try {
      const response = await fetch(`/api/threads/${encodeURIComponent(threadId)}/refine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instruction }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `Refinement failed with status ${response.status}`);
      }

      await consumeSseStream(response, {
        onThread: (t) => upsertThread(t),
        onUpdate: (t) => upsertThread(t),
        onDone: (t) => upsertThread(t),
        onError: (msg, t) => {
          setStreamError(msg);
          if (t) upsertThread(t);
        },
      });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setStreamError(err instanceof Error ? err.message : 'Unable to refine travel plan.');
      }
    } finally {
      setIsStreaming(false);
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    try {
      await fetch(`/api/threads/${encodeURIComponent(threadId)}`, { method: 'DELETE' });
    } catch {
      // Remove locally even if server request fails
    }
    setThreads((prev) => {
      const next = prev.filter((t) => t.threadId !== threadId);
      persistCache(next);
      return next;
    });
    if (activeThreadId === threadId) {
      setActiveThreadId(null);
      setStreamError(null);
    }
  };

  const handleNewTrip = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveThreadId(null);
    setStreamError(null);
    setActiveTab('planner');
    setMobileMenuOpen(false);
  };

  const handleSelectThread = (threadId: string) => {
    setActiveThreadId(threadId);
    setStreamError(null);
    setActiveTab('planner');
    setMobileMenuOpen(false);
  };

  const currentTabLabel = NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? 'Planner';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 flex items-center justify-between border-b border-slate-200">
        <button
          type="button"
          onClick={handleNewTrip}
          className="text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          TripMate AI
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4">
        <button
          type="button"
          onClick={handleNewTrip}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Trip
        </button>
      </div>

      <nav className="px-3 space-y-1" aria-label="Workspace sections">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </nav>

      <div className="mt-6 flex-1 min-h-0 flex flex-col border-t border-slate-200">
        <div className="px-5 pt-4 pb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Saved Sessions</span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{threads.length}</span>
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
          {threads.length === 0 ? (
            <p className="px-2 py-3 text-xs text-slate-400 leading-relaxed">
              Checkpointed trips appear here so you can resume any session later.
            </p>
          ) : (
            threads.map((item) => {
              const selected = item.threadId === activeThreadId;
              return (
                <div
                  key={item.threadId}
                  className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition-colors ${
                    selected ? 'bg-blue-50/70 text-blue-900' : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectThread(item.threadId)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-xs font-medium truncate">{item.title}</div>
                    <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      {item.threadId} · {item.checkpoints.length} cp
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteThread(item.threadId)}
                    aria-label={`Delete ${item.title}`}
                    className="p-1 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb Left — Single Action Right */}
        <header className="sticky top-0 z-20 h-14 px-5 lg:px-10 bg-white/95 backdrop-blur border-b border-slate-200 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 whitespace-nowrap shrink-0">TripMate AI</span>
              <span className="text-slate-300 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 truncate">
                {activeTab === 'planner' && activeThread?.plan
                  ? activeThread.plan.profile.destination
                  : currentTabLabel}
              </span>
            </div>
          </div>

          <div className="relative shrink-0">
            {activeThread?.plan ? (
              <>
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export Plan
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-44 rounded-lg border border-slate-200 bg-white shadow-sm py-1 z-30">
                    <button
                      type="button"
                      onClick={() => {
                        exportThreadAsMarkdown(activeThread);
                        setExportMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      Download Markdown (.md)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportThreadAsJson(activeThread);
                        setExportMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
                    >
                      Download State (.json)
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={handleNewTrip}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                New Trip
              </button>
            )}
          </div>
        </header>

        <main className="flex-1">
          {activeTab === 'planner' && (
            <PlannerView
              thread={activeThread}
              isStreaming={isStreaming}
              error={streamError}
              onStartPlan={handleStartPlan}
              onRefinePlan={handleRefinePlan}
              onOpenWorkflow={() => setActiveTab('workflow')}
            />
          )}
          {activeTab === 'workflow' && (
            <WorkflowView thread={activeThread} onStartNewTrip={handleNewTrip} />
          )}
          {activeTab === 'curriculum' && <CurriculumView />}
          {activeTab === 'validation' && <ValidationView />}
        </main>
      </div>
    </div>
  );
}
