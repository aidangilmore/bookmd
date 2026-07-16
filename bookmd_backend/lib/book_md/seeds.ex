defmodule BookMD.Seeds do
  @moduledoc """
  Idempotent seed logic — safe to call on every startup.

  Creates an organization, a provider, a patient, and mock appointments.
  Skips entirely if users already exist in the database.
  """

  alias BookMD.{Accounts, Appointments, Repo}
  alias BookMD.Deferred.Commit
  alias BookMD.ID.Encoder

  @doc """
  Runs the seed. Safe to call multiple times — skips if already seeded.
  """
  @spec run() :: :ok | :already_seeded
  def run do
    if Repo.aggregate(BookMD.Accounts.User, :count) > 0 do
      IO.puts("Database already seeded — skipping.")
      :already_seeded
    else
      do_run()
      :ok
    end
  end

  defp do_run do
    IO.puts("Seeding database...")

    # ── Create an organization ───────────────────────────────────────

    {:ok, org} = Accounts.create_organization(%{name: "Acme Medical Center"})

    IO.puts("  Created organization: #{Encoder.encode(:org, org.id)} - #{org.name}")

    # ── Create a provider ────────────────────────────────────────────

    {:ok, provider} =
      Accounts.create_user(%{
        user_type: :provider,
        timezone: "America/Chicago",
        organization_id: org.id
      })

    IO.puts(
      "  Created provider: #{Encoder.encode(:usr, provider.id)} - #{provider.first_name} #{provider.last_name} (#{provider.email_address})"
    )

    # ── Create a patient ─────────────────────────────────────────────

    {:ok, patient} =
      Accounts.create_user(%{
        user_type: :patient,
        timezone: "America/New_York"
      })

    IO.puts(
      "  Created patient: #{Encoder.encode(:usr, patient.id)} - #{patient.first_name} #{patient.last_name} (#{patient.email_address})"
    )

    # ── Create mock appointments ─────────────────────────────────────

    create_appointments(patient, provider)
  end

  defp create_appointments(patient, provider) do
    commit_event = &Commit.commit/1
    now_s = System.system_time(:second)

    # Stagger future times so appointments fall on different days
    tomorrow_9am = now_s + 24 * 3600
    day_after_2pm = now_s + 48 * 3600 + 5 * 3600
    day_3_11am = now_s + 72 * 3600

    # Appointment 1: pending_provider — awaits provider confirmation
    {:ok, _appt1, event1} =
      Appointments.create_appointment(
        patient.id,
        provider.id,
        tomorrow_9am,
        tomorrow_9am + 3600
      )

    commit_event.(event1)
    IO.puts("  Created appointment (pending_provider)")

    # Appointment 2: confirmed — provider accepted
    {:ok, appt2, event2} =
      Appointments.create_appointment(
        patient.id,
        provider.id,
        day_after_2pm,
        day_after_2pm + 3600
      )

    commit_event.(event2)

    {:ok, _appt2, event2b} = Appointments.confirm_appointment(appt2.id, provider)
    commit_event.(event2b)
    IO.puts("  Created appointment (confirmed)")

    # Appointment 3: pending_patient — provider rescheduled, awaiting patient confirmation
    {:ok, appt3, event3} =
      Appointments.create_appointment(
        patient.id,
        provider.id,
        day_3_11am,
        day_3_11am + 3600
      )

    commit_event.(event3)

    {:ok, _appt3, event3b} = Appointments.confirm_appointment(appt3.id, provider)
    commit_event.(event3b)

    {:ok, _appt3, event3c} =
      Appointments.reschedule_appointment(
        appt3.id,
        day_3_11am + 1800,
        day_3_11am + 3600,
        provider
      )

    commit_event.(event3c)
    IO.puts("  Created appointment (pending_patient)")
  end
end
