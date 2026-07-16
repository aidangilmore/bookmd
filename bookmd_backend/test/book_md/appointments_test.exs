defmodule BookMD.AppointmentsTest do
  use BookMD.DataCase

  alias BookMD.Appointments
  alias BookMD.Appointments.Appointment

  describe "create_appointment/4" do
    setup do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time(24)
      t2 = t1 + 3600
      %{patient: patient, provider: provider, start_s: t1, end_s: t2}
    end

    test "creates an appointment in pending_provider state", ctx do
      {:ok, appt, event} =
        Appointments.create_appointment(ctx.patient.id, ctx.provider.id, ctx.start_s, ctx.end_s)

      assert appt.status == :pending_provider
      assert appt.patient_id == ctx.patient.id
      assert appt.provider_id == ctx.provider.id
      assert event.event_type == :appointment_created
      assert is_nil(event.committed_at_ns)
    end

    test "rejects end before start", ctx do
      assert {:error, :invalid_time_range} =
               Appointments.create_appointment(
                 ctx.patient.id,
                 ctx.provider.id,
                 ctx.end_s,
                 ctx.start_s
               )
    end

    test "rejects past start time" do
      patient = create_patient!()
      provider = create_provider!()
      past = System.system_time(:second) - 3600

      assert {:error, :invalid_time_range} =
               Appointments.create_appointment(patient.id, provider.id, past, past + 3600)
    end

    test "rejects wrong user types" do
      p1 = create_patient!()
      p2 = create_patient!()
      t1 = future_time()

      assert {:error, :user_type_mismatch} =
               Appointments.create_appointment(p1.id, p2.id, t1, t1 + 3600)
    end
  end

  describe "confirm_appointment/2" do
    setup do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()
      {:ok, appt, event} = Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)
      commit_event!(event)
      %{appointment: appt, provider: provider, patient: patient}
    end

    test "provider confirms pending_provider appointment", ctx do
      appointment = Repo.get!(Appointment, ctx.appointment.id)
      {:ok, _appt, event} = Appointments.confirm_appointment(appointment.id, ctx.provider)
      assert event.event_type == :appointment_confirmed
      assert event.status == :confirmed
      assert is_nil(event.committed_at_ns)
    end

    test "patient cannot confirm pending_provider", ctx do
      appointment = Repo.get!(Appointment, ctx.appointment.id)

      assert {:error, :invalid_transition} =
               Appointments.confirm_appointment(appointment.id, ctx.patient)
    end

    test "cannot confirm already cancelled appointment", ctx do
      appointment = Repo.get!(Appointment, ctx.appointment.id)

      {:ok, _appt, cancel_event} =
        Appointments.cancel_appointment(appointment.id, nil, ctx.patient)

      commit_event!(cancel_event)

      cancelled = Repo.get!(Appointment, ctx.appointment.id)

      assert {:error, :invalid_transition} =
               Appointments.confirm_appointment(cancelled.id, ctx.provider)
    end
  end

  describe "cancel_appointment/3" do
    setup do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()
      {:ok, appt, event} = Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)
      commit_event!(event)
      %{appointment: appt, patient: patient}
    end

    test "patient cancels with reason", ctx do
      {:ok, _appt, event} =
        Appointments.cancel_appointment(ctx.appointment.id, "No longer needed", ctx.patient)

      assert event.event_type == :appointment_cancelled
      assert event.cancellation_reason == "No longer needed"
    end

    test "cannot cancel from cancelled", ctx do
      {:ok, _appt, cancel_event} =
        Appointments.cancel_appointment(ctx.appointment.id, nil, ctx.patient)

      commit_event!(cancel_event)

      assert {:error, :invalid_transition} =
               Appointments.cancel_appointment(ctx.appointment.id, nil, ctx.patient)
    end
  end

  describe "reschedule_appointment/4" do
    setup do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()
      {:ok, appt, event} = Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)
      commit_event!(event)

      # Confirm it first
      appointment = Repo.get!(Appointment, appt.id)
      {:ok, _appt, confirm_event} = Appointments.confirm_appointment(appointment.id, provider)
      commit_event!(confirm_event)

      new_start = future_time(48)
      new_end = new_start + 3600

      %{
        appointment: appointment,
        provider: provider,
        patient: patient,
        new_start: new_start,
        new_end: new_end
      }
    end

    test "provider reschedules confirmed appointment", ctx do
      appointment = Repo.get!(Appointment, ctx.appointment.id)

      {:ok, _appt, event} =
        Appointments.reschedule_appointment(
          appointment.id,
          ctx.new_start,
          ctx.new_end,
          ctx.provider
        )

      assert event.event_type == :appointment_rescheduled
      assert event.status == :pending_patient
      assert event.start_date_time_s == ctx.new_start
    end

    test "patient cannot reschedule", ctx do
      appointment = Repo.get!(Appointment, ctx.appointment.id)

      assert {:error, :invalid_transition} =
               Appointments.reschedule_appointment(
                 appointment.id,
                 ctx.new_start,
                 ctx.new_end,
                 ctx.patient
               )
    end
  end

  describe "list_availability/4" do
    setup do
      patient_a = create_patient!()
      patient_b = create_patient!()
      provider = create_provider!()
      t1 = future_time(24)
      t2 = t1 + 3600
      %{patient_a: patient_a, patient_b: patient_b, provider: provider, start_s: t1, end_s: t2}
    end

    test "returns confirmed appointments for any patient", ctx do
      {:ok, appt, event} =
        Appointments.create_appointment(ctx.patient_a.id, ctx.provider.id, ctx.start_s, ctx.end_s)

      commit_event!(event)
      {:ok, _, confirm_event} = Appointments.confirm_appointment(appt.id, ctx.provider)
      commit_event!(confirm_event)

      result =
        Appointments.list_availability(ctx.provider.id, ctx.start_s - 3600, ctx.end_s + 3600)

      assert length(result.data) == 1
    end

    test "includes requesting patient's own pending_provider slots", ctx do
      {:ok, _appt, event} =
        Appointments.create_appointment(ctx.patient_a.id, ctx.provider.id, ctx.start_s, ctx.end_s)

      commit_event!(event)

      # Patient A sees their own pending_provider
      result =
        Appointments.list_availability(ctx.provider.id, ctx.start_s - 3600, ctx.end_s + 3600,
          patient_id: ctx.patient_a.id
        )

      assert length(result.data) == 1
    end

    test "excludes other patient's pending_provider slots", ctx do
      {:ok, _appt, event} =
        Appointments.create_appointment(ctx.patient_a.id, ctx.provider.id, ctx.start_s, ctx.end_s)

      commit_event!(event)

      # Patient B does NOT see patient A's pending_provider
      result =
        Appointments.list_availability(ctx.provider.id, ctx.start_s - 3600, ctx.end_s + 3600,
          patient_id: ctx.patient_b.id
        )

      assert result.data == []
    end

    test "without patient_id only shows confirmed", ctx do
      # Create pending_provider (not confirmed)
      {:ok, _appt, event} =
        Appointments.create_appointment(ctx.patient_a.id, ctx.provider.id, ctx.start_s, ctx.end_s)

      commit_event!(event)

      # Without patient_id, pending_provider should not appear
      result =
        Appointments.list_availability(ctx.provider.id, ctx.start_s - 3600, ctx.end_s + 3600)

      assert result.data == []
    end
  end
end
