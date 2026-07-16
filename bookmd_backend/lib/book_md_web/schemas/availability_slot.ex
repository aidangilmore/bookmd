defmodule BookMDWeb.Schemas.AvailabilitySlot do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "AvailabilitySlot",
    type: :object,
    properties: %{
      appointment_id: %OpenApiSpex.Schema{type: :string},
      start_date_time_s: %OpenApiSpex.Schema{type: :integer},
      end_date_time_s: %OpenApiSpex.Schema{type: :integer}
    },
    required: [:start_date_time_s, :end_date_time_s]
  })
end
