defmodule BookMD.Appointments.Projection do
  @moduledoc """
  Computes the projected (in-flight) state for appointments.

  When an appointment has an uncommitted event owned by the requesting user,
  the projected state shows what the appointment will look like after commit.
  This prevents the confusing UX of seeing stale data after taking an action.
  """

  import Ecto.Query, warn: false
  alias BookMD.Appointments.{Appointment, AppointmentEvent}
  alias BookMD.ID.Encoder
  alias BookMD.Repo

  @doc """
  Returns the projected state for an appointment from the perspective of `user_id`.

  If the user has an in-flight event on this appointment, the returned map
  reflects the post-commit state with `in_flight_event` metadata. Otherwise,
  the committed state is returned.
  """
  @spec project(Appointment.t(), integer()) :: map()
  def project(appointment, user_id) do
    in_flight =
      Repo.one(
        from(ae in AppointmentEvent,
          where: ae.appointment_id == ^appointment.id,
          where: is_nil(ae.committed_at_ns),
          where: is_nil(ae.undone_at_ns),
          where: ae.patient_id == ^user_id or ae.provider_id == ^user_id,
          order_by: [desc: ae.id],
          limit: 1
        )
      )

    base = to_map(appointment)

    if in_flight do
      projected = %{
        status: format_status(in_flight.status) || base.status,
        start_date_time_s: in_flight.start_date_time_s || base.start_date_time_s,
        end_date_time_s: in_flight.end_date_time_s || base.end_date_time_s,
        cancellation_reason: in_flight.cancellation_reason || base.cancellation_reason
      }

      Map.merge(base, projected)
      |> Map.put(:in_flight_event, %{
        event_type: in_flight.event_type |> Atom.to_string() |> String.upcase(),
        projected: true,
        undo_window_expires_at_ns:
          in_flight.timestamp_ns +
            Application.get_env(:book_md, :defer_window_ms, 15_000) * 1_000_000
      })
    else
      Map.put(base, :in_flight_event, nil)
    end
  end

  @doc """
  Converts an appointment to a plain map with external IDs.
  Does NOT include projection — use `project/2` for that.
  """
  @spec to_map(Appointment.t()) :: map()
  def to_map(appointment) do
    %{
      id: Encoder.encode(:appt, appointment.id),
      status: format_status(appointment.status),
      start_date_time_s: appointment.start_date_time_s,
      end_date_time_s: appointment.end_date_time_s,
      provider_id: Encoder.encode(:usr, appointment.provider_id),
      patient_id: Encoder.encode(:usr, appointment.patient_id),
      cancellation_reason: appointment.cancellation_reason,
      created_at_ns: appointment.created_at_ns,
      updated_at_ns: appointment.updated_at_ns
    }
  end

  defp format_status(nil), do: nil

  defp format_status(status) when is_atom(status),
    do: status |> Atom.to_string() |> String.upcase()
end
