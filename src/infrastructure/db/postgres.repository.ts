import prisma from './prismaClient';
import { Transaction, TransactionRevision } from '../../domain/entities/transaction';
import { TransactionRepository } from '../../domain/repositories/transaction.repository';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

export class PostgresTransactionRepository implements TransactionRepository {
  async create(transaction: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<Transaction> {
    const result = await prisma.transaction.create({
      data: {
        userId: transaction.userId,
        payee: transaction.payee,
        amount: transaction.amount,
        category: transaction.category,
        txnDate: transaction.txnDate,
        isDeleted: transaction.isDeleted,
        version: transaction.version,
        fingerprint: transaction.fingerprint,
      },
    });

    return this.mapPrismaToTransaction(result);
  }

  async findById(id: string, userId: string): Promise<Transaction | null> {
    const result = await prisma.transaction.findFirst({
      where: { id, userId },
    });

    return result ? this.mapPrismaToTransaction(result) : null;
  }

  async findByFingerprint(fingerprint: string): Promise<Transaction | null> {
    const result = await prisma.transaction.findUnique({
      where: { fingerprint },
    });

    return result ? this.mapPrismaToTransaction(result) : null;
  }

  async findMany(params: {
    userId: string;
    cursor?: string;
    limit?: number;
    includeDeleted?: boolean;
  }): Promise<Transaction[]> {
    const { userId, cursor, limit = 50, includeDeleted = false } = params;

    const results = await prisma.transaction.findMany({
      where: {
        userId,
        ...(includeDeleted ? {} : { isDeleted: false }),
      },
      orderBy: [
        { txnDate: 'desc' },
        { id: 'desc' },
      ],
      take: limit,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    return results.map(this.mapPrismaToTransaction);
  }

  async update(
    id: string,
    userId: string,
    data: Partial<Pick<Transaction, 'payee' | 'amount' | 'category' | 'txnDate'>>,
    expectedVersion: number
  ): Promise<Transaction> {
    try {
      const result = await prisma.transaction.update({
        where: { 
          id,
          userId,
          version: expectedVersion,  
        },
        data: {
          ...data,
          version: { increment: 1 },  
        },
      });

      return this.mapPrismaToTransaction(result);
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new Error('Transaction not found or version mismatch (optimistic locking)');
      }
      throw error;
    }
  }

  async softDelete(id: string, userId: string, expectedVersion: number): Promise<Transaction> {
    try {
      const result = await prisma.transaction.update({
        where: { 
          id,
          userId,
          version: expectedVersion, 
        },
        data: {
          isDeleted: true,
          version: { increment: 1 }, 
        },
      });

      return this.mapPrismaToTransaction(result);
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new Error('Transaction not found or version mismatch (optimistic locking)');
      }
      throw error;
    }
  }

  async recoverTransaction(id: string, userId: string, expectedVersion: number): Promise<Transaction> {
    try {
      const result = await prisma.transaction.update({
        where: { 
          id,
          userId,
          version: expectedVersion, 
        },
        data: {
          isDeleted: false,
          version: { increment: 1 }, 
        },
      });

      return this.mapPrismaToTransaction(result);
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new Error('Transaction not found or version mismatch (optimistic locking)');
      }
      throw error;
    }
  }

  async createRevision(revision: Omit<TransactionRevision, 'id' | 'modifiedAt'>): Promise<TransactionRevision> {
    const result = await prisma.transactionRevision.create({
      data: revision,
    });

    return {
      id: Number(result.id),
      transactionId: result.transactionId,
      snapshot: result.snapshot,
      modifiedBy: result.modifiedBy,
      modifiedAt: result.modifiedAt,
    };
  }

  async getRevisions(transactionId: string): Promise<TransactionRevision[]> {
    const results = await prisma.transactionRevision.findMany({
      where: { transactionId },
      orderBy: { modifiedAt: 'desc' },
    });

    return results.map((result: any) => ({
      id: Number(result.id),
      transactionId: result.transactionId,
      snapshot: result.snapshot,
      modifiedBy: result.modifiedBy,
      modifiedAt: result.modifiedAt,
    }));
  }

  private mapPrismaToTransaction(prismaTransaction: any): Transaction {
    return {
      id: prismaTransaction.id,
      userId: prismaTransaction.userId,
      payee: prismaTransaction.payee,
      amount: Number(prismaTransaction.amount),
      category: prismaTransaction.category,
      txnDate: prismaTransaction.txnDate,
      isDeleted: prismaTransaction.isDeleted,
      version: prismaTransaction.version,
      fingerprint: prismaTransaction.fingerprint,
      createdAt: prismaTransaction.createdAt,
      updatedAt: prismaTransaction.updatedAt,
    };
  }
} 