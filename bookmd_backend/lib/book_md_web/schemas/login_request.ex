defmodule BookMDWeb.Schemas.LoginRequest do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "LoginRequest",
    type: :object,
    properties: %{email: %OpenApiSpex.Schema{type: :string}},
    required: [:email]
  })
end
