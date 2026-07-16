defmodule BookMD.Repo.Migrations.CreateAppointmentEvents do
  use Ecto.Migration

  def up do
    execute """
    CREATE TABLE appointment_events (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        appointment_id      INTEGER REFERENCES appointments(id),
        event_type          TEXT NOT NULL CHECK(event_type IN ('appointment_created', 'appointment_confirmed', 'appointment_rescheduled', 'appointment_cancelled')),
        timestamp_ns        INTEGER NOT NULL,
        actor_id            INTEGER NOT NULL REFERENCES users(id),
        status              TEXT CHECK(status IN ('pending_provider', 'pending_patient', 'confirmed', 'cancelled')),
        start_date_time_s   INTEGER,
        end_date_time_s     INTEGER,
        provider_id         INTEGER REFERENCES users(id),
        patient_id          INTEGER REFERENCES users(id),
        cancellation_reason TEXT,
        committed_at_ns     INTEGER,
        undone_at_ns        INTEGER
    ) STRICT;
    """

    execute "CREATE INDEX idx_appointment_events_appt ON appointment_events(appointment_id);"

    execute """
    CREATE INDEX idx_appointment_events_inflight ON appointment_events(appointment_id, event_type)
    WHERE committed_at_ns IS NULL AND undone_at_ns IS NULL;
    """
  end

  def down, do: execute("DROP TABLE IF EXISTS appointment_events")
end
