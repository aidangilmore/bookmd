defmodule BookMDWeb.Schemas.CreateUserRequest do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "CreateUserRequest",
    type: :object,
    properties: %{
      timezone: %OpenApiSpex.Schema{type: :string, example: "America/New_York"},
      user_type: %OpenApiSpex.Schema{type: :string, enum: ["PATIENT", "PROVIDER"]},
      organization_id: %OpenApiSpex.Schema{type: :string, description: "Required for PROVIDER"}
    },
    required: [:timezone, :user_type]
  })
end
