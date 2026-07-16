defmodule BookMDWeb.Schemas.UserList do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "UserList",
    type: :object,
    properties: %{
      data: %OpenApiSpex.Schema{type: :array, items: BookMDWeb.Schemas.User},
      pagination: BookMDWeb.Schemas.Pagination
    },
    required: [:data, :pagination]
  })
end
