# API Reference

This document provides curl commands and endpoint specifications for interacting with the **Payment-Processor-Sandbox** API.

All endpoints are hosted on `http://localhost:3000` by default.

---

## 1. Authentication Endpoints

### A. Register a New User
Create a new user account. Passwords are encrypted using Argon2.

*   **URL**: `/api/auth/register`
*   **Method**: `POST`
*   **Request Body**:
    ```json
    {
      "name": "testuser",
      "password": "password123"
    }
    ```

*   **Example Request**:
    ```bash
    curl -X POST http://localhost:3000/api/auth/register \
      -H "Content-Type: application/json" \
      -d '{
        "name": "testuser",
        "password": "password123"
      }'
    ```

---

### B. Login & Obtain JWT Token
Authenticate a user to retrieve an Access Token (short-lived) and a Refresh Token (long-lived).

*   **URL**: `/api/auth/login`
*   **Method**: `POST`
*   **Request Body**:
    ```json
    {
      "name": "testuser",
      "password": "password123"
    }
    ```

*   **Example Request**:
    ```bash
    curl -X POST http://localhost:3000/api/auth/login \
      -H "Content-Type: application/json" \
      -d '{
        "name": "testuser",
        "password": "password123"
      }'
    ```

*   **Response Headers / Body**:
    Take the `accessToken` from the JSON response to use as the `Bearer` token in the `Authorization` header for all protected endpoints:
    ```bash
    export TOKEN="your_access_token_here"
    ```

---

## 2. Transactions Endpoints (Protected)

All transactions endpoints require the header `Authorization: Bearer $TOKEN`.

### A. Create a Batch of Transactions (Asynchronous)
Submit one or more transactions to be queued and processed by the background worker.

*   **URL**: `/api/transactions`
*   **Method**: `POST`
*   **Headers**:
    *   `Authorization: Bearer $TOKEN`
    *   `x-idempotency-key`: A unique string (e.g. UUID) identifying this request payload to prevent duplicate processing.
*   **Request Body**:
    ```json
    [
      {
        "payee": "Coffee Shop",
        "amount": 12.50,
        "category": "Food",
        "date": "2026-05-23T10:00:00Z"
      },
      {
        "payee": "Book Store",
        "amount": 45.99,
        "category": "Shopping",
        "date": "2026-05-23T15:30:00Z"
      }
    ]
    ```

*   **Example Request**:
    ```bash
    curl -X POST http://localhost:3000/api/transactions \
      -H "Authorization: Bearer $TOKEN" \
      -H "Content-Type: application/json" \
      -H "x-idempotency-key: custom-idempotency-uuid-123" \
      -d '[
        {
          "payee": "Coffee Shop",
          "amount": 12.50,
          "category": "Food",
          "date": "2026-05-23T10:00:00Z"
        }
      ]'
    ```

---

### B. List Transactions
Retrieve a paginated/filtered list of transactions.

*   **URL**: `/api/transactions`
*   **Method**: `GET`
*   **Query Parameters**:
    *   `includeDeleted=true` (Optional: Include soft-deleted transactions in the results)
*   **Example Request**:
    ```bash
    curl -X GET http://localhost:3000/api/transactions \
      -H "Authorization: Bearer $TOKEN"
    ```

---

### C. Get a Single Transaction
Fetch a specific transaction by its UUID.

*   **URL**: `/api/transactions/{transaction_id}`
*   **Method**: `GET`
*   **Example Request**:
    ```bash
    curl -X GET http://localhost:3000/api/transactions/d3b07384-d113-4ec6-a5d7-ecf9273c5097 \
      -H "Authorization: Bearer $TOKEN"
    ```
    > **Note**: Take note of the `version` field in the response object. You will need it to update or delete the record.

---

### D. Update a Transaction (Optimistic Locking)
Modify fields on a transaction. Requires matching the current record version.

*   **URL**: `/api/transactions/{transaction_id}`
*   **Method**: `PATCH`
*   **Headers**:
    *   `If-Match`: The current `version` integer of the transaction (e.g. `1`).
*   **Request Body**:
    ```json
    {
      "amount": 15.00
    }
    ```

*   **Example Request**:
    ```bash
    curl -X PATCH http://localhost:3000/api/transactions/d3b07384-d113-4ec6-a5d7-ecf9273c5097 \
      -H "Authorization: Bearer $TOKEN" \
      -H "Content-Type: application/json" \
      -H "If-Match: 1" \
      -d '{
        "amount": 15.00
      }'
    ```
    *   *If the version on the database has changed, this request returns `409 Conflict`.*
    *   *Successfully running this increments the database version to `2`.*

---

### E. Soft-Delete a Transaction
Mark a transaction as deleted. Requires matching the current version.

*   **URL**: `/api/transactions/{transaction_id}`
*   **Method**: `DELETE`
*   **Headers**:
    *   `If-Match`: The current version of the transaction (e.g. `2`).
*   **Example Request**:
    ```bash
    curl -X DELETE http://localhost:3000/api/transactions/d3b07384-d113-4ec6-a5d7-ecf9273c5097 \
      -H "Authorization: Bearer $TOKEN" \
      -H "If-Match: 2"
    ```

---

### F. Recover a Soft-Deleted Transaction
Unmark a soft-deleted transaction. Requires matching the current version of the deleted record.

*   **URL**: `/api/transactions/{transaction_id}/recover`
*   **Method**: `POST`
*   **Headers**:
    *   `If-Match`: The current version of the transaction (e.g. `3`).
*   **Example Request**:
    ```bash
    curl -X POST http://localhost:3000/api/transactions/d3b07384-d113-4ec6-a5d7-ecf9273c5097/recover \
      -H "Authorization: Bearer $TOKEN" \
      -H "If-Match: 3"
    ```
