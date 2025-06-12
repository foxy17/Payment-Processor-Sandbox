import { UpdateTransactionDto } from '../../../domain/entities/transaction';
import { PostgresTransactionRepository } from '../../../infrastructure/db/postgres.repository';

export interface EditTransactionCommand {
  id: string;
  userId: string;
  data: UpdateTransactionDto;
  expectedVersion: number;
}

export interface EditTransactionResult {
  transaction: any;  
}

export async function handleEditTransaction(command: EditTransactionCommand): Promise<EditTransactionResult> {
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

  const transaction = await transactionRepo.update(
    command.id,
    command.userId,
    command.data,
    command.expectedVersion
  );

  return { transaction };
} 