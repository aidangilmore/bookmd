defmodule BookMD.Appointments.ProjectionTest do
  use BookMD.DataCase

  alias BookMD.Appointments.Projection

  describe "to_map/1" do
    test "status is uppercase string" do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()

      {:ok, appt, _event} =
        BookMD.Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)

      result = Projection.to_map(appt)
      assert result.status == "PENDING_PROVIDER"
    end
  end

  describe "project/2" do
    test "in_flight status is uppercase string matching to_map" do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()

      {:ok, appt, _event} =
        BookMD.Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)

      result = Projection.project(appt, patient.id)

      # Both paths should produce the same casing
      assert result.status == "PENDING_PROVIDER"
      assert result.in_flight_event != nil
      assert result.in_flight_event.projected == true
    end

    test "after commit, status is uppercase and in_flight_event is nil" do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()

      {:ok, appt, event} =
        BookMD.Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)

      commit_event!(event)

      result = Projection.project(appt, patient.id)
      assert result.status == "PENDING_PROVIDER"
      assert result.in_flight_event == nil
    end

    test "in-flight event visible to other participant, not just the actor" do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()

      {:ok, appt, _event} =
        BookMD.Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)

      # Patient created it — patient should see the in-flight event
      result_patient = Projection.project(appt, patient.id)
      assert result_patient.in_flight_event != nil

      # Provider should ALSO see the in-flight event, even though they didn't act
      result_provider = Projection.project(appt, provider.id)
      assert result_provider.in_flight_event != nil
    end

    test "confirmed appointment status is uppercase" do
      patient = create_patient!()
      provider = create_provider!()
      t1 = future_time()

      {:ok, appt, event} =
        BookMD.Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)

      commit_event!(event)
      {:ok, _, _confirm_event} = BookMD.Appointments.confirm_appointment(appt.id, provider)

      result = Projection.project(appt, provider.id)
      assert result.status == "CONFIRMED"
      assert result.in_flight_event != nil
    end
  end
end
