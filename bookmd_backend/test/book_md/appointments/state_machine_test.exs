defmodule BookMD.Appointments.StateMachineTest do
  use ExUnit.Case, async: true

  alias BookMD.Appointments.StateMachine

  describe "transition/3" do
    test "patient creates appointment from nil" do
      assert StateMachine.transition(:create, nil, :patient) == {:ok, :pending_provider}
    end

    test "provider cannot create" do
      assert StateMachine.transition(:create, nil, :provider) == {:error, :invalid_transition}
    end

    test "provider confirms pending_provider" do
      assert StateMachine.transition(:confirm, :pending_provider, :provider) == {:ok, :confirmed}
    end

    test "patient cannot confirm pending_provider" do
      assert StateMachine.transition(:confirm, :pending_provider, :patient) ==
               {:error, :invalid_transition}
    end

    test "patient confirms pending_patient (reschedule acceptance)" do
      assert StateMachine.transition(:confirm, :pending_patient, :patient) == {:ok, :confirmed}
    end

    test "provider cannot confirm pending_patient" do
      assert StateMachine.transition(:confirm, :pending_patient, :provider) ==
               {:error, :invalid_transition}
    end

    test "provider reschedules from confirmed" do
      assert StateMachine.transition(:reschedule, :confirmed, :provider) ==
               {:ok, :pending_patient}
    end

    test "patient cannot reschedule" do
      assert StateMachine.transition(:reschedule, :confirmed, :patient) ==
               {:error, :invalid_transition}
    end

    test "patient cancels from pending_provider" do
      assert StateMachine.transition(:cancel, :pending_provider, :patient) == {:ok, :cancelled}
    end

    test "patient cancels from pending_patient" do
      assert StateMachine.transition(:cancel, :pending_patient, :patient) == {:ok, :cancelled}
    end

    test "patient cancels from confirmed" do
      assert StateMachine.transition(:cancel, :confirmed, :patient) == {:ok, :cancelled}
    end

    test "provider cannot cancel" do
      assert StateMachine.transition(:cancel, :confirmed, :provider) ==
               {:error, :invalid_transition}
    end

    test "cannot cancel from cancelled (terminal)" do
      assert StateMachine.transition(:cancel, :cancelled, :patient) ==
               {:error, :invalid_transition}
    end

    test "cannot reschedule from cancelled" do
      assert StateMachine.transition(:reschedule, :cancelled, :provider) ==
               {:error, :invalid_transition}
    end

    test "cannot confirm from cancelled" do
      assert StateMachine.transition(:confirm, :cancelled, :provider) ==
               {:error, :invalid_transition}
    end
  end

  describe "transition/3 edge cases" do
    test "reschedule from pending_provider goes to pending_patient" do
      assert StateMachine.transition(:reschedule, :pending_provider, :provider) ==
               {:ok, :pending_patient}
    end

    test "patient cannot reschedule" do
      assert StateMachine.transition(:reschedule, :confirmed, :patient) ==
               {:error, :invalid_transition}
    end
  end
end
