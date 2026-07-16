defmodule BookMDWeb.Schemas.Organization do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "Organization",
    type: :object,
    properties: %{
      id: %OpenApiSpex.Schema{type: :string, example: "org_37987672511"},
      name: %OpenApiSpex.Schema{type: :string, example: "Acme Medical"},
      created_at_ns: %OpenApiSpex.Schema{type: :integer}
    },
    required: [:id, :name, :created_at_ns]
  })
end
