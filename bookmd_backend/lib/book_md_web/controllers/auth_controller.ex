defmodule BookMDWeb.AuthController do
  use BookMDWeb, :controller

  alias BookMD.Accounts
  alias BookMD.Accounts.Session
  alias BookMD.ID.Encoder
  alias BookMDWeb.ApiSpec.OperationHelpers
  alias BookMDWeb.Schemas

  def open_api_operation(:login),
    do:
      OperationHelpers.post_public(
        "Login",
        Schemas.LoginRequest,
        200,
        Schemas.LoginResponse,
        "login"
      )

  def open_api_operation(:logout), do: OperationHelpers.post_void("Logout", "logout")

  @doc """
  Login: accepts an email address, returns an opaque bearer token.
  Always returns INVALID_CREDENTIALS for unknown emails — no user enumeration.
  """
  def login(conn, %{"email" => email}) do
    case Accounts.get_user_by_email(email) do
      nil ->
        conn
        |> put_status(:unauthorized)
        |> json(%{error: %{code: "INVALID_CREDENTIALS", message: "Invalid email address."}})

      user ->
        Accounts.record_login(user)
        {:ok, token} = Session.create_session(user.id)
        ttl_s = Application.get_env(:book_md, :session_ttl_s, 86_400)

        BookMD.Telemetry.user_login(%{user_id: user.id, user_type: user.user_type})

        conn
        |> put_status(:ok)
        |> json(%{
          token: token,
          user_id: Encoder.encode(:usr, user.id),
          expires_at_ns: System.system_time(:nanosecond) + ttl_s * 1_000_000_000
        })
    end
  end

  def login(conn, _params) do
    conn
    |> put_status(:bad_request)
    |> json(%{error: %{code: "VALIDATION_ERROR", message: "email is required."}})
  end

  def logout(conn, _params) do
    token = conn.assigns[:current_token]
    if token, do: Session.delete_session(token)
    conn |> put_status(:ok) |> json(%{})
  end
end
