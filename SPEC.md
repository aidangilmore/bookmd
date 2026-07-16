# BookMD — Fullstack Specification

## 1. Architecture Overview

Fullstack booking application. Backend: typed Elixir + Phoenix, SQLite, OpenAPI v3. Frontend code-generated from the OpenAPI spec. Containerized, single `docker compose up`. MailHog for transactional email simulation.

### 1.1 Technology choices

| Concern | Choice | Notes |
|---|---|---|
| Language | Elixir (typed, with dialyzer/typespecs) | |
| Web framework | Phoenix | JSON API only, no LiveView |
| Database | SQLite | Strict tables, WAL mode, foreign keys enforced |
| API spec | OpenAPI v3 | Generated from router + typespecs |
| Email | MailHog | SMTP simulation, catches all outbound mail |
| Containerization | Docker Compose | App + MailHog, single command startup |
| Session storage | ETS | Hashed tokens, survives hot code upgrades, lost on BEAM restart (acceptable for v1) |

---

## 2. ID System

### 2.1 Design

Modeled after Stripe's prefixed IDs. Internal auto-increment integers never exposed to the API. External IDs are constructed as:

```
<type_prefix>_<fpe_encrypted_decimal><damm_check_digit>
```

Pipeline:

1. **Auto-increment int** (32-bit for org/user, 64-bit for appointment/event) from SQLite
2. **FPE encrypt** with secret key → fixed-width zero-padded decimal string (10 chars for 32-bit, 20 chars for 64-bit)
3. **Damm check digit** computed over the decimal string, appended
4. **Type prefix** prepended with underscore separator

Reverse pipeline (parse):

1. Strip prefix, validate it matches the expected resource type → return `INVALID_ID_FORMAT` on mismatch
2. Extract last character as claimed check digit
3. Compute Damm over remaining digits → return `INVALID_ID_FORMAT` on mismatch
4. Parse decimal string to integer
5. FPE decrypt → auto-increment int

### 2.2 Type prefixes

| Resource | Prefix | Internal bits | External width |
|---|---|---|---|
| Organization | `org_` | 32 | 10 digits + check |
| User | `usr_` | 32 | 10 digits + check |
| Appointment | `appt_` | 64 | 20 digits + check |
| AppointmentEvent | `aevt_` | 64 | 20 digits + check |
| UserEvent | `uevt_` | 64 | 20 digits + check |

### 2.3 FPE implementation

Rust crate for FPE (format-preserving encryption), exposed via Elixir NIF bindings (rustler). Key file location specified in application config. Key rotation invalidates all existing external IDs — acceptable for v1, no migration path.

### 2.4 Damm algorithm

Chosen over Luhn because it catches all single-digit errors and all adjacent transpositions without requiring a weakened check equation. The check digit is computed over the zero-padded decimal string (including leading zeros from FPE output).

---

## 3. Authentication & Authorization

### 3.1 Login

User provides email address. System returns an opaque bearer token (random, not derived from the user ID). Token hash (SHA-256) stored in ETS alongside `{user_id, created_at_ns, expires_at_ns}`. Token is never stored in raw form.

Wrong email produces the same error as a hypothetical wrong password: `INVALID_CREDENTIALS` — prevents user enumeration.

### 3.2 Authentication flow

Every authenticated request: hash the presented `Authorization: Bearer <token>` header, lookup in ETS. Check expiry. Reject with `UNAUTHORIZED` if missing, expired, or invalid.

### 3.3 Logout

Invalidates the session token by deleting the ETS entry. Idempotent — logging out an already-invalidated token is a no-op (success response).

### 3.4 Roles

| Role | Capabilities |
|---|---|
| `PATIENT` | Create appointment, confirm reschedule, cancel appointment, list own appointments, list provider availability, get provider info, get/update own user info |
| `PROVIDER` | Reschedule appointment, list own appointments, confirm appointment, get current user info, update own user info |

---

## 4. Error Handling

### 4.1 Error response format

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description."
  }
}
```

All endpoints return this shape on error. The `code` is stable and documented — support teams can ask for it.

### 4.2 Error taxonomy

#### Fail-fast (immediate response to caller)

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHORIZED` | 401 | Missing, expired, or invalid bearer token |
| `FORBIDDEN` | 403 | Valid token but wrong role for this endpoint |
| `INVALID_CREDENTIALS` | 401 | Email not found (login only) |
| `ORG_NOT_FOUND` | 404 | Organization ID does not resolve |
| `USER_NOT_FOUND` | 404 | User ID does not resolve |
| `APPOINTMENT_NOT_FOUND` | 404 | Appointment ID does not resolve |
| `INVALID_ID_FORMAT` | 400 | Prefix mismatch or Damm check failure |
| `INVALID_STATE_TRANSITION` | 409 | State machine forbids this action (e.g., confirming a cancelled appointment) |
| `USER_TYPE_MISMATCH` | 403 | Action requires a different user type (e.g., patient tried to reschedule) |
| `ORG_REQUIRED_FOR_PROVIDER` | 400 | Provider created without OrganizationId |
| `OVERLAPPING_APPOINTMENT` | 409 | Time overlap detected and `?allow_overlap=true` was not set |
| `INVALID_TIME_RANGE` | 400 | End before or equal to start, or times in the past |
| `DURATION_OUT_OF_RANGE` | 400 | Appointment duration outside provider's configured min/max |
| `VALIDATION_ERROR` | 400 | Catch-all for malformed request body or query params |
| `UNSAFE_LIST_ACKNOWLEDGED` | 400 | Missing `acknowledge_unsafe=true` on the unauthenticated list users endpoint |
| `DEFERRED_EVENT_COMMITTED` | 409 | Event has already committed and cannot be undone |
| `EVENT_ALREADY_UNDONE` | 409 | Event has already been undone |


#### Transient / retriable

Retried with exponential backoff. Only surfaced to the caller if all attempts are exhausted.

| Code | HTTP | Meaning |
|---|---|---|
| `EVENT_NOT_COMMITTED` | 503 | Creation event has not yet been backfilled with the parent ID |

### 4.3 Retry policy

Only applied when writing non-creation events (confirm, reschedule, cancel) to event-sourced aggregates (Appointment, User). The write path validates that a creation event with a non-NULL parent FK exists before inserting the new event. If the creation event's FK is still NULL (backfill in-flight in another transaction):

- Retry with exponential backoff
- Default: 5 attempts, 50ms initial, 500ms max backoff
- Configurable via application config

SQLite's serialized writes make this rare in practice, but the retry loop guarantees correctness.

---

## 5. Schema

### 5.1 Organization

```sql
CREATE TABLE Organization (
    Id              INTEGER NOT NULL UNIQUE PRIMARY KEY AUTOINCREMENT,
    Name            TEXT NOT NULL,
    CreatedAtNs     INTEGER NOT NULL        -- ns since Unix epoch
) STRICT;
```

Organizations are immutable for v1. No update or delete endpoints.

### 5.2 User

Materialized from UserEvents.

```sql
CREATE TABLE User (
    Id              INTEGER NOT NULL UNIQUE PRIMARY KEY AUTOINCREMENT,
    CreatedAtNs     INTEGER NOT NULL,        -- ns since Unix epoch
    LastLoginNs     INTEGER NOT NULL,
    UserType        TEXT NOT NULL             -- CHECK(UserType IN ('PATIENT', 'PROVIDER')),
    OrganizationId  INTEGER,                  -- FOREIGN KEY -> Organization(Id), required if PROVIDER
    Timezone        TEXT NOT NULL,            -- tz database name, e.g. "America/New_York"
    EmailAddress    TEXT NOT NULL UNIQUE,
    PhoneNumber     TEXT,                     -- NULLABLE, TEXT because leading zeros
    FirstName       TEXT,
    LastName        TEXT,
    DateOfBirth     TEXT NOT NULL,            -- naive ISO-8601 date, e.g. "1990-01-15"
    FOREIGN KEY (OrganizationId) REFERENCES Organization(Id)
) STRICT;

CREATE INDEX idx_user_org ON User(OrganizationId) WHERE OrganizationId IS NOT NULL;
CREATE INDEX idx_user_email ON User(EmailAddress);  -- already UNIQUE, explicit for clarity
```

### 5.3 UserEvent

Stores deltas for event-sourced user reconstruction.

```sql
CREATE TABLE UserEvent (
    Id              INTEGER NOT NULL UNIQUE PRIMARY KEY AUTOINCREMENT,
    UserId          INTEGER,                  -- FOREIGN KEY -> User(Id), NULLABLE for creation event
    EventType       TEXT NOT NULL             -- CHECK(EventType IN ('USER_CREATED', 'USER_UPDATED', 'USER_LOGGED_IN')),
    TimestampNs     INTEGER NOT NULL,         -- ns since Unix epoch
    LastLoginNs     INTEGER,
    UserType        TEXT,                     -- CHECK(UserType IN ('PATIENT', 'PROVIDER')),
    OrganizationId  INTEGER,
    Timezone        TEXT,
    EmailAddress    TEXT,
    PhoneNumber     TEXT,
    FirstName       TEXT,
    LastName        TEXT,
    DateOfBirth     TEXT,                     -- naive ISO-8601
    FOREIGN KEY (UserId) REFERENCES User(Id),
    FOREIGN KEY (OrganizationId) REFERENCES Organization(Id)
) STRICT;

CREATE INDEX idx_userevent_user ON UserEvent(UserId);
```

No `ActorId` — only the user themselves can update their own info in v1.

### 5.4 Appointment

Materialized from AppointmentEvents.

```sql
CREATE TABLE Appointment (
    Id                  INTEGER NOT NULL UNIQUE PRIMARY KEY AUTOINCREMENT,
    CreatedAtNs         INTEGER NOT NULL,        -- ns since Unix epoch
    UpdatedAtNs         INTEGER NOT NULL,
    Status              TEXT NOT NULL             -- CHECK(Status IN ('PENDING_PROVIDER', 'PENDING_PATIENT', 'CONFIRMED', 'CANCELLED')),
    StartDateTimeS      INTEGER NOT NULL,        -- seconds since Unix epoch
    EndDateTimeS        INTEGER NOT NULL,         -- seconds since Unix epoch, must be greater or equal to start
    ProviderId          INTEGER NOT NULL,         -- FOREIGN KEY -> User(Id), must be PROVIDER type
    PatientId           INTEGER NOT NULL,         -- FOREIGN KEY -> User(Id), must be PATIENT type
    CancellationReason  TEXT,                     -- NULLABLE, set on cancellation only
    FOREIGN KEY (ProviderId) REFERENCES User(Id),
    FOREIGN KEY (PatientId) REFERENCES User(Id)
) STRICT;

CREATE INDEX idx_appointment_patient ON Appointment(PatientId, Status);
CREATE INDEX idx_appointment_provider ON Appointment(ProviderId, Status);
CREATE INDEX idx_appointment_availability ON Appointment(ProviderId, Status, StartDateTimeS);
```

### 5.5 AppointmentEvent

Stores deltas for event-sourced appointment reconstruction.

```sql
CREATE TABLE AppointmentEvent (
    Id                  INTEGER NOT NULL UNIQUE PRIMARY KEY AUTOINCREMENT,
    AppointmentId       INTEGER,                  -- FOREIGN KEY -> Appointment(Id), NULLABLE for creation event
    EventType           TEXT NOT NULL             -- CHECK(EventType IN ('APPOINTMENT_CREATED', 'APPOINTMENT_CONFIRMED', 'APPOINTMENT_RESCHEDULED', 'APPOINTMENT_CANCELLED')),
    TimestampNs         INTEGER NOT NULL,         -- ns since Unix epoch
    ActorId             INTEGER NOT NULL,         -- FOREIGN KEY -> User(Id), who performed the action
    Status              TEXT,                     -- CHECK(Status IN ('PENDING_PROVIDER', 'PENDING_PATIENT', 'CONFIRMED', 'CANCELLED')),
    StartDateTimeS      INTEGER,                  -- seconds since Unix epoch
    EndDateTimeS        INTEGER,                   -- seconds since Unix epoch
    ProviderId          INTEGER,
    PatientId           INTEGER,
    CancellationReason  TEXT,
    CommittedAtNs       INTEGER,                  -- NULL during the undo window, set when timer fires
    UndoneAtNs          INTEGER,                  -- NULL unless explicitly undone during the window; terminal
    FOREIGN KEY (AppointmentId) REFERENCES Appointment(Id),
    FOREIGN KEY (ActorId) REFERENCES User(Id),
    FOREIGN KEY (ProviderId) REFERENCES User(Id),
    FOREIGN KEY (PatientId) REFERENCES User(Id)
) STRICT;

CREATE INDEX idx_apptevent_appointment ON AppointmentEvent(AppointmentId);
CREATE INDEX idx_apptevent_inflight ON AppointmentEvent(AppointmentId, EventType)
    WHERE CommittedAtNs IS NULL AND UndoneAtNs IS NULL;
```

### 5.6 Provider configuration

Provider-level constraints stored alongside the User. If no provider-specific config exists, system defaults apply.

```sql
CREATE TABLE ProviderConfig (
    Id                          INTEGER NOT NULL UNIQUE PRIMARY KEY AUTOINCREMENT,
    ProviderId                  INTEGER NOT NULL UNIQUE,  -- FOREIGN KEY -> User(Id), must be PROVIDER type
    MinAppointmentDurationS     INTEGER,                   -- NULLABLE, NULL = system default (300)
    MaxAppointmentDurationS     INTEGER,                   -- NULLABLE, NULL = system default (86400)
    FOREIGN KEY (ProviderId) REFERENCES User(Id)
) STRICT;
```

System defaults: min 300s (5 min), max 86400s (24 hrs).

### 5.7 Event sourcing write pattern

**Creation events** use the backfill pattern — event written first with NULL parent FK, then the aggregate row inserted, then the event backfilled in the same transaction:

```
BEGIN TRANSACTION
  INSERT INTO AppointmentEvent (AppointmentId=NULL, EventType='APPOINTMENT_CREATED', CommittedAtNs=NULL, ...)
  INSERT INTO Appointment (...)  -- gets auto-increment ID
  UPDATE AppointmentEvent SET AppointmentId=<new_id> WHERE rowid=<event_rowid>
COMMIT
```

The `Appointment` row exists from this point forward (it has an ID that can be returned to the client), but it is **not visible to the other party** until the creation event commits (§7). The event's `CommittedAtNs` is the gate — queries for the other party filter on committed creation events.

**Non-creation events** (confirm, reschedule, cancel, user update, login) validate that a creation event with a non-NULL parent FK exists before writing. If not found, retry with exponential backoff (see §4.3). The validation query:

```sql
SELECT 1 FROM AppointmentEvent
WHERE AppointmentId = ? AND EventType = 'APPOINTMENT_CREATED' AND AppointmentId IS NOT NULL
```

Once validated, the new event is written with `CommittedAtNs = NULL`. The materialized row update happens later, at commit time (§7.1.1) — in the same transaction as setting `CommittedAtNs`.

---

## 6. Appointment State Machine

### 6.1 States

| State | Meaning |
|---|---|
| `PENDING_PROVIDER` | Appointment created by patient, awaiting provider confirmation |
| `PENDING_PATIENT` | Provider rescheduled, awaiting patient confirmation |
| `CONFIRMED` | Both parties have agreed to the time |
| `CANCELLED` | Terminal. Cannot be transitioned from. |

### 6.2 Transitions

```
                    ┌──────────────────────────────┐
                    │                              │
                    ▼                              │
PENDING_PROVIDER ──────► CONFIRMED ──────► CANCELLED
                              │                ▲
                              │                │
                              ▼                │
                        PENDING_PATIENT ───────┘
```

| From | To | Trigger | Actor |
|---|---|---|---|
| (none) | `PENDING_PROVIDER` | Patient creates appointment | Patient |
| `PENDING_PROVIDER` | `CONFIRMED` | Provider confirms | Provider |
| `PENDING_PROVIDER` | `CANCELLED` | Patient cancels before confirmation | Patient |
| `CONFIRMED` | `PENDING_PATIENT` | Provider reschedules | Provider |
| `PENDING_PATIENT` | `CONFIRMED` | Patient confirms reschedule | Patient |
| `PENDING_PATIENT` | `CANCELLED` | Patient cancels | Patient |
| `CONFIRMED` | `CANCELLED` | Patient cancels | Patient |

`CANCELLED` is terminal — no transitions out. Rescheduling a cancelled appointment is forbidden. Providers cannot cancel appointments in v1.

### 6.3 Transition authorization

| Transition | Allowed actor |
|---|---|
| Create → PENDING_PROVIDER | Patient only |
| PENDING_PROVIDER → CONFIRMED | Provider who owns the appointment |
| PENDING_PROVIDER → CANCELLED | Patient who owns the appointment |
| CONFIRMED → PENDING_PATIENT | Provider who owns the appointment |
| PENDING_PATIENT → CONFIRMED | Patient who owns the appointment (only patient can confirm a reschedule) |
| PENDING_PATIENT → CANCELLED | Patient who owns the appointment |
| CONFIRMED → CANCELLED | Patient who owns the appointment |

---

## 7. Deferred Action System

Every state-changing action on an appointment (create, confirm, reschedule, cancel) goes through a 15-second deferral window before committing. During this window the action can be undone — similar to Gmail's "Undo Send." The `AppointmentEvent` table serves double duty as the deferred-action store.

### 7.1 Event lifecycle

```
WRITTEN ──(15s window)──► COMMITTED
    │                        ▲
    └──► UNDONE (terminal)   │ force-commit (new event arrives)
                             │
                (UndoneAtNs set; CommittedAtNs stays NULL)
```

Every event is written with `CommittedAtNs = NULL` and `UndoneAtNs = NULL`. At the end of the 15-second window, a timer fires and sets `CommittedAtNs`. During the window, the client may send an undo request which sets `UndoneAtNs`.

The `UPDATE` for commit and the `UPDATE` for undo both include `WHERE CommittedAtNs IS NULL AND UndoneAtNs IS NULL`. Exactly one can succeed — the row-level atomicity of SQLite resolves all races.

### 7.1.1 Transaction boundaries — commit path

Setting `CommittedAtNs` and updating the materialized `Appointment` row happen in a **single transaction**. There is no intermediate state where the event is committed but the materialized row hasn't been updated, or vice versa.

```
BEGIN TRANSACTION
  -- 1. Atomically claim the event
  UPDATE AppointmentEvent
  SET CommittedAtNs = <now_ns>
  WHERE Id = ?
    AND CommittedAtNs IS NULL
    AND UndoneAtNs IS NULL;

  -- If rows_affected = 0 → event was undone or already committed → ROLLBACK, no-op.

  -- 2. Apply the state change to the materialized row (in the same transaction)
  --    The exact UPDATE depends on event type:
  --    CREATE:    (already inserted at write time — row exists, status set at commit)
  --    CONFIRM:   UPDATE Appointment SET Status = 'CONFIRMED', UpdatedAtNs = <now_ns> WHERE Id = ?
  --    RESCHEDULE: UPDATE Appointment SET Status = 'PENDING_PATIENT', StartDateTimeS = ?, EndDateTimeS = ?, UpdatedAtNs = <now_ns> WHERE Id = ?
  --    CANCEL:    UPDATE Appointment SET Status = 'CANCELLED', CancellationReason = ?, UpdatedAtNs = <now_ns> WHERE Id = ?
  UPDATE Appointment SET ... WHERE Id = ?;

  -- 3. (For non-creation events) INSERT the next UserEvent or AppointmentEvent
  --    row for the event-sourcing log, with CommittedAtNs already set.
COMMIT

-- 4. Outside the transaction: send email, cancel the ETS timer entry
```

### 7.1.2 Transaction boundaries — undo path

Undo also updates the event and the materialized row in a **single transaction**:

```
BEGIN TRANSACTION
  -- 1. Atomically claim the undo
  UPDATE AppointmentEvent
  SET UndoneAtNs = <now_ns>
  WHERE Id = ?
    AND CommittedAtNs IS NULL
    AND UndoneAtNs IS NULL;

  -- If rows_affected = 0 → already committed or already undone → ROLLBACK, return appropriate error.

  -- 2. Revert the materialized row (same transaction)
  --    CREATE undone:  DELETE FROM Appointment WHERE Id = ?  (appointment never existed)
  --    CONFIRM undone: UPDATE Appointment SET Status = <prior_state>, UpdatedAtNs = <now_ns> WHERE Id = ?
  --    RESCHEDULE undone: UPDATE Appointment SET Status = 'CONFIRMED', StartDateTimeS = <original>, EndDateTimeS = <original>, UpdatedAtNs = <now_ns> WHERE Id = ?
  --    CANCEL undone:  UPDATE Appointment SET Status = <prior_state>, CancellationReason = NULL, UpdatedAtNs = <now_ns> WHERE Id = ?
  UPDATE/DELETE Appointment ... WHERE Id = ?;
COMMIT

-- 3. Outside the transaction: cancel the ETS timer entry
```

### 7.1.3 Invariant

At every point observable outside a transaction, either:
- `AppointmentEvent.CommittedAtNs IS NULL AND AppointmentEvent.UndoneAtNs IS NULL` — event is in-flight, materialized row reflects prior committed state
- `AppointmentEvent.CommittedAtNs IS NOT NULL AND AppointmentEvent.UndoneAtNs IS NULL` — event committed, materialized row reflects this event's state
- `AppointmentEvent.CommittedAtNs IS NULL AND AppointmentEvent.UndoneAtNs IS NOT NULL` — event undone, materialized row reflects prior committed state (reverted)

The state `CommittedAtNs IS NOT NULL AND UndoneAtNs IS NOT NULL` never occurs.

### 7.2 Timer implementation

A GenServer manages timers via `Process.send_after/3`. A companion ETS table maps `event_id → timer_ref` for cancellation on undo.

**On startup**, the GenServer scans for unexpired, uncommitted, un-undone events and re-arms their timers with the remaining duration:

```sql
SELECT Id, TimestampNs
FROM AppointmentEvent
WHERE CommittedAtNs IS NULL
  AND UndoneAtNs IS NULL
  AND TimestampNs + 15000000000 > <now_ns>;
```

### 7.3 Effect on materialized state

The materialized `Appointment` row is **not updated until the event commits**. During the deferral window:

- The appointment's `Status` reflects the last committed event, not the in-flight one
- The acting user sees the in-flight action reflected in the API response (the event itself is returned)
- The other party sees no change until commit

For creates, the `Appointment` row is inserted immediately (to get an ID), but queries for the other party filter out appointments whose creation event is uncommitted.

### 7.4 Force-commit on subsequent action

An appointment may have at most one in-flight event at a time. If a new action arrives while an event is still in its deferral window, the in-flight event is **force-committed** immediately before the new event is written:

```
Event A is in-flight (12s remaining)
Event B arrives for the same appointment
  → Force-commit A using the same commit transaction as §7.1.1
    (CommittedAtNs + materialized row update in one transaction)
  → Cancel A's timer
  → Send email for A
  → Write B with its own fresh 15s window
```

This avoids blocking sequential actions on the 15-second wait. The only cost is losing the remaining undo window on A — acceptable since the user is explicitly choosing to do B.

The force-commit path is not a special code path. It calls the same commit function the timer calls; it just fires early.

### 7.5 Undo

`POST /api/v1/appointment-events/:id/undo` targets the event directly (not the appointment). The event ID is returned in the response from create, confirm, reschedule, and cancel endpoints.

Undo sets `UndoneAtNs` atomically:

```sql
UPDATE AppointmentEvent
SET UndoneAtNs = <now_ns>
WHERE Id = ?
  AND CommittedAtNs IS NULL
  AND UndoneAtNs IS NULL;
```

If `rows_affected = 0`, the event has already committed or was already undone — return `DEFERRED_EVENT_COMMITTED` or `EVENT_ALREADY_UNDONE` as appropriate.

When a create event is undone, the `Appointment` row is deleted (or marked deleted — the event record remains for audit). When a cancel event is undone, the appointment reverts to its prior state. When a reschedule event is undone, the appointment reverts to its original time and state. When a confirm event is undone, the appointment reverts to its prior state.

---

## 8. Transactional Emails

### 9.1 Templates

| # | Transition | Recipient(s) | Purpose |
|---|---|---|---|
| 1 | → PENDING_PROVIDER | Provider | "New appointment request from {patient_name}" |
| 2 | PENDING_PROVIDER → CONFIRMED | Both | "Appointment confirmed for {datetime}" |
| 3 | PENDING_PROVIDER → CANCELLED | Provider | "Patient {patient_name} cancelled their appointment request" |
| 4 | CONFIRMED → PENDING_PATIENT | Patient | "Dr. {provider_name} proposed a new time: {datetime}" |
| 5 | PENDING_PATIENT → CONFIRMED | Both | "Rescheduled appointment confirmed for {datetime}" |
| 6 | PENDING_PATIENT → CANCELLED | Provider | "Patient {patient_name} declined the reschedule and cancelled" |
| 7 | CONFIRMED → CANCELLED | Provider | "Patient {patient_name} cancelled the confirmed appointment" |

### 9.2 Timing

Emails are sent when the event **commits**, not when it is written. During the 15-second deferral window, no email is sent — if the action is undone, no email ever goes out. This prevents the "ignore that last email" problem entirely.

### 9.3 Implementation

All emails sent via MailHog SMTP in dev/test. Email sending is asynchronous (not blocking the API response). Failures to send email are logged but do not roll back the commit — the event is the source of truth.

---

## 9. API Endpoints

### 9.1 Versioning

All endpoints under `/api/v1/`.

### 9.2 Pagination

Cursor-based, with configurable `limit` query parameter. Default limit 20, max limit 100. The cursor is the FPE-encrypted ID of the last item in the previous page, or omitted for the first page.

Response shape for paginated endpoints:

```json
{
  "data": [...],
  "pagination": {
    "next_cursor": "appt_4928837103",
    "has_more": true,
    "limit": 20
  }
}
```

### 9.3 Deferred action responses

Endpoints that create deferred events (create, confirm, reschedule, cancel) return `202 Accepted` with the event ID and the undo window expiry:

```json
{
  "event_id": "aevt_38291037475920184736",
  "appointment_id": "appt_38291037475920184736",
  "undo_window_expires_at_ns": 1721000015000000000
}
```

The event ID is used to undo the action before it commits. After the window expires and the event commits, the state change is final (subject to further valid transitions — e.g., a committed appointment can still be cancelled, which itself has a 15s window).

### 9.4 Unauthenticated endpoints

#### `POST /api/v1/organizations`

Create a new organization.

Request:
```json
{
  "name": "Acme Medical"
}
```

Response `201`:
```json
{
  "id": "org_4928837103",
  "name": "Acme Medical",
  "created_at_ns": 1721000000000000000
}
```

#### `POST /api/v1/users`

Create a new user. The user's name, phone, and email are populated by Faker. Only `timezone`, `user_type`, and (for providers) `organization_id` are accepted.

Request (patient):
```json
{
  "timezone": "America/New_York",
  "user_type": "PATIENT"
}
```

Request (provider):
```json
{
  "timezone": "America/Chicago",
  "user_type": "PROVIDER",
  "organization_id": "org_4928837103"
}
```

Response `201`:
```json
{
  "id": "usr_5829103747",
  "timezone": "America/New_York",
  "user_type": "PATIENT",
  "organization_id": null,
  "email_address": "jane.doe@example.com",
  "phone_number": "+1-555-382-9103",
  "first_name": "Jane",
  "last_name": "Doe",
  "date_of_birth": "1987-04-12",
  "created_at_ns": 1721000000000000000,
  "last_login_ns": 1721000000000000000
}
```

#### `POST /api/v1/login`

Authenticate and receive a bearer token.

Request:
```json
{
  "email": "jane.doe@example.com"
}
```

Response `200`:
```json
{
  "token": "aB3xK9mW7qR2tY8vL5nJ1pF6dC0gH4sA",
  "user_id": "usr_5829103747",
  "expires_at_ns": 1721086400000000000
}
```

#### `POST /api/v1/logout`

Invalidate the current session token. Idempotent.

Request: empty body, `Authorization: Bearer <token>`.

Response `200`: `{}`

#### `GET /api/v1/users`

List all users. Requires explicit acknowledgment of unsafe behavior.

Query params:
| Param | Type | Required | Notes |
|---|---|---|---|
| `acknowledge_unsafe` | `"true"` | **Yes** | Returns `UNSAFE_LIST_ACKNOWLEDGED` if missing |
| `user_type` | `"PATIENT" \| "PROVIDER"` | No | Filter by type |
| `cursor` | string | No | Opaque pagination cursor |
| `limit` | integer | No | Default 20, max 100 |

Response `200`: paginated list of user objects.

### 9.5 Authenticated endpoints — any user

#### `GET /api/v1/users/:id`

Get a user's public profile. Returns the user object (without email — email is only visible to the owning user).

#### `GET /api/v1/me`

Get the current authenticated user's full profile (including email).

Response `200`: user object with all fields.

#### `PATCH /api/v1/me`

Update the current user's info.

Request (all fields optional — only provided fields are updated):
```json
{
  "timezone": "America/Chicago",
  "first_name": "Janet",
  "last_name": "Doe",
  "date_of_birth": "1987-04-12"
}
```

Generates a `USER_UPDATED` event. Only the owning user can update themselves.

Response `200`: updated user object.

#### `GET /api/v1/appointments`

List appointments for the current user. For patients, returns their patient appointments. For providers, returns their provider appointments.

Only appointments with committed creation events are returned. Appointments whose creation event is still in the deferral window are excluded from the other party's view (but visible to the creating patient).

Query params:
| Param | Type | Required | Notes |
|---|---|---|---|
| `status` | string | No | Filter: `PENDING_PROVIDER`, `PENDING_PATIENT`, `CONFIRMED`, `CANCELLED` |
| `patient_id` | string | No | Filter by patient (provider only) |
| `provider_id` | string | No | Filter by provider (patient only) |
| `cursor` | string | No | Opaque pagination cursor |
| `limit` | integer | No | Default 20, max 100 |

Response `200`: paginated list of appointment objects.

#### Projected vs. committed state

When an appointment has an in-flight event (uncommitted, not undone), the API returns the **projected state** by default — what the appointment will look like after the event commits. This prevents the confusing experience of updating an appointment, clicking into it, and seeing stale information.

For the listing endpoint, each appointment object reflects its projected state. The `in_flight_event` field provides the event details and undo window:

```json
{
  "id": "appt_38291037475920184736",
  "status": "CANCELLED",
  "in_flight_event": {
    "event_id": "aevt_48291037475920184737",
    "event_type": "APPOINTMENT_CANCELLED",
    "projected": true,
    "undo_window_expires_at_ns": 1721000015000000000
  }
}
```

Note: `status` shows `CANCELLED` (the projected state), not `CONFIRMED` (the committed state). The `projected: true` flag tells the client this is not yet final.

To retrieve the **committed state** (the last committed event), pass `?projected=false`:

```
GET /api/v1/appointments?projected=false
```

The committed view is useful for audit or debugging, but the default should be what the user expects to see.

#### `GET /api/v1/appointments/:id`

Get a single appointment. Must belong to the current user (as patient or provider). Returns the projected state by default.

Query params:
| Param | Type | Required | Notes |
|---|---|---|---|
| `projected` | boolean | No | Default `true`. Set to `false` to see the committed state. |

Response `200` (projected — in-flight reschedule exists):
```json
{
  "id": "appt_38291037475920184736",
  "status": "PENDING_PATIENT",
  "start_date_time_s": 1721145600,
  "end_date_time_s": 1721149200,
  "provider_id": "usr_9829103747",
  "patient_id": "usr_5829103747",
  "cancellation_reason": null,
  "created_at_ns": 1721000000000000000,
  "updated_at_ns": 1721000500000000000,
  "in_flight_event": {
    "event_id": "aevt_68291037475920184741",
    "event_type": "APPOINTMENT_RESCHEDULED",
    "projected": true,
    "undo_window_expires_at_ns": 1721000015000000000
  }
}
```

Response `200` (committed — `?projected=false`, same appointment):
```json
{
  "id": "appt_38291037475920184736",
  "status": "CONFIRMED",
  "start_date_time_s": 1721059200,
  "end_date_time_s": 1721062800,
  "provider_id": "usr_9829103747",
  "patient_id": "usr_5829103747",
  "cancellation_reason": null,
  "created_at_ns": 1721000000000000000,
  "updated_at_ns": 1721000500000000000,
  "in_flight_event": null
}
```

#### `POST /api/v1/appointments/:id/confirm`

Confirm an appointment. Enters a 15-second deferral window before committing.

- Provider: confirms a `PENDING_PROVIDER` appointment → `CONFIRMED`
- Patient: confirms a `PENDING_PATIENT` appointment → `CONFIRMED`

If the appointment has an existing in-flight event, it is force-committed before this confirm is written.

Request: empty body.

Response `202`:
```json
{
  "event_id": "aevt_48291037475920184738",
  "appointment_id": "appt_38291037475920184736",
  "undo_window_expires_at_ns": 1721000015000000000
}
```

#### `POST /api/v1/appointment-events/:id/undo`

Undo a deferred event before it commits. Can be called by the same user who created the event.

If the event has already committed: `DEFERRED_EVENT_COMMITTED`.
If the event was already undone: `EVENT_ALREADY_UNDONE`.

Request: empty body.

Response `200`: the undone event object, or `204` on idempotent undo.

### 9.6 Authenticated endpoints — patient

#### `POST /api/v1/providers/:provider_id/appointments`

Create a new appointment. Enters a 15-second deferral window before the provider is notified.

Request:
```json
{
  "start_date_time_s": 1721059200,
  "end_date_time_s": 1721062800
}
```

`allow_overlap` is not accepted — patients cannot override conflict detection.

Response `202`:
```json
{
  "event_id": "aevt_38291037475920184736",
  "appointment_id": "appt_38291037475920184736",
  "undo_window_expires_at_ns": 1721000015000000000
}
```

If undone during the window: `Appointment` row is deleted, event marked `UndoneAtNs`. If the timer fires and commits: appointment enters `PENDING_PROVIDER`, email sent to provider (template 1).

#### `GET /api/v1/providers/:provider_id/availability`

List a provider's occupied slots. Returns the start and end times of confirmed appointments in the given window. The client infers free slots by computing the gaps.

Only materialized `CONFIRMED` appointments are returned. Pending and uncommitted appointments are excluded — the create endpoint's conflict check is the authoritative gate.

Query params:
| Param | Type | Required | Notes |
|---|---|---|---|
| `start_date_time_s` | integer | Yes | Window start (seconds since epoch) |
| `end_date_time_s` | integer | Yes | Window end (seconds since epoch) |
| `cursor` | string | No | Opaque pagination cursor |
| `limit` | integer | No | Default 20, max 100 |

Response `200`:
```json
{
  "data": [
    {
      "start_date_time_s": 1721059200,
      "end_date_time_s": 1721062800
    }
  ],
  "pagination": { ... }
}
```

Business hours, recurring schedules, and buffer times are out of scope for v1.

#### `POST /api/v1/appointments/:id/cancel`

Cancel an appointment. Enters a 15-second deferral window before committing. Only valid from `PENDING_PROVIDER`, `PENDING_PATIENT`, or `CONFIRMED` states. Cancellation from `CANCELLED` returns `INVALID_STATE_TRANSITION`.

If the appointment has an existing in-flight event, it is force-committed before this cancel is written.

Request:
```json
{
  "reason": "No longer available"
}
```

`reason` is optional.

Response `202`:
```json
{
  "event_id": "aevt_58291037475920184740",
  "appointment_id": "appt_38291037475920184736",
  "undo_window_expires_at_ns": 1721000015000000000
}
```

If undone: appointment reverts to prior state, event marked `UndoneAtNs`. If committed: appointment enters `CANCELLED`, email sent to provider (templates 3, 6, or 7 depending on prior state).

#### `GET /api/v1/providers/:id`

Get a provider's public info.

Response `200`:
```json
{
  "id": "usr_9829103747",
  "first_name": "John",
  "last_name": "Smith",
  "timezone": "America/Chicago",
  "organization_id": "org_4928837103",
  "min_appointment_duration_s": 600,
  "max_appointment_duration_s": 7200
}
```

### 9.7 Authenticated endpoints — provider

#### `POST /api/v1/appointments/:id/reschedule`

Reschedule an appointment. Enters a 15-second deferral window before committing. Only valid from `CONFIRMED` state. If the appointment has an existing in-flight event, it is force-committed before this reschedule is written.

Request:
```json
{
  "start_date_time_s": 1721145600,
  "end_date_time_s": 1721149200,
  "allow_overlap": false
}
```

Duration validated against provider's min/max.

Response `202`:
```json
{
  "event_id": "aevt_68291037475920184741",
  "appointment_id": "appt_38291037475920184736",
  "undo_window_expires_at_ns": 1721000015000000000
}
```

If undone: appointment reverts to original time and `CONFIRMED` state. If committed: appointment moves to `PENDING_PATIENT` at the new time, email sent to patient (template 4).

---

## 10. OpenAPI Generation

### 10.1 Approach

The OpenAPI v3 spec is generated from Phoenix router macros + Elixir typespecs. It is the source of truth for the frontend, which code-generates its API client from it.

### 10.2 Requirements

- Every endpoint produces its request/response schemas
- Error response schema is a shared component (`ErrorResponse` — `{error: {code: string, message: string}}`)
- Paginated response schema is generic over the item type
- All ID parameters use the opaque external format (prefixed, FPE-encrypted strings)

---

## 11. Configuration

### 11.1 Application config (native Elixir config)

```elixir
config :bookmd,
  fpe_key_file: "priv/fpe/key.bin",          # path relative to app root
  session_ttl_s: 86_400,                     # 24 hours
  retry_max_attempts: 5,
  retry_initial_backoff_ms: 50,
  retry_max_backoff_ms: 500,
  default_min_appointment_duration_s: 300,   # 5 minutes
  default_max_appointment_duration_s: 86_400 # 24 hours

config :bookmd, BookMD.Repo,
  database: "priv/db/bookmd.db",
  journal_mode: :wal,
  foreign_keys: :enforce
```

### 11.2 Docker Compose

Two services: `app` (Elixir/Phoenix, release) and `mailhog`. Single `docker compose up` starts both.

---

## 12. Testing Strategy

### 12.1 Unit tests

- FPE encode/decode round-trip for each ID width
- Damm check digit: generate, validate, detect single-digit errors, detect transpositions
- State machine: every valid transition, every invalid transition, terminal state rejection
- Duration validation: boundary values (exactly min, exactly max, min-1, max+1)
- ID parsing: valid IDs round-trip, wrong prefix rejected, corrupted check digit rejected

### 12.2 Integration tests

- Every endpoint: happy path + relevant error cases
- Auth: missing token, expired token, wrong role per endpoint
- Pagination: full traversal of a result set, limit boundary
- Event sourcing: creation event backfill, retry on uncommitted creation event
- Transactional emails: email body/content assertions against MailHog's API
- Concurrent writes: two patients creating overlapping appointments for the same provider

### 12.3 Deferred action tests

- **15-second window**: write event, assert materialized row unchanged, assert email not sent, wait for timer, assert committed + email sent
- **Undo create**: create appointment, undo within window, assert appointment deleted, event marked `UndoneAtNs`, no email
- **Undo cancel**: cancel appointment, undo within window, assert appointment reverts to prior state and status
- **Undo reschedule**: reschedule, undo within window, assert appointment reverts to original time and CONFIRMED
- **Undo after commit**: wait for timer, attempt undo, assert `DEFERRED_EVENT_COMMITTED`
- **Double undo**: undo, then attempt undo again, assert `EVENT_ALREADY_UNDONE`
- **Force-commit on subsequent action**: create appointment, immediately cancel (within create's 15s window), assert create force-commits, cancel gets fresh 15s window
- **Force-commit chain**: reschedule, immediately confirm (patient), assert reschedule force-commits, confirm proceeds
- **Force-commit + cancel chain**: create, cancel within window, undo cancel within window — assert each force-commits the prior, then undo reverts
- **Startup recovery**: write event with unexpired timer, kill timer process, restart GenServer, assert timer re-armed and event commits
- **Expired events on startup**: event whose window has already elapsed during downtime — assert committed on startup recovery scan
- **Projected state by default — single**: GET appointment with in-flight event, assert response shows projected status and times, `in_flight_event.projected: true`
- **Projected state by default — list**: GET appointments list, multiple appointments with in-flight events, assert each shows projected state
- **Projected state — create**: in-flight create event, assert `status: "PENDING_PROVIDER"`, projected start/end times match the request
- **Projected state — reschedule**: in-flight reschedule event, assert `status: "PENDING_PATIENT"`, projected times match the proposed new times
- **Projected state — cancel**: in-flight cancel event, assert `status: "CANCELLED"`, projected `cancellation_reason` matches the request
- **Projected state — confirm**: in-flight confirm event, assert `status: "CONFIRMED"`
- **Committed state opt-in**: GET appointment with `?projected=false`, assert committed status and times, `in_flight_event: null`
- **Committed state opt-in — list**: GET appointments list with `?projected=false`, assert no appointments show projected state
- **Other party sees committed state**: provider GETs appointment that patient just rescheduled (in-flight), assert provider sees committed state (they don't own the in-flight event)
- **After commit, projection is real**: wait for timer, GET appointment, assert status matches what was projected, `in_flight_event: null`
- **After undo, projection reverts**: create then undo, GET appointment, assert `404` (for create undo where row is deleted) or committed state (for cancel/confirm/reschedule undo)
- **After undo — other party**: provider who saw committed state before continues to see committed state after patient undoes their in-flight event

### 12.4 Property-based tests

- FPE round-trip: for all 32-bit and 64-bit integers
- ID format round-trip: for all auto-increment ints up to max
- State machine: random walk through valid transitions, verify final state matches event log
- Deferred action race: parallel undo vs timer commit, assert exactly one wins (event never in inconsistent state)

---

## 13. Open Questions / Future Work

| Item | Notes |
|---|---|
| Organization update/delete | Immutable for v1 |
| Business hours / recurring availability | Out of scope for v1 |
| Provider cancellation of appointments | Not in v1 — only patients can cancel |
| Multiple providers per organization | Schema supports it via OrganizationId on User |
| Key rotation | Invalidates all external IDs — acceptable for v1, no migration |
| Rate limiting | Delegated to Cloudflare or reverse proxy |
| Admin user type / admin-initiated user changes | Would require adding ActorId to UserEvent |
| Batch email / digest | Out of scope |
| Push notifications | Out of scope |

---

## 14. Frontend Specification

### 14.1 Architecture Overview

Single-page application rendered client-side. Next.js App Router for routing and layout, React for components, Tailwind CSS for styling, TanStack Query for server-state management. The API client is generated from the OpenAPI spec (§10) — never hand-written. Dates and times use the Temporal API exclusively; no `Date`, no `moment`, no `luxon`.

Mock authentication: a user-switcher page that lists existing users and lets you "log in" as any of them, plus a user-creation form. The bearer token from the login API is stored in a cookie and attached to every API request. No real auth, no passwords, no session persistence across page reloads beyond the cookie.

### 14.1.1 Technology choices

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 15 (App Router) | Client-side rendering via `"use client"` |
| Language | TypeScript (strict) | |
| Styling | Tailwind CSS v4 | |
| Component primitives | Base UI | MIT, headless primitives from the creators of Radix UI + Floating UI + MUI. v1.0 stable (Feb 2026). `render` prop pattern, AAA accessibility. Components live in `src/components/ui/` as thin styled wrappers |
| Calendar | `@dayflow/core` | MIT, week/month/day views (Google Calendar-style), Temporal API native (no dayjs/moment/date-fns), Tailwind CSS compatible, drag & drop, plugin architecture, dark mode |
| Server-state | TanStack Query v5 | Caching, refetching, optimistic updates |
| API client | `openapi-generator-cli` (typescript-fetch) | Generated from `openapi.json`, checked in |
| Dates/times | Temporal API (polyfill) | `@js-temporal/polyfill` — single date primitive across the entire codebase; @dayflow/core also uses Temporal natively |
| Auth (mock) | Cookie-based bearer token | `js-cookie` for read/write, no real auth |
| Forms | React Hook Form + Zod | Validation at field level |
| Toast notifications | Sonner | Lightweight, success/error/info toasts |
| Undo toast | Custom component | Android-style bottom toast with countdown + undo button (not sonner — see §14.8.1) |

### 14.1.2 Styling approach

Base UI primitives are used directly in page and feature components — no wrapper components. Every Base UI component accepts a `className` prop, so Tailwind classes are applied inline. There is no `components/ui/` directory.

```typescript
// Example: a page component using Base UI directly with Tailwind
import { Button } from "@base-ui-components/react/button";
import { Dialog } from "@base-ui-components/react/dialog";

function CancelAppointmentButton({ appointmentId }: { appointmentId: string }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        className="inline-flex items-center rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
        onClick={() => setOpen(true)}
      >
        Cancel Appointment
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {/* dialog content */}
      </Dialog>
    </>
  );
}
```

For repeated variant patterns (e.g. multiple buttons with the same visual style), use `class-variance-authority` to define reusable className factories in `lib/variants.ts` — pure functions, not components:

```typescript
// src/lib/variants.ts
import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
  {
    variants: {
      variant: {
        primary: "bg-blue-600 text-white hover:bg-blue-700",
        secondary: "bg-gray-100 text-gray-900 hover:bg-gray-200",
        danger: "bg-red-600 text-white hover:bg-red-700",
        ghost: "text-gray-600 hover:bg-gray-100",
      },
    },
    defaultVariants: { variant: "primary" },
  }
);

// Usage in any component:
// <Button className={buttonVariants({ variant: "danger" })}>Delete</Button>
```

Presentation-only elements (cards, badges, skeletons) are plain HTML elements with Tailwind classes — no library needed:

```tsx
<div className="rounded-lg border bg-white p-4 shadow-sm">
  {/* card content */}
</div>
<span className="inline-flex rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
  PENDING_PROVIDER
</span>
```

### 14.2 Project structure

```
bookmd_frontend/
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── next.config.ts
├── openapi.json                     # symlink or copy from ../bookmd_backend/openapi.json
├── scripts/
│   └── generate-api-client.sh       # runs openapi-generator-cli
├── src/
│   ├── app/
│   │   ├── layout.tsx               # root layout: providers (QueryClient, Auth), Toaster, UndoToast
│   │   ├── page.tsx                 # redirect to /login or /dashboard based on auth
│   │   ├── login/
│   │   │   └── page.tsx             # user switcher — list + "create new user" link
│   │   ├── users/
│   │   │   └── new/
│   │   │       └── page.tsx         # user creation form
│   │   ├── dashboard/
│   │   │   └── page.tsx             # redirects to patient or provider dashboard based on role
│   │   ├── patient/
│   │   │   ├── layout.tsx           # patient nav shell
│   │   │   ├── page.tsx             # patient dashboard (appointments list)
│   │   │   ├── providers/
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx     # provider detail + availability calendar
│   │   │   │       └── book/
│   │   │   │           └── page.tsx # book appointment form
│   │   │   └── appointments/
│   │   │       └── [id]/
│   │   │           └── page.tsx     # appointment detail
│   │   ├── provider/
│   │   │   ├── layout.tsx           # provider nav shell
│   │   │   ├── page.tsx             # provider dashboard (appointments list)
│   │   │   └── appointments/
│   │   │       └── [id]/
│   │   │           └── page.tsx     # appointment detail + actions
│   │   └── logout/
│   │       └── page.tsx             # clears token, redirects to /login
│   ├── components/
│   │   ├── AppointmentCard.tsx      # appointment summary card
│   │   ├── AppointmentList.tsx      # paginated appointment list
│   │   ├── ProviderCalendar.tsx     # @dayflow/core wrapper — week view of provider availability
│   │   ├── BookAppointmentForm.tsx  # time slot confirmation + create (receives slot from calendar)
│   │   ├── CancelAppointmentForm.tsx
│   │   ├── ConfirmAppointmentButton.tsx
│   │   ├── RescheduleAppointmentForm.tsx
│   │   ├── UndoToast.tsx            # Android-style bottom toast with countdown + undo (see §14.8.1)
│   │   ├── UserSwitcher.tsx         # list of users to "log in" as
│   │   ├── CreateUserForm.tsx       # user creation form
│   │   ├── ProviderCard.tsx         # provider summary card
│   │   ├── ProviderList.tsx         # list/search providers
│   │   ├── NavShell.tsx             # sidebar or top nav
│   │   ├── RoleGuard.tsx            # redirects if wrong role
│   │   └── DateTimeDisplay.tsx      # formats Temporal instants for the user's timezone
│   ├── hooks/
│   │   ├── useAuth.ts               # auth context consumer + helpers
│   │   ├── useAppointments.ts       # TanStack Query hooks for appointments
│   │   ├── useProviders.ts          # TanStack Query hooks for providers
│   │   ├── useUsers.ts              # TanStack Query hooks for users
│   │   ├── useOrganizations.ts      # TanStack Query hooks for orgs
│   │   ├── useDeferredAction.ts     # wraps deferred API calls, triggers undo toast on 202 response
│   │   ├── useUndoToast.ts          # undo toast state machine (countdown, undo, dismiss)
│   │   └── useTimeZone.ts           # reads current user's timezone, formats with Temporal
│   ├── lib/
│   │   ├── api.ts                   # generated API client re-exported with auth header injected
│   │   ├── auth-context.tsx         # React context: current user, token, login/logout
│   │   ├── query-client.ts          # TanStack QueryClient with defaults
│   │   ├── variants.ts              # CVA helpers for repeated Tailwind patterns (buttons, badges, etc.)
│   │   ├── temporal-utils.ts        # Temporal helper functions
│   │   └── constants.ts             # API base URL, default pagination limit, etc.
│   └── generated/
│       └── api/                     # auto-generated by openapi-generator-cli (git-ignored, built pre-dev)
```

### 14.3 API client generation

The `openapi.json` from the backend is the single source of truth. A script regenerates the TypeScript API client:

```bash
# scripts/generate-api-client.sh
openapi-generator-cli generate \
  -i ../bookmd_backend/openapi.json \
  -g typescript-fetch \
  -o src/generated/api \
  --additional-properties=supportsES6=true,typescriptThreePlus=true
```

The generated client is **not** committed to git. It is regenerated as a `postinstall` / `predev` step.

A thin wrapper in `src/lib/api.ts` injects the auth token from the cookie into every request:

```typescript
// src/lib/api.ts
import { Configuration, DefaultApi } from "@/generated/api";
import Cookies from "js-cookie";

const config = new Configuration({
  basePath: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000",
  headers: {
    Authorization: `Bearer ${Cookies.get("token") || ""}`,
  },
});

export const api = new DefaultApi(config);
```

### 14.4 Mock authentication

No real authentication. The "login" page is a user switcher that shows existing users and lets you "log in" as any of them. A separate page lets you create a new user.

#### 14.4.1 Auth context

```typescript
// src/lib/auth-context.tsx
interface AuthState {
  token: string | null;
  user: User | null;           // from GET /api/v1/me
  isAuthenticated: boolean;
  login: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  switchUser: (userId: string) => Promise<void>;
}
```

`login(email)` → calls `POST /api/v1/login`, stores the token in a cookie (`js-cookie`), sets `user` via `GET /api/v1/me`.

`logout()` → calls `POST /api/v1/logout`, removes the cookie, clears `user`.

`switchUser(userId)` → same as logout + login with the new user's email (fetched from the users list).

#### 14.4.2 Login page (`/login`)

Lists all users in a searchable table (calls `GET /api/v1/users?acknowledge_unsafe=true`). Each row shows name, email, type (PATIENT/PROVIDER), and a "Log in" button. A prominent "Create New User" button links to `/users/new`.

Logged-in users visiting `/login` are redirected to `/dashboard`.

```
┌─────────────────────────────────────────────────────┐
│  BookMD                                           │
│                                                     │
│  Choose an account to continue                       │
│                                                     │
│  ┌───────────────────────────────────────────────┐  │
│  │ 🔍 Search users…                              │  │
│  ├───────────────────────────────────────────────┤  │
│  │ Jane Doe        PATIENT   jane@example.com  [→]│  │
│  │ Dr. Smith       PROVIDER  smith@example.com [→]│  │
│  │ Bob Wilson      PATIENT   bob@example.com   [→]│  │
│  └───────────────────────────────────────────────┘  │
│                                                     │
│  [+ Create New User]                                │
└─────────────────────────────────────────────────────┘
```

#### 14.4.3 User creation page (`/users/new`)

A form with:
- **User type** — radio: Patient / Provider
- **Timezone** — select with common tz database names, defaults to `Intl.DateTimeFormat().resolvedOptions().timeZone`
- **Organization** — select (only shown if Provider), fetches from `GET /api/v1/organizations` (unauthenticated), or an inline "create org" mini-form

Submits to `POST /api/v1/users`. On success, the created user's email is displayed prominently — the user must copy it to log in (real emails go to MailHog, which is dev-only). A "Log in as this user" button calls `login(email)` and redirects to `/dashboard`.

```
┌─────────────────────────────────────────────────────┐
│  Create New User                                    │
│                                                     │
│  User Type:  ○ Patient   ● Provider                 │
│                                                     │
│  Timezone:   [America/New_York         ▼]           │
│                                                     │
│  Organization: [Select an organization  ▼]           │
│               (or [+ Create New Org])                │
│                                                     │
│  [Create User]                                      │
│                                                     │
│  ── Success ────────────────────────────────────    │
│  User created!                                      │
│  Email: jane.doe@example.com                        │
│  [Log in as this user →]                            │
└─────────────────────────────────────────────────────┘
```

### 14.5 Routing & role separation

Routes are split by role. A `RoleGuard` component wraps each layout, redirecting to `/login` if unauthenticated or to `/dashboard` if the user's role doesn't match the route.

| Route | Role | Purpose |
|---|---|---|
| `/login` | None | User switcher |
| `/users/new` | None | Create user |
| `/logout` | Any | Clear token, redirect to /login |
| `/dashboard` | Any | Redirects to `/patient` or `/provider` based on role |
| `/patient` | PATIENT | Dashboard — upcoming appointments |
| `/patient/providers` | PATIENT | Browse providers |
| `/patient/providers/[id]` | PATIENT | Provider profile + availability calendar |
| `/patient/providers/[id]/book` | PATIENT | Book appointment form |
| `/patient/appointments/[id]` | PATIENT | Appointment detail (cancel, confirm reschedule) |
| `/provider` | PROVIDER | Dashboard — pending + upcoming appointments |
| `/provider/appointments/[id]` | PROVIDER | Appointment detail (confirm, reschedule) |

### 14.6 Patient view

#### 14.6.1 Patient dashboard (`/patient`)

Lists the patient's appointments, grouped by status with tabs:

```
┌─────────────────────────────────────────────────────┐
│  ☰ BookMD                          [Jane Doe ▼]   │
│                                                     │
│  My Appointments                                    │
│                                                     │
│  [Upcoming] [Pending] [Past]                         │
│                                                     │
│  ┌───────────────────────────────────────────────┐  │
│  │ 📅 Tue, Jan 15 2026  10:00 – 10:30 AM         │  │
│  │ Dr. John Smith                                 │  │
│  │ Status: CONFIRMED                              │  │
│  │                                        [View →]│  │
│  ├───────────────────────────────────────────────┤  │
│  │ 📅 Wed, Jan 16 2026  2:00 – 2:30 PM           │  │
│  │ Dr. Sarah Chen                                 │  │
│  │ Status: PENDING_PATIENT                        │  │
│  │ ⚠️ Provider proposed a new time                │  │
│  │                          [Confirm] [Decline]   │  │
│  └───────────────────────────────────────────────┘  │
│                                                     │
│  [+ Book New Appointment]                           │
└─────────────────────────────────────────────────────┘
```

Tabs:
- **Upcoming** — `CONFIRMED` appointments with `start_date_time_s > now`
- **Pending** — `PENDING_PROVIDER`, `PENDING_PATIENT` (any time)
- **Past** — appointments with `start_date_time_s < now`

Each appointment card shows:
- Date/time in the user's timezone (Temporal)
- Provider name
- Status badge (color-coded)
- In-flight deferred action: after performing an action, the undo toast appears at the bottom of the screen (§14.8.1)

Undo toast (appears at the bottom of the screen for 15s after any action, Android-style):

```
┌─────────────────────────────────────────────────────┐
│  ⏳ Appointment cancelled           [UNDO]  (8s)     │
└─────────────────────────────────────────────────────┘
```

#### 14.6.2 Provider list (`/patient/providers`)

Paginated list of providers. Each card shows name, organization, min/max appointment duration. Click navigates to the provider detail page.

#### 14.6.3 Provider detail + availability (`/patient/providers/[id]`)

Shows provider info (name, organization, timezone) above a Google Calendar-style week view. The `ProviderCalendar` component wraps `@dayflow/core`, configured for week view. The calendar fetches occupied slots via `GET /api/v1/providers/:id/availability` and renders them as events. Free time is the empty space between events.

```
┌─────────────────────────────────────────────────────┐
│  ← Back to providers                                │
│                                                     │
│  Dr. John Smith — Acme Medical                       │
│  Timezone: America/Chicago                          │
│  Appointments: 10–60 min                            │
│                                                     │
│  [Week] [Month] [Day]                     ← Dec 7–13 →│
│  ┌──────────┬──────┬──────┬──────┬──────┬──────┬──────┐
│  │          │ Mon 8│ Tue 9│Wed 10│Thu 11│Fri 12│Sat 13│
│  │  7 AM    │      │      │      │      │      │      │
│  │  8 AM    │      │██████│      │      │      │      │
│  │  9 AM    │      │ Jane │──────│      │      │      │
│  │ 10 AM    │──────│ Doe  │      │──────│──────│      │
│  │ 11 AM    │ Bob  │──────│      │ Mary │ Ann  │      │
│  │ 12 PM    │Wilson│      │──────│ Smith│ Jones│      │
│  │  1 PM    │──────│      │ Kim  │──────│──────│      │
│  │  2 PM    │      │      │ Park │      │      │      │
│  │  3 PM    │      │      │      │      │      │      │
│  │  4 PM    │      │      │      │      │      │      │
│  │  5 PM    │      │      │      │      │      │      │
│  └──────────┴──────┴──────┴──────┴──────┴──────┴──────┘
│                                                     │
│  Click an empty time slot to book.                   │
│  Occupied slots show the patient's name (read-only). │
└─────────────────────────────────────────────────────┘
```

**Calendar configuration:**

```typescript
// ProviderCalendar.tsx — wraps @dayflow/core for the availability use case
import {
  useCalendarApp,
  DayFlowCalendar,
  createWeekView,
  createMonthView,
  createDayView,
} from "@dayflow/core";
import "@dayflow/core/dist/styles.css";

interface ProviderCalendarProps {
  providerId: string;
  providerTimezone: string;
  onSlotSelect: (start: Temporal.ZonedDateTime, end: Temporal.ZonedDateTime) => void;
}

function ProviderCalendar({ providerId, providerTimezone, onSlotSelect }: ProviderCalendarProps) {
  const { data: occupiedSlots } = useProviderAvailability(providerId, {
    startS: weekStartEpoch,   // computed from visible week
    endS: weekEndEpoch,
  });

  // Map occupied slots to DayFlow event format — Temporal objects directly, no conversion needed
  const events = occupiedSlots?.data.map(slot => ({
    id: slot.appointment_id,
    title: "",  // patient names not visible in v1; show as blocked
    start: Temporal.Instant.fromEpochSeconds(slot.start_date_time_s)
      .toZonedDateTimeISO(providerTimezone),
    end: Temporal.Instant.fromEpochSeconds(slot.end_date_time_s)
      .toZonedDateTimeISO(providerTimezone),
    backgroundColor: "#e5e7eb",   // grey blocked-out area
    borderColor: "#d1d5db",
    editable: false,              // occupied slots are not interactive
  })) ?? [];

  const calendar = useCalendarApp({
    views: [createWeekView(), createMonthView(), createDayView()],
    events,
    defaultView: "week",
    defaultDate: Temporal.Now.zonedDateTimeISO(providerTimezone),
    // Prevent navigating to past dates
    validRange: {
      start: Temporal.Now.zonedDateTimeISO(providerTimezone),
    },
  });

  return (
    <DayFlowCalendar
      calendar={calendar}
      height="100%"
      onSelectSlot={(slotInfo) => {
        // slotInfo.start and slotInfo.end are Temporal.ZonedDateTime — no conversion needed
        onSlotSelect(slotInfo.start, slotInfo.end);
      }}
      selectable={true}
      // Occupied event slots are not clickable for booking
      eventSelectable={false}
    />
  );
}
```

**Free-slot behavior:** DayFlow natively supports `selectable={true}` with `onSelectSlot` — clicking any empty area on the weekly grid triggers the callback with the start/end times as `Temporal.ZonedDateTime` objects. No conversion, no free-slot computation. Overlap enforcement is handled by the backend; the frontend only needs to send the selected time range.

**Navigation:** The calendar supports week, month, and day views toggled via the toolbar. Default is week view (Google Calendar-style 7-day hourly grid). The user can navigate forward/backward through weeks. Past dates are disabled via `validRange`. DayFlow uses Temporal for all internal date math — the same primitive as the rest of the app.

#### 14.6.4 Book appointment (`/patient/providers/[id]/book`)

Reached by clicking an empty time slot on the calendar, or via direct navigation with query params. Pre-fills the selected start time from the calendar. Shows a confirmation form:

```
┌─────────────────────────────────────────────────────┐
│  Book Appointment with Dr. John Smith                 │
│                                                     │
│  Date: Wed, Dec 10, 2025                            │
│  Start:  10:00 AM  (fixed — from calendar selection) │
│  Duration: [30 min ▼]  (within provider min/max)     │
│  End:    10:30 AM  (auto-computed)                  │
│                                                     │
│  This time is available — no conflicts.              │
│                                                     │
│  [Book Appointment]  [Cancel]                       │
│                                                     │
│  ── Submitted ──────────────────────────────────    │
│  ✅ Appointment requested!                           │
│  Awaiting provider confirmation.                     │
└─────────────────────────────────────────────────────┘
```

On submit, calls `POST /api/v1/providers/:id/appointments`. On success, shows the **undo toast** at the bottom of the screen (§14.8.1) and redirects back to the patient dashboard. On `OVERLAPPING_APPOINTMENT` error, shows an inline error with the conflicting time slots highlighted — the user can pick a different time. On `DURATION_OUT_OF_RANGE`, the duration dropdown adjusts to only show valid options.

The start time is fixed (from the calendar selection); the user picks a duration within `[minAppointmentDurationS, maxAppointmentDurationS]`. The end time is computed client-side.

#### 14.6.5 Appointment detail — patient (`/patient/appointments/[id]`)

Full appointment detail. Actions available based on status:

| Status | Available actions |
|---|---|
| `PENDING_PROVIDER` | Cancel |
| `CONFIRMED` | Cancel |
| `PENDING_PATIENT` | Confirm reschedule, Cancel |
| `CANCELLED` | None |

All actions show the 15-second undo toast at the bottom of the screen after execution (§14.8.1).

### 14.7 Provider view

#### 14.7.1 Provider dashboard (`/provider`)

Lists the provider's appointments, grouped by status with tabs:

```
┌─────────────────────────────────────────────────────┐
│  ☰ BookMD                       [Dr. Smith ▼]     │
│                                                     │
│  Appointments                                       │
│                                                     │
│  [Pending Confirmation] [Upcoming] [Past] [Cancelled]│
│                                                     │
│  ┌───────────────────────────────────────────────┐  │
│  │ 📅 Mon, Jan 14 2026  9:00 – 9:30 AM           │  │
│  │ Patient: Alice Johnson                         │  │
│  │ Status: PENDING_PROVIDER ⚠️                    │  │
│  │                           [Confirm] [Reschedule]│  │
│  ├───────────────────────────────────────────────┤  │
│  │ 📅 Tue, Jan 15 2026  10:00 – 10:30 AM         │  │
│  │ Patient: Bob Wilson                            │  │
│  │ Status: CONFIRMED                              │  │
│  │                                    [Reschedule]│  │
│  └───────────────────────────────────────────────┘  │
```

Tabs:
- **Pending Confirmation** — `PENDING_PROVIDER` (needs provider action)
- **Upcoming** — `CONFIRMED`, `PENDING_PATIENT` (future)
- **Past** — past appointments
- **Cancelled** — `CANCELLED`

#### 14.7.2 Appointment detail — provider (`/provider/appointments/[id]`)

Full appointment detail. Actions available based on status:

| Status | Available actions |
|---|---|
| `PENDING_PROVIDER` | Confirm, Reschedule |
| `CONFIRMED` | Reschedule |
| `PENDING_PATIENT` | (waiting on patient; no actions) |
| `CANCELLED` | None |

Reschedule opens a modal or inline form to pick a new time. Confirm is a single button. Both show the 15-second undo toast at the bottom of the screen after execution (§14.8.1).

Reschedule form:

```
┌─────────────────────────────────────────────────────┐
│  Reschedule Appointment                              │
│                                                     │
│  Current: Tue, Jan 15 2026  10:00 – 10:30 AM        │
│                                                     │
│  New Date: [Wed, Jan 16 ▼]                          │
│  New Start: [11:00 AM ▼]                            │
│  Duration: [30 min ▼]                               │
│  New End: 11:30 AM                                  │
│                                                     │
│  ☐ Allow overlap with existing appointments          │
│                                                     │
│  [Reschedule]  [Cancel]                             │
└─────────────────────────────────────────────────────┘
```

### 14.8 Shared components

#### 14.8.1 UndoToast

After any deferred action (create, confirm, reschedule, cancel), an Android-style undo toast appears at the bottom of the screen. It is not a regular sonner toast — it is a custom component pinned above the bottom edge with a countdown timer and a single "UNDO" button.

```
┌──────────────────────────────────────────────────────────────────┐
│  App content…                                                    │
│                                                                  │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  ⏳ Appointment cancelled               [UNDO]  (8s)       │  │
│  └────────────────────────────────────────────────────────────┘  │
│  ↑ 8px above bottom edge                                         │
└──────────────────────────────────────────────────────────────────┘
```

Design:
- Fixed-position bar at the bottom of the viewport (`position: fixed; bottom: 8px; left: 50%; transform: translateX(-50%)`)
- Dark background (`bg-gray-900 text-white`), rounded (`rounded-lg`), with padding
- Enters with a slide-up animation (`animate-in slide-in-from-bottom`), exits with slide-down
- Shows an icon (⏳ or ✅), a description string (e.g. "Appointment cancelled"), an **UNDO** button (uppercase, underlined or outlined), and a countdown in seconds
- On undo click: the button shows a spinner, calls `POST /api/v1/appointment-events/:id/undo`, and on success the toast disappears and queries are invalidated
- When the countdown hits 0: the toast auto-dismisses with a slide-down animation, and queries are invalidated
- Only one undo toast is visible at a time — if a new deferred action fires while one is already showing, the old one is dismissed immediately (its event force-committed, which the backend handles) and the new one appears

```typescript
// src/hooks/useUndoToast.ts
interface UndoToastState {
  eventId: string;
  appointmentId: string;
  actionDescription: string;    // e.g. "Appointment cancelled", "Appointment confirmed"
  undoWindowExpiresAtNs: number;
}

// The hook manages:
// - A single piece of React state (UndoToastState | null)
// - A setInterval countdown (1s tick) computed from undoWindowExpiresAtNs - Temporal.Now.instant().epochNanoseconds
// - Dismiss at 0, invalidate TanStack Query caches
// - An undo() function that calls the API and dismisses

function useUndoToast(): {
  currentToast: UndoToastState | null;
  showToast: (state: UndoToastState) => void;
  undo: () => Promise<void>;
  dismissToast: () => void;
}
```

The `UndoToast` UI component is rendered in the root layout, after the page content. It reads from `useUndoToast()` and renders the fixed-position bar when `currentToast` is non-null.

**Placement in layout:**

```tsx
// src/app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            {children}
            <Toaster />            {/* sonner for standard notifications */}
            <UndoToast />          {/* custom Android-style undo bar */}
          </QueryClientProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
```

**Contrast with sonner toasts:**
- Sonner: top-right, short-lived (2-4s), no action, for success/error/info feedback
- UndoToast: bottom-center, up to 15s, has an undo action, for deferred action reversals only

#### 14.8.2 AppointmentCard

Renders a single appointment summary. Props:

```typescript
interface AppointmentCardProps {
  appointment: Appointment;     // from generated API types
  role: "PATIENT" | "PROVIDER";
  onAction?: () => void;        // callback after confirm/cancel/reschedule
}
```

Displays:
- Date/time in user's timezone (via `DateTimeDisplay`)
- Other party name (provider name for patient view, patient name for provider view)
- Status badge (color-coded)
- Action buttons based on status + role (see §14.6.5, §14.7.2)
- In-flight event badge (inline chip) if `in_flight_event` is present, with projected status — the undo toast (§14.8.1) appears separately after the user takes an action

#### 14.8.3 StatusBadge

Color mapping:

| Status | Color |
|---|---|
| `PENDING_PROVIDER` | Yellow/amber |
| `PENDING_PATIENT` | Orange |
| `CONFIRMED` | Green |
| `CANCELLED` | Red/gray |

#### 14.8.4 NavShell

Top navigation bar with:
- Brand: "BookMD"
- Role-specific nav links (see routing table §14.5)
- User dropdown: name, role badge, "Log out" link

### 14.9 Date and time handling (Temporal)

All timestamps from the API are in Unix epoch seconds (`start_date_time_s`, `end_date_time_s`) or nanoseconds (`created_at_ns`, `undo_window_expires_at_ns`). The frontend converts them to Temporal objects for display and manipulation.

#### 14.9.1 Utility functions (`src/lib/temporal-utils.ts`)

```typescript
import { Temporal } from "@js-temporal/polyfill";

// Seconds since epoch → Temporal.ZonedDateTime in the user's timezone
export function secondsToZonedDateTime(
  epochSeconds: number,
  timezone: string
): Temporal.ZonedDateTime {
  return Temporal.Instant.fromEpochSeconds(epochSeconds)
    .toZonedDateTimeISO(timezone);
}

// Nanoseconds since epoch → Temporal.Instant
export function nanosToInstant(epochNanos: number): Temporal.Instant {
  return Temporal.Instant.fromEpochNanoseconds(epochNanos);
}

// Format a ZonedDateTime for display
export function formatAppointmentTime(
  zdt: Temporal.ZonedDateTime
): string {
  return zdt.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Format just the time part
export function formatTime(zdt: Temporal.ZonedDateTime): string {
  return zdt.toLocaleString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

// Compute duration between two epoch-second timestamps
export function appointmentDuration(
  startS: number,
  endS: number
): Temporal.Duration {
  return Temporal.Instant.fromEpochSeconds(startS)
    .until(Temporal.Instant.fromEpochSeconds(endS));
}

// Generate possible time slots for a day (for availability)
export function generateDaySlots(
  date: Temporal.PlainDate,
  timezone: string,
  slotDurationMinutes: number = 30,
  startHour: number = 8,
  endHour: number = 17
): Array<{ start: Temporal.ZonedDateTime; end: Temporal.ZonedDateTime }> {
  // ... generates slots between startHour and endHour in the given timezone
}

// Subtract occupied slots from available slots
export function computeFreeSlots(
  allSlots: Array<{ start: Temporal.ZonedDateTime; end: Temporal.ZonedDateTime }>,
  occupiedSlots: Array<{ start_date_time_s: number; end_date_time_s: number }>,
  timezone: string
): Array<{ start: Temporal.ZonedDateTime; end: Temporal.ZonedDateTime }> {
  // ... returns slots that don't overlap with occupied slots
}
```

#### 14.9.2 DateTimeDisplay component

```typescript
interface DateTimeDisplayProps {
  epochSeconds: number;
  timezone: string;
  format?: "full" | "date-only" | "time-only";
}
```

Uses `formatAppointmentTime`, `formatTime`, or date-only formatting from `temporal-utils.ts`.

#### 14.9.3 Timezone handling

The user's timezone comes from `GET /api/v1/me` (`user.timezone`). It is stored in the auth context and passed to all Temporal conversion functions. The `useTimeZone` hook provides it:

```typescript
function useTimeZone(): string {
  const { user } = useAuth();
  return user?.timezone ?? "UTC";
}
```

### 14.10 TanStack Query integration

#### 14.10.1 QueryClient defaults

```typescript
// src/lib/query-client.ts
import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,          // 30s — data is fresh for 30s
      gcTime: 5 * 60_000,         // 5min garbage collection
      retry: 1,                   // one retry on failure
      refetchOnWindowFocus: true,
    },
  },
});
```

#### 14.10.2 Query key conventions

Flat string keys with resource and parameters:

```typescript
// Appointments
["appointments", { status, patientId, providerId, cursor, limit }]
["appointment", appointmentId]

// Providers
["providers", { cursor, limit }]
["provider", providerId]
["provider-availability", providerId, { startS, endS }]

// Users
["users", { userType, cursor, limit }]
["user", userId]
["me"]

// Organizations
["organizations"]
```

#### 14.10.3 Hook examples

```typescript
// src/hooks/useAppointments.ts
export function useAppointments(filters: {
  status?: string;
  cursor?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["appointments", filters],
    queryFn: () => api.getApiV1Appointments(filters),
  });
}

export function useAppointment(id: string, projected?: boolean) {
  return useQuery({
    queryKey: ["appointment", id, projected],
    queryFn: () => api.getApiV1AppointmentsById({ id, projected }),
    enabled: !!id,
  });
}

export function useCreateAppointment(providerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAppointmentRequest) =>
      api.postApiV1ProvidersByProviderIdAppointments({ providerId, body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
      qc.invalidateQueries({ queryKey: ["provider-availability"] });
    },
  });
}

export function useCancelAppointment(appointmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body?: CancelAppointmentRequest) =>
      api.postApiV1AppointmentsByIdCancel({ id: appointmentId, body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
}

export function useConfirmAppointment(appointmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.postApiV1AppointmentsByIdConfirm({ id: appointmentId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
}

export function useRescheduleAppointment(appointmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RescheduleAppointmentRequest) =>
      api.postApiV1AppointmentsByIdReschedule({ id: appointmentId, body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
}

export function useUndoEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string) =>
      api.postApiV1AppointmentEventsByIdUndo({ id: eventId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
}
```

#### 14.10.4 Deferred action polling

After a deferred action (202 response), the frontend polls for the event outcome or waits for the undo window to expire. The `useDeferredAction` hook manages this:

```typescript
// src/hooks/useDeferredAction.ts
interface DeferredAction {
  eventId: string;
  appointmentId: string;
  undoWindowExpiresAtNs: number;
}

function useDeferredAction(action: DeferredAction | null) {
  // State: "in-flight" | "committed" | "undone" | null
  // Automatically invalidates queries when the window expires
  // Polls GET /api/v1/appointments/:id to detect commit
  // Interval: 2s until window expires
}
```

When the countdown reaches 0, the undo toast auto-dismisses and queries are invalidated to fetch the committed state. If the user navigates away and returns, the appointment detail page detects committed state and does not re-show the toast (the `useUndoToast` hook stores state in memory only — no persistence across navigation).

### 14.11 Error handling

API errors are surfaced via TanStack Query's `error` state and via toast notifications for mutations. The error shape is `{ error: { code: string, message: string } }`.

#### 14.11.1 Error display

```typescript
function extractErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.body?.error?.message ?? "An unexpected error occurred.";
  }
  return "Network error. Please check your connection.";
}
```

#### 14.11.2 Error-specific behavior

| Error code | UI behavior |
|---|---|
| `UNAUTHORIZED` | Redirect to `/login` |
| `FORBIDDEN` | Redirect to `/dashboard` (wrong role) |
| `OVERLAPPING_APPOINTMENT` | Show conflicting appointment IDs inline, highlight conflict |
| `INVALID_STATE_TRANSITION` | Toast: "This action is no longer valid. The appointment may have been updated." + refetch |
| `INVALID_TIME_RANGE` | Show validation error on the form field |
| `DURATION_OUT_OF_RANGE` | Show provider's min/max on the form |
| `DEFERRED_EVENT_COMMITTED` | Toast: "This action has already been completed and can no longer be undone." |
| `EVENT_ALREADY_UNDONE` | Toast: "This action has already been undone." |

#### 14.11.3 TanStack Query global error handler

A global `onError` handler on the `QueryClient` shows a toast for query errors that aren't handled at the component level:

```typescript
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // ...
    },
    mutations: {
      onError: (error) => {
        toast.error(extractErrorMessage(error));
      },
    },
  },
});
```

### 14.12 Loading & empty states

Every data-fetching component handles four states:

| State | UI |
|---|---|
| **Loading** (initial) | Skeleton cards — gray pulsing rectangles matching the card layout |
| **Loading** (refetch) | Existing data stays visible; subtle spinner in the top-right corner |
| **Empty** | `EmptyState` component with illustration, message, and CTA button |
| **Error** | Error card with message and "Try again" button that calls `refetch()` |

Skeleton example for appointment list:

```
┌───────────────────────────────────────────────┐
│ ████████████████████                           │
│ ██████████████                                 │
│ ██████████                                     │
├───────────────────────────────────────────────┤
│ ████████████████████                           │
│ ██████████████                                 │
│ ██████████                                     │
└───────────────────────────────────────────────┘
```

Empty state examples:

- **No appointments**: "You have no appointments yet. [Book your first appointment →]"
- **No providers**: "No providers are available. Please check back later."
- **No availability**: "No available slots for this date. Try another day."

### 14.13 Configuration

#### 14.13.1 Environment variables

| Variable | Default | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:4000` | Backend API base URL |
| `NEXT_PUBLIC_UNDO_WINDOW_SECONDS` | `15` | Must match backend deferral window |

#### 14.13.2 Docker Compose update

The frontend is added to the existing Docker Compose as a third service:

```yaml
# docker-compose.yml (updated)
services:
  app:
    # existing Elixir/Phoenix backend
    build: ./bookmd
    ports:
      - "4000:4000"

  mailhog:
    # existing
    image: mailhog/mailhog
    ports:
      - "8025:8025"
      - "1025:1025"

  frontend:
    build: ./bookmd_frontend
    ports:
      - "3000:3000"
    environment:
      - NEXT_PUBLIC_API_BASE_URL=http://app:4000
    depends_on:
      - app
```

#### 14.13.3 Frontend Dockerfile

```dockerfile
# bookmd_frontend/Dockerfile
FROM node:22-alpine AS base

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]
```

### 14.14 Testing strategy

#### 14.14.1 Unit tests (Vitest)

- Temporal utility functions: epoch conversion, slot generation, free-slot computation
- Date/time formatting: all `DateTimeDisplay` format variants
- Duration validation against provider min/max
- Status badge color mapping

#### 14.14.2 Component tests (React Testing Library)

- Every shared UI component renders all states (loading, empty, error, populated)
- `AppointmentCard`: all four statuses × both roles → correct action buttons
- `UndoToast`: countdown, undo click, expiry, auto-dismiss, single-toast-at-a-time
- `UserSwitcher`: search filter, login click
- `CreateUserForm`: validation errors, provider org-select toggle, success flow
- `BookAppointmentForm`: time selection, duration bounds, overlap error display

#### 14.14.3 Integration tests

- Full login → dashboard → view appointment flow for patient
- Full login → dashboard → confirm appointment flow for provider
- Create appointment → undo within window → appointment disappears
- Create appointment → wait for commit → appears in provider's dashboard
- Reschedule → confirm reschedule → status transitions
- Role guard: patient visiting `/provider` redirects to `/dashboard`
- Pagination: scroll through appointments, verify cursor pagination works

### 14.15 Open questions / future work

| Item | Notes |
|---|---|
| Server-side rendering | All pages are client-rendered (`"use client"`) for v1. SSR with RSC could be added for the provider list and static pages |
| Real auth | Replace mock auth with NextAuth.js or Clerk when ready |
| Push notifications | Web Push API for notifying providers of new appointments |
| Real-time updates | WebSocket or SSE for live appointment status changes (instead of polling) |
| Calendar week/month view | Replace the simple slot list with a full calendar grid |
| Mobile app | React Native with shared API client and hooks |
| E2E tests | Playwright for critical flows (book → confirm → cancel) |
| Internationalization | Temporal already handles locale; UI strings need i18n if multi-language required |
| Dark mode | Tailwind's dark mode variant, user preference in profile |
