defmodule BookMDWeb.OrganizationController do
  use BookMDWeb, :controller

  alias BookMD.Accounts
  alias BookMD.ID.Encoder
  alias BookMDWeb.ApiSpec.OperationHelpers
  alias BookMDWeb.{ControllerHelpers, Schemas}

  def open_api_operation(:create) do
    OperationHelpers.post_public(
      "Create organization",
      Schemas.CreateOrganizationRequest,
      201,
      Schemas.Organization,
      "createOrganization"
    )
  end

  @doc """
  POST /api/v1/organizations — Create an organization.
  """
  def create(conn, params) do
    {status, body} =
      BookMD.Idempotency.with_optional_key(conn.assigns[:idempotency_key], fn ->
        case Accounts.create_organization(params) do
          {:ok, org} ->
            {201,
             %{id: Encoder.encode(:org, org.id), name: org.name, created_at_ns: org.created_at_ns}}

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
end
