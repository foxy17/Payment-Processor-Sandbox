import { Response } from 'express';
import prisma from '../../infrastructure/db/prismaClient';
import { config } from '../config';
import { rabbitMgmt, QueueStats } from './rabbitMgmt';

export type Stage =
  | 'SUBMITTED'
  | 'QUEUED'
  | 'PROCESSING'
  | 'PERSISTED'
  | 'FAILED_DLQ'
  | 'EXPIRED_DLQ'
  | 'UNKNOWN';

const TERMINAL_STAGES: Stage[] = ['PERSISTED', 'FAILED_DLQ', 'EXPIRED_DLQ', 'UNKNOWN'];
const PENDING_TIMEOUT_MS = 120_000;
const MAX_RECORDS = 500;

export interface RequestRecord {
  fingerprint: string;
  payee: string;
  amount: number;
  stage: Stage;
  submittedAt: number;
  updatedAt: number;
  failReason?: string;
}

export interface PipelineSnapshot {
  queues: { main: QueueStats; dlq: QueueStats } | null;
  records: RequestRecord[];
  persistedCount: number;
}

/**
 * Tracks where each dashboard-submitted request currently is in the pipeline.
 * Stage advancement is observed from the outside: RabbitMQ Management API for
 * queue depths and DLQ contents, Postgres for persisted rows. State lives in
 * memory only — a dashboard restart forgets in-flight rows (queue/DB counts
 * remain accurate since they come from the source systems).
 */
class Tracker {
  private records = new Map<string, RequestRecord>();
  private clients = new Set<Response>();
  private lastQueues: { main: QueueStats; dlq: QueueStats } | null = null;
  private lastDlqTotal = 0;
  private pollTimer: NodeJS.Timeout | null = null;
  private polling = false;

  register(items: Array<{ fingerprint: string; payee: string; amount: number }>): RequestRecord[] {
    const now = Date.now();
    const created: RequestRecord[] = [];

    for (const item of items) {
      // The API returned 202 for this fingerprint and the publisher confirms
      // delivery to the broker, so the message is already QUEUED.
      const record: RequestRecord = {
        fingerprint: item.fingerprint,
        payee: item.payee,
        amount: item.amount,
        stage: 'QUEUED',
        submittedAt: now,
        updatedAt: now,
      };
      this.records.set(item.fingerprint, record);
      created.push(record);
    }

    this.trimRecords();
    this.broadcast('update', { queues: this.lastQueues, changed: created, persistedCount: this.persistedCount() });
    this.schedulePoll(config.pollIntervalMs);
    return created;
  }

  addClient(res: Response): void {
    this.clients.add(res);
    res.on('close', () => this.clients.delete(res));
    this.sendEvent(res, 'snapshot', this.snapshot());
    this.schedulePoll(config.pollIntervalMs);
  }

  snapshot(): PipelineSnapshot {
    return {
      queues: this.lastQueues,
      records: [...this.records.values()].sort((a, b) => b.submittedAt - a.submittedAt),
      persistedCount: this.persistedCount(),
    };
  }

  start(): void {
    this.schedulePoll(config.pollIntervalMs);
  }

  private persistedCount(): number {
    let count = 0;
    for (const record of this.records.values()) {
      if (record.stage === 'PERSISTED') count++;
    }
    return count;
  }

  private pendingFingerprints(): string[] {
    return [...this.records.values()]
      .filter((r) => !TERMINAL_STAGES.includes(r.stage))
      .map((r) => r.fingerprint);
  }

  private trimRecords(): void {
    if (this.records.size <= MAX_RECORDS) return;
    const terminal = [...this.records.values()]
      .filter((r) => TERMINAL_STAGES.includes(r.stage))
      .sort((a, b) => a.submittedAt - b.submittedAt);
    for (const record of terminal) {
      if (this.records.size <= MAX_RECORDS) break;
      this.records.delete(record.fingerprint);
    }
  }

  private schedulePoll(delayMs: number): void {
    if (this.pollTimer) return;
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      this.poll().catch((err) => console.error('Tracker poll failed:', err.message));
    }, delayMs);
  }

  private async poll(): Promise<void> {
    if (this.polling) return;
    this.polling = true;

    try {
      const changed: RequestRecord[] = [];
      const now = Date.now();

      const [main, dlq] = await Promise.all([
        rabbitMgmt.getQueue(config.mainQueue),
        rabbitMgmt.getQueue(config.dlQueue),
      ]);
      this.lastQueues = { main, dlq };

      const pending = this.pendingFingerprints();

      if (pending.length > 0) {
        const persisted = await prisma.transaction.findMany({
          where: { fingerprint: { in: pending } },
          select: { fingerprint: true },
        });
        for (const row of persisted) {
          const record = this.records.get(row.fingerprint);
          if (record && !TERMINAL_STAGES.includes(record.stage)) {
            record.stage = 'PERSISTED';
            record.updatedAt = now;
            changed.push(record);
          }
        }
      }

      // Only inspect DLQ contents when its depth changes — peeking requeues
      // messages, so it should not run on every tick.
      if (dlq.messagesTotal !== this.lastDlqTotal) {
        this.lastDlqTotal = dlq.messagesTotal;
        if (dlq.messagesTotal > 0) {
          const dlqMessages = await rabbitMgmt.peekDlq();
          for (const msg of dlqMessages) {
            if (!msg.fingerprint) continue;
            const record = this.records.get(msg.fingerprint);
            if (record && !TERMINAL_STAGES.includes(record.stage)) {
              record.stage = msg.reason === 'expired' ? 'EXPIRED_DLQ' : 'FAILED_DLQ';
              record.failReason = msg.reason;
              record.updatedAt = now;
              changed.push(record);
            }
          }
        }
      }

      // PROCESSING is a heuristic: the worker holds up to `unacked` messages
      // in flight, so mark that many of the oldest still-queued records.
      let inFlight = main.messagesUnacked;
      const queuedOldestFirst = [...this.records.values()]
        .filter((r) => r.stage === 'QUEUED' || r.stage === 'PROCESSING')
        .sort((a, b) => a.submittedAt - b.submittedAt);
      for (const record of queuedOldestFirst) {
        const shouldProcess = inFlight > 0;
        inFlight--;
        if (shouldProcess && record.stage === 'QUEUED') {
          record.stage = 'PROCESSING';
          record.updatedAt = now;
          changed.push(record);
        } else if (!shouldProcess && record.stage === 'PROCESSING') {
          record.stage = 'QUEUED';
          record.updatedAt = now;
          changed.push(record);
        }
      }

      for (const record of this.records.values()) {
        if (!TERMINAL_STAGES.includes(record.stage) && now - record.submittedAt > PENDING_TIMEOUT_MS) {
          record.stage = 'UNKNOWN';
          record.updatedAt = now;
          changed.push(record);
        }
      }

      this.broadcast('update', { queues: this.lastQueues, changed, persistedCount: this.persistedCount() });
    } finally {
      this.polling = false;
      const active = this.pendingFingerprints().length > 0 || this.clients.size > 0;
      this.schedulePoll(active ? config.pollIntervalMs : config.idlePollIntervalMs);
    }
  }

  private sendEvent(res: Response, event: string, data: unknown): void {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  private broadcast(event: string, data: unknown): void {
    for (const client of this.clients) {
      this.sendEvent(client, event, data);
    }
  }
}

export const tracker = new Tracker();
