defmodule BookMDWeb.Schemas.CreateOrganizationRequest do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "CreateOrganizationRequest",
    type: :object,
    properties: %{name: %OpenApiSpex.Schema{type: :string, example: "Acme Medical"}},
    required: [:name]
  })
end
