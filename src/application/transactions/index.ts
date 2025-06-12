// Commands
import { 
  CreateTransactionCommand, 
  CreateTransactionResult, 
  handleCreateTransaction 
} from './commands/createTransaction';
import { 
  EditTransactionCommand, 
  EditTransactionResult, 
  handleEditTransaction 
} from './commands/editTransaction';
import { 
  DeleteTransactionCommand, 
  DeleteTransactionResult, 
  handleDeleteTransaction 
} from './commands/deleteTransaction';
import { 
  RecoverTransactionCommand, 
  RecoverTransactionResult, 
  handleRecoverTransaction 
} from './commands/recoverTransaction';

// Queries
import { 
  GetTransactionQuery, 
  GetTransactionResult, 
  handleGetTransaction 
} from './queries/getTransaction';
import { 
  ListTransactionsQuery, 
  ListTransactionsResult, 
  handleListTransactions 
} from './queries/listTransactions';

export class TransactionHandlers {
  async createTransaction(command: CreateTransactionCommand): Promise<CreateTransactionResult> {
    return handleCreateTransaction(command);
  }

  async editTransaction(command: EditTransactionCommand): Promise<EditTransactionResult> {
    return handleEditTransaction(command);
  }

  async deleteTransaction(command: DeleteTransactionCommand): Promise<DeleteTransactionResult> {
    return handleDeleteTransaction(command);
  }

  async recoverTransaction(command: RecoverTransactionCommand): Promise<RecoverTransactionResult> {
    return handleRecoverTransaction(command);
  }

  async getTransaction(query: GetTransactionQuery): Promise<GetTransactionResult> {
    return handleGetTransaction(query);
  }

  async listTransactions(query: ListTransactionsQuery): Promise<ListTransactionsResult> {
    return handleListTransactions(query);
  }
}