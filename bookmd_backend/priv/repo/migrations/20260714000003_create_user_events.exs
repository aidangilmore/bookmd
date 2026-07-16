defmodule BookMD.Repo.Migrations.CreateUserEvents do
  use Ecto.Migration

  def up do
    execute """
    CREATE TABLE user_events (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id         INTEGER REFERENCES users(id),
        event_type      TEXT NOT NULL CHECK(event_type IN ('user_created', 'user_updated', 'user_logged_in')),
        timestamp_ns    INTEGER NOT NULL,
        last_login_ns   INTEGER,
        user_type       TEXT CHECK(user_type IN ('patient', 'provider')),
        organization_id INTEGER REFERENCES organizations(id),
        timezone        TEXT,
        email_address   TEXT,
        phone_number    TEXT,
        first_name      TEXT,
        last_name       TEXT,
        date_of_birth   TEXT
    ) STRICT;
    """

    execute "CREATE INDEX idx_user_events_user ON user_events(user_id);"
  end

  def down, do: execute("DROP TABLE IF EXISTS user_events")
end
