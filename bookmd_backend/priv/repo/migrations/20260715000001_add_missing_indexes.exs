defmodule BookMD.Repo.Migrations.AddMissingIndexes do
  use Ecto.Migration

  def up do
    # 1. list_users filters by user_type, orders by id (provider browsing, user switcher)
    execute "CREATE INDEX idx_users_type_id ON users(user_type, id);"

    # 2. Complements idx_appointment_events_inflight for committed events.
    #    list_appointments joins on appointment_id + filters event_type + committed_at_ns IS NOT NULL.
    execute """
    CREATE INDEX idx_appointment_events_committed ON appointment_events(appointment_id, event_type)
    WHERE committed_at_ns IS NOT NULL;
    """

    # 3. Deferred.Server.recover_inflight scans WHERE committed_at_ns IS NULL AND undone_at_ns IS NULL
    #    with no appointment_id qualifier. The existing partial index starts with appointment_id,
    #    so it can't be used. This tiny partial index covers the startup scan.
    execute """
    CREATE INDEX idx_appointment_events_pending ON appointment_events(id)
    WHERE committed_at_ns IS NULL AND undone_at_ns IS NULL;
    """
  end

  def down do
    execute "DROP INDEX IF EXISTS idx_users_type_id;"
    execute "DROP INDEX IF EXISTS idx_appointment_events_committed;"
    execute "DROP INDEX IF EXISTS idx_appointment_events_pending;"
  end
end
