defmodule BookMDWeb.Plugs.RequestLogger do
  @moduledoc """
  Logs each API request with method, path, status, and duration.

  Also assigns a unique request_id for tracing.
  """
  require Logger
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    start = System.monotonic_time(:millisecond)

    # Ensure every request has a request_id
    request_id =
      get_req_header(conn, "x-request-id")
      |> List.first()
      |> Kernel.||(generate_request_id())

    conn =
      conn
      |> put_resp_header("x-request-id", request_id)
      |> assign(:request_id, request_id)

    Plug.Conn.register_before_send(conn, fn conn ->
      duration = System.monotonic_time(:millisecond) - start

      Logger.info("API request",
        method: conn.method,
        path: conn.request_path,
        status: conn.status,
        duration_ms: duration,
        request_id: request_id
      )

      conn
    end)
  end

  defp generate_request_id do
    :crypto.strong_rand_bytes(8) |> Base.hex_encode32(case: :lower)
  end
end
