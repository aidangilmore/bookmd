defmodule BookMD.Appointments.AppointmentEvent do
  use Ecto.Schema

  @type t :: %__MODULE__{}
  @type event_type ::
          :appointment_created
          | :appointment_confirmed
          | :appointment_rescheduled
          | :appointment_cancelled

  schema "appointment_events" do
    field :event_type, Ecto.Enum,
      values: [
        :appointment_created,
        :appointment_confirmed,
        :appointment_rescheduled,
        :appointment_cancelled
      ]

    field :timestamp_ns, :integer

    field :status, Ecto.Enum,
      values: [:pending_provider, :pending_patient, :confirmed, :cancelled]

    field :start_date_time_s, :integer
    field :end_date_time_s, :integer
    field :cancellation_reason, :string
    field :committed_at_ns, :integer
    field :undone_at_ns, :integer

    belongs_to :appointment, BookMD.Appointments.Appointment
    belongs_to :actor, BookMD.Accounts.User
    belongs_to :provider, BookMD.Accounts.User
    belongs_to :patient, BookMD.Accounts.User
  end
end
