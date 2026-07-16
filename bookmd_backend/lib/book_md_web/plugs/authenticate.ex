defmodule BookMDWeb.Plugs.Authenticate do
  @moduledoc """
  Extracts and validates the Bearer token from the Authorization header.

  Assigns `:current_user_id` to the connection on success.
  Returns 401 on missing, expired, or invalid tokens.
  """
  alias BookMD.Accounts.Session
  import Plug.Conn

  def init(opts), do: opts

  def call(conn, _opts) do
    case extract_token(conn) do
      {:ok, token} ->
        case Session.validate_token(token) do
          {:ok, user_id} ->
            conn
            |> assign(:current_user_id, user_id)
            |> assign(:current_token, token)

          {:error, :expired} ->
            BookMD.Telemetry.auth_failure(:expired)

            conn
            |> put_status(:unauthorized)
            |> Phoenix.Controller.json(%{
              error: %{
                code: "UNAUTHORIZED",
                message: "Session token has expired."
              }
            })
            |> halt()

          {:error, :not_found} ->
            BookMD.Telemetry.auth_failure(:not_found)

            conn
            |> put_status(:unauthorized)
            |> Phoenix.Controller.json(%{
              error: %{
                code: "UNAUTHORIZED",
                message: "Invalid or missing authentication token."
              }
            })
            |> halt()
        end

      {:error, :missing} ->
        BookMD.Telemetry.auth_failure(:missing)

        conn
        |> put_status(:unauthorized)
        |> Phoenix.Controller.json(%{
          error: %{
            code: "UNAUTHORIZED",
            message: "Authentication required."
          }
        })
        |> halt()

      {:error, :malformed} ->
        BookMD.Telemetry.auth_failure(:malformed)

        conn
        |> put_status(:unauthorized)
        |> Phoenix.Controller.json(%{
          error: %{
            code: "UNAUTHORIZED",
            message: "Malformed Authorization header. Expected: Bearer <token>"
          }
        })
        |> halt()
    end
  end

  defp extract_token(conn) do
    case get_req_header(conn, "authorization") do
      ["Bearer " <> token] when byte_size(token) > 0 ->
        {:ok, token}

      [""] ->
        {:error, :missing}

      [_] ->
        {:error, :malformed}

      [] ->
        {:error, :missing}
    end
  end
end
