import { createHash } from 'crypto';

export function hashFingerprint(userId: string, transaction: any, nonce: string): string {
  const payload = {
    userId,
    payee: transaction.payee,
    amount: transaction.amount,
    category: transaction.category || null,
    date: transaction.date,
    nonce,
  };
  
  const hash = createHash('sha256');
  hash.update(JSON.stringify(payload));
  return hash.digest('hex');
} 