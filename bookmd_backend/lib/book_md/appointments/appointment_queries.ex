defmodule BookMD.Appointments.AppointmentQueries do
  @moduledoc """
  Read-only queries for appointments: list, get, availability, provider info.
  Separated from command operations for clarity.
  """

  import Ecto.Query, warn: false
  alias BookMD.Accounts.User
  alias BookMD.Appointments.{Appointment, AppointmentEvent, Projection, ProviderConfig}
  alias BookMD.ID.Encoder
  alias BookMD.Repo

  @doc """
  Lists appointments visible to a user (as patient or provider).
  Only returns appointments with committed creation events.
  """
  @spec list_appointments(integer(), keyword()) :: %{
          data: [map()],
          next_cursor: String.t() | nil,
          has_more: boolean(),
          limit: integer()
        }
  def list_appointments(user_id, opts \\ []) do
    limit = Keyword.get(opts, :limit, 20) |> min(100)

    base = build_list_query(user_id, opts)

    results = base |> limit(^limit + 1) |> Repo.all()
    has_more = length(results) > limit
    data = if has_more, do: Enum.take(results, limit), else: results

    projected? = Keyword.get(opts, :projected, true)
    data = apply_projection(data, user_id, projected?)

    next_cursor =
      if has_more, do: Encoder.encode(:appt, List.last(data).id)

    %{data: data, next_cursor: next_cursor, has_more: has_more, limit: limit}
  end

  defp build_list_query(user_id, opts) do
    base =
      from(a in Appointment,
        join: ae in AppointmentEvent,
        on: ae.appointment_id == a.id,
        where: ae.event_type == :appointment_created,
        where: not is_nil(ae.committed_at_ns),
        where: a.patient_id == ^user_id or a.provider_id == ^user_id,
        order_by: [asc: a.id]
      )

    base = apply_status_filter(base, Keyword.get(opts, :status))

    base =
      apply_party_filter(base, Keyword.get(opts, :patient_id), Keyword.get(opts, :provider_id))

    apply_cursor(base, Keyword.get(opts, :cursor))
  end

  defp apply_status_filter(query, nil), do: query
  defp apply_status_filter(query, status), do: from(a in query, where: a.status == ^status)

  defp apply_party_filter(query, nil, nil), do: query

  defp apply_party_filter(query, patient_id, nil) do
    {:ok, id} = Encoder.decode(:usr, patient_id)
    from(a in query, where: a.patient_id == ^id)
  end

  defp apply_party_filter(query, nil, provider_id) do
    {:ok, id} = Encoder.decode(:usr, provider_id)
    from(a in query, where: a.provider_id == ^id)
  end

  defp apply_cursor(query, nil), do: query

  defp apply_cursor(query, cursor) do
    {:ok, cursor_id} = Encoder.decode(:appt, cursor)
    from(a in query, where: a.id > ^cursor_id)
  end

  defp apply_projection(data, user_id, true),
    do: Enum.map(data, &Projection.project(&1, user_id))

  defp apply_projection(data, _user_id, false),
    do: Enum.map(data, &Projection.to_map/1)

  @doc """
  Gets a single appointment visible to a user. Returns projected state by default.
  """
  @spec get_appointment(integer(), integer(), boolean()) :: map() | nil
  def get_appointment(appointment_id, user_id, projected \\ true) do
    a =
      from(a in Appointment,
        join: ae in AppointmentEvent,
        on: ae.appointment_id == a.id,
        where: ae.event_type == :appointment_created,
        where: not is_nil(ae.committed_at_ns),
        where: a.id == ^appointment_id,
        where: a.patient_id == ^user_id or a.provider_id == ^user_id
      )
      |> Repo.one()

    case a do
      nil -> nil
      a -> if projected, do: Projection.project(a, user_id), else: Projection.to_map(a)
    end
  end

  @doc """
  Lists a provider's occupied time slots in a window.

  Always includes CONFIRMED appointments. When `patient_id` is provided,
  also includes that patient's own PENDING_PROVIDER appointments so they
  see their requested slots as blocked.
  """
  @spec list_availability(integer(), integer(), integer(), keyword()) :: %{
          data: [map()],
          next_cursor: String.t() | nil,
          has_more: boolean(),
          limit: integer()
        }
  def list_availability(provider_id, start_s, end_s, opts \\ []) do
    cursor = Keyword.get(opts, :cursor)
    limit = Keyword.get(opts, :limit, 20) |> min(100)
    patient_id = Keyword.get(opts, :patient_id)

    visible_statuses =
      case patient_id do
        nil -> [:confirmed]
        _pid -> [:confirmed, :pending_provider]
      end

    query =
      from(a in Appointment,
        where: a.provider_id == ^provider_id,
        where: a.status in ^visible_statuses,
        where: a.start_date_time_s < ^end_s,
        where: a.end_date_time_s > ^start_s,
        order_by: [asc: a.start_date_time_s]
      )

    query =
      case patient_id do
        nil -> query
        pid -> from(a in query, where: a.status == :confirmed or a.patient_id == ^pid)
      end

    query =
      case cursor do
        nil -> query
        cursor ->
          {:ok, cursor_id} = Encoder.decode(:appt, cursor)
          from(a in query, where: a.id > ^cursor_id)
      end

    results = query |> limit(^limit + 1) |> Repo.all()
    has_more = length(results) > limit
    data = if has_more, do: Enum.take(results, limit), else: results

    slots =
      Enum.map(data, fn a ->
        %{
          appointment_id: Encoder.encode(:appt, a.id),
          start_date_time_s: a.start_date_time_s,
          end_date_time_s: a.end_date_time_s
        }
      end)

    next_cursor =
      if has_more, do: Encoder.encode(:appt, List.last(data).id)

    %{data: slots, next_cursor: next_cursor, has_more: has_more, limit: limit}
  end

  @doc "Gets provider public info including duration config."
  @spec get_provider_info(integer()) :: map()
  def get_provider_info(provider_id) do
    provider = Repo.get!(User, provider_id)
    config = Repo.get_by(ProviderConfig, provider_id: provider_id)

    defaults = %{
      min_appointment_duration_s:
        Application.get_env(:book_md, :default_min_appointment_duration_s, 300),
      max_appointment_duration_s:
        Application.get_env(:book_md, :default_max_appointment_duration_s, 86_400)
    }

    config_map =
      if config do
        %{
          min_appointment_duration_s:
            config.min_appointment_duration_s || defaults.min_appointment_duration_s,
          max_appointment_duration_s:
            config.max_appointment_duration_s || defaults.max_appointment_duration_s
        }
      else
        defaults
      end

    %{
      id: Encoder.encode(:usr, provider.id),
      first_name: provider.first_name,
      last_name: provider.last_name,
      timezone: provider.timezone,
      organization_id:
        provider.organization_id &&
          Encoder.encode(:org, provider.organization_id)
    }
    |> Map.merge(config_map)
  end
end
