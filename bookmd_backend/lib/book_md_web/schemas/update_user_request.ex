defmodule BookMDWeb.Schemas.UpdateUserRequest do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "UpdateUserRequest",
    type: :object,
    properties: %{
      timezone: %OpenApiSpex.Schema{type: :string},
      first_name: %OpenApiSpex.Schema{type: :string},
      last_name: %OpenApiSpex.Schema{type: :string},
      date_of_birth: %OpenApiSpex.Schema{type: :string}
    }
  })
end
