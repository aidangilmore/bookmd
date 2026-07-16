defmodule BookMD.TelemetryLogger do
  @moduledoc """
  Attaches structured logging handlers to Telemetry events.

  Keeps logging concerns separate from the Telemetry module,
  which remains a pure event emitter.
  """
  require Logger

  @doc "Attaches all logging handlers. Called at application start."
  def attach do
    :telemetry.attach_many(
      "book_md-logger",
      [
        [:book_md, :appointment, :event_committed],
        [:book_md, :auth, :login],
        [:book_md, :auth, :failure],
        [:book_md, :deferred, :force_commit]
      ],
      &handle_event/4,
      nil
    )
  end

  @doc false
  defp handle_event([:book_md, :appointment, :event_committed], _measurements, metadata, _config) do
    Logger.info("Appointment event committed",
      event_type: metadata[:event_type],
      appointment_id: metadata[:appointment_id],
      actor_type: metadata[:actor_type]
    )
  end

  defp handle_event([:book_md, :auth, :login], _measurements, metadata, _config) do
    Logger.info("User login", user_id: metadata[:user_id], user_type: metadata[:user_type])
  end

  defp handle_event([:book_md, :auth, :failure], measurements, _metadata, _config) do
    Logger.warning("Auth failure: #{measurements.reason}")
  end

  defp handle_event([:book_md, :deferred, :force_commit], _measurements, metadata, _config) do
    Logger.info("Force-committing in-flight event", metadata)
  end
end
