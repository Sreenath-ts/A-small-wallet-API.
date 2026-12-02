# Paise Wallet API

A REST API for creating wallet accounts, depositing funds, transferring money, and reading balances. It uses Node.js, Express, and Drizzle ORM with SQLite. All amounts are stored as integer paise.

## Getting started

Requires Node.js 22.13 or later. From the project directory, install dependencies and start the API.

```sh
npm ci
npm start
```

If PowerShell blocks the npm script shim, use `npm.cmd` in place of `npm`.

The API is available at `http://localhost:3000` by default.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `WALLET_DB` | `wallet.sqlite` | SQLite file path, relative to the working directory or absolute |

The service creates the database tables on startup and reuses them when it opens the same file again.

## API reference

| Endpoint | Request body | Success response |
| --- | --- | --- |
| `POST /accounts` | None | `201` with a new account and a zero balance |
| `GET /accounts/{id}` | None | `200` with the current account balance |
| `POST /accounts/{id}/deposits` | `{"amountPaise": 500}` | `200` with the updated account |
| `POST /transfers` | `{"fromAccountId": "...", "toAccountId": "...", "amountPaise": 200}` | `200` with updated accounts under `from` and `to` |

An account has an `id` and a `balancePaise`. Send deposits and transfers with `Content-Type: application/json` and a positive safe integer for `amountPaise`. Transfers require two distinct account IDs.

Errors use the JSON format `{"error": "Insufficient funds"}`.

| Status | Meaning |
| --- | --- |
| `400` | Invalid request, such as a fractional amount or a transfer to the source account |
| `404` | Account or route could not be found |
| `409` | Insufficient funds, balance limit exceeded, or idempotency key reused for a different operation |
| `413` | JSON request body exceeds 16 KiB |

### Example using PowerShell

With the server running, create two accounts, deposit 500 paise into the first, and transfer 200 paise to the second.

```powershell
$baseUrl = 'http://localhost:3000'
$source = Invoke-RestMethod -Method Post -Uri "$baseUrl/accounts"
$destination = Invoke-RestMethod -Method Post -Uri "$baseUrl/accounts"

Invoke-RestMethod -Method Post -Uri "$baseUrl/accounts/$($source.id)/deposits" `
  -ContentType 'application/json' -Body '{"amountPaise":500}'

$transfer = @{
  fromAccountId = $source.id
  toAccountId = $destination.id
  amountPaise = 200
} | ConvertTo-Json
$headers = @{ 'Idempotency-Key' = [guid]::NewGuid().ToString() }

Invoke-RestMethod -Method Post -Uri "$baseUrl/transfers" `
  -ContentType 'application/json' -Headers $headers -Body $transfer

Invoke-RestMethod -Uri "$baseUrl/accounts/$($source.id)"
```

The transfer response shows balances of 300 paise for `from` and 200 paise for `to`. The final balance read returns 300 paise for the source.

## Transaction guarantees

- **Atomic transfers.** SQLite commits the debit and credit together. The debit succeeds only if the source has sufficient funds. If either update fails, the transaction rolls back both changes.
- **Safe retries.** Every `POST` accepts an optional `Idempotency-Key`. Use a fresh key for each intended write and reuse it when retrying that write. A successful retry returns the originally saved status and response body, even after a restart.
- **Key conflicts.** Keys are shared across all write endpoints in the database. Reusing a saved key with a different operation or different inputs returns `409`. A failed write leaves its key available for retry because the key and response are saved in the same transaction as the write.

## Tests

```sh
npm test
```

The HTTP integration suite covers successful and refused transfers, rollback when a credit would exceed the balance limit, conservation of funds under concurrent transfers, and persistence of balances and idempotency records across restarts.

## Project layout

| Path | Responsibility |
| --- | --- |
| [`src/server.js`](src/server.js) | Starts the HTTP server and manages the database connection lifecycle |
| [`src/app.js`](src/app.js) | Assembles the Express app and middleware |
| [`src/http/`](src/http/) | Routes, request validation, and HTTP error responses |
| [`src/wallet/`](src/wallet/) | Account operations, idempotency, and transfer transactions |
| [`src/db/`](src/db/) | SQLite setup and Drizzle table definitions |
| [`test/wallet.test.js`](test/wallet.test.js) | HTTP integration tests |

## What I would change next

Add an append-only ledger with a credit entry for each deposit and paired debit and credit entries for each transfer. That would let us reconcile account balances against their transaction history.
