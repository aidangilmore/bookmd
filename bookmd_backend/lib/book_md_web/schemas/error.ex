defmodule BookMDWeb.Schemas.Error do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "Error",
    type: :object,
    properties: %{
      error: %OpenApiSpex.Schema{
        type: :object,
        properties: %{
          code: %OpenApiSpex.Schema{type: :string, description: "Stable error code"},
          message: %OpenApiSpex.Schema{type: :string, description: "Human-readable description"}
        },
        required: [:code, :message]
      }
    },
    required: [:error]
  })
end
