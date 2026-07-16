defmodule BookMD.Application do
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    children =
      [
        BookMDWeb.Telemetry,
        BookMD.Repo,
        {Ecto.Migrator,
         repos: Application.fetch_env!(:book_md, :ecto_repos), skip: skip_migrations?()},
        {Phoenix.PubSub, name: BookMD.PubSub},
        BookMD.Accounts.Session,
        BookMD.Idempotency
      ] ++ background_workers() ++ [BookMDWeb.Endpoint]

    BookMD.TelemetryLogger.attach()

    opts = [strategy: :one_for_one, name: BookMD.Supervisor]
    result = Supervisor.start_link(children, opts)

    # Seed after migrations complete. Runs in a background task so the
    # supervision tree finishes initializing first. Idempotent — skips
    # if data already exists.
    if !skip_migrations?() do
      Task.start(fn ->
        Process.sleep(2000)
        BookMD.Seeds.run()
      end)
    end

    result
  end

  @impl true
  def config_change(changed, _new, removed) do
    BookMDWeb.Endpoint.config_change(changed, removed)
    :ok
  end

  defp skip_migrations? do
    System.get_env("RELEASE_NAME") == nil
  end

  defp background_workers, do: [BookMD.Deferred.Server]
end
