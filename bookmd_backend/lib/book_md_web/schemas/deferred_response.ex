defmodule BookMDWeb.Schemas.DeferredResponse do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "DeferredResponse",
    type: :object,
    properties: %{
      appointment_id: %OpenApiSpex.Schema{type: :string, example: "appt_38291037475920184736"},
      undo_window_expires_at_ns: %OpenApiSpex.Schema{type: :integer}
    },
    required: [:appointment_id, :undo_window_expires_at_ns]
  })
end
