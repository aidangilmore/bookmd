defmodule BookMD.Deferred.Undo do
  @moduledoc """
  Atomically undoes a deferred appointment event.

  Sets UndoneAtNs on the event in a single transaction.
  Reverts the materialized row only for CREATE events (deletes the appointment).

  For all other event types (confirm, reschedule, cancel), the materialized
  Appointment row was never updated (the commit never happened), so no revert
  is needed — the row is already in the correct pre-event state.
  """

  import Ecto.Query, warn: false
  alias BookMD.Appointments.{Appointment, AppointmentEvent}
  alias BookMD.Repo

  @doc """
  Undoes an event if it hasn't been committed or already undone.
  Returns :ok, {:error, :already_committed}, or {:error, :already_undone}.
  """
  @spec undo(AppointmentEvent.t()) :: :ok | {:error, :already_committed | :already_undone}
  def undo(event) do
    now_ns = System.system_time(:nanosecond)

    result =
      Repo.transaction(fn ->
        case claim_event(event, now_ns) do
          :claimed ->
            revert_if_create(event)

          :already_handled ->
            rollback_for_existing(event)
        end
      end)

    case result do
      {:ok, _} -> :ok
      {:error, reason} -> {:error, reason}
    end
  end

  defp claim_event(event, now_ns) do
    {rows, _} =
      Repo.update_all(
        from(ae in AppointmentEvent,
          where: ae.id == ^event.id,
          where: is_nil(ae.committed_at_ns),
          where: is_nil(ae.undone_at_ns)
        ),
        set: [undone_at_ns: now_ns]
      )

    if rows == 1, do: :claimed, else: :already_handled
  end

  defp revert_if_create(event) do
    case event.event_type do
      :appointment_created ->
        # Null out FK on the event (the event stays for audit)
        Repo.update_all(
          from(ae in AppointmentEvent, where: ae.appointment_id == ^event.appointment_id),
          set: [appointment_id: nil]
        )

        # Now safe to delete the appointment
        Repo.delete_all(from(a in Appointment, where: a.id == ^event.appointment_id))

      _other ->
        :ok
    end
  end

  defp rollback_for_existing(event) do
    updated = Repo.get!(AppointmentEvent, event.id)
    reason = if updated.undone_at_ns, do: :already_undone, else: :already_committed
    Repo.rollback(reason)
  end
end
