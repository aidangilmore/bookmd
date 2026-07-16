defmodule BookMDWeb.AppointmentController do
  use BookMDWeb, :controller

  alias BookMD.Accounts.User
  alias BookMD.Appointments
  alias BookMD.ID.Encoder
  alias BookMD.Repo
  alias BookMDWeb.ApiSpec.OperationHelpers
  alias BookMDWeb.{ControllerHelpers, Schemas}

  # All appointment routes require authentication
  plug BookMDWeb.Plugs.Authenticate

  # ── GET /api/v1/appointments ───────────────────────────────────

  def open_api_operation(:index) do
    OperationHelpers.get_auth(
      "List appointments",
      Schemas.AppointmentList,
      "listAppointments",
      [],
      [
        OperationHelpers.q_optional(:status, :string, "Filter by status"),
        OperationHelpers.q_optional(:patient_id, :string, "Filter by patient (provider only)"),
        OperationHelpers.q_optional(:provider_id, :string, "Filter by provider (patient only)"),
        OperationHelpers.q_optional(:cursor, :string, "Pagination cursor"),
        OperationHelpers.q_optional(:limit, :integer, "Page size (max 100)"),
        OperationHelpers.q_optional(:projected, :boolean, "Show projected state (default true)")
      ]
    )
  end

  def open_api_operation(:show) do
    OperationHelpers.get_auth("Get appointment", Schemas.Appointment, "getAppointment", ~w(id), [
      OperationHelpers.q_optional(:projected, :boolean, "Show projected state (default true)")
    ])
  end

  def open_api_operation(:confirm),
    do: OperationHelpers.post_deferred("Confirm appointment", "confirmAppointment", nil, ~w(id))

  def open_api_operation(:cancel),
    do:
      OperationHelpers.post_deferred(
        "Cancel appointment",
        "cancelAppointment",
        Schemas.CancelAppointmentRequest,
        ~w(id)
      )

  def open_api_operation(:reschedule),
    do:
      OperationHelpers.post_deferred(
        "Reschedule appointment",
        "rescheduleAppointment",
        Schemas.RescheduleAppointmentRequest,
        ~w(id)
      )

  def open_api_operation(:undo),
    do: OperationHelpers.post_void("Undo deferred event", "undoAppointmentEvent", ~w(id))

  @doc """
  Lists appointments for the current user. Projected state by default.
  """
  def index(conn, params) do
    user_id = conn.assigns.current_user_id

    opts =
      [
        status: ControllerHelpers.parse_atom(params["status"]),
        cursor: params["cursor"],
        limit: ControllerHelpers.parse_int(params["limit"]),
        projected: params["projected"] != "false"
      ]
      |> Enum.reject(fn {_, v} -> is_nil(v) end)

    result = Appointments.list_appointments(user_id, opts)

    conn
    |> put_status(:ok)
    |> json(%{
      data: result.data,
      pagination: %{
        next_cursor: result.next_cursor,
        has_more: result.has_more,
        limit: result.limit
      }
    })
  end

  # ── GET /api/v1/appointments/:id ───────────────────────────────

  @doc """
  Gets a single appointment. Projected state by default.
  """
  def show(conn, %{"id" => id}) do
    user_id = conn.assigns.current_user_id

    with {:ok, internal_id} <- Encoder.decode(:appt, id),
         appointment when not is_nil(appointment) <-
           Appointments.get_appointment(internal_id, user_id, conn.params["projected"] != "false") do
      conn |> put_status(:ok) |> json(appointment)
    else
      nil ->
        conn
        |> put_status(:not_found)
        |> json(%{error: %{code: "APPOINTMENT_NOT_FOUND", message: "Appointment not found."}})

      {:error, _} ->
        conn
        |> put_status(:not_found)
        |> json(%{error: %{code: "APPOINTMENT_NOT_FOUND", message: "Appointment not found."}})
    end
  end

  # ── POST /api/v1/appointments/:id/confirm ──────────────────────

  @doc """
  Confirms an appointment. Deferred 15s window.
  """
  def confirm(conn, %{"id" => id}) do
    user = Repo.get!(User, conn.assigns.current_user_id)

    with {:ok, internal_id} <- Encoder.decode(:appt, id),
         {:ok, _appointment, event} <- Appointments.confirm_appointment(internal_id, user) do
      ControllerHelpers.arm_deferred(event)

      conn
      |> put_status(:accepted)
      |> json(ControllerHelpers.deferred_response(event))
    else
      {:error, reason} -> error_response(conn, reason)
    end
  end

  # ── POST /api/v1/appointments/:id/cancel ───────────────────────

  @doc """
  Cancels an appointment. Deferred 15s window. Patient only.
  """
  def cancel(conn, %{"id" => id} = params) do
    user = Repo.get!(User, conn.assigns.current_user_id)

    with {:ok, internal_id} <- Encoder.decode(:appt, id),
         {:ok, _appointment, event} <-
           Appointments.cancel_appointment(internal_id, params["reason"], user) do
      ControllerHelpers.arm_deferred(event)

      conn
      |> put_status(:accepted)
      |> json(ControllerHelpers.deferred_response(event))
    else
      {:error, reason} -> error_response(conn, reason)
    end
  end

  # ── POST /api/v1/appointments/:id/reschedule ───────────────────

  @doc """
  Reschedules an appointment. Deferred 15s window. Provider only.
  """
  def reschedule(conn, %{"id" => id} = params) do
    user = Repo.get!(User, conn.assigns.current_user_id)

    start_s = ControllerHelpers.parse_int(params["start_date_time_s"])
    end_s = ControllerHelpers.parse_int(params["end_date_time_s"])

    with {:ok, internal_id} <- Encoder.decode(:appt, id),
         {:ok, _appointment, event} <-
           Appointments.reschedule_appointment(internal_id, start_s, end_s, user) do
      ControllerHelpers.arm_deferred(event)

      conn
      |> put_status(:accepted)
      |> json(ControllerHelpers.deferred_response(event))
    else
      {:error, reason} -> error_response(conn, reason)
    end
  end

  # ── POST /api/v1/appointments/:id/undo ─────────────────────────

  @doc """
  Undoes the latest in-flight event for an appointment.
  Only the user who created the event can undo it.
  """
  def undo(conn, %{"id" => id}) do
    user_id = conn.assigns.current_user_id

    with {:ok, internal_id} <- Encoder.decode(:appt, id),
         :ok <- Appointments.undo_inflight(internal_id, user_id) do
      conn |> put_status(:ok) |> json(%{appointment_id: id, undone: true})
    else
      {:error, :no_inflight_event} ->
        conn
        |> put_status(:not_found)
        |> json(%{error: %{code: "NO_INFLIGHT_EVENT", message: "No in-flight event to undo."}})

      {:error, :already_committed} ->
        conn
        |> put_status(:conflict)
        |> json(%{
          error: %{
            code: "DEFERRED_EVENT_COMMITTED",
            message: "Event has already committed and cannot be undone."
          }
        })

      {:error, :already_undone} ->
        conn
        |> put_status(:conflict)
        |> json(%{
          error: %{code: "EVENT_ALREADY_UNDONE", message: "Event has already been undone."}
        })

      {:error, :forbidden} ->
        conn
        |> put_status(:forbidden)
        |> json(%{
          error: %{code: "FORBIDDEN", message: "You can only undo your own actions."}
        })

      {:error, _} ->
        conn
        |> put_status(:not_found)
        |> json(%{error: %{code: "APPOINTMENT_NOT_FOUND", message: "Appointment not found."}})
    end
  end

  # ── Helpers ────────────────────────────────────────────────────

  defp error_response(conn, reason) when is_atom(reason) do
    {status, code, message} = error_info(reason)

    conn
    |> put_status(status)
    |> json(%{error: %{code: code, message: message}})
  end

  defp error_info(:invalid_transition),
    do:
      {409, "INVALID_STATE_TRANSITION",
       "This action is not valid for the current appointment state."}

  defp error_info(:forbidden),
    do: {403, "FORBIDDEN", "You do not have permission to perform this action."}

  defp error_info(:user_type_mismatch),
    do: {403, "USER_TYPE_MISMATCH", "This action requires a different user type."}

  defp error_info(:invalid_time_range),
    do: {400, "INVALID_TIME_RANGE", "End time must be after start time and in the future."}

  defp error_info(:duration_out_of_range),
    do: {400, "DURATION_OUT_OF_RANGE", "Appointment duration is outside the allowed range."}

  defp error_info(:not_found),
    do: {404, "APPOINTMENT_NOT_FOUND", "Appointment not found."}

  defp error_info(:resource_contention),
    do:
      {409, "RESOURCE_CONTENTION",
       "Another user has a pending action on this appointment. Please try again."}

  defp error_info(:reason_too_long),
    do: {400, "REASON_TOO_LONG", "Cancellation reason must be 1000 characters or fewer."}
end
