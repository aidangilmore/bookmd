defmodule BookMDWeb.ApiTest do
  use BookMDWeb.ConnCase, async: false

  import Ecto.Query, warn: false

  alias BookMD.Accounts.Session
  alias BookMD.ID.Encoder
  alias BookMD.Repo

  setup do
    patient = create_patient!()
    provider = create_provider!()
    {:ok, token} = Session.create_session(patient.id)
    %{patient: patient, provider: provider, token: token}
  end

  describe "POST /api/v1/organizations" do
    test "creates an organization", %{conn: conn} do
      conn = post(conn, "/api/v1/organizations", %{name: "Acme"})
      assert conn.status == 201
      assert %{"id" => id, "name" => "Acme"} = json_response(conn, 201)
      assert String.starts_with?(id, "org_")
    end

    test "returns validation error for empty name", %{conn: conn} do
      conn = post(conn, "/api/v1/organizations", %{})
      assert conn.status == 400
      assert %{"error" => %{"code" => "VALIDATION_ERROR"}} = json_response(conn, 400)
    end
  end

  describe "POST /api/v1/login" do
    test "logs in with valid email", %{conn: conn, patient: patient} do
      conn = post(conn, "/api/v1/login", %{email: patient.email_address})
      assert conn.status == 200
      assert %{"token" => token, "user_id" => _} = json_response(conn, 200)
      assert byte_size(token) > 0
    end

    test "returns INVALID_CREDENTIALS for unknown email", %{conn: conn} do
      conn = post(conn, "/api/v1/login", %{email: "nobody@nowhere.com"})
      assert conn.status == 401
      assert %{"error" => %{"code" => "INVALID_CREDENTIALS"}} = json_response(conn, 401)
    end
  end

  describe "GET /api/v1/me" do
    test "returns current user profile", %{conn: conn, token: token} do
      conn = conn |> put_req_header("authorization", "Bearer #{token}") |> get("/api/v1/me")
      assert conn.status == 200
      assert %{"email_address" => _} = json_response(conn, 200)
    end

    test "returns 401 without auth", %{conn: conn} do
      conn = get(conn, "/api/v1/me")
      assert conn.status == 401
    end
  end

  describe "POST /api/v1/logout" do
    test "invalidates the session", %{conn: conn, token: token} do
      conn = conn |> put_req_header("authorization", "Bearer #{token}") |> post("/api/v1/logout")
      assert conn.status == 200

      # Token should no longer work
      conn2 =
        build_conn() |> put_req_header("authorization", "Bearer #{token}") |> get("/api/v1/me")

      assert conn2.status == 401
    end
  end

  describe "GET /api/v1/users" do
    test "requires acknowledge_unsafe", %{conn: conn} do
      conn = get(conn, "/api/v1/users")
      assert conn.status == 400
      assert %{"error" => %{"code" => "UNSAFE_LIST_ACKNOWLEDGED"}} = json_response(conn, 400)
    end

    test "lists users with acknowledge_unsafe", %{conn: conn} do
      conn = get(conn, "/api/v1/users?acknowledge_unsafe=true")
      assert conn.status == 200
      assert %{"data" => users, "pagination" => _} = json_response(conn, 200)
      assert users != []
    end
  end

  describe "POST /api/v1/appointments/:id/confirm" do
    setup ctx do
      t1 = future_time()

      {:ok, appt, event} =
        BookMD.Appointments.create_appointment(
          ctx.patient.id,
          ctx.provider.id,
          t1,
          t1 + 3600
        )

      commit_event!(event)
      {:ok, prov_token} = Session.create_session(ctx.provider.id)
      %{appointment: appt, provider_token: prov_token}
    end

    test "provider confirms appointment", %{conn: conn, appointment: appt, provider_token: token} do
      conn =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> post("/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/confirm")

      assert conn.status == 202
      assert %{"appointment_id" => _, "undo_window_expires_at_ns" => _} = json_response(conn, 202)
    end
  end

  describe "POST /api/v1/appointments/:id/cancel" do
    setup ctx do
      t1 = future_time()

      {:ok, appt, event} =
        BookMD.Appointments.create_appointment(
          ctx.patient.id,
          ctx.provider.id,
          t1,
          t1 + 3600
        )

      commit_event!(event)
      %{appointment: appt}
    end

    test "patient cancels appointment", %{conn: conn, appointment: appt, token: token} do
      conn =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> post("/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/cancel", %{
          reason: "No longer available"
        })

      assert conn.status == 202
    end
  end

  describe "Idempotency-Key header" do
    test "returns same response for duplicate organization creation", %{conn: conn} do
      key = "org-key-#{System.unique_integer()}"

      conn1 =
        conn
        |> put_req_header("idempotency-key", key)
        |> post("/api/v1/organizations", %{name: "Idempotent Org"})

      conn2 =
        build_conn()
        |> put_req_header("idempotency-key", key)
        |> post("/api/v1/organizations", %{name: "Idempotent Org"})

      assert conn1.status == 201
      assert conn2.status == 201
      assert json_response(conn1, 201) == json_response(conn2, 201)
    end

    test "different keys create different resources", %{conn: conn} do
      conn1 =
        conn
        |> put_req_header("idempotency-key", "key-a-#{System.unique_integer()}")
        |> post("/api/v1/organizations", %{name: "Org A"})

      conn2 =
        conn
        |> put_req_header("idempotency-key", "key-b-#{System.unique_integer()}")
        |> post("/api/v1/organizations", %{name: "Org B"})

      assert conn1.status == 201
      assert conn2.status == 201
      refute json_response(conn1, 201)["id"] == json_response(conn2, 201)["id"]
    end

    test "returns same response for duplicate user creation", %{conn: conn} do
      key = "user-key-#{System.unique_integer()}"

      make_request = fn c ->
        c
        |> put_req_header("idempotency-key", key)
        |> post("/api/v1/users", %{timezone: "UTC", user_type: "PATIENT"})
      end

      conn1 = make_request.(conn)
      conn2 = make_request.(build_conn())

      assert conn1.status == 201
      assert conn2.status == 201
      assert json_response(conn1, 201) == json_response(conn2, 201)
    end
  end

  describe "PATCH /api/v1/me — no-op" do
    test "updating with same values does not produce duplicate events", %{
      conn: conn,
      token: token,
      patient: patient
    } do
      # Read current state
      conn1 =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> get("/api/v1/me")

      me = json_response(conn1, 200)

      # PATCH with same values
      conn2 =
        build_conn()
        |> put_req_header("authorization", "Bearer #{token}")
        |> patch("/api/v1/me", %{
          first_name: me["first_name"],
          last_name: me["last_name"],
          timezone: me["timezone"],
          date_of_birth: me["date_of_birth"]
        })

      assert conn2.status == 200
      assert json_response(conn2, 200)["first_name"] == me["first_name"]

      # Check no duplicate USER_UPDATED event was written
      events =
        Repo.all(
          from(e in BookMD.Accounts.UserEvent,
            where: e.user_id == ^patient.id,
            where: e.event_type == :user_updated
          )
        )

      assert length(events) <= 1
    end
  end

  describe "Reschedule idempotency" do
    setup ctx do
      t1 = future_time()
      provider = create_provider!()

      {:ok, appt, event} =
        BookMD.Appointments.create_appointment(ctx.patient.id, provider.id, t1, t1 + 3600)

      commit_event!(event)

      appointment = Repo.get!(BookMD.Appointments.Appointment, appt.id)

      {:ok, _appt, confirm_event} =
        BookMD.Appointments.confirm_appointment(appointment.id, provider)

      commit_event!(confirm_event)

      {:ok, prov_token} = Session.create_session(provider.id)

      new_t1 = future_time(48)
      new_t2 = new_t1 + 3600

      %{
        appointment: appointment,
        provider: provider,
        provider_token: prov_token,
        new_start: new_t1,
        new_end: new_t2
      }
    end

    test "duplicate reschedule returns existing event", %{
      conn: conn,
      appointment: appt,
      provider_token: token,
      new_start: start_s,
      new_end: end_s
    } do
      conn1 =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> post(
          "/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/reschedule",
          %{start_date_time_s: start_s, end_date_time_s: end_s}
        )

      conn2 =
        build_conn()
        |> put_req_header("authorization", "Bearer #{token}")
        |> post(
          "/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/reschedule",
          %{start_date_time_s: start_s, end_date_time_s: end_s}
        )

      assert conn1.status == 202
      assert conn2.status == 202

      assert json_response(conn1, 202)["appointment_id"] ==
               json_response(conn2, 202)["appointment_id"]
    end

    test "different reschedule times cancel old and create new", %{
      conn: conn,
      appointment: appt,
      provider_token: token,
      new_start: start_s,
      new_end: end_s
    } do
      # First reschedule
      conn1 =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> post(
          "/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/reschedule",
          %{start_date_time_s: start_s, end_date_time_s: end_s}
        )

      assert conn1.status == 202

      # Second reschedule with different times
      conn2 =
        build_conn()
        |> put_req_header("authorization", "Bearer #{token}")
        |> post(
          "/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/reschedule",
          %{start_date_time_s: start_s + 7200, end_date_time_s: end_s + 7200}
        )

      assert conn2.status == 202
    end

    test "reschedule accepts string timestamps", %{
      conn: conn,
      appointment: appt,
      provider_token: token,
      new_start: start_s,
      new_end: end_s
    } do
      conn =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> post(
          "/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/reschedule",
          %{
            "start_date_time_s" => "#{start_s}",
            "end_date_time_s" => "#{end_s}"
          }
        )

      assert conn.status == 202
    end
  end

  describe "POST /api/v1/appointments/:id/undo" do
    test "undoes a deferred event", %{
      conn: conn,
      patient: patient,
      provider: provider,
      token: token
    } do
      t1 = future_time()

      {:ok, appt, _event} =
        BookMD.Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)

      conn =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> post("/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/undo")

      assert conn.status == 200
      assert %{"appointment_id" => _, "undone" => true} = json_response(conn, 200)
    end

    test "returns error when no in-flight event exists", %{
      conn: conn,
      patient: patient,
      provider: provider,
      token: token
    } do
      t1 = future_time()

      {:ok, appt, event} =
        BookMD.Appointments.create_appointment(patient.id, provider.id, t1, t1 + 3600)

      commit_event!(event)

      conn =
        conn
        |> put_req_header("authorization", "Bearer #{token}")
        |> post("/api/v1/appointments/#{Encoder.encode(:appt, appt.id)}/undo")

      assert conn.status == 404
      assert %{"error" => %{"code" => "NO_INFLIGHT_EVENT"}} = json_response(conn, 404)
    end
  end
end
