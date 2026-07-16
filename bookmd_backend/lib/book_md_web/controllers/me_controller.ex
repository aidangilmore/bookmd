defmodule BookMDWeb.MeController do
  use BookMDWeb, :controller

  alias BookMD.{Accounts, Repo}
  alias BookMD.Accounts.User
  alias BookMDWeb.ApiSpec.OperationHelpers
  alias BookMDWeb.{ControllerHelpers, Schemas, UserView}

  plug BookMDWeb.Plugs.Authenticate

  def open_api_operation(:show),
    do: OperationHelpers.get_auth("Get current user profile", Schemas.User, "getCurrentUser")

  def open_api_operation(:update),
    do:
      OperationHelpers.patch(
        "Update current user",
        Schemas.UpdateUserRequest,
        Schemas.User,
        "updateCurrentUser"
      )

  @doc "GET /api/v1/me — Current user's full profile."
  def show(conn, _params) do
    user = Repo.get!(User, conn.assigns.current_user_id)
    conn |> put_status(:ok) |> json(UserView.render(user))
  end

  @doc "PATCH /api/v1/me — Update current user."
  def update(conn, params) do
    user = Repo.get!(User, conn.assigns.current_user_id)

    case Accounts.update_user(user, params) do
      {:ok, updated} ->
        conn |> put_status(:ok) |> json(UserView.render(updated))

      {:error, changeset} ->
        ControllerHelpers.error_json(
          conn,
          :bad_request,
          "VALIDATION_ERROR",
          ControllerHelpers.format_changeset_errors(changeset)
        )
    end
  end
end
