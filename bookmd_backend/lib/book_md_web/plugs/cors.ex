defmodule BookMDWeb.Plugs.CORS do
  @moduledoc """
  Sets permissive CORS headers for local development.
  """
  import Plug.Conn

  def init(opts), do: opts

  def call(conn = %{method: "OPTIONS"}, _opts) do
    conn
    |> put_resp_header("access-control-allow-origin", "*")
    |> put_resp_header("access-control-allow-methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
    |> put_resp_header("access-control-allow-headers", "authorization, content-type, idempotency-key")
    |> send_resp(204, "")
  end

  def call(conn, _opts) do
    conn
    |> put_resp_header("access-control-allow-origin", "*")
    |> put_resp_header("access-control-allow-methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
    |> put_resp_header("access-control-allow-headers", "authorization, content-type, idempotency-key")
  end
end
