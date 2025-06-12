import { TransactionHandlers } from './transactions';
import { AuthHandlers } from './auth';

export class ApplicationHandlers {
  public readonly transactions = new TransactionHandlers();
  public readonly auth = new AuthHandlers();
}
