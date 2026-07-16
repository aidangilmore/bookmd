defmodule BookMD.Deferred.Commit do
  @moduledoc """
  Atomically commits a deferred appointment event.

  Sets CommittedAtNs on the event and updates the materialized Appointment row
  in a single transaction.
  """

  import Ecto.Query, warn: false
  alias BookMD.Accounts.User
  alias BookMD.Appointments.{Appointment, AppointmentEvent}
  alias BookMD.Repo

  @doc """
  Commits an event if it hasn't been committed or undone.
  The UPDATE WHERE clause ensures exactly one of commit/undo wins.
  """
  @spec commit(AppointmentEvent.t()) :: :ok | {:error, term()}
  def commit(event) do
    now_ns = System.system_time(:nanosecond)

    result =
      Repo.transaction(fn ->
        {rows, _} =
          Repo.update_all(
            from(ae in AppointmentEvent,
              where: ae.id == ^event.id,
              where: is_nil(ae.committed_at_ns),
              where: is_nil(ae.undone_at_ns)
            ),
            set: [committed_at_ns: now_ns]
          )

        if rows == 1 do
          apply_to_appointment(event, now_ns)
          :committed
        else
          :already_handled
        end
      end)

    case result do
      {:ok, :committed} ->
        actor = Repo.get(User, event.actor_id)

        BookMD.Telemetry.appointment_event_committed(%{
          event_type: event.event_type,
          appointment_id: event.appointment_id,
          event_id: event.id,
          actor_type: actor && actor.user_type,
          actor_id: event.actor_id
        })

        :ok

      {:ok, :already_handled} ->
        :ok

      {:error, reason} ->
        {:error, reason}
    end
  end

  # ── Materialized row updates ───────────────────────────────────

  defp apply_to_appointment(event, now_ns) do
    case event.event_type do
      :appointment_created ->
        # Appointment row already exists with correct data; just mark updated
        Repo.update_all(
          from(a in Appointment, where: a.id == ^event.appointment_id),
          set: [updated_at_ns: now_ns]
        )

      :appointment_confirmed ->
        Repo.update_all(
          from(a in Appointment, where: a.id == ^event.appointment_id),
          set: [status: :confirmed, updated_at_ns: now_ns]
        )

      :appointment_rescheduled ->
        Repo.update_all(
          from(a in Appointment, where: a.id == ^event.appointment_id),
          set: [
            status: :pending_patient,
            start_date_time_s: event.start_date_time_s,
            end_date_time_s: event.end_date_time_s,
            updated_at_ns: now_ns
          ]
        )

      :appointment_cancelled ->
        Repo.update_all(
          from(a in Appointment, where: a.id == ^event.appointment_id),
          set: [
            status: :cancelled,
            cancellation_reason: event.cancellation_reason,
            updated_at_ns: now_ns
          ]
        )
    end
  end
end
