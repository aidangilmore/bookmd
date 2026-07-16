defmodule BookMD.Appointments.StateMachine do
  @moduledoc """
  Pure functions for the appointment state machine.

      PENDING_PROVIDER ──► CONFIRMED ──► CANCELLED
            │                   ▲          ▲
            │                   │          │
            └──► PENDING_PATIENT┘──────────┘
  """

  @type state :: :pending_provider | :pending_patient | :confirmed | :cancelled
  @type action :: :create | :confirm | :reschedule | :cancel
  @type user_type :: :patient | :provider
  @type cancellable :: :pending_provider | :pending_patient | :confirmed

  @doc """
  Returns the valid transition from `current_state` for `action` by `actor_type`.

  The return type is a discriminated union — dialyzer can check that
  callers handle both the `:ok` and `:error` branches exhaustively.
  """
  @spec transition(action(), state() | nil, user_type()) ::
          {:ok, state()} | {:error, :invalid_transition | :unauthorized}
  def transition(action, current_state, actor_type)

  def transition(:create, nil, :patient),
    do: {:ok, :pending_provider}

  def transition(:confirm, :pending_provider, :provider),
    do: {:ok, :confirmed}

  def transition(:confirm, :pending_patient, :patient),
    do: {:ok, :confirmed}

  def transition(:reschedule, :pending_provider, :provider),
    do: {:ok, :pending_patient}

  def transition(:reschedule, :confirmed, :provider),
    do: {:ok, :pending_patient}

  def transition(:cancel, state, :patient)
      when state in [:pending_provider, :pending_patient, :confirmed],
      do: {:ok, :cancelled}

  def transition(_action, _state, _actor),
    do: {:error, :invalid_transition}
end
