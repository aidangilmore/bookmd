defmodule BookMD.Repo.Migrations.CreateProviderConfigs do
  use Ecto.Migration

  def up do
    execute """
    CREATE TABLE provider_configs (
        id                          INTEGER PRIMARY KEY AUTOINCREMENT,
        provider_id                 INTEGER NOT NULL UNIQUE REFERENCES users(id),
        min_appointment_duration_s  INTEGER,
        max_appointment_duration_s  INTEGER
    ) STRICT;
    """
  end

  def down, do: execute("DROP TABLE IF EXISTS provider_configs")
end
