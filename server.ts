import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import {
  createInitialAgents,
  executeTravelPipeline,
  RefinementRequestSchema,
  TravelRequestSchema,
} from './server/agents.ts';
import {
  deleteThread,
  getThread,
  isValidThreadId,
  listThreads,
  saveThread,
} from './server/checkpoints.ts';
import { formatGeminiError, hasGeminiKey } from './server/gemini.ts';
import type {
  AgentId,
  CheckpointSnapshot,
  TravelThread,
  ValidationCheckResult,
} from './src/types/travel.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '1mb' }));

function sendSse(res: Response, event: string, data: unknown): void {
  if (res.writableEnded) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function createThreadId(): string {
  return `tm_${crypto.randomBytes(5).toString('hex')}`;
}

function createCheckpointId(stepNumber: number): string {
  return `cp_${stepNumber}_${crypto.randomBytes(3).toString('hex')}`;
}

// Health endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'TripMate AI',
    geminiConfigured: hasGeminiKey(),
    checkpointCount: listThreads().length,
    timestamp: new Date().toISOString(),
  });
});

// List saved checkpointed threads
app.get('/api/threads', (_req: Request, res: Response) => {
  try {
    res.json({ threads: listThreads() });
  } catch (err) {
    console.error('Failed to list threads:', err);
    res.status(500).json({ error: 'Unable to read saved travel sessions.' });
  }
});

// Get single thread by ID
app.get('/api/threads/:threadId', (req: Request, res: Response) => {
  const { threadId } = req.params;
  if (!isValidThreadId(threadId)) {
    res.status(400).json({ error: 'Invalid thread identifier format.' });
    return;
  }
  const thread = getThread(threadId);
  if (!thread) {
    res.status(404).json({ error: 'Travel thread not found.' });
    return;
  }
  res.json({ thread });
});

// Delete a saved thread
app.delete('/api/threads/:threadId', (req: Request, res: Response) => {
  const { threadId } = req.params;
  if (!isValidThreadId(threadId)) {
    res.status(400).json({ error: 'Invalid thread identifier format.' });
    return;
  }
  const deleted = deleteThread(threadId);
  if (!deleted) {
    res.status(404).json({ error: 'Travel thread not found.' });
    return;
  }
  res.json({ deleted: true, threadId });
});

// Stream a fresh multi-agent travel planning run
app.post('/api/plan/stream', async (req: Request, res: Response) => {
  const parsed = TravelRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid travel request payload.',
      issues: parsed.error.issues.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      })),
    });
    return;
  }

  if (!hasGeminiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.',
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const keepalive = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 8000);
  req.on('close', () => clearInterval(keepalive));

  const request = parsed.data;
  const threadId = createThreadId();
  const now = new Date().toISOString();

  const initialThread: TravelThread = {
    threadId,
    title: request.destination
      ? `Trip to ${request.destination}`
      : request.naturalPrompt.slice(0, 48) + (request.naturalPrompt.length > 48 ? '...' : ''),
    destination: request.destination || undefined,
    createdAt: now,
    updatedAt: now,
    request,
    agents: createInitialAgents(),
    messages: [
      {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'user',
        content: request.naturalPrompt,
        timestamp: now,
      },
    ],
    checkpoints: [
      {
        checkpointId: createCheckpointId(0),
        stepNumber: 0,
        nodeName: 'start',
        timestamp: now,
        note: 'Validated request payload and initialized thread checkpoint.',
      },
    ],
    status: 'running',
  };

  let thread = saveThread(initialThread);
  sendSse(res, 'thread', { thread });

  const updateAgent = (
    agentId: AgentId,
    updater: (agent: TravelThread['agents'][number]) => TravelThread['agents'][number]
  ) => {
    thread = {
      ...thread,
      agents: thread.agents.map((a) => (a.id === agentId ? updater(a) : a)),
    };
  };

  try {
    const plan = await executeTravelPipeline(request, {
      onAgentStart: (agentId) => {
        updateAgent(agentId, (a) => ({
          ...a,
          status: 'running',
          startedAt: new Date().toISOString(),
          error: undefined,
        }));
        saveThread(thread);
        sendSse(res, 'agent_update', { thread });
      },
      onAgentComplete: (agentId, summary, durationMs) => {
        updateAgent(agentId, (a) => ({
          ...a,
          status: 'completed',
          completedAt: new Date().toISOString(),
          durationMs,
          summary,
        }));
        saveThread(thread);
        sendSse(res, 'agent_update', { thread });
      },
      onAgentError: (agentId, error) => {
        updateAgent(agentId, (a) => ({
          ...a,
          status: 'error',
          completedAt: new Date().toISOString(),
          error,
        }));
        saveThread(thread);
        sendSse(res, 'agent_update', { thread });
      },
      onCheckpoint: (nodeName, note, meta) => {
        const snapshot: CheckpointSnapshot = {
          checkpointId: createCheckpointId(thread.checkpoints.length),
          stepNumber: thread.checkpoints.length,
          nodeName,
          timestamp: new Date().toISOString(),
          note,
          ...(meta as Partial<CheckpointSnapshot>),
        };
        thread = {
          ...thread,
          checkpoints: [...thread.checkpoints, snapshot],
        };
        saveThread(thread);
        sendSse(res, 'checkpoint', { thread, snapshot });
      },
    });

    const finalCpId = thread.checkpoints[thread.checkpoints.length - 1]?.checkpointId;
    thread = saveThread({
      ...thread,
      title: `${plan.profile.destination} (${plan.profile.days}d)`,
      destination: plan.profile.destination,
      plan,
      status: 'completed',
      messages: [
        ...thread.messages,
        {
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          role: 'assistant',
          content: plan.recommendation.executiveSummary,
          timestamp: new Date().toISOString(),
          checkpointId: finalCpId,
        },
      ],
    });

    sendSse(res, 'done', { thread });
  } catch (err) {
    const friendly = formatGeminiError(err);
    console.error('Workflow pipeline error:', err);
    const failedAgents = thread.agents.map((a) =>
      a.status === 'running' ? { ...a, status: 'error' as const, error: friendly } : a
    );
    thread = saveThread({
      ...thread,
      agents: failedAgents,
      status: 'error',
      errorMessage: friendly,
    });
    sendSse(res, 'error', { error: friendly, thread });
  } finally {
    clearInterval(keepalive);
    res.end();
  }
});

// Refine an existing checkpointed thread
app.post('/api/threads/:threadId/refine', async (req: Request, res: Response) => {
  const { threadId } = req.params;
  if (!isValidThreadId(threadId)) {
    res.status(400).json({ error: 'Invalid thread identifier format.' });
    return;
  }

  const existing = getThread(threadId);
  if (!existing) {
    res.status(404).json({ error: 'Travel thread not found.' });
    return;
  }

  const parsed = RefinementRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid refinement instruction.',
    });
    return;
  }

  if (!hasGeminiKey()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.',
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const keepalive = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 8000);
  req.on('close', () => clearInterval(keepalive));

  const instruction = parsed.data.instruction;
  const now = new Date().toISOString();

  let thread = saveThread({
    ...existing,
    agents: createInitialAgents(),
    status: 'running',
    errorMessage: undefined,
    messages: [
      ...existing.messages,
      {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        role: 'user',
        content: instruction,
        timestamp: now,
      },
    ],
    checkpoints: [
      ...existing.checkpoints,
      {
        checkpointId: createCheckpointId(existing.checkpoints.length),
        stepNumber: existing.checkpoints.length,
        nodeName: 'refine_start',
        timestamp: now,
        note: `Resumed thread ${threadId} for follow-up refinement.`,
      },
    ],
  });

  sendSse(res, 'thread', { thread });

  const updateAgent = (
    agentId: AgentId,
    updater: (agent: TravelThread['agents'][number]) => TravelThread['agents'][number]
  ) => {
    thread = {
      ...thread,
      agents: thread.agents.map((a) => (a.id === agentId ? updater(a) : a)),
    };
  };

  try {
    const plan = await executeTravelPipeline(
      thread.request,
      {
        onAgentStart: (agentId) => {
          updateAgent(agentId, (a) => ({
            ...a,
            status: 'running',
            startedAt: new Date().toISOString(),
            error: undefined,
          }));
          saveThread(thread);
          sendSse(res, 'agent_update', { thread });
        },
        onAgentComplete: (agentId, summary, durationMs) => {
          updateAgent(agentId, (a) => ({
            ...a,
            status: 'completed',
            completedAt: new Date().toISOString(),
            durationMs,
            summary,
          }));
          saveThread(thread);
          sendSse(res, 'agent_update', { thread });
        },
        onAgentError: (agentId, error) => {
          updateAgent(agentId, (a) => ({
            ...a,
            status: 'error',
            completedAt: new Date().toISOString(),
            error,
          }));
          saveThread(thread);
          sendSse(res, 'agent_update', { thread });
        },
        onCheckpoint: (nodeName, note, meta) => {
          const snapshot: CheckpointSnapshot = {
            checkpointId: createCheckpointId(thread.checkpoints.length),
            stepNumber: thread.checkpoints.length,
            nodeName,
            timestamp: new Date().toISOString(),
            note,
            ...(meta as Partial<CheckpointSnapshot>),
          };
          thread = {
            ...thread,
            checkpoints: [...thread.checkpoints, snapshot],
          };
          saveThread(thread);
          sendSse(res, 'checkpoint', { thread, snapshot });
        },
      },
      instruction
    );

    const finalCpId = thread.checkpoints[thread.checkpoints.length - 1]?.checkpointId;
    thread = saveThread({
      ...thread,
      title: `${plan.profile.destination} (${plan.profile.days}d)`,
      destination: plan.profile.destination,
      plan,
      status: 'completed',
      messages: [
        ...thread.messages,
        {
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          role: 'assistant',
          content: plan.recommendation.executiveSummary,
          timestamp: new Date().toISOString(),
          checkpointId: finalCpId,
        },
      ],
    });

    sendSse(res, 'done', { thread });
  } catch (err) {
    const friendly = formatGeminiError(err);
    console.error('Refinement pipeline error:', err);
    thread = saveThread({
      ...thread,
      agents: thread.agents.map((a) =>
        a.status === 'running' ? { ...a, status: 'error' as const, error: friendly } : a
      ),
      status: 'error',
      errorMessage: friendly,
    });
    sendSse(res, 'error', { error: friendly, thread });
  } finally {
    clearInterval(keepalive);
    res.end();
  }
});

// Objective 5: Live Automated Validation Suite
app.post('/api/validation/run', (_req: Request, res: Response) => {
  const results: ValidationCheckResult[] = [];

  const runCheck = (
    id: string,
    category: ValidationCheckResult['category'],
    name: string,
    description: string,
    fn: () => string
  ) => {
    const start = Date.now();
    try {
      const details = fn();
      results.push({
        id,
        category,
        name,
        description,
        status: 'passed',
        durationMs: Date.now() - start,
        details,
      });
    } catch (err) {
      results.push({
        id,
        category,
        name,
        description,
        status: 'failed',
        durationMs: Date.now() - start,
        details: err instanceof Error ? err.message : String(err),
      });
    }
  };

  runCheck(
    'val_min_prompt',
    'validation',
    'Short prompt rejection',
    'Verifies Zod rejects travel prompts shorter than 10 characters.',
    () => {
      const parsed = TravelRequestSchema.safeParse({ naturalPrompt: 'hi' });
      if (parsed.success) throw new Error('Expected validation error for short prompt.');
      return `Rejected correctly: "${parsed.error.issues[0]?.message}"`;
    }
  );

  runCheck(
    'val_date_order',
    'validation',
    'Date chronology guard',
    'Ensures return dates earlier than departure dates are rejected.',
    () => {
      const parsed = TravelRequestSchema.safeParse({
        naturalPrompt: 'Plan a 4-day trip to Lisbon with museums and cafes.',
        startDate: '2027-06-15',
        endDate: '2027-06-10',
      });
      if (parsed.success) throw new Error('Expected validation error when endDate < startDate.');
      return `Rejected correctly: "${parsed.error.issues[0]?.message}"`;
    }
  );

  runCheck(
    'val_budget_bounds',
    'validation',
    'Budget range validation',
    'Blocks negative or unrealistically tiny budgets under $200.',
    () => {
      const parsed = TravelRequestSchema.safeParse({
        naturalPrompt: 'Plan a weekend getaway to Seattle for 2 travelers.',
        budgetUsd: -50,
      });
      if (parsed.success) throw new Error('Expected negative budget to fail.');
      return 'Rejected negative budget input cleanly.';
    }
  );

  runCheck(
    'val_thread_id_format',
    'error-handling',
    'Thread ID sanitization',
    'Rejects path-traversal or malformed thread identifiers before disk lookup.',
    () => {
      if (isValidThreadId('../../etc/passwd')) {
        throw new Error('Traversal string passed thread ID guard.');
      }
      if (!isValidThreadId('tm_a1b2c3d4e5')) {
        throw new Error('Valid thread ID failed guard.');
      }
      return 'Blocked malformed IDs and accepted valid tm_* identifiers.';
    }
  );

  runCheck(
    'val_checkpoint_roundtrip',
    'checkpoint',
    'Checkpoint write / read / delete cycle',
    'Tests atomic JSON persistence and full recovery of a synthetic session.',
    () => {
      const testId = 'tm_testcheck01';
      const now = new Date().toISOString();
      saveThread({
        threadId: testId,
        title: 'Synthetic Validation Check',
        createdAt: now,
        updatedAt: now,
        request: { naturalPrompt: 'Synthetic roundtrip validation test trip.' },
        agents: createInitialAgents(),
        messages: [],
        checkpoints: [
          {
            checkpointId: 'cp_0_test',
            stepNumber: 0,
            nodeName: 'validation',
            timestamp: now,
            note: 'Round-trip persistence check.',
          },
        ],
        status: 'completed',
      });
      const loaded = getThread(testId);
      const removed = deleteThread(testId);
      if (!loaded || loaded.checkpoints.length !== 1 || !removed) {
        throw new Error('Checkpoint round-trip verification failed.');
      }
      return 'Saved, retrieved, and cleaned up synthetic checkpoint atomically.';
    }
  );

  runCheck(
    'val_agent_graph',
    'workflow',
    'Six-agent graph topology',
    'Confirms all required multi-agent roles initialize cleanly in idle state.',
    () => {
      const agents = createInitialAgents();
      const expected = ['parser', 'flights', 'hotels', 'itinerary', 'budget', 'advisor'];
      const actual = agents.map((a) => a.id);
      if (expected.join(',') !== actual.join(',')) {
        throw new Error(`Unexpected agent order: ${actual.join(', ')}`);
      }
      return `Verified 6 initialized agents: ${actual.join(' -> ')}.`;
    }
  );

  runCheck(
    'val_gemini_env',
    'api',
    'Gemini API server configuration',
    'Checks server-side environment readiness without exposing any key value.',
    () => {
      if (!hasGeminiKey()) {
        throw new Error('GEMINI_API_KEY is missing from server environment.');
      }
      return 'Server-side GEMINI_API_KEY environment variable is configured.';
    }
  );

  const passed = results.filter((r) => r.status === 'passed').length;
  res.json({
    ranAt: new Date().toISOString(),
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TripMate AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TripMate AI server:', err);
  process.exit(1);
});
