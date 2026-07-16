defmodule BookMDWeb.Schemas.RescheduleAppointmentRequest do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "RescheduleAppointmentRequest",
    type: :object,
    properties: %{
      start_date_time_s: %OpenApiSpex.Schema{type: :integer},
      end_date_time_s: %OpenApiSpex.Schema{type: :integer}
    },
    required: [:start_date_time_s, :end_date_time_s]
  })
end
