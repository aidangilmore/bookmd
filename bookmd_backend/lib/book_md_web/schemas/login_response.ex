defmodule BookMDWeb.Schemas.LoginResponse do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "LoginResponse",
    type: :object,
    properties: %{
      token: %OpenApiSpex.Schema{type: :string, description: "Opaque bearer token"},
      user_id: %OpenApiSpex.Schema{type: :string},
      expires_at_ns: %OpenApiSpex.Schema{type: :integer}
    },
    required: [:token, :user_id, :expires_at_ns]
  })
end
