defmodule BookMD.Telemetry do
  @moduledoc """
  Application telemetry events. Emits `[:book_md, ...]` events for key operations.

  Attach handlers for metrics (Prometheus, StatsD), structured logging,
  or error tracking. No side effects in this module — it only emits events.
  """

  # ── Event emitters ─────────────────────────────────────────────

  @doc "Emitted when an appointment event commits."
  def appointment_event_committed(metadata) do
    emit([:book_md, :appointment, :event_committed], %{}, metadata)
  end

  @doc "Emitted on user login."
  def user_login(metadata) do
    emit([:book_md, :auth, :login], %{}, metadata)
  end

  @doc "Emitted on authentication failure."
  def auth_failure(reason) do
    emit([:book_md, :auth, :failure], %{reason: reason}, %{})
  end

  @doc "Emitted on force-commit of an in-flight event."
  def force_commit(metadata) do
    emit([:book_md, :deferred, :force_commit], %{}, metadata)
  end

  # ── Private ────────────────────────────────────────────────────

  defp emit(event, measurements, metadata) do
    :telemetry.execute(event, measurements, metadata)
  end
end
