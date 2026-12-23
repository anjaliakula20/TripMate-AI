import fs from 'fs';
import path from 'path';
import type { TravelThread } from '../src/types/travel.ts';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const CHECKPOINTS_FILE = path.join(DATA_DIR, 'checkpoints.json');

interface StoreShape {
  threads: Record<string, TravelThread>;
}

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(CHECKPOINTS_FILE)) {
    const initial: StoreShape = { threads: {} };
    fs.writeFileSync(CHECKPOINTS_FILE, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function readStore(): StoreShape {
  ensureStoreFile();
  try {
    const raw = fs.readFileSync(CHECKPOINTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    if (parsed && parsed.threads && typeof parsed.threads === 'object') {
      return { threads: parsed.threads };
    }
  } catch (err) {
    console.error('Failed to read checkpoint store, initializing fresh state:', err);
  }
  return { threads: {} };
}

function writeStore(store: StoreShape): void {
  ensureStoreFile();
  const tempPath = `${CHECKPOINTS_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempPath, CHECKPOINTS_FILE);
}

export function listThreads(): TravelThread[] {
  const store = readStore();
  return Object.values(store.threads).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function getThread(threadId: string): TravelThread | null {
  const store = readStore();
  return store.threads[threadId] ?? null;
}

export function saveThread(thread: TravelThread): TravelThread {
  const store = readStore();
  const updated: TravelThread = {
    ...thread,
    updatedAt: new Date().toISOString(),
  };
  store.threads[updated.threadId] = updated;
  writeStore(store);
  return updated;
}

export function deleteThread(threadId: string): boolean {
  const store = readStore();
  if (!store.threads[threadId]) {
    return false;
  }
  delete store.threads[threadId];
  writeStore(store);
  return true;
}

export function isValidThreadId(threadId: string): boolean {
  return /^tm_[a-zA-Z0-9_-]{6,32}$/.test(threadId);
}
