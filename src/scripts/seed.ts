import prisma from '../infrastructure/db/prismaClient';
import { PasswordService } from '../infrastructure/auth/password.service';
import { hashFingerprint } from '../utils/transactionFingerprint';

const SEED_USER = { name: 'seed-user', password: 'seed-password' };

const SEED_TRANSACTIONS = [
  { payee: 'Acme Corp', amount: 120.5, category: 'utilities', date: '2025-01-05' },
  { payee: 'Globex', amount: 89.99, category: 'groceries', date: '2025-01-08' },
  { payee: 'Initech', amount: 1500, category: 'rent', date: '2025-02-01' },
  { payee: 'Hooli', amount: 14.99, category: 'subscriptions', date: '2025-02-10' },
  { payee: 'Stark Industries', amount: 230.4, category: 'travel', date: '2025-02-14' },
  { payee: 'Wayne Enterprises', amount: 67.25, category: 'dining', date: '2025-03-02' },
  { payee: 'Pied Piper', amount: 42.0, category: 'entertainment', date: '2025-03-15' },
  { payee: 'Wonka Inc', amount: 310.75, category: 'groceries', date: '2025-03-21' },
];

async function main() {
  const hashedPassword = await PasswordService.hash(SEED_USER.password);

  const user = await prisma.user.upsert({
    where: { name: SEED_USER.name },
    update: {},
    create: { name: SEED_USER.name, password: hashedPassword },
  });

  // Fixed nonce keeps fingerprints deterministic, so re-running the seed
  // skips rows that already exist instead of duplicating them.
  const rows = SEED_TRANSACTIONS.map((txn) => ({
    userId: user.id,
    payee: txn.payee,
    amount: txn.amount,
    category: txn.category,
    txnDate: new Date(txn.date),
    fingerprint: hashFingerprint(user.id, { ...txn, date: new Date(txn.date) }, 'seed'),
  }));

  const result = await prisma.transaction.createMany({ data: rows, skipDuplicates: true });

  console.log(`Seeded user "${SEED_USER.name}" (password: "${SEED_USER.password}")`);
  console.log(`Inserted ${result.count} transactions (${rows.length - result.count} already present)`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
