import { Transaction } from '../../../domain/entities/transaction';
import { PostgresTransactionRepository } from '../../../infrastructure/db/postgres.repository';

export interface ListTransactionsQuery {
  userId: string;
  cursor?: string;
  limit?: number;
  includeDeleted?: boolean;
}

export interface ListTransactionsResult {
  transactions: Transaction[];
  hasMore: boolean;
  nextCursor: string | null;
}

export async function handleListTransactions(query: ListTransactionsQuery): Promise<ListTransactionsResult> {
  const transactionRepo = new PostgresTransactionRepository();
  const limit = Math.min(query.limit || 50, 100); // Cap at 100
  
  const transactions = await transactionRepo.findMany({
    userId: query.userId,
    cursor: query.cursor,
    limit,
    includeDeleted: query.includeDeleted,
  });

  return {
    transactions,
    hasMore: transactions.length === limit,
    nextCursor: transactions.length > 0 ? transactions[transactions.length - 1].id : null,
  };
} 