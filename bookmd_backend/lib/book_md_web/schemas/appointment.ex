defmodule BookMDWeb.Schemas.Appointment do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "Appointment",
    type: :object,
    properties: %{
      id: %OpenApiSpex.Schema{type: :string, example: "appt_38291037475920184736"},
      status: %OpenApiSpex.Schema{
        type: :string,
        enum: ~w(PENDING_PROVIDER PENDING_PATIENT CONFIRMED CANCELLED)
      },
      start_date_time_s: %OpenApiSpex.Schema{type: :integer},
      end_date_time_s: %OpenApiSpex.Schema{type: :integer},
      provider_id: %OpenApiSpex.Schema{type: :string},
      patient_id: %OpenApiSpex.Schema{type: :string},
      cancellation_reason: %OpenApiSpex.Schema{type: :string, nullable: true},
      created_at_ns: %OpenApiSpex.Schema{type: :integer},
      updated_at_ns: %OpenApiSpex.Schema{type: :integer},
      in_flight_event: %OpenApiSpex.Schema{
        nullable: true,
        type: :object,
        properties: %{
          event_type: %OpenApiSpex.Schema{type: :string},
          projected: %OpenApiSpex.Schema{type: :boolean},
          undo_window_expires_at_ns: %OpenApiSpex.Schema{type: :integer}
        },
        required: ~w(event_type projected undo_window_expires_at_ns)a
      }
    },
    required:
      ~w(id status start_date_time_s end_date_time_s provider_id patient_id created_at_ns updated_at_ns)a
  })
end
