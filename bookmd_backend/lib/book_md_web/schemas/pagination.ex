defmodule BookMDWeb.Schemas.Pagination do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "Pagination",
    type: :object,
    properties: %{
      next_cursor: %OpenApiSpex.Schema{type: :string, nullable: true},
      has_more: %OpenApiSpex.Schema{type: :boolean},
      limit: %OpenApiSpex.Schema{type: :integer}
    },
    required: [:has_more, :limit]
  })
end
