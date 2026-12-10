# Transaction changes

All transaction endpoints require the existing session cookie or bearer token.
Responses use the existing `{ success, statusCode, message, data }` envelope.

- `GET /api/v1/transactions`: records include an optional `date` (ISO timestamp).
  Display `date ?? createdAt` for compatibility with older records.
- `PATCH /api/v1/transactions/:id` accepts `{ amount, date, entry? }`.
  Amount must be a finite positive number. Date must be an ISO datetime with a
  timezone. Returns 200 with the updated record. Returns 400 for invalid input
  or IDs, 404 for missing records or records owned by another user, and 401
  without authentication. The optional `entry` is `credit` or `debit` and
  defaults to the record's current type when omitted.
- `DELETE /api/v1/transactions`: deletes only the authenticated user's records.
  Returns 200 with `{ deletedCount }`, including zero if already empty. The UI
  requires explicit confirmation before sending this request.

Creation behavior and existing endpoints remain compatible.

Local checks: `npm run typecheck`, `node --import tsx --test tests/transactions.test.ts`
from `backend`. HTTP tests use an in-memory model substitute, not a live database.
