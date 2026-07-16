defmodule BookMDWeb.Schemas.User do
  @moduledoc false
  require OpenApiSpex

  OpenApiSpex.schema(%{
    title: "User",
    type: :object,
    properties: %{
      id: %OpenApiSpex.Schema{type: :string, example: "usr_42596145858"},
      user_type: %OpenApiSpex.Schema{type: :string, enum: ["PATIENT", "PROVIDER"]},
      timezone: %OpenApiSpex.Schema{type: :string, example: "America/New_York"},
      email_address: %OpenApiSpex.Schema{type: :string},
      phone_number: %OpenApiSpex.Schema{type: :string, nullable: true},
      first_name: %OpenApiSpex.Schema{type: :string},
      last_name: %OpenApiSpex.Schema{type: :string},
      date_of_birth: %OpenApiSpex.Schema{type: :string, example: "1990-01-15"},
      organization_id: %OpenApiSpex.Schema{type: :string, nullable: true},
      created_at_ns: %OpenApiSpex.Schema{type: :integer},
      last_login_ns: %OpenApiSpex.Schema{type: :integer}
    },
    required:
      ~w(id user_type timezone email_address first_name last_name date_of_birth created_at_ns last_login_ns)a
  })
end
