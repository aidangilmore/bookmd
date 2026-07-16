defmodule BookMD.Accounts.UserEvent do
  use Ecto.Schema

  @type event_type :: :user_created | :user_updated | :user_logged_in

  schema "user_events" do
    field :event_type, Ecto.Enum, values: [:user_created, :user_updated, :user_logged_in]
    field :timestamp_ns, :integer
    field :last_login_ns, :integer
    field :user_type, Ecto.Enum, values: [:patient, :provider]
    field :timezone, :string
    field :email_address, :string
    field :phone_number, :string
    field :first_name, :string
    field :last_name, :string
    field :date_of_birth, :string

    belongs_to :user, BookMD.Accounts.User
    belongs_to :organization, BookMD.Accounts.Organization
  end
end
