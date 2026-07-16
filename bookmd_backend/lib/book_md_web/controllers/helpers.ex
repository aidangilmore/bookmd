defmodule BookMDWeb.ControllerHelpers do
  @moduledoc """
  Shared helpers for controllers — ID decoding, error responses, pagination,
  param parsing, and deferred-event responses.
  """

  alias BookMD.Deferred.Server
  alias BookMD.ID.Encoder

  @doc """
  Decodes an external ID. Returns `{:ok, internal_id}` or
  `{:error, :invalid_id_format}`.
  """
  @spec decode_id(atom(), String.t()) :: {:ok, integer()} | {:error, :invalid_id_format}
  def decode_id(type, external_id) do
    case Encoder.decode(type, external_id) do
      {:ok, internal_id} -> {:ok, internal_id}
      {:error, :invalid_id_format} -> {:error, :invalid_id_format}
      {:error, _} -> {:error, :invalid_id_format}
    end
  end

  @doc """
  Standard error JSON response helper.
  """
  def error_json(conn, status, code, message) do
    conn
    |> Plug.Conn.put_status(status)
    |> Phoenix.Controller.json(%{error: %{code: code, message: message}})
  end

  @doc "Formats an Ecto changeset errors into a human-readable string."
  def format_changeset_errors(changeset) do
    Ecto.Changeset.traverse_errors(changeset, fn {msg, opts} ->
      Enum.reduce(opts, msg, fn {key, value}, acc ->
        String.replace(acc, "%{#{key}}", to_string(value))
      end)
    end)
    |> Enum.map_join("; ", fn {field, errors} -> "#{field}: #{Enum.join(errors, ", ")}" end)
  end

  @doc "Safely parses a string to an existing atom, returning nil on invalid input."
  def parse_atom(nil), do: nil

  def parse_atom(str) when is_binary(str) do
    atom = String.downcase(str) |> String.to_existing_atom()
    atom
  rescue
    ArgumentError -> nil
  end

  @doc "Safely parses a string or integer to integer, returning nil on invalid input."
  def parse_int(nil), do: nil
  def parse_int(int) when is_integer(int), do: int

  def parse_int(str) when is_binary(str) do
    case Integer.parse(str) do
      {int, ""} -> int
      _ -> nil
    end
  end

  @doc "Arms the deferred-server timer for an event."
  def arm_deferred(event) do
    defer_window_ms = Application.get_env(:book_md, :defer_window_ms, 15_000)
    Server.arm(event.id, defer_window_ms)
  end

  @doc "Builds the deferred-event response body."
  def deferred_response(event) do
    defer_window_ms = Application.get_env(:book_md, :defer_window_ms, 15_000)

    %{
      appointment_id: event.appointment_id && Encoder.encode(:appt, event.appointment_id),
      undo_window_expires_at_ns: event.timestamp_ns + defer_window_ms * 1_000_000
    }
  end
end
