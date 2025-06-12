import { Transaction } from '../../../domain/entities/transaction';
import { PostgresTransactionRepository } from '../../../infrastructure/db/postgres.repository';

export interface GetTransactionQuery {
  id: string;
  userId: string;
}

export interface GetTransactionResult {
  transaction: Transaction | null;
}

export async function handleGetTransaction(query: GetTransactionQuery): Promise<GetTransactionResult> {
  const transactionRepo = new PostgresTransactionRepository();
  const transaction = await transactionRepo.findById(query.id, query.userId);
  return { transaction };
} 