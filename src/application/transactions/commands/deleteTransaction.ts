import { PostgresTransactionRepository } from '../../../infrastructure/db/postgres.repository';

export interface DeleteTransactionCommand {
  id: string;
  userId: string;
  expectedVersion: number;
}

export interface DeleteTransactionResult {
  transaction: any;  
}

export async function handleDeleteTransaction(command: DeleteTransactionCommand): Promise<DeleteTransactionResult> {
  const transactionRepo = new PostgresTransactionRepository();
  
  const currentTransaction = await transactionRepo.findById(command.id, command.userId);
  if (!currentTransaction) {
    throw new Error('Transaction not found');
  }

  await transactionRepo.createRevision({
    transactionId: command.id,
    snapshot: currentTransaction,
    modifiedBy: command.userId,
  });

  const transaction = await transactionRepo.softDelete(
    command.id,
    command.userId,
    command.expectedVersion
  );

  return { transaction };
} 