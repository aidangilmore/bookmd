defmodule BookMD.DeferredTest do
  use BookMD.DataCase

  alias BookMD.Appointments
  alias BookMD.Appointments.Appointment
  alias BookMD.Deferred.{Commit, Undo}

  setup do
    patient = create_patient!()
    provider = create_provider!()
    t1 = future_time()
    {:ok, appt, event} = Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)
    %{appointment: appt, event: event, patient: patient, provider: provider}
  end

  describe "commit/1" do
    test "commits an event and updates the materialized row", ctx do
      Commit.commit(ctx.event)

      updated = Repo.get!(Appointment, ctx.appointment.id)
      # Create events make the appointment visible (updated_at_ns was set)
      assert updated.updated_at_ns > 0

      event = Repo.get!(BookMD.Appointments.AppointmentEvent, ctx.event.id)
      assert event.committed_at_ns != nil
      assert event.undone_at_ns == nil
    end

    test "is idempotent — second commit is a no-op", ctx do
      Commit.commit(ctx.event)
      Commit.commit(ctx.event)
      # Should not crash
    end
  end

  describe "undo/1" do
    test "undoes a create event (deletes appointment)", ctx do
      Undo.undo(ctx.event)

      assert Repo.get(Appointment, ctx.appointment.id) == nil

      event = Repo.get!(BookMD.Appointments.AppointmentEvent, ctx.event.id)
      assert event.undone_at_ns != nil
      assert event.committed_at_ns == nil
    end

    test "cannot undo after commit", ctx do
      Commit.commit(ctx.event)

      assert {:error, :already_committed} = Undo.undo(ctx.event)
    end

    test "cannot undo twice", ctx do
      Undo.undo(ctx.event)
      assert {:error, :already_undone} = Undo.undo(ctx.event)
    end
  end

  describe "force-commit" do
    test "returns resource_contention when in-flight event belongs to another user", ctx do
      # Patient creates an appointment (event is in-flight, actor = patient)
      # Provider tries to confirm — should reject with resource_contention
      appointment = Repo.get!(Appointment, ctx.appointment.id)

      assert {:error, :resource_contention} =
               Appointments.confirm_appointment(appointment.id, ctx.provider)
    end

    test "after in-flight event is committed, new events can be created", ctx do
      # Commit the patient's create event first (simulating deferred timer)
      Commit.commit(ctx.event)

      appointment = Repo.get!(Appointment, ctx.appointment.id)

      {:ok, _appt, confirm_event} = Appointments.confirm_appointment(appointment.id, ctx.provider)

      # The original create event should still be committed
      create_event = Repo.get!(BookMD.Appointments.AppointmentEvent, ctx.event.id)
      assert create_event.committed_at_ns != nil

      # The confirm event should be uncommitted (deferred)
      assert is_nil(confirm_event.committed_at_ns)
    end
  end
end
