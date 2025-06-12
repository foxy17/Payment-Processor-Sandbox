import { publishTx } from '../../../infrastructure/queue/rabbit.publisher';
import { hashFingerprint } from '../../../utils/transactionFingerprint';
import { CreateTransactionDto } from '../../../domain/entities/transaction';
import { randomUUID } from 'crypto';

export interface CreateTransactionCommand {
  userId: string;
  transactions: CreateTransactionDto[];
  idempotencyKey?: string;
}

export interface CreateTransactionResult {
  accepted: string[];  
}

export async function handleCreateTransaction(command: CreateTransactionCommand): Promise<CreateTransactionResult> {
  const accepted: string[] = [];
  // NOTE: Using randomUUID() as a fallback for testing purposes
  // ideally we should ensure that the idempotency key is a valid UUID and always exists
  const nonce = command.idempotencyKey || randomUUID();

  for (const item of command.transactions) {
    const fp = hashFingerprint(command.userId, item, nonce);
    
    await publishTx({
      ...item,
      userId: command.userId,
      fingerprint: fp,
    });
    
    accepted.push(fp);
  }

  return { accepted };
} 