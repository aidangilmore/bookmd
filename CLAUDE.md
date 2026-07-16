# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

BookMD is a fullstack healthcare appointment booking application. Backend: Elixir/Phoenix (JSON API), SQLite, OpenAPI v3. Frontend: Next.js 16 App Router (client-rendered), React 19, Tailwind CSS v4, TanStack Query v5, Base UI v1.6. Containerized via Docker Compose.

All UI components use Base UI unstyled primitives with Tailwind CSS for styling. Thin wrapper components in `src/components/ui/` compose Base UI (accessibility, keyboard, focus management) with project Tailwind/CVA design tokens. See `bookmd_frontend/src/components/ui/` for the wrapper library (Button, Input, Select, Dialog, Field, Badge, etc.).

## Development commands

### Backend (`bookmd_backend/`)

```bash
cd bookmd_backend

# Setup (deps, create DB, migrate, seed)
mix setup

# Run the server
mix phx.server                    # or: iex -S mix phx.server

# Run all tests
mix test

# Run a single test file
mix test test/book_md/appointments_test.exs

# Run a single test by line number
mix test test/book_md/appointments_test.exs:42

# Run all tests with a tag
mix test --only state_machine

# Pre-commit check (compile --warnings-as-errors, format, credo, tests)
mix precommit

# Lint only (Credo, strict)
mix credo --strict

# Format code
mix format

# Dialyzer
mix dialyzer

# Generate FPE key for development
bash scripts/gen_fpe_key.sh

# Generate OpenAPI spec (available at /api/v1/openapi.json when server is running)
# The spec is auto-generated from router + typespecs via open_api_spex
```

### Frontend (`bookmd_frontend/`)

```bash
cd bookmd_frontend

# Install dependencies
npm install

# Run dev server (port 3000)
npm run dev

# Production build
npm run build

# Lint
npm run lint                   # ESLint

# Generate API client from openapi.json
npm run generate-api           # runs @hey-api/openapi-ts
```

### Docker

```bash
# Start everything (backend on :4000, frontend on :3000)
docker compose up

# Rebuild after changes
docker compose up --build
```

## Architecture

### ID system

All external IDs are Stripe-style prefixed strings (e.g., `org_4928837103`, `appt_38291037475920184736`). Internal integers are never exposed. The pipeline: auto-increment int → FPE encrypt (Rust NIF via `rustler`) → zero-padded decimal → Damm check digit → prefix. See `BookMD.ID.Encoder` at `bookmd_backend/lib/book_md/id/encoder.ex`.

### Event sourcing + materialized views

Appointments and users use event sourcing. The `Appointment` and `User` tables are materialized views updated only when events commit. The `AppointmentEvent` and `UserEvent` tables are the source of truth.

- **Creation events** use a backfill pattern: event inserted first with NULL parent FK, then the aggregate row inserted, then the event backfilled with the parent ID — all in one transaction.
- **Non-creation events** validate that a committed creation event exists before writing. Retries with exponential backoff if the creation event's backfill hasn't completed yet.
- Event sourcing write details: SPEC.md §5.7.

### Deferred action system (15-second undo window)

Every state-changing action on appointments goes through a 15-second deferral window. Events are written with `CommittedAtNs = NULL`. A `GenServer` (`BookMD.Deferred.Server`) manages timers via `Process.send_after/3` with an ETS table mapping `event_id → timer_ref`. When the timer fires, `BookMD.Deferred.Commit` atomically sets `CommittedAtNs` and updates the materialized row in a single transaction. During the window, the client can undo. The `UPDATE WHERE CommittedAtNs IS NULL AND UndoneAtNs IS NULL` clause ensures exactly one of commit/undo wins.

- Force-commit: if a new action arrives while an event is in-flight, the existing event is force-committed before the new one is written (see `Appointments.force_commit_inflight/2`).
- On startup, the server recovers unexpired in-flight events and re-arms their timers.
- Test config uses 50ms window (`config/test.exs`) so tests don't wait 15 seconds.

### Appointment state machine

Pure function at `BookMD.Appointments.StateMachine` (`bookmd_backend/lib/book_md/appointments/state_machine.ex`).

```
PENDING_PROVIDER → CONFIRMED → CANCELLED (terminal)
                       ↓
                 PENDING_PATIENT → back to CONFIRMED or CANCELLED
```

- Patients create → `PENDING_PROVIDER`
- Providers confirm (`PENDING_PROVIDER` → `CONFIRMED`)
- Providers reschedule (`CONFIRMED` → `PENDING_PATIENT`)
- Patients confirm reschedule (`PENDING_PATIENT` → `CONFIRMED`)
- Patients cancel from any non-terminal state

### Projected state

When an appointment has an in-flight event, the API returns the **projected** state by default — what the appointment will look like after the event commits. This is computed by `BookMD.Appointments.Projection`. Pass `?projected=false` to see the committed state. The in-flight event is only visible to the user who created it; the other party sees the committed state.

### Authentication

ETS-backed session store (`BookMD.Accounts.Session`). Login provides an opaque bearer token; only the SHA-256 hash is stored. Token expiry is configurable (`session_ttl_s`, default 24h). Sessions survive hot code upgrades but not BEAM restarts (acceptable for v1). No passwords — email-only "mock" auth.

Two plugs in the pipeline:
- `BookMDWeb.Plugs.Authenticate` — validates the Bearer token, assigns `current_user_id`
- `BookMDWeb.Plugs.Authorize` — checks `allowed_roles` from route `private` config

### Idempotency

ETS-backed (`BookMD.Idempotency`). Clients send `Idempotency-Key` header on POST requests. First request's response is cached for 24h; subsequent requests return the cached response.

### Frontend code generation

The frontend API client is generated from the backend's OpenAPI spec:

1. Backend generates `openapi.json` at `/api/v1/openapi.json` (via `open_api_spex` from router + typespecs)
2. `bookmd_frontend/openapi.json` is a copy of that spec
3. `npm run generate-api` runs `@hey-api/openapi-ts` to generate TypeScript client code in `src/generated/`
4. The generated client is configured in `src/lib/client-init.ts` with auth header injection
5. TanStack Query hooks in `src/hooks/` wrap the generated SDK functions

### Frontend auth flow

`AuthProvider` (`src/lib/auth-context.tsx`) manages token/user state. Token stored in a cookie (`js-cookie`). On mount, restores token from cookie and fetches `GET /api/v1/me`. Login page at `/login` is a user switcher (lists all users, lets you "log in" as any). The `UserSwitcher` component provides `loginWithUserId` for quick switching.

### Route structure (frontend)

Routes split by role with `RoleGuard` wrappers:
- `/login` — user switcher (unauthenticated)
- `/dashboard` — redirects to `/patient` or `/provider` based on role
- `/patient/*` — patient views (appointments list, provider browsing/booking, appointment detail)
- `/provider/*` — provider views (appointments list, appointment detail with confirm/reschedule)
- `/logout` — clears token, redirects to `/login`

### Undo toast

Custom component (`UndoToast`) rendered in root layout. Fixed-position bar at bottom of viewport with countdown and UNDO button. Appears after any deferred action (create/confirm/reschedule/cancel). Only one toast at a time. Managed via `UndoToastContext` from `useUndoToast.ts`.

### Date/time handling

Backend uses Unix epoch seconds (`start_date_time_s`, `end_date_time_s`) and nanoseconds (`created_at_ns`, `*_at_ns`). Frontend exclusively uses the Temporal API (`temporal-polyfill`) — no `Date`, `moment`, or `luxon`. Utility functions in `src/lib/temporal-utils.ts`. User timezone comes from `GET /api/v1/me` response.

## Backend module map

| Module | Path | Purpose |
|---|---|---|
| `BookMD.Appointments` | `lib/book_md/appointments.ex` | Command operations (create, confirm, reschedule, cancel, undo) |
| `BookMD.Appointments.AppointmentQueries` | `lib/book_md/appointments/appointment_queries.ex` | Read-only queries (list, get, availability, provider info) |
| `BookMD.Appointments.StateMachine` | `lib/book_md/appointments/state_machine.ex` | Pure state transition validation |
| `BookMD.Appointments.Projection` | `lib/book_md/appointments/projection.ex` | Computes projected (in-flight) state |
| `BookMD.Deferred.Server` | `lib/book_md/deferred/server.ex` | Timer GenServer for deferred commit |
| `BookMD.Deferred.Commit` | `lib/book_md/deferred/commit.ex` | Atomic commit (event + materialized row update) |
| `BookMD.Deferred.Undo` | `lib/book_md/deferred/undo.ex` | Atomic undo (event + materialized row revert) |
| `BookMD.ID.Encoder` | `lib/book_md/id/encoder.ex` | Encode/decode prefixed FPE IDs |
| `BookMD.ID.FPE` | `lib/book_md/id/fpe.ex` | NIF wrapper; delegates to Rust crate |
| `BookMD.Accounts` | `lib/book_md/accounts.ex` | User account operations |
| `BookMD.Accounts.Session` | `lib/book_md/accounts/session.ex` | ETS-backed token store |
| `BookMD.Idempotency` | `lib/book_md/idempotency.ex` | Idempotency key support |
| `BookMD.Repo` | `lib/book_md/repo.ex` | Ecto repo (SQLite3) |
| `BookMDWeb.ApiSpec` | `lib/book_md_web/api_spec.ex` | OpenAPI spec generation |
| `BookMDWeb.Router` | `lib/book_md_web/router.ex` | Phoenix router |

## Database

SQLite with WAL mode, foreign keys enforced, STRICT tables. The database file location:
- Dev: `bookmd_backend/book_md_dev.db`
- Test: `bookmd_backend/book_md_test.db` (recreated per test run)
- Prod: specified via `DATABASE_PATH` env var

Migrations are in `bookmd_backend/priv/repo/migrations/`.

## Key configuration

| Config key | Default | Purpose |
|---|---|---|
| `defer_window_ms` | 15_000 (50 in test) | Deferred action undo window |
| `session_ttl_s` | 86_400 (3_600 in test) | Session token lifetime |
| `fpe_key_file` | `priv/fpe/key.bin` | FPE encryption key path |
| `retry_max_attempts` | 5 | Event sourcing write retries |
| `default_min_appointment_duration_s` | 300 | Min appointment length |
| `default_max_appointment_duration_s` | 86_400 | Max appointment length |

Test config disables background workers (`start_background_workers: false`) — deferred timers must be explicitly managed in tests.

## Error codes

Stable error codes returned as `{"error": {"code": "ERROR_CODE", "message": "..."}}`. Key codes: `UNAUTHORIZED`, `FORBIDDEN`, `INVALID_STATE_TRANSITION`, `OVERLAPPING_APPOINTMENT`, `INVALID_TIME_RANGE`, `DURATION_OUT_OF_RANGE`, `DEFERRED_EVENT_COMMITTED`, `EVENT_ALREADY_UNDONE`, `INVALID_ID_FORMAT`. Full taxonomy in SPEC.md §4.2.

## Native code (Rust NIF)

FPE (Format-Preserving Encryption) implemented in Rust at `bookmd_backend/native/book_md_fpe/`. Built via `rustler`. The Elixir wrapper is `BookMD.ID.FPE`. Requires Rust toolchain to compile. Key management: a binary key file loaded at startup; key rotation invalidates all existing external IDs (acceptable for v1).
