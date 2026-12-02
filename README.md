# Paise Wallet API

With Node.js 22.13 or newer, run `npm ci` once to install dependencies, then run `npm start`. The API listens on port 3000 and writes to `wallet.sqlite` in the current directory by default. Set `PORT` or `WALLET_DB` to override these defaults. If PowerShell blocks the npm script shim, use `npm.cmd ci` and `npm.cmd start`.

Run the HTTP integration tests with `npm test` or `npm.cmd test` in PowerShell.

| Method and path | JSON request body | Success |
| --- | --- | --- |
| `POST /accounts` | None | `201` with the new account |
| `POST /accounts/{id}/deposits` | `{"amountPaise": 100}` | `200` with the updated account |
| `POST /transfers` | `{"fromAccountId": "...", "toAccountId": "...", "amountPaise": 40}` | `200` with updated `from` and `to` accounts |
| `GET /accounts/{id}` | None | `200` with the account |

An account response contains `id` and `balancePaise`. Amounts must be positive safe integers. Invalid input returns `400`, missing accounts return `404`, and insufficient funds or exceeding the balance limit returns `409`.

Send an optional `Idempotency-Key` on any POST. Keys are shared across all write endpoints in the database. Retrying a successful write with the same key and operation inputs returns its original status and body, even after a restart. Using that key with a different operation or different inputs returns `409`. Failed writes leave the key available for retry.

SQLite commits each transfer's debit and credit together. The debit checks the source balance, and any failure rolls back the whole transfer. A successful write and its idempotency record commit together.

## Project layout

| Path | Responsibility |
| --- | --- |
| `src/server.js` | Starts the HTTP server and manages the database connection lifecycle |
| `src/app.js` | Assembles the Express app and middleware |
| `src/http/` | Routes, request validation, and HTTP error responses |
| `src/wallet/` | Account operations, idempotency, and transfer transactions |
| `src/db/` | SQLite setup and Drizzle table definitions |
| `test/wallet.test.js` | HTTP integration tests |

Existing wallet database files can be opened directly with `WALLET_DB`.

## What I would change next

Add an append-only ledger with a credit entry for each deposit and paired debit and credit entries for each transfer. That would let us reconcile account balances against their transaction history.
