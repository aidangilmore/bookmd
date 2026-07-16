defmodule BookMDWeb.Schemas.AppointmentList do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "AppointmentList",
    type: :object,
    properties: %{
      data: %OpenApiSpex.Schema{type: :array, items: BookMDWeb.Schemas.Appointment},
      pagination: BookMDWeb.Schemas.Pagination
    },
    required: [:data, :pagination]
  })
end
