defmodule BookMDWeb.ProviderController do
  use BookMDWeb, :controller

  alias BookMD.Appointments
  alias BookMD.ID.Encoder
  alias BookMDWeb.ApiSpec.OperationHelpers
  alias BookMDWeb.{ControllerHelpers, Schemas}

  plug BookMDWeb.Plugs.Authenticate

  def open_api_operation(:create_appointment),
    do:
      OperationHelpers.post_deferred(
        "Create appointment",
        "createAppointment",
        Schemas.CreateAppointmentRequest,
        ~w(provider_id)
      )

  def open_api_operation(:availability) do
    OperationHelpers.get_auth(
      "List provider availability",
      Schemas.AvailabilityList,
      "listProviderAvailability",
      ~w(provider_id),
      [
        OperationHelpers.q_required(
          :start_date_time_s,
          :integer,
          "Window start (seconds since epoch)"
        ),
        OperationHelpers.q_required(
          :end_date_time_s,
          :integer,
          "Window end (seconds since epoch)"
        ),
        OperationHelpers.q_optional(:cursor, :string, "Pagination cursor"),
        OperationHelpers.q_optional(:limit, :integer, "Page size (max 100)")
      ]
    )
  end

  def open_api_operation(:show),
    do:
      OperationHelpers.get_auth("Get provider info", Schemas.ProviderInfo, "getProvider", ~w(id))

  @doc """
  POST /api/v1/providers/:provider_id/appointments — Create an appointment (patient only).
  """
  def create_appointment(conn, %{"provider_id" => provider_id} = params) do
    patient_id = conn.assigns.current_user_id

    {status, body} =
      BookMD.Idempotency.with_optional_key(conn.assigns[:idempotency_key], fn ->
        with {:ok, pid} <- Encoder.decode(:usr, provider_id),
             start_s when is_integer(start_s) <- params["start_date_time_s"],
             end_s when is_integer(end_s) <- params["end_date_time_s"],
             {:ok, _appointment, event} <-
               Appointments.create_appointment(patient_id, pid, start_s, end_s) do
          ControllerHelpers.arm_deferred(event)

          {202, ControllerHelpers.deferred_response(event)}
        else
          {:error, reason} when is_atom(reason) ->
            {status, code, message} = create_error_info(reason)
            {status, %{error: %{code: code, message: message}}}

          {:error, _} ->
            {400, %{error: %{code: "VALIDATION_ERROR", message: "Invalid request."}}}

          _ ->
            {400,
             %{
               error: %{
                 code: "VALIDATION_ERROR",
                 message: "start_date_time_s and end_date_time_s are required (integer)."
               }
             }}
        end
      end)

    conn |> put_status(status) |> json(body)
  end

  @doc """
  GET /api/v1/providers/:provider_id/availability — List occupied time slots.

  Includes CONFIRMED appointments from any patient plus the requesting
  patient's own PENDING_PROVIDER appointments.
  """
  def availability(conn, %{"provider_id" => provider_id} = params) do
    case Encoder.decode(:usr, provider_id) do
      {:ok, pid} ->
        do_availability(conn, pid, params, conn.assigns[:current_user_id])

      {:error, _} ->
        conn
        |> put_status(:not_found)
        |> json(%{error: %{code: "USER_NOT_FOUND", message: "Provider not found."}})
    end
  end

  defp do_availability(conn, pid, params, user_id) do
    start_s = ControllerHelpers.parse_int(params["start_date_time_s"])
    end_s = ControllerHelpers.parse_int(params["end_date_time_s"])

    if is_nil(start_s) || is_nil(end_s) do
      conn
      |> put_status(:bad_request)
      |> json(%{
        error: %{
          code: "VALIDATION_ERROR",
          message: "start_date_time_s and end_date_time_s are required."
        }
      })
    else
      result =
        Appointments.list_availability(pid, start_s, end_s,
          cursor: params["cursor"],
          limit: ControllerHelpers.parse_int(params["limit"]),
          patient_id: user_id
        )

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
  end

  @doc """
  GET /api/v1/providers/:id — Get a provider's public info.
  """
  def show(conn, %{"id" => id}) do
    case Encoder.decode(:usr, id) do
      {:ok, pid} ->
        info = Appointments.get_provider_info(pid)
        conn |> put_status(:ok) |> json(info)

      {:error, _} ->
        conn
        |> put_status(:not_found)
        |> json(%{error: %{code: "USER_NOT_FOUND", message: "Provider not found."}})
    end
  end

  defp create_error_info(:invalid_time_range),
    do: {400, "INVALID_TIME_RANGE", "End time must be after start time and in the future."}

  defp create_error_info(:user_type_mismatch),
    do: {403, "USER_TYPE_MISMATCH", "Both patient and provider must have correct types."}

  defp create_error_info(:duration_out_of_range),
    do: {400, "DURATION_OUT_OF_RANGE", "Appointment duration is outside the allowed range."}
end
