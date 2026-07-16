defmodule BookMDWeb.OpenapiController do
  use BookMDWeb, :controller

  @doc "GET /api/v1/openapi.json — Returns the derived OpenAPI v3 specification."
  def show(conn, _params) do
    json(conn, BookMDWeb.ApiSpec.spec())
  end
end
