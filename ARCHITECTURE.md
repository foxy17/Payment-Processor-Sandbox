# Architecture & Design Decisions

This document details the architectural patterns, design decisions, and system flows implemented in the **Payment-Processor-Sandbox**.

---

## 1. Architectural Overview

The system uses a decoupled, message-driven architecture to ensure scalability and resilience. Decoupling the write and read paths is essential for handling high-volume transaction uploads without blocking client requests.

```mermaid
graph TD
    Client[Client / Consumer] -->|1. HTTP Write Request| Express[Express.js API Server]
    Express -->|2. Enqueue Job| Rabbit[RabbitMQ Message Broker]
    Rabbit -->|3. Consume Message| Worker[Transaction Consumer Worker]
    Worker -->|4. Persist / Transact| DB[(PostgreSQL Database)]
    
    Client -->|HTTP Read Request| Express
    Express -->|Query Database| DB
    
    subgraph RabbitMQ Broker
        Rabbit
        DLQ[Dead-Letter Queue DLQ] -.->|Failed Messages| DLQ
    end
```

### Components

1.  **API Express Server ([src/server.ts](file:///d:/Code/Projects/FinTechPayments/src/server.ts))**: The client-facing HTTP server. For write operations (creating transactions), its primary responsibility is request validation, generating/verifying idempotency, and publishing a message to the RabbitMQ exchange.
2.  **RabbitMQ Broker**: Decouples the API server from the database writers. It routes messages into durable queues. A **Dead-Letter Queue (DLQ)** is configured to hold failed messages for manual inspection and replay, preventing data loss.
3.  **Transaction Worker ([src/workers/transaction-consumer.ts](file:///d:/Code/Projects/FinTechPayments/src/workers/transaction-consumer.ts))**: A separate, lightweight Node.js worker process that consumes messages from RabbitMQ and handles database operations. It can be scaled independently of the HTTP server.
4.  **PostgreSQL & Prisma**: The persistence layer. Prisma acts as the ORM, enforcing schemas and indexing strategies.

---

## 2. Key Design Decisions

### A. Asynchronous Processing (Write-Behind)
*   **Problem**: Direct database writes for large batches (e.g., thousands of transactions) cause API timeouts, database lock contention, and connection pool exhaustion.
*   **Solution**: The API acknowledges write requests immediately after queueing them in RabbitMQ. The Transaction Worker processes database insertions asynchronously.

### B. Idempotency (Duplicate Prevention)
*   **Problem**: Network retries or double-submitting a request can lead to duplicate payments/records.
*   **Solution**: Every transaction request is fingerprinted using a `SHA-256` hash derived from the transaction data and an idempotency key (passed via the `x-idempotency-key` header). The worker will ignore any incoming message matching an existing database fingerprint.
*   *Note: If no client key is provided, a random UUID is used for testing fallback, though production setups should enforce client-provided keys.*

### C. Concurrency Control (Optimistic Locking)
*   **Problem**: Two users editing or deleting the same transaction simultaneously can result in "lost updates" (last-write-wins).
*   **Solution**: Every transaction has a `version` counter. Any `PATCH` or `DELETE` request **must** provide the expected current version in the `If-Match` header. If the database version is different from the header, the update is rejected with `409 Conflict`, requiring the client to refresh and retry.

### D. Soft Deletes & Audit Trails
*   **Problem**: Accidental deletions can cause permanent data loss, and auditing financial history is critical.
*   **Solution**:
    *   **Soft Deletes**: Transactions are flagged with `isDeleted: true` instead of being removed from PostgreSQL.
    *   **Audit Trail**: The `TransactionRevision` table stores a JSON snapshot of the transaction prior to any update, soft-delete, or recovery event.

---

## 3. Codebase Structure

The project is structured around **Clean Architecture** principles to separate business logic from external frameworks:

*   **[src/domain](file:///d:/Code/Projects/FinTechPayments/src/domain)**: Core domain entities (e.g., `Transaction`) and interfaces for repositories. Standardizes validations using Zod.
*   **[src/application](file:///d:/Code/Projects/FinTechPayments/src/application)**: Use cases, commands, and query handlers that bridge the domain logic with infrastructure.
*   **[src/infrastructure](file:///d:/Code/Projects/FinTechPayments/src/infrastructure)**: Concrete implementations of database logic (Prisma repositories), messaging (RabbitMQ), and security/cryptography helpers.
*   **[src/api](file:///d:/Code/Projects/FinTechPayments/src/api)**: HTTP routing, middleware (authentication, error handling), and controllers.
