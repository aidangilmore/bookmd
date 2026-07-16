defmodule BookMDWeb.Plugs.IdempotencyKey do
  @moduledoc """
  Extracts the `Idempotency-Key` header and assigns it to `conn.assigns.idempotency_key`.

  The `BookMD.Idempotency` GenServer uses this key to deduplicate POST requests.
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    key =
      conn
      |> get_req_header("idempotency-key")
      |> List.first()

    assign(conn, :idempotency_key, key)
  end
end
