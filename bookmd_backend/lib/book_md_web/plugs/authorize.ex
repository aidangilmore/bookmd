defmodule BookMDWeb.Plugs.Authorize do
  @moduledoc """
  Ensures the current user has the required role(s).

  Roles are specified via `conn.private.allowed_roles`, set by the router:

      post "/path", Controller, :action, private: %{allowed_roles: [:patient]}
  """
  import Plug.Conn

  alias BookMD.Accounts.User
  alias BookMD.Repo

  def init(opts), do: opts

  def call(conn, _opts) do
    case conn.private[:allowed_roles] do
      nil -> conn
      [] -> conn
      roles -> authorize(conn, roles)
    end
  end

  defp authorize(conn, allowed_roles) do
    case conn.assigns[:current_user_id] do
      nil -> conn
      user_id -> do_authorize(conn, user_id, allowed_roles)
    end
  end

  defp do_authorize(conn, user_id, allowed_roles) do
    user = Repo.get!(User, user_id)

    if user.user_type in allowed_roles do
      assign(conn, :current_user, user)
    else
      BookMD.Telemetry.auth_failure(:forbidden)

      conn
      |> put_status(:forbidden)
      |> Phoenix.Controller.json(%{
        error: %{code: "FORBIDDEN", message: "This action is not permitted for your user type."}
      })
      |> halt()
    end
  end
end
