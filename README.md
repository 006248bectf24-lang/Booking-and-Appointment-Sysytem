# AppointFlow — Booking & Appointment System (Project 06)

A full-stack multi-role appointment scheduling platform built for **IT-Simplera Solutions | Full Stack Development Internship (Batch 02)**.

**Live URL:** https://booking-and-appointment-sysytem.vercel.app/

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