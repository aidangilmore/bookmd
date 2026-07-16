defmodule BookMD.Accounts.Session do
  @moduledoc """
  ETS-backed session token store.

  Stores SHA-256 hashes of opaque bearer tokens mapped to user IDs.
  Survives hot code upgrades; lost on BEAM restart (acceptable for v1).
  """
  use GenServer

  @table_name :book_md_sessions

  # Client API

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc """
  Creates a new session for a user. Returns the opaque bearer token.

  The raw token is returned to the caller once; only the SHA-256 hash
  is stored in ETS.
  """
  @spec create_session(integer()) :: {:ok, String.t()}
  def create_session(user_id) do
    ttl_s = Application.get_env(:book_md, :session_ttl_s, 86_400)
    token = :crypto.strong_rand_bytes(32) |> Base.url_encode64(padding: false)
    token_hash = hash_token(token)
    now_ns = System.system_time(:nanosecond)
    expires_at_ns = now_ns + ttl_s * 1_000_000_000

    :ets.insert(@table_name, {token_hash, user_id, now_ns, expires_at_ns})
    {:ok, token}
  end

  @doc """
  Validates a bearer token. Returns `{:ok, user_id}` or `{:error, reason}`.
  """
  @spec validate_token(String.t()) :: {:ok, integer()} | {:error, :expired | :not_found}
  def validate_token(token) do
    token_hash = hash_token(token)
    now_ns = System.system_time(:nanosecond)

    case :ets.lookup(@table_name, token_hash) do
      [{^token_hash, user_id, _created_at_ns, expires_at_ns}] ->
        if now_ns < expires_at_ns do
          {:ok, user_id}
        else
          {:error, :expired}
        end

      [] ->
        {:error, :not_found}
    end
  end

  @doc """
  Invalidates a session token. Idempotent — succeeds even if token
  is already invalid.
  """
  @spec delete_session(String.t()) :: :ok
  def delete_session(token) do
    token_hash = hash_token(token)
    :ets.delete(@table_name, token_hash)
    :ok
  end

  # GenServer callbacks

  @impl true
  def init(_opts) do
    table =
      :ets.new(@table_name, [
        :set,
        :public,
        :named_table,
        read_concurrency: true,
        write_concurrency: true
      ])

    # Periodically purge expired sessions
    :timer.send_interval(300_000, :purge_expired)

    {:ok, %{table: table}}
  end

  @impl true
  def handle_info(:purge_expired, state) do
    now_ns = System.system_time(:nanosecond)
    # ETS match spec: delete where expires_at_ns < now_ns
    :ets.select_delete(@table_name, [
      {{:"$1", :"$2", :"$3", :"$4"}, [{:<, :"$4", now_ns}], [true]}
    ])

    {:noreply, state}
  end

  # Private

  defp hash_token(token) do
    :crypto.hash(:sha256, token)
  end
end
