import { PostgresTransactionRepository } from '../../../infrastructure/db/postgres.repository';

export interface RecoverTransactionCommand {
  id: string;
  userId: string;
  expectedVersion: number;
}

export interface RecoverTransactionResult {
  transaction: any;  
}

export async function handleRecoverTransaction(command: RecoverTransactionCommand): Promise<RecoverTransactionResult> {
  const transactionRepo = new PostgresTransactionRepository();
  
  const currentTransaction = await transactionRepo.findById(command.id, command.userId);
  if (!currentTransaction) {
    throw new Error('Transaction not found');
  }

  if (!currentTransaction.isDeleted) {
    throw new Error('Transaction is not deleted');
  }

  await transactionRepo.createRevision({
    transactionId: command.id,
    snapshot: currentTransaction,
    modifiedBy: command.userId,
  });

  const transaction = await transactionRepo.recoverTransaction(
    command.id,
    command.userId,
    command.expectedVersion
  );

  return { transaction };
} 