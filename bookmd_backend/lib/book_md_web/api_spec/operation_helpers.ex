defmodule BookMDWeb.ApiSpec.OperationHelpers do
  @moduledoc false

  alias BookMDWeb.Schemas
  alias OpenApiSpex.Operation

  @doc "Standard GET operation returning a schema."
  def get(summary, response_schema, operation_id) do
    %Operation{
      operationId: operation_id,
      summary: summary,
      responses: %{
        200 => Operation.response("Success", "application/json", response_schema),
        401 => error_response(),
        404 => error_response()
      }
    }
  end

  @doc "Authenticated GET with path and query parameters."
  def get_auth(summary, response_schema, operation_id, path_params \\ [], query_params \\ []) do
    %Operation{
      operationId: operation_id,
      summary: summary,
      security: [%{"bearerAuth" => []}],
      parameters: build_params(path_params, query_params),
      responses: %{
        200 => Operation.response("Success", "application/json", response_schema),
        401 => error_response(),
        404 => error_response()
      }
    }
  end

  @doc "POST returning a deferred response (202)."
  def post_deferred(summary, operation_id, request_schema \\ nil, path_params \\ []) do
    op = %Operation{
      operationId: operation_id,
      summary: summary,
      security: [%{"bearerAuth" => []}],
      parameters: build_params(path_params, []),
      responses: %{
        202 => Operation.response("Accepted", "application/json", Schemas.DeferredResponse),
        400 => error_response(),
        401 => error_response()
      }
    }

    if request_schema, do: %{op | requestBody: request_body(request_schema)}, else: op
  end

  @doc "Unauthenticated POST."
  def post_public(summary, request_schema, code, response_schema, operation_id) do
    %Operation{
      operationId: operation_id,
      summary: summary,
      requestBody: request_body(request_schema),
      responses: %{
        code => Operation.response("Success", "application/json", response_schema),
        400 => error_response()
      }
    }
  end

  @doc "POST with no request body, 200 response, no response body. Optional path params."
  def post_void(summary, operation_id, path_params \\ []) do
    %Operation{
      operationId: operation_id,
      summary: summary,
      security: [%{"bearerAuth" => []}],
      parameters: build_params(path_params, []),
      responses: %{
        200 => %OpenApiSpex.Response{description: "Success"},
        401 => error_response()
      }
    }
  end

  @doc "PATCH with request body, returns updated resource."
  def patch(summary, request_schema, response_schema, operation_id) do
    %Operation{
      operationId: operation_id,
      summary: summary,
      security: [%{"bearerAuth" => []}],
      requestBody: request_body(request_schema),
      responses: %{
        200 => Operation.response("Updated", "application/json", response_schema),
        400 => error_response(),
        401 => error_response()
      }
    }
  end

  # ── Query parameter helpers ─────────────────────────────────────

  def q_required(name, type, description \\ nil) do
    %OpenApiSpex.Parameter{
      name: name,
      in: :query,
      required: true,
      schema: %OpenApiSpex.Schema{type: type},
      description: description
    }
  end

  def q_optional(name, type, description \\ nil) do
    %OpenApiSpex.Parameter{
      name: name,
      in: :query,
      required: false,
      schema: %OpenApiSpex.Schema{type: type},
      description: description
    }
  end

  # ── Private ─────────────────────────────────────────────────────

  defp build_params(path_names, query_specs) do
    path =
      Enum.map(path_names, fn name ->
        Operation.parameter(String.to_atom(name), :path, :string, "The #{name} identifier")
      end)

    path ++ query_specs
  end

  defp request_body(schema) do
    Operation.request_body("Request", "application/json", schema)
  end

  defp error_response do
    Operation.response("Error", "application/json", Schemas.Error)
  end
end
