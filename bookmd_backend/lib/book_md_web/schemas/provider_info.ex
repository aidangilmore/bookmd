defmodule BookMDWeb.Schemas.ProviderInfo do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "ProviderInfo",
    type: :object,
    properties: %{
      id: %OpenApiSpex.Schema{type: :string},
      first_name: %OpenApiSpex.Schema{type: :string},
      last_name: %OpenApiSpex.Schema{type: :string},
      timezone: %OpenApiSpex.Schema{type: :string},
      organization_id: %OpenApiSpex.Schema{type: :string, nullable: true},
      min_appointment_duration_s: %OpenApiSpex.Schema{type: :integer},
      max_appointment_duration_s: %OpenApiSpex.Schema{type: :integer}
    },
    required:
      ~w(id first_name last_name timezone min_appointment_duration_s max_appointment_duration_s)a
  })
end
