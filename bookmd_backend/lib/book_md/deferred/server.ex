defmodule BookMD.Deferred.Server do
  @moduledoc """
  GenServer that manages the 15-second deferral window for appointment events.

  On startup, scans for unexpired in-flight events and re-arms their timers.
  Handles `{:arm, event_id, expires_in_ms}` and `{:disarm, event_id}` calls.
  """
  use GenServer

  import Ecto.Query, warn: false
  alias BookMD.Appointments.AppointmentEvent
  alias BookMD.Deferred.Commit
  alias BookMD.Repo

  @table_name :book_md_deferred_timers

  # Client API

  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: __MODULE__)
  end

  @doc "Arms a timer for an event. Calls commit when it fires."
  @spec arm(integer(), integer()) :: :ok
  def arm(event_id, expires_in_ms) do
    GenServer.call(__MODULE__, {:arm, event_id, expires_in_ms})
  end

  @doc "Disarms a timer for an event (called on undo)."
  @spec disarm(integer()) :: :ok
  def disarm(event_id) do
    GenServer.call(__MODULE__, {:disarm, event_id})
  end

  # GenServer callbacks

  @impl true
  def init(_opts) do
    :ets.new(@table_name, [:set, :protected, :named_table, read_concurrency: true])

    # Recover unexpired in-flight events from the DB
    recover_inflight()

    {:ok, %{}}
  end

  @impl true
  def handle_call({:arm, event_id, expires_in_ms}, _from, state) do
    timer_ref = Process.send_after(self(), {:commit, event_id}, expires_in_ms)
    :ets.insert(@table_name, {event_id, timer_ref})
    {:reply, :ok, state}
  end

  @impl true
  def handle_call({:disarm, event_id}, _from, state) do
    case :ets.lookup(@table_name, event_id) do
      [{^event_id, timer_ref}] ->
        Process.cancel_timer(timer_ref)
        :ets.delete(@table_name, event_id)

      [] ->
        :ok
    end

    {:reply, :ok, state}
  end

  @impl true
  def handle_info({:commit, event_id}, state) do
    :ets.delete(@table_name, event_id)

    event = Repo.get(AppointmentEvent, event_id)

    if event && is_nil(event.committed_at_ns) && is_nil(event.undone_at_ns) do
      Commit.commit(event)
    end

    {:noreply, state}
  end

  # Private

  defp recover_inflight do
    defer_window_ms = Application.get_env(:book_md, :defer_window_ms, 15_000)
    now_ns = System.system_time(:nanosecond)

    Repo.all(
      from(ae in AppointmentEvent,
        where: is_nil(ae.committed_at_ns),
        where: is_nil(ae.undone_at_ns)
      )
    )
    |> Enum.each(fn event ->
      elapsed_ms = div(now_ns - event.timestamp_ns, 1_000_000)
      remaining_ms = max(0, defer_window_ms - elapsed_ms)

      if remaining_ms > 0 do
        timer_ref = Process.send_after(self(), {:commit, event.id}, remaining_ms)
        :ets.insert(@table_name, {event.id, timer_ref})
      else
        # Window already expired — commit immediately
        Commit.commit(event)
      end
    end)
  end
end
