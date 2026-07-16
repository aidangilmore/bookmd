defmodule BookMD.DataCase do
  @moduledoc """
  This module defines the setup for tests requiring
  access to the application's data layer.

  You may define functions here to be used as helpers in
  your tests.

  Finally, if the test case interacts with the database,
  we enable the SQL sandbox, so changes done to the database
  are reverted at the end of every test. If you are using
  PostgreSQL, you can even run database tests asynchronously
  by setting `use BookMD.DataCase, async: true`, although
  this option is not recommended for other databases.
  """

  use ExUnit.CaseTemplate

  alias BookMD.Deferred.Commit
  alias Ecto.Adapters.SQL.Sandbox

  using do
    quote do
      alias BookMD.Repo

      import Ecto
      import Ecto.Changeset
      import Ecto.Query
      import BookMD.DataCase
    end
  end

  setup tags do
    BookMD.DataCase.setup_sandbox(tags)
    :ok
  end

  @doc """
  Sets up the sandbox based on the test tags.
  """
  def setup_sandbox(tags) do
    pid = Sandbox.start_owner!(BookMD.Repo, shared: not tags[:async])
    on_exit(fn -> Sandbox.stop_owner(pid) end)
  end

  @doc """
  A helper that transforms changeset errors into a map of messages.

      assert {:error, changeset} = Accounts.create_user(%{password: "short"})
      assert "password is too short" in errors_on(changeset).password
      assert %{password: ["password is too short"]} = errors_on(changeset)

  """
  def errors_on(changeset) do
    Ecto.Changeset.traverse_errors(changeset, fn {message, opts} ->
      Regex.replace(~r"%{(\w+)}", message, fn _, key ->
        opts |> Keyword.get(String.to_existing_atom(key), key) |> to_string()
      end)
    end)
  end

  # ── Factory helpers ─────────────────────────────────────────────

  @doc "Creates an organization and returns it."
  def create_org!(name \\ "Test Org") do
    {:ok, org} = BookMD.Accounts.create_organization(%{name: name})
    org
  end

  @doc "Creates a patient user and returns it."
  def create_patient!(timezone \\ "UTC") do
    {:ok, user} = BookMD.Accounts.create_user(%{user_type: :patient, timezone: timezone})
    user
  end

  @doc "Creates a provider user and returns it."
  def create_provider!(org \\ nil, timezone \\ "UTC") do
    org = org || create_org!()

    {:ok, user} =
      BookMD.Accounts.create_user(%{
        user_type: :provider,
        timezone: timezone,
        organization_id: org.id
      })

    user
  end

  @doc "Creates an appointment and returns it with its creation event."
  def create_appointment!(patient, provider, start_s, end_s) do
    {:ok, appointment, event} =
      BookMD.Appointments.create_appointment(patient.id, provider.id, start_s, end_s)

    {appointment, event}
  end

  @doc "Commits a deferred event immediately (simulates timer firing)."
  def commit_event!(event) do
    Commit.commit(event)
  end

  @doc "Returns a future timestamp in seconds."
  def future_time(hours \\ 24), do: System.system_time(:second) + hours * 3600
end
