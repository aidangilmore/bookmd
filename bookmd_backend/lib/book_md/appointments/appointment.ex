defmodule BookMD.Appointments.Appointment do
  use Ecto.Schema

  @type t :: %__MODULE__{}
  @type status :: :pending_provider | :pending_patient | :confirmed | :cancelled

  schema "appointments" do
    field :created_at_ns, :integer
    field :updated_at_ns, :integer

    field :status, Ecto.Enum,
      values: [:pending_provider, :pending_patient, :confirmed, :cancelled]

    field :start_date_time_s, :integer
    field :end_date_time_s, :integer
    field :cancellation_reason, :string

    belongs_to :provider, BookMD.Accounts.User
    belongs_to :patient, BookMD.Accounts.User

    has_many :appointment_events, BookMD.Appointments.AppointmentEvent,
      foreign_key: :appointment_id
  end
end
