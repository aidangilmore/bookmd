defmodule BookMD.Appointments.ProviderConfig do
  use Ecto.Schema

  schema "provider_configs" do
    field :min_appointment_duration_s, :integer, default: nil
    field :max_appointment_duration_s, :integer, default: nil

    belongs_to :provider, BookMD.Accounts.User
  end
end
