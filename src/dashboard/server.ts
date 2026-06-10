import express from 'express';
import path from 'path';
import { randomUUID } from 'crypto';
import prisma from '../infrastructure/db/prismaClient';
import { config } from './config';
import { apiClient, SubmitItem } from './services/apiClient';
import { rabbitMgmt } from './services/rabbitMgmt';
import { tracker } from './services/tracker';

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PAYEES = [
  'Acme Corp', 'Globex', 'Initech', 'Umbrella Co', 'Stark Industries',
  'Wayne Enterprises', 'Hooli', 'Pied Piper', 'Soylent Corp', 'Wonka Inc',
];
const CATEGORIES = ['groceries', 'utilities', 'entertainment', 'travel', 'dining', 'subscriptions'];

function randomTransaction(overrides: Partial<SubmitItem> = {}): SubmitItem {
  return {
    payee: PAYEES[Math.floor(Math.random() * PAYEES.length)],
    amount: Math.round((Math.random() * 490 + 10) * 100) / 100,
    category: CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)],
    date: new Date().toISOString(),
    ...overrides,
  };
}

async function submitAndTrack(items: SubmitItem[]) {
  const result = await apiClient.submit(items, randomUUID());
  // The API returns fingerprints in the same order as the submitted items.
  return tracker.register(
    result.accepted.map((fingerprint, i) => ({
      fingerprint,
      payee: items[i]?.payee ?? 'unknown',
      amount: items[i]?.amount ?? 0,
    }))
  );
}

app.get('/health', async (_req, res) => {
  const [apiReachable, rabbitReachable, dbReachable] = await Promise.all([
    apiClient.isReachable(),
    rabbitMgmt.isReachable(),
    prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false),
  ]);
  const ok = apiReachable && rabbitReachable && dbReachable;
  res.status(ok ? 200 : 503).json({ status: ok ? 'OK' : 'DEGRADED', apiReachable, rabbitReachable, dbReachable });
});

app.get('/dashboard/events', (req, res) => {
  res.set({
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  res.flushHeaders();

  const keepalive = setInterval(() => res.write(':keepalive\n\n'), 15_000);
  req.on('close', () => clearInterval(keepalive));

  tracker.addClient(res);
});

app.get('/dashboard/state', (_req, res) => {
  res.json(tracker.snapshot());
});

app.post('/dashboard/send', async (req, res, next) => {
  try {
    const { payee, amount, category, forceFail } = req.body ?? {};
    const item = randomTransaction({
      ...(payee ? { payee: String(payee) } : {}),
      ...(amount ? { amount: Number(amount) } : {}),
      ...(category ? { category: String(category) } : {}),
      ...(forceFail === true ? { forceFail: true } : {}),
    });
    res.status(202).json({ records: await submitAndTrack([item]) });
  } catch (error) {
    next(error);
  }
});

app.post('/dashboard/send-bulk', async (req, res, next) => {
  try {
    const count = Math.min(Math.max(parseInt(req.body?.count, 10) || 25, 1), 500);
    // Randomized payee/amount keeps fingerprints unique within the batch's
    // shared idempotency nonce; identical items would dedupe via P2002.
    const items = Array.from({ length: count }, () => randomTransaction());
    res.status(202).json({ records: await submitAndTrack(items) });
  } catch (error) {
    next(error);
  }
});

app.post('/dashboard/send-fail', async (_req, res, next) => {
  try {
    res.status(202).json({ records: await submitAndTrack([randomTransaction({ forceFail: true })]) });
  } catch (error) {
    next(error);
  }
});

app.post('/dashboard/purge-dlq', async (_req, res, next) => {
  try {
    await rabbitMgmt.purgeDlq();
    res.json({ purged: true });
  } catch (error) {
    next(error);
  }
});

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Dashboard error:', err.message);
  res.status(500).json({ error: err.message });
});

app.listen(config.port, () => {
  console.log(`Dashboard running at http://localhost:${config.port}`);
  tracker.start();
});

export default app;
