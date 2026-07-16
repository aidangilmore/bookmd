defmodule BookMD.Idempotency do
  @moduledoc """
  Idempotency-key support for POST endpoints. ETS-backed with 24h TTL.

  Clients send an `Idempotency-Key` header. The first request's response
  is cached. Subsequent requests with the same key return the cached
  response without executing the handler.
  """
  use GenServer

  @table_name :book_md_idempotency_keys
  @ttl_s 86_400

  # Client API

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc """
  Executes `fun` if the key hasn't been seen, otherwise returns the
  cached response tuple `{status, body}`.

  Returns `{status, body}` where body is a plain map (already JSON-encoded
  by the caller).
  """
  @spec with_key(String.t(), (-> {non_neg_integer(), map()})) :: {non_neg_integer(), map()}
  def with_key(key, fun) when is_binary(key) and byte_size(key) > 0 do
    key_hash = hash_key(key)
    now = System.system_time(:second)

    case :ets.lookup(@table_name, key_hash) do
      [{^key_hash, status, body, expires_at}] when now < expires_at ->
        {status, body}

      _ ->
        {status, body} = fun.()
        expires_at = now + @ttl_s
        :ets.insert(@table_name, {key_hash, status, body, expires_at})
        {status, body}
    end
  end

  @doc """
  Same as `with_key/2` but returns nil if no key header is present
  (bypasses idempotency entirely).
  """
  @spec with_optional_key(String.t() | nil, (-> {non_neg_integer(), map()})) ::
          {non_neg_integer(), map()}
  def with_optional_key(nil, fun), do: fun.()
  def with_optional_key("", fun), do: fun.()
  def with_optional_key(key, fun), do: with_key(key, fun)

  # GenServer callbacks

  @impl true
  def init(_opts) do
    :ets.new(@table_name, [
      :set,
      :public,
      :named_table,
      read_concurrency: true,
      write_concurrency: true
    ])

    :timer.send_interval(300_000, :purge_expired)
    {:ok, %{}}
  end

  @impl true
  def handle_info(:purge_expired, state) do
    now = System.system_time(:second)

    :ets.select_delete(@table_name, [
      {{:"$1", :"$2", :"$3", :"$4"}, [{:<, :"$4", now}], [true]}
    ])

    {:noreply, state}
  end

  defp hash_key(key), do: :crypto.hash(:sha256, key)
end
