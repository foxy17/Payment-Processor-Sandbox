## 1. Project Overview & Core Requirements

The implementation addresses the following core requirements:
1.  **User Authentication**: Secure user login and registration.
2.  **Transaction Creation**: Create single or batch financial transactions.
3.  **Transaction Navigation**: View all transactions/single transactions.
4.  **Secure Edits**: Edit existing transactions accurately, preventing conflicts.
5.  **Recoverable Deletes**: Delete transactions in a recoverable manner (soft-delete).

## 2. Architectural Overview

The system uses a decoupled, message-driven architecture to ensure scalability and resilience. This is particularly important for handling high-volume transaction uploads.

**Flow:**
For Writes - `Client → Express API Server → Message Broker + Queue  → Queue Consumer Worker → PostgreSQL DB`

For Reads - `Client → Express API Server → PostgreSQL DB`

1.  **API Express Server**: The client-facing Express.js server handles initial HTTP requests. For transaction creation, its main job is to validate the request, generate an idempotency key, and publish a message to a RabbitMQ queue.

2.  **RabbitMQ**: Acts as a message broker and queue between the API server and the backend worker. This decouples the services, ensuring that transaction processing can continue even if the API server is down, and that the API is not blocked by slow database operations. A **Dead-Letter Queue (DLQ)** is configured to catch and hold messages that fail processing for manual inspection, preventing data loss. 

3.  **Transaction Worker**: A separate Node.js process that consumes messages from the RabbitMQ queue. It performs the actual database insertion. This worker can be scaled independently of the API server to handle varying loads.


## 3. Key Design Decisions & Features

This section highlights the technical solutions chosen to meet the core requirements.

### Data Integrity & Reliability

-   **Asynchronous Processing (RabbitMQ)**: By queueing transaction creation tasks, the system can gracefully handle spikes in traffic (e.g., a user uploading 10,000 transactions). This prevents API timeouts because of DB connection timeouts, DB max connection limits, or DB query timeouts and ensures every transaction is processed reliably.

-   **Idempotency**: To prevent duplicate transactions, every creation request is fingerprinted using a `SHA-256` hash derived from the transaction data and an idempotency key (`x-idempotency-key` header). The worker will safely ignore any attempt to process a message with a fingerprint that already exists in the database. **NOTE: using random Uid if no idempotency key is provided from API request just for testing, in ideal cases we should always have idempotency key provided from the client. Maybe have an API like initialize that returns a nounce/idempotency key**.

-   **Database Transactions**: While the current worker implementation processes messages one-by-one, Prisma ensures that each `create` operation is an atomic transaction.

### Concurrency & Security

-   **Optimistic Locking**: To prevent race conditions and lost updates when editing or deleting a transaction, the system uses optimistic locking. Every transaction has a `version` number. Any `PATCH` or `DELETE` request **must** provide the current `version` in an `if-match` header. If the version doesn't match the one in the database, the request is rejected with a `409 Conflict` error, forcing the client to refetch the latest data and retry.

-   **Soft Deletes**: Transactions are never permanently deleted from the database. Instead, they are marked with an `isDeleted: true` flag. This makes deletions recoverable and preserves a complete audit history.

-   **Audit Trail**: The `TransactionRevision` table stores a JSON snapshot of a transaction before any update or delete operation. This creates a full, auditable history of all changes made to a given transaction.

-   **Secure Authentication**: User authentication is handled via JWTs (JSON Web Tokens). Passwords are securely hashed using **Argon2**, a modern, strong hashing algorithm. The system provides both short-lived access tokens and long-lived refresh tokens.

### Codebase & Structure

-   `domain`: Contains core business logic, entities (like `Transaction`), and repository interfaces. Zod schemas define the shape and validation rules for data.

-   `application`: Orchestrates the flow of data between the domain and infrastructure. It contains command and query handlers (e.g., `createTransaction`, `listTransactions`).

-   `infrastructure`: Contains implementations of external concerns, such as the PostgreSQL repository, RabbitMQ publisher/consumer, and authentication services.

## 4. Setup and Running Locally

Follow these steps to get the application running on your local machine.

### Prerequisites

-   [Docker](https://www.docker.com/products/docker-desktop/) and Docker Compose


### Running Locally - 

1.  Clone the repository.
2.  Navigate to the project directory.
3.  Build docker images `docker-compose build`
3.  Run `docker-compose up` to start the services. This will start the PostgreSQL database, RabbitMQ, and the API server.

## 5. API Endpoints & Testing

You can use `cURL` or an API client like Postman to interact with the API.

### Authentication

**1. Register a new user**
```bash
curl -X POST http://localhost:3000/api/auth/register \
-H "Content-Type: application/json" \
-d '{
  "name": "testuser",
  "password": "password123"
}'
```

**2. Login to get tokens**
```bash
curl -X POST http://localhost:3000/api/auth/login \
-H "Content-Type: application/json" \
-d '{
  "name": "testuser",
  "password": "password123"
}'
```

### Transactions

**1. Create a batch of transactions**
```bash
curl -X POST http://localhost:3000/api/transactions \
-H "Authorization: Bearer $TOKEN" \
-H "Content-Type: application/json" \
-H "x-idempotency-key: $(uuidgen)" \
-d '[
  {
    "payee": "Coffee Shop",
    "amount": 12.50,
    "category": "Food",
    "date": "2023-10-27T10:00:00Z"
  },
  {
    "payee": "Book Store",
    "amount": 45.99,
    "category": "Shopping",
    "date": "2023-10-28T15:30:00Z"
  }
]'
```
You should see these transactions being processed in the worker's terminal logs.

**2. List transactions**
```bash
curl -X GET http://localhost:3000/api/transactions \
-H "Authorization: Bearer $TOKEN"
```

**3. Get a single transaction**
> Replace `transaction_id` with an ID from the list response.
```bash
curl -X GET http://localhost:3000/api/transactions/{transaction_id} \
-H "Authorization: Bearer $TOKEN"
```
> **Note the `version` number in the response. You will need it for the next step.** Let's say it is `1`.

**4. Update a transaction (Optimistic Locking)**
```bash
curl -X PATCH http://localhost:3000/api/transactions/{transaction_id} \
-H "Authorization: Bearer $TOKEN" \
-H "Content-Type: application/json" \
-H "If-Match: 1" \
-d '{
  "amount": 15.00
}'
```
- If you try to run this command again with `If-Match: 1`, it will fail with a `409 Conflict` because the version on the server is now `2`.
- The `TransactionRevision` table will now contain a snapshot of the transaction before this change.

**5. Soft-delete a transaction**
> You need the latest version number (e.g., `2` after the update).
```bash
curl -X DELETE http://localhost:3000/api/transactions/{transaction_id} \
-H "Authorization: Bearer $TOKEN" \
-H "If-Match: 2"
```
The transaction is now soft-deleted. By default, it will not appear in the `GET /api/transactions` list. You can include it by adding the `?includeDeleted=true` query parameter.

**6. Recover a deleted transaction**
> You need the current version number of the deleted transaction (e.g., `3` after the deletion).
```bash
curl -X POST http://localhost:3000/api/transactions/{transaction_id}/recover \
-H "Authorization: Bearer $TOKEN" \
-H "If-Match: 3"
```
The transaction is now recovered and will appear in normal transaction lists again. A new revision entry is created in the audit trail before the recovery operation. 