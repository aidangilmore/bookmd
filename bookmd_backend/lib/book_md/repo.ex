defmodule BookMD.Repo do
  use Ecto.Repo,
    otp_app: :book_md,
    adapter: Ecto.Adapters.SQLite3
end
