import { Router } from 'express';
import { auth } from '../middleware/auth';
import { createTxSchema, updateTxSchema } from '../../domain/entities/transaction';
import { validateBody } from '../middleware/validateBody';
import { ApplicationHandlers } from '../../application';
import { z } from 'zod/v4';

const router = Router();
const handlers = new ApplicationHandlers();

router.post(
  '/transactions',
  auth,
  validateBody(
    z.preprocess(
      (input) => Array.isArray(input) ? input : [input],
      createTxSchema.array().max(1000)
    )
  ),
  async (req, res, next) => {
    try {
      const { sub: userId } = req.user!;
      const idempotencyKey = req.header('x-idempotency-key');
      
      // Normalize to array
      const transactions = Array.isArray(req.body) ? req.body : [req.body];

      const result = await handlers.transactions.createTransaction({
        userId,
        transactions,
        idempotencyKey,
      });

      res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  }
);

router.get('/transactions', auth, async (req, res, next) => {
  try {
    const { sub: userId } = req.user!;
    const cursor = req.query.cursor as string;
    const limit = parseInt(req.query.limit as string) || 50;
    const includeDeleted = req.query.includeDeleted === 'true';

    const result = await handlers.transactions.listTransactions({
      userId,
      cursor,
      limit,
      includeDeleted,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/transactions/:id', auth, async (req, res, next) => {
  try {
    const { sub: userId } = req.user!;
    const { id } = req.params;

    const result = await handlers.transactions.getTransaction({
      id,
      userId,
    });
    
    if (!result.transaction) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.patch('/transactions/:id', auth, validateBody(updateTxSchema), async (req, res, next) => {
  try {
    const { sub: userId } = req.user!;
    const { id } = req.params;
    const ifMatchHeader = req.header('if-match');
    
    if (!ifMatchHeader) {
      res.status(400).json({ error: '`if-match` header with version required' });
      return;
    }
    
    const expectedVersion = parseInt(ifMatchHeader);

    const result = await handlers.transactions.editTransaction({
      id,
      userId,
      data: req.body,
      expectedVersion,
    });

    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message.includes('version mismatch')) {
      res.status(409).json({ error: 'Version conflict - transaction was modified by another process' });
      return;
    }
    if (error instanceof Error && error.message === 'Transaction not found') {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    next(error);
  }
});

router.delete('/transactions/:id', auth, async (req, res, next) => {
  try {
    const { sub: userId } = req.user!;
    const { id } = req.params;
    const ifMatchHeader = req.header('if-match');
    
    if (!ifMatchHeader) {
      res.status(400).json({ error: '`if-match` header with version required' });
      return;
    }
    
    const expectedVersion = parseInt(ifMatchHeader);

    const result = await handlers.transactions.deleteTransaction({
      id,
      userId,
      expectedVersion,
    });

    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message.includes('version mismatch')) {
      res.status(409).json({ error: 'Version conflict - transaction was modified by another process' });
      return;
    }
    if (error instanceof Error && error.message === 'Transaction not found') {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    next(error);
  }
});

router.post('/transactions/:id/recover', auth, async (req, res, next) => {
  try {
    const { sub: userId } = req.user!;
    const { id } = req.params;
    const ifMatchHeader = req.header('if-match');
    
    if (!ifMatchHeader) {
      res.status(400).json({ error: '`if-match` header with version required' });
      return;
    }
    
    const expectedVersion = parseInt(ifMatchHeader);

    const result = await handlers.transactions.recoverTransaction({
      id,
      userId,
      expectedVersion,
    });

    res.json(result);
  } catch (error) {
    if (error instanceof Error && error.message.includes('version mismatch')) {
      res.status(409).json({ error: 'Version conflict - transaction was modified by another process' });
      return;
    }
    if (error instanceof Error && error.message === 'Transaction not found') {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    if (error instanceof Error && error.message === 'Transaction is not deleted') {
      res.status(400).json({ error: 'Transaction is not deleted and cannot be recovered' });
      return;
    }
    next(error);
  }
});

export default router; 