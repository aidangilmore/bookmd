defmodule BookMDWeb.UserController do
  use BookMDWeb, :controller

  alias BookMD.Accounts
  alias BookMD.ID.Encoder
  alias BookMDWeb.ApiSpec.OperationHelpers
  alias BookMDWeb.{ControllerHelpers, PaginationView, Schemas, UserView}

  def open_api_operation(:create),
    do:
      OperationHelpers.post_public(
        "Create user",
        Schemas.CreateUserRequest,
        201,
        Schemas.User,
        "createUser"
      )

  def open_api_operation(:index),
    do: OperationHelpers.get("List users", Schemas.UserList, "listUsers")

  def open_api_operation(:show),
    do: OperationHelpers.get_auth("Get user public profile", Schemas.User, "getUser", ~w(id))

  @doc "POST /api/v1/users — Create a user with Faker-populated fields."
  def create(conn, params) do
    attrs = %{
      user_type: ControllerHelpers.parse_atom(params["user_type"]),
      timezone: params["timezone"]
    }

    attrs =
      case params["organization_id"] do
        nil ->
          attrs

        org_id ->
          case ControllerHelpers.decode_id(:org, org_id) do
            {:ok, id} -> Map.put(attrs, :organization_id, id)
            {:error, _} -> Map.put(attrs, :organization_id, nil)
          end
      end

    {status, body} =
      BookMD.Idempotency.with_optional_key(conn.assigns[:idempotency_key], fn ->
        case Accounts.create_user(attrs) do
          {:ok, user} ->
            {201, UserView.render(user)}

          {:error, changeset} ->
            {400,
             %{
               error: %{
                 code: "VALIDATION_ERROR",
                 message: ControllerHelpers.format_changeset_errors(changeset)
               }
             }}
        end
      end)

    conn |> put_status(status) |> json(body)
  end

  @doc "GET /api/v1/users — List users (requires acknowledge_unsafe)."
  def index(conn, params) do
    if params["acknowledge_unsafe"] != "true" do
      ControllerHelpers.error_json(
        conn,
        :bad_request,
        "UNSAFE_LIST_ACKNOWLEDGED",
        "This endpoint lists all users. In production this is unsafe. Set ?acknowledge_unsafe=true to proceed."
      )
    else
      result =
        Accounts.list_users(
          user_type: ControllerHelpers.parse_atom(params["user_type"]),
          cursor: params["cursor"],
          limit: ControllerHelpers.parse_int(params["limit"])
        )

      conn
      |> put_status(:ok)
      |> json(PaginationView.wrap(Enum.map(result.data, &UserView.render/1), result))
    end
  end

  @doc "GET /api/v1/users/:id — Public profile."
  def show(conn, %{"id" => id}) do
    case Encoder.decode(:usr, id) do
      {:ok, internal_id} ->
        user = Accounts.get_user!(internal_id)
        conn |> put_status(:ok) |> json(UserView.render_public(user))

      {:error, :invalid_id_format} ->
        ControllerHelpers.error_json(
          conn,
          :bad_request,
          "INVALID_ID_FORMAT",
          "Invalid user ID format."
        )

      {:error, _} ->
        ControllerHelpers.error_json(conn, :not_found, "USER_NOT_FOUND", "User not found.")
    end
  end
end
