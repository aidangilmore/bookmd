defmodule BookMDWeb.Schemas.CancelAppointmentRequest do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "CancelAppointmentRequest",
    type: :object,
    properties: %{reason: %OpenApiSpex.Schema{type: :string}}
  })
end
