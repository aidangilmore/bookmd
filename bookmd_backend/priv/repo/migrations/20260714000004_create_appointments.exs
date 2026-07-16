defmodule BookMD.Repo.Migrations.CreateAppointments do
  use Ecto.Migration

  def up do
    execute """
    CREATE TABLE appointments (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at_ns       INTEGER NOT NULL,
        updated_at_ns       INTEGER NOT NULL,
        status              TEXT NOT NULL CHECK(status IN ('pending_provider', 'pending_patient', 'confirmed', 'cancelled')),
        start_date_time_s   INTEGER NOT NULL,
        end_date_time_s     INTEGER NOT NULL,
        provider_id         INTEGER NOT NULL REFERENCES users(id),
        patient_id          INTEGER NOT NULL REFERENCES users(id),
        cancellation_reason TEXT
    ) STRICT;
    """

    execute "CREATE INDEX idx_appointments_patient ON appointments(patient_id, status);"
    execute "CREATE INDEX idx_appointments_provider ON appointments(provider_id, status);"

    execute "CREATE INDEX idx_appointments_availability ON appointments(provider_id, status, start_date_time_s);"
  end

  def down, do: execute("DROP TABLE IF EXISTS appointments")
end
