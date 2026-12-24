# AppointFlow — Booking & Appointment System (Project 06)

A full-stack multi-role appointment scheduling platform built for **IT-Simplera Solutions | Full Stack Development Internship (Batch 02)**.

## Key Features
- **Multi-Role Authentication (`CUSTOMER`, `PROVIDER`, `ADMIN`)**: JWT auth, `bcryptjs` password hashing, email-based password reset flow, personal timezone setting, and Admin approval gate for providers.
- **Provider Management**: Public directory with search & category filters, provider profile & booking policies (minimum notice, max advance window, cancel/reschedule cutoffs), and full service CRUD (duration, buffer time, price).
- **Timezone & DST-Safe Slot Generation**: All timestamps stored in UTC; weekly recurring multi-range schedules, breaks, and date exceptions (`DAY_OFF` / `CUSTOM_HOURS`) computed on the server using Luxon IANA timezone rules and rendered in the customer's chosen timezone across Day & Week views.
- **Zero Double-Booking Guarantee**: 5-minute temporary slot holds backed by **MongoDB ACID transactions** (when on a replica set / Atlas) + **unique index `SlotLock(providerId, startTimeUtc)`** — verified with a 20-parallel-request concurrency test.
- **Booking Lifecycle State Machine & Atomic Rescheduling**: Enforced transitions (`PENDING`, `CONFIRMED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`) with full `statusHistory` audit log, customer cutoff validation, and atomic rescheduling (old slot is never released until new slot lock succeeds).
- **Notifications, Reminders & Calendar Export**: Confirmation, cancellation, reschedule, and deduplicated 24h / 1h reminder emails via background scheduler (`node-cron` + `/api/cron/run`), RFC 5545 `.ics` downloads, and "Add to Google Calendar" links.

---

## Database ER Diagram

```mermaid
erDiagram
  USER ||--o| PROVIDER_PROFILE : "owns (if PROVIDER)"
  USER ||--o{ BOOKING : "books (as customer)"
  PROVIDER_PROFILE ||--o{ SERVICE : "offers"
  PROVIDER_PROFILE ||--|| AVAILABILITY_RULE : "configures"
  PROVIDER_PROFILE ||--o{ BOOKING : "receives"
  SERVICE ||--o{ BOOKING : "for"
  BOOKING ||--o| SLOT_LOCK : "holds/locks"
  BOOKING ||--o{ EMAIL_LOG : "triggers"

  USER {
    ObjectId _id PK
    string name
    string email UK
    string passwordHash
    string role
    string timezone
    boolean isActive
  }
  PROVIDER_PROFILE {
    ObjectId _id PK
    ObjectId userId FK
    string displayName
    string category
    string timezone
    string approvalStatus
    number minNoticeMinutes
    number maxAdvanceDays
    number cancelCutoffHours
    number rescheduleCutoffHours
    number lockVersion
  }
  SERVICE {
    ObjectId _id PK
    ObjectId providerId FK
    string name
    number durationMinutes
    number bufferMinutes
    number price
    boolean isActive
  }
  AVAILABILITY_RULE {
    ObjectId _id PK
    ObjectId providerId FK
    array weeklySchedule
    array exceptions
  }
  BOOKING {
    ObjectId _id PK
    ObjectId providerId FK
    ObjectId customerId FK
    ObjectId serviceId FK
    date startTimeUtc
    date endTimeUtc
    date bufferEndTimeUtc
    string status
    date holdExpiresAt
    array statusHistory
    date reminder24hSentAt
    date reminder1hSentAt
  }
  SLOT_LOCK {
    ObjectId _id PK
    ObjectId providerId
    ObjectId bookingId FK
    date startTimeUtc
    date bufferEndTimeUtc
    date expiresAt
  }
  EMAIL_LOG {
    ObjectId _id PK
    ObjectId bookingId FK
    string to
    string type
    string status
    date sentAt
  }
```

---

## API Documentation

Interactive Swagger UI is served at **`/api/docs`** (and raw OpenAPI JSON at `/api/docs.json`).

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register Customer or Provider |
| `POST` | `/api/auth/login` | Public | Login and receive JWT |
| `POST` | `/api/auth/forgot-password` | Public | Trigger password reset email/token |
| `POST` | `/api/auth/reset-password` | Public | Complete password reset |
| `PATCH` | `/api/auth/profile` | Auth | Update name, avatar, and timezone |
| `GET` | `/api/providers` | Public | Approved provider directory (`?search=&category=`) |
| `GET` | `/api/providers/:id` | Public | Provider profile & active services |
| `GET` | `/api/providers/:id/slots` | Public | Compute available & disabled slots in customer TZ |
| `GET` | `/api/providers/me/dashboard` | Provider | Dashboard bookings, schedule & KPIs |
| `POST` | `/api/providers/me/services` | Provider | Create service with duration & buffer |
| `PUT` | `/api/providers/me/availability` | Provider | Update weekly rules & exceptions (overlap check) |
| `POST` | `/api/bookings/hold` | Customer | Acquire 5-minute atomic slot hold |
| `POST` | `/api/bookings/:id/confirm` | Auth | Confirm held booking & send `.ics` email |
| `GET` | `/api/bookings/my` | Customer | List customer bookings |
| `POST` | `/api/bookings/:id/cancel` | Auth | Cancel booking (enforces cutoff policy) |
| `POST` | `/api/bookings/:id/reschedule` | Auth | Atomic reschedule to new slot |
| `POST` | `/api/bookings/:id/status` | Provider/Admin | Confirm, complete, decline, or mark no-show |
| `GET` | `/api/bookings/:id/ics` | Auth | Download RFC 5545 `.ics` file |
| `GET` | `/api/admin/stats` | Admin | Platform statistics |
| `PATCH` | `/api/admin/providers/:id/approval` | Admin | Approve or reject provider |
| `POST` | `/api/cron/run` | Cron Secret | Release expired holds & dispatch 24h/1h reminders |

---

## Local Development

1. Configure `server/.env` from `server/.env.example` (set `MONGODB_URI` to your MongoDB Atlas URI or local replica set).
2. Install dependencies:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
3. Seed demo data:
   ```bash
   npm run seed
   ```
4. Run both frontend and backend:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000`
   - Swagger Docs: `http://localhost:5000/api/docs`

### Demo Accounts (from `seed.ts`)
- **Admin**: `admin@appointflow.dev` / `Admin123!`
- **Provider 1 (Clinic - Asia/Karachi)**: `dr.sara@appointflow.dev` / `Provider123!`
- **Provider 2 (Tutor - America/New_York)**: `alex.mentor@appointflow.dev` / `Provider123!`
- **Pending Provider**: `pending.salon@appointflow.dev` / `Provider123!`
- **Customer**: `customer@appointflow.dev` / `Customer123!`

---

## Running Tests (Unit + 20-Request Concurrency Integration)

```bash
npm test
```

## Docker & Docker Compose

```bash
docker compose up --build
```
- Client (Nginx + SPA): `http://localhost:3000`
- Server API & Swagger: `http://localhost:5000/api/docs`

## Deploying to Vercel + MongoDB Atlas
1. Create a cluster in **MongoDB Atlas** and allow network access (`0.0.0.0/0` for Vercel serverless functions).
2. Set environment variables in Vercel Project Settings: `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`, `CRON_SECRET`, and optional `SMTP_*` keys.
3. Deploy via `vercel --prod` or connect this GitHub repository to Vercel (uses `vercel.json` + `/api/index.ts`).
