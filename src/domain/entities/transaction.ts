import { z } from 'zod/v4';

export const createTxSchema = z.object({
  payee: z.string().min(1, 'Payee is required'),
  amount: z.coerce.number()
    .refine(a => a !== 0, 'Amount cannot be zero')
    .refine(a => !isNaN(a), 'Amount must be a valid number')
    .optional(),
  category: z.string().optional(),
  date: z.coerce.date(),
  // Dev-only fault injection: worker rejects the message to the DLQ when set
  // (honored only when ENABLE_FORCE_FAIL=true on the worker). Never persisted.
  forceFail: z.boolean().optional(),
});

export const updateTxSchema = z.object({
  payee: z.string().min(1, 'Payee is required').optional(),
  amount: z.coerce.number()
    .refine(a => a !== 0, 'Amount cannot be zero')
    .refine(a => !isNaN(a), 'Amount must be a valid number')
    .optional(),
  category: z.string().optional(),
  date: z.coerce.date().optional(),
});

export type CreateTransactionDto = z.infer<typeof createTxSchema>;
export type UpdateTransactionDto = z.infer<typeof updateTxSchema>;

export interface Transaction {
  id: string;
  userId: string;
  payee: string;
  amount: number;
  category?: string | null;
  txnDate: Date;
  isDeleted: boolean;
  version: number;
  fingerprint: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TransactionRevision {
  id: number;
  transactionId: string;
  snapshot: any; 
  modifiedBy: string;
  modifiedAt: Date;
}

// Message structure for RabbitMQ transaction events
export interface TransactionMessage extends CreateTransactionDto {
  userId: string;
  fingerprint: string;
} 