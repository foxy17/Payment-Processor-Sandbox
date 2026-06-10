# Payment-Processor-Sandbox

![Payment Processor Sandbox Banner](assets/repo_banner.png)

An educational sandbox demonstrating a decoupled, message-driven FinTech transaction processing system. It serves as a playground to learn, test, and write about transaction handling architectures, concurrency safety, and audit trail implementations.

---

## 📖 Sub-Documentation Directories
*   **[Architecture & Key Design Decisions](file:///d:/Code/Projects/FinTechPayments/ARCHITECTURE.md)**: Explore the system's clean architecture layout, RabbitMQ queue configuration, optimistic locking, soft deletes, and duplicate prevention (idempotency).
*   **[API Reference & CurL Commands](file:///d:/Code/Projects/FinTechPayments/API.md)**: Find sample HTTP payloads, parameters, and curl requests for authentication and transaction lifecycles.

---

## 🚀 Core Features Demonstrated
1.  **User Authentication**: JWT-based secure registration/login using **Argon2** password hashing.
2.  **Asynchronous Transaction Batches**: HTTP request queueing in RabbitMQ with independent background worker processing.
3.  **Idempotency Protection**: SHA-256 fingerprint matching derived from payload attributes and client key headers to eliminate double-submits.
4.  **Optimistic Locking**: Prevention of lost updates using `If-Match` version checking headers.
5.  **Soft-Deletes & Recoveries**: Keeping deleted records retrievable while maintaining historical audits.
6.  **Audit Logs**: Complete state histories saved in `TransactionRevision` snapshots on change.

---

## 🛠️ Tech Stack
*   **Backend**: Node.js & TypeScript
*   **Framework**: Express.js
*   **Database**: PostgreSQL
*   **ORM**: Prisma
*   **Queue/Broker**: RabbitMQ
*   **Containerization**: Docker & Docker Compose

---

## 🏁 Quick Start & Setup

### Prerequisites
Make sure you have [Docker](https://www.docker.com/products/docker-desktop/) and Docker Compose installed.

### ⚡ One-Command Demo (Recommended)

```bash
./start.sh        # or: npm run sandbox
```

This builds and starts every service (API, worker, PostgreSQL, RabbitMQ, dashboard), runs migrations automatically, waits for everything to be healthy, and opens the **interactive pipeline dashboard** at [http://localhost:8080](http://localhost:8080).

From the dashboard you can:
*   **Watch each request travel the pipeline live**: `Submitted → Queued → In flight → Persisted`, with live queue-depth badges on every stage (API → RabbitMQ → Worker → PostgreSQL, plus the dead-letter queue).
*   **Send a request** with one click — auth is handled behind the scenes with an auto-provisioned demo user, so no JWTs or curl needed.
*   **Send N requests at once** (up to 500) to watch the queue fill and drain under load.
*   **Send a failing request** — the worker rejects it and you can watch the message land in the dead-letter queue (`txns.v1.dl`), then purge the DLQ to reset.

Notes:
*   The dashboard tracks requests in memory; restarting the dashboard clears the request table (queue and database counts stay accurate).
*   The "In flight" stage is an approximation based on unacknowledged message counts — exact per-message position inside the worker isn't externally observable.
*   Failure emulation uses a dev-only `forceFail` flag honored by the worker only when `ENABLE_FORCE_FAIL=true` (set in `docker-compose.yml`). The flag is never persisted and doesn't affect idempotency fingerprints.

### Setup and Running Locally (manual)

1.  **Clone & Enter the Repository**:
    ```bash
    git clone https://github.com/your-username/Payment-Processor-Sandbox.git
    cd Payment-Processor-Sandbox
    ```

2.  **Configure Environment Variables**:
    Copy `env.example` to `.env`:
    ```bash
    cp env.example .env
    ```

3.  **Build and Start Services**:
    Run Docker Compose to start PostgreSQL, RabbitMQ, the Express API, and the worker consumer:
    ```bash
    docker-compose up --build
    ```
    This command boots:
    *   **PostgreSQL** database on port `5432`
    *   **RabbitMQ Management Console** on port `15672` (default guest/guest credentials)
    *   **Express API Web Server** on port `3000`
    *   **Transaction Worker** listening to RabbitMQ queues

4.  **Run Migrations and Seed Data**:
    If the database is not initialized, run:
    ```bash
    # Generate Prisma Client
    docker-compose exec api npm run db:generate
    
    # Push the schema changes
    docker-compose exec api npm run db:push
    
    # Seed mock data
    docker-compose exec api npm run db:seed
    ```

You're ready to start testing endpoints! See **[API.md](file:///d:/Code/Projects/FinTechPayments/API.md)** for endpoint details and testing payloads.