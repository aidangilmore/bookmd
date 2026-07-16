defmodule BookMDWeb.ErrorJSON do
  @moduledoc """
  Renders error responses for the JSON API.
  """

  def render("401.json", _assigns) do
    %{error: %{code: "UNAUTHORIZED", message: "Authentication required."}}
  end

  def render("403.json", _assigns) do
    %{error: %{code: "FORBIDDEN", message: "Access denied."}}
  end

  def render("404.json", _assigns) do
    %{error: %{code: "NOT_FOUND", message: "Resource not found."}}
  end

  def render("409.json", _assigns) do
    %{error: %{code: "CONFLICT", message: "Resource conflict."}}
  end

  def render("422.json", _assigns) do
    %{error: %{code: "VALIDATION_ERROR", message: "Validation failed."}}
  end

  def render("500.json", _assigns) do
    %{error: %{code: "INTERNAL_ERROR", message: "Internal server error."}}
  end

  def render(template, _assigns) do
    %{
      error: %{
        code: "INTERNAL_ERROR",
        message: Phoenix.Controller.status_message_from_template(template)
      }
    }
  end
end
