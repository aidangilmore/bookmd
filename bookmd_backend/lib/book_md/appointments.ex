defmodule BookMD.Appointments do
  @moduledoc """
  Context module for appointment write operations: create, confirm, reschedule, cancel.

  Read operations are delegated to `BookMD.Appointments.AppointmentQueries`.
  Projection logic is in `BookMD.Appointments.Projection`.
  """

  import Ecto.Query, warn: false
  alias BookMD.Accounts.User

  alias BookMD.Appointments.{Appointment, AppointmentEvent, AppointmentQueries, ProviderConfig, StateMachine}

  alias BookMD.Deferred.{Commit, Server, Undo}
  alias BookMD.Repo

  # Re-export queries for convenience
  defdelegate list_appointments(user_id, opts), to: AppointmentQueries

  defdelegate get_appointment(appointment_id, user_id, projected),
    to: AppointmentQueries

  def list_availability(provider_id, start_s, end_s, opts \\ []),
    do: BookMD.Appointments.AppointmentQueries.list_availability(provider_id, start_s, end_s, opts)

  defdelegate get_provider_info(provider_id), to: AppointmentQueries

  # ── Commands ───────────────────────────────────────────────────

  @type create_error :: :invalid_time_range | :user_type_mismatch | :duration_out_of_range
  @type create_result ::
          {:ok, Appointment.t(), AppointmentEvent.t()}
          | {:error, create_error()}

  @doc """
  Creates an appointment. Patient only.

  The return type encodes all possible outcomes:
  - Success: the new appointment and its creation event
  - Validation error: time, type, or duration issues
  """
  @spec create_appointment(integer(), integer(), integer(), integer()) :: create_result()
  def create_appointment(patient_id, provider_id, start_s, end_s) do
    with :ok <- validate_times(start_s, end_s),
         :ok <- validate_future(start_s),
         :ok <- validate_actor_types(patient_id, provider_id),
         :ok <- validate_duration(provider_id, end_s - start_s) do
      do_create_appointment(patient_id, provider_id, start_s, end_s)
    end
  end

  @doc "Confirms an appointment."
  @spec confirm_appointment(integer(), User.t()) ::
          {:ok, Appointment.t(), AppointmentEvent.t()} | {:error, atom()}
  def confirm_appointment(appointment_id, actor) do
    with {:ok, appointment} <- get_appointment(appointment_id),
         {:ok, new_state} <-
           StateMachine.transition(:confirm, appointment.status, actor.user_type),
         :ok <- validate_actor_in_appointment(appointment, actor),
         :ok <- force_commit_inflight(appointment_id, actor) do
      do_write_event(appointment, :appointment_confirmed, actor, %{status: new_state})
    end
  end

  @doc "Reschedules an appointment. Provider only."
  @spec reschedule_appointment(integer(), integer(), integer(), User.t()) ::
          {:ok, Appointment.t(), AppointmentEvent.t()}
          | {:error, atom()}
  def reschedule_appointment(appointment_id, start_s, end_s, actor) do
    with {:ok, appointment} <- get_appointment(appointment_id),
         {:ok, :pending_patient} <-
           StateMachine.transition(:reschedule, appointment.status, actor.user_type),
         :ok <- validate_actor_in_appointment(appointment, actor),
         :ok <- validate_times(start_s, end_s),
         :ok <- validate_duration(appointment.provider_id, end_s - start_s) do
      case duplicate_inflight_reschedule?(appointment_id, start_s, end_s) do
        {:dup, existing_event} ->
          {:ok, appointment, existing_event}

        :no_dup ->
          cancel_inflight(appointment_id)

          do_write_event(appointment, :appointment_rescheduled, actor, %{
            status: :pending_patient,
            start_date_time_s: start_s,
            end_date_time_s: end_s
          })
      end
    end
  end

  @doc "Cancels an appointment. Patient only."
  @spec cancel_appointment(integer(), String.t() | nil, User.t()) ::
          {:ok, Appointment.t(), AppointmentEvent.t()} | {:error, atom()}
  def cancel_appointment(appointment_id, reason, actor) do
    with {:ok, appointment} <- get_appointment(appointment_id),
         {:ok, :cancelled} <- StateMachine.transition(:cancel, appointment.status, actor.user_type),
         :ok <- validate_actor_in_appointment(appointment, actor),
         :ok <- validate_cancellation_reason(reason),
         :ok <- force_commit_inflight(appointment_id, actor) do
      do_write_event(appointment, :appointment_cancelled, actor, %{
        status: :cancelled,
        cancellation_reason: reason
      })
    end
  end

  @doc """
  Undoes the latest in-flight (uncommitted) event for an appointment.
  Only the user who created the event can undo it.
  Returns `:ok` or `{:error, reason}`.
  """
  @spec undo_inflight(integer(), integer()) :: :ok | {:error, atom()}
  def undo_inflight(appointment_id, user_id) do
    event =
      Repo.one(
        from(ae in AppointmentEvent,
          where: ae.appointment_id == ^appointment_id,
          where: is_nil(ae.committed_at_ns),
          where: is_nil(ae.undone_at_ns),
          order_by: [desc: ae.id],
          limit: 1
        )
      )

    case event do
      nil ->
        {:error, :no_inflight_event}

      %{actor_id: aid} when aid == user_id ->
        Server.disarm(event.id)
        Undo.undo(event)

      _other ->
        {:error, :forbidden}
    end
  end

  # ── Private: Write ─────────────────────────────────────────────

  defp do_create_appointment(patient_id, provider_id, start_s, end_s) do
    now_ns = System.system_time(:nanosecond)

    Repo.transaction(fn ->
      {:ok, appointment} =
        %Appointment{}
        |> Ecto.Changeset.cast(
          %{
            status: :pending_provider,
            start_date_time_s: start_s,
            end_date_time_s: end_s,
            provider_id: provider_id,
            patient_id: patient_id
          },
          [:status, :start_date_time_s, :end_date_time_s, :provider_id, :patient_id]
        )
        |> Ecto.Changeset.put_change(:created_at_ns, now_ns)
        |> Ecto.Changeset.put_change(:updated_at_ns, now_ns)
        |> Repo.insert()

      create_fields = %{
        event_type: :appointment_created,
        timestamp_ns: now_ns,
        actor_id: patient_id,
        status: :pending_provider,
        start_date_time_s: start_s,
        end_date_time_s: end_s,
        provider_id: provider_id,
        patient_id: patient_id
      }

      permitted = [
        :event_type,
        :timestamp_ns,
        :actor_id,
        :status,
        :start_date_time_s,
        :end_date_time_s,
        :provider_id,
        :patient_id
      ]

      {:ok, event} =
        %AppointmentEvent{}
        |> Ecto.Changeset.cast(create_fields, permitted)
        |> Ecto.Changeset.put_change(:appointment_id, appointment.id)
        |> Repo.insert()

      {appointment, event}
    end)
    |> case do
      {:ok, {appointment, event}} -> {:ok, appointment, event}
      {:error, :rollback, cs, _} -> {:error, cs}
    end
  end

  defp do_write_event(appointment, event_type, actor, fields) do
    now_ns = System.system_time(:nanosecond)

    Repo.transaction(fn ->
      {:ok, event} =
        %AppointmentEvent{}
        |> Ecto.Changeset.cast(
          Map.merge(
            %{
              event_type: event_type,
              timestamp_ns: now_ns,
              actor_id: actor.id,
              provider_id: appointment.provider_id,
              patient_id: appointment.patient_id
            },
            fields
          ),
          [
            :event_type,
            :timestamp_ns,
            :actor_id,
            :provider_id,
            :patient_id,
            :status,
            :start_date_time_s,
            :end_date_time_s,
            :cancellation_reason
          ]
        )
        |> Ecto.Changeset.put_change(:appointment_id, appointment.id)
        |> Repo.insert()

      {appointment, event}
    end)
    |> case do
      {:ok, {appointment, event}} -> {:ok, appointment, event}
      {:error, :rollback, cs, _} -> {:error, cs}
    end
  end

  defp force_commit_inflight(appointment_id, actor) do
    event =
      Repo.one(
        from(ae in AppointmentEvent,
          where: ae.appointment_id == ^appointment_id,
          where: is_nil(ae.committed_at_ns),
          where: is_nil(ae.undone_at_ns)
        )
      )

    case event do
      nil ->
        :ok

      %{actor_id: aid} when aid == actor.id ->
        BookMD.Telemetry.force_commit(%{event_id: event.id, appointment_id: appointment_id})
        Commit.commit(event)

      _other ->
        {:error, :resource_contention}
    end
  end

  # ── Private: Data Access ────────────────────────────────────────

  defp get_appointment(id) do
    case Repo.get(Appointment, id) do
      nil -> {:error, :not_found}
      appointment -> {:ok, appointment}
    end
  end

  # ── Private: Validation ────────────────────────────────────────

  defp validate_times(start_s, end_s) when is_integer(start_s) and is_integer(end_s) do
    if start_s < end_s, do: :ok, else: {:error, :invalid_time_range}
  end

  defp validate_times(_start_s, _end_s), do: {:error, :invalid_time_range}

  defp validate_future(start_s) do
    now_s = System.system_time(:second)
    if start_s > now_s, do: :ok, else: {:error, :invalid_time_range}
  end

  defp validate_actor_types(patient_id, provider_id) do
    patient = Repo.get!(User, patient_id)
    provider = Repo.get!(User, provider_id)

    case {patient.user_type, provider.user_type} do
      {:patient, :provider} -> :ok
      _other -> {:error, :user_type_mismatch}
    end
  end

  defp validate_duration(provider_id, duration_s) do
    config = Repo.get_by(ProviderConfig, provider_id: provider_id)

    min_s =
      (config && config.min_appointment_duration_s) ||
        Application.get_env(:book_md, :default_min_appointment_duration_s, 300)

    max_s =
      (config && config.max_appointment_duration_s) ||
        Application.get_env(:book_md, :default_max_appointment_duration_s, 86_400)

    if duration_s >= min_s && duration_s <= max_s do
      :ok
    else
      {:error, :duration_out_of_range}
    end
  end

  defp validate_actor_in_appointment(%{provider_id: pid}, %{user_type: :provider, id: pid}), do: :ok
  defp validate_actor_in_appointment(%{patient_id: pid}, %{user_type: :patient, id: pid}), do: :ok
  defp validate_actor_in_appointment(_appointment, _actor), do: {:error, :forbidden}

  defp validate_cancellation_reason(nil), do: :ok

  defp validate_cancellation_reason(reason) when is_binary(reason) do
    if byte_size(reason) <= 1000 do
      :ok
    else
      {:error, :reason_too_long}
    end
  end

  defp duplicate_inflight_reschedule?(appointment_id, start_s, end_s) do
    existing =
      Repo.one(
        from(ae in AppointmentEvent,
          where: ae.appointment_id == ^appointment_id,
          where: ae.event_type == :appointment_rescheduled,
          where: is_nil(ae.committed_at_ns),
          where: is_nil(ae.undone_at_ns)
        )
      )

    if existing && existing.start_date_time_s == start_s && existing.end_date_time_s == end_s do
      {:dup, existing}
    else
      :no_dup
    end
  end

  # Undo any in-flight event for this appointment (reverts to committed state).
  defp cancel_inflight(appointment_id) do
    event =
      Repo.one(
        from(ae in AppointmentEvent,
          where: ae.appointment_id == ^appointment_id,
          where: is_nil(ae.committed_at_ns),
          where: is_nil(ae.undone_at_ns)
        )
      )

    if event do
      Undo.undo(event)
      Server.disarm(event.id)
    end

    :ok
  end
end
