defmodule BookMD.Accounts.Organization do
  use Ecto.Schema

  @type t :: %__MODULE__{}

  schema "organizations" do
    field :name, :string
    field :created_at_ns, :integer

    has_many :users, BookMD.Accounts.User, foreign_key: :organization_id
  end
end
