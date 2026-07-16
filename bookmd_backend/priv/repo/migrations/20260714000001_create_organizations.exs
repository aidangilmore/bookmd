defmodule BookMD.Repo.Migrations.CreateOrganizations do
  use Ecto.Migration

  def up do
    execute """
    CREATE TABLE organizations (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        name          TEXT NOT NULL,
        created_at_ns INTEGER NOT NULL
    ) STRICT;
    """
  end

  def down, do: execute("DROP TABLE IF EXISTS organizations")
end
