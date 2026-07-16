defmodule BookMDWeb.ApiSpec do
  @moduledoc """
  OpenAPI v3 specification derived from the router and controller operations.

  Uses `Paths.from_router/1` to extract all endpoints, and
  `resolve_schema_modules/1` to discover schemas referenced in operations.
  No manual spec maintenance required — the spec stays in sync with the code.
  """

  alias OpenApiSpex.{Components, Info, OpenApi, Paths, SecurityScheme, Server}

  @behaviour OpenApi

  @impl OpenApi
  def spec do
    %OpenApi{
      openapi: "3.0.3",
      info: %Info{
        title: "BookMD API",
        version: "0.1.0",
        description: "Booking application — appointments, users, organizations."
      },
      servers: [Server.from_endpoint(BookMDWeb.Endpoint)],
      paths: Paths.from_router(BookMDWeb.Router),
      components: %Components{
        securitySchemes: %{
          "bearerAuth" => %SecurityScheme{
            type: "http",
            scheme: "bearer",
            bearerFormat: "opaque token"
          }
        }
      }
    }
    |> OpenApiSpex.resolve_schema_modules()
  end
end
