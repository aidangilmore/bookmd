defmodule BookMDWeb.Schemas.AvailabilityList do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "AvailabilityList",
    type: :object,
    properties: %{
      data: %OpenApiSpex.Schema{type: :array, items: BookMDWeb.Schemas.AvailabilitySlot},
      pagination: BookMDWeb.Schemas.Pagination
    },
    required: [:data, :pagination]
  })
end
