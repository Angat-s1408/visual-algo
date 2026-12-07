import crypto from "node:crypto";
import type {
  CustomQuestionSpec,
  TutorActionTaken,
  TutorSessionState,
} from "@/lib/tutor/schemas";
import { createNewSessionState } from "@/lib/tutor/state-machine";

export interface TurnExecutionResult {
  session: TutorSessionState;
  actionTaken: TutorActionTaken;
  deduplicated: boolean;
}

interface SessionBucket {
  session: TutorSessionState;
  expiresAt: number;
  idempotencyCache: Map<string, TurnExecutionResult>;
  lockChain: Promise<void>;
}

const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_IDEMPOTENCY_ENTRIES = 32;

export class InMemorySessionStore {
  private readonly buckets = new Map<string, SessionBucket>();

  private cleanupExpired(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.expiresAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

  createSession(
    problemIndex = 0,
    customQuestion?: CustomQuestionSpec
  ): TutorSessionState {
    this.cleanupExpired();
    const runId = `run_${crypto.randomUUID()}`;
    const session = createNewSessionState(runId, problemIndex, customQuestion);
    this.buckets.set(runId, {
      session,
      expiresAt: Date.now() + SESSION_TTL_MS,
      idempotencyCache: new Map(),
      lockChain: Promise.resolve(),
    });
    return structuredClone(session);
  }

  getSession(runId: string): TutorSessionState | null {
    this.cleanupExpired();
    const bucket = this.buckets.get(runId);
    if (!bucket) return null;
    bucket.expiresAt = Date.now() + SESSION_TTL_MS;
    return structuredClone(bucket.session);
  }

  deleteSession(runId: string): void {
    this.buckets.delete(runId);
  }

  restoreSession(session: TutorSessionState): void {
    this.cleanupExpired();
    if (this.buckets.has(session.runId)) {
      return;
    }
    this.buckets.set(session.runId, {
      session: structuredClone(session),
      expiresAt: Date.now() + SESSION_TTL_MS,
      idempotencyCache: new Map(),
      lockChain: Promise.resolve(),
    });
  }

  /**
   * Serializes state-mutating operations per runId and enforces submissionId
   * idempotency so concurrent or retried requests cannot corrupt or double-consume turns.
   */
  async withRunLock(
    runId: string,
    submissionId: string,
    handler: (currentSession: TutorSessionState) => Promise<{
      nextSession: TutorSessionState;
      actionTaken: TutorActionTaken;
    }>
  ): Promise<TurnExecutionResult> {
    this.cleanupExpired();
    const bucket = this.buckets.get(runId);
    if (!bucket) {
      throw new Error("SESSION_NOT_FOUND");
    }

    let releaseLock!: () => void;
    const prevLock = bucket.lockChain;
    bucket.lockChain = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    await prevLock;
    try {
      bucket.expiresAt = Date.now() + SESSION_TTL_MS;

      const cached = bucket.idempotencyCache.get(submissionId);
      if (cached) {
        return {
          session: structuredClone(cached.session),
          actionTaken: cached.actionTaken,
          deduplicated: true,
        };
      }

      const snapshot = structuredClone(bucket.session);
      const { nextSession, actionTaken } = await handler(snapshot);

      bucket.session = structuredClone(nextSession);
      const result: TurnExecutionResult = {
        session: structuredClone(nextSession),
        actionTaken,
        deduplicated: false,
      };

      if (bucket.idempotencyCache.size >= MAX_IDEMPOTENCY_ENTRIES) {
        const oldestKey = bucket.idempotencyCache.keys().next().value;
        if (oldestKey) bucket.idempotencyCache.delete(oldestKey);
      }
      bucket.idempotencyCache.set(submissionId, result);

      return result;
    } finally {
      releaseLock();
    }
  }
}

const globalForStore = globalThis as unknown as {
  __lumenSessionStore?: InMemorySessionStore;
};

export function getSessionStore(): InMemorySessionStore {
  if (!globalForStore.__lumenSessionStore) {
    globalForStore.__lumenSessionStore = new InMemorySessionStore();
  }
  return globalForStore.__lumenSessionStore;
}
