defmodule BookMDWeb.Schemas.CreateAppointmentRequest do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "CreateAppointmentRequest",
    type: :object,
    properties: %{
      start_date_time_s: %OpenApiSpex.Schema{
        type: :integer,
        description: "Start time (seconds since epoch)"
      },
      end_date_time_s: %OpenApiSpex.Schema{
        type: :integer,
        description: "End time (seconds since epoch)"
      }
    },
    required: [:start_date_time_s, :end_date_time_s]
  })
end
