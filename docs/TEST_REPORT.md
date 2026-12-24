# Unit & Concurrency Test Report — AppointFlow (Project 06)

**Test Runner**: Vitest `v2.1.9` + Supertest `v7.0.0` + `MongoMemoryReplSet` (`mongodb-memory-server`)  
**Total Test Suites**: 3 passed (3)  
**Total Test Cases**: 15 passed (15)

---

## 1. Unit Tests — Slot Generation & Availability Validation (`server/src/tests/slotGenerator.test.ts`)

| # | Test Case | Status | Verified Behavior |
| :- | :--- | :--- | :--- |
| 1 | Multi-range + duration + buffer + breaks | Passed | Computes 45m steps (`30m` service + `15m` buffer) across `09:00–12:00` & `13:00–16:00` while excluding `10:30–11:00` break (`unavailableReason: BREAK`). |
| 2 | Existing bookings & active holds | Passed | Marks overlapping booked intervals as `BOOKED` and active holds as `HELD`. |
| 3 | Date exceptions (`DAY_OFF` / `CUSTOM_HOURS`) | Passed | Returns 0 slots on `DAY_OFF` and overrides weekly schedule on `CUSTOM_HOURS`. |
| 4 | Customer timezone conversion | Passed | Converts `09:00 UTC` accurately to `14:00` in `Asia/Karachi` while retaining canonical UTC ISO timestamps. |
| 5 | DST Spring-Forward (`America/New_York`, `2026-03-08`) | Passed | Skips non-existent `02:00` local hour cleanly: outputs `01:00 EST (06:00Z)`, `03:00 EDT (07:00Z)`, `04:00 EDT (08:00Z)`. |
| 6 | DST Fall-Back (`America/New_York`, `2026-11-01`) | Passed | Steps in real elapsed UTC milliseconds so repeated `01:00–02:00` local hour never creates duplicate UTC slots. |
| 7 | Server-side overlap & range validation | Passed | Rejects overlapping working ranges (`09:00–13:00` vs `12:30–16:00`) and invalid ranges (`14:00–12:00`). |

---

## 2. Unit Tests — Booking Lifecycle State Machine & Policies (`server/src/tests/bookingStateMachine.test.ts`)

| # | Test Case | Status | Verified Behavior |
| :- | :--- | :--- | :--- |
| 1 | Valid transitions | Passed | Permits `PENDING -> CONFIRMED`, `PENDING -> CANCELLED` (`SYSTEM`), `CONFIRMED -> COMPLETED/NO_SHOW` (`PROVIDER`), `CONFIRMED -> CANCELLED` (`CUSTOMER`). |
| 2 | Terminal state guards | Passed | Rejects transitions out of `COMPLETED`, `CANCELLED`, `NO_SHOW`, and rejects skipping `PENDING -> COMPLETED`. |
| 3 | Role authorization | Passed | Blocks `CUSTOMER` from marking `COMPLETED` or `NO_SHOW`. |
| 4 | Cancellation & reschedule cutoff | Passed | Blocks customer cancellation/reschedule within 24h cutoff while permitting outside cutoff or provider override. |

---

## 3. Integration & Concurrency Tests (`server/src/tests/concurrencyBooking.test.ts`)

Executed against a live MongoDB Replica Set (`MongoMemoryReplSet`) with full Express HTTP pipeline (`Supertest`):

| # | Scenario | Status | Outcome |
| :- | :--- | :--- | :--- |
| 1 | **20 Parallel Booking Requests (Same Slot)** | Passed | Dispatched 20 concurrent `POST /api/bookings/hold` requests via `Promise.all`. **Exactly 1 returned `201 Created`** and **19 returned `409 Conflict`**. Database verified to contain 1 `Booking` and 1 `SlotLock`. |
| 2 | **Automatic Expired Hold Release** | Passed | Backdated `holdExpiresAt`, executed `releaseExpiredHolds()`, verified booking transitioned to `CANCELLED` (`SYSTEM`), `SlotLock` deleted, and a second customer successfully booked the freed slot. |
| 3 | **Atomic Reschedule** | Passed | Attempted reschedule onto an already-occupied slot: returned `409` and preserved the customer's original `CONFIRMED` booking & lock. Rescheduled onto an open slot: returned `200`, created new lock, and released old lock. |
| 4 | **Deduplicated 24h/1h Reminders & `.ics` Export** | Passed | Verified `GET /api/bookings/:id/ics` returns valid `BEGIN:VCALENDAR` / `BEGIN:VEVENT` payload. Executed `processDueReminders()` twice at both T-24h and T-1h: `sent24h: 1 -> 0` and `sent1h: 1 -> 0` with exactly 1 `EmailLog` per reminder type. |
