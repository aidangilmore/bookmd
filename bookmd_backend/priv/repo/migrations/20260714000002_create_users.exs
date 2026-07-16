defmodule BookMD.Repo.Migrations.CreateUsers do
  use Ecto.Migration

  def up do
    execute """
    CREATE TABLE users (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at_ns   INTEGER NOT NULL,
        last_login_ns   INTEGER NOT NULL,
        user_type       TEXT NOT NULL CHECK(user_type IN ('patient', 'provider')),
        organization_id INTEGER REFERENCES organizations(id),
        timezone        TEXT NOT NULL,
        email_address   TEXT NOT NULL UNIQUE,
        phone_number    TEXT,
        first_name      TEXT,
        last_name       TEXT,
        date_of_birth   TEXT NOT NULL
    ) STRICT;
    """

    execute "CREATE INDEX idx_users_org ON users(organization_id) WHERE organization_id IS NOT NULL;"
  end

  def down, do: execute("DROP TABLE IF EXISTS users")
end
