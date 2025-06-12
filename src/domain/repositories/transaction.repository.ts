import { Transaction, TransactionRevision } from '../entities/transaction';

export interface TransactionRepository {
  create(transaction: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<Transaction>;
  
  findById(id: string, userId: string): Promise<Transaction | null>;
  
  findByFingerprint(fingerprint: string): Promise<Transaction | null>;
  
  findMany(params: {
    userId: string;
    cursor?: string;
    limit?: number;
    includeDeleted?: boolean;
  }): Promise<Transaction[]>;
  
  update(
    id: string,
    userId: string,
    data: Partial<Pick<Transaction, 'payee' | 'amount' | 'category' | 'txnDate'>>,
    expectedVersion: number
  ): Promise<Transaction>;
  
  softDelete(id: string, userId: string, expectedVersion: number): Promise<Transaction>;
  
  recoverTransaction(id: string, userId: string, expectedVersion: number): Promise<Transaction>;
  
  createRevision(revision: Omit<TransactionRevision, 'id' | 'modifiedAt'>): Promise<TransactionRevision>;
  
  getRevisions(transactionId: string): Promise<TransactionRevision[]>;
} 