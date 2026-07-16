defmodule BookMD.Accounts.User do
  use Ecto.Schema

  @type t :: %__MODULE__{}
  @type user_type :: :patient | :provider

  schema "users" do
    field :created_at_ns, :integer
    field :last_login_ns, :integer
    field :user_type, Ecto.Enum, values: [:patient, :provider]
    field :timezone, :string
    field :email_address, :string
    field :phone_number, :string
    field :first_name, :string
    field :last_name, :string
    field :date_of_birth, :string

    belongs_to :organization, BookMD.Accounts.Organization
    has_many :user_events, BookMD.Accounts.UserEvent, foreign_key: :user_id
  end
end
