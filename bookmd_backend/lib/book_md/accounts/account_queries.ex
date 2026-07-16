defmodule BookMD.Accounts.AccountQueries do
  @moduledoc """
  Read-only queries for accounts: list users, get user by email/id.
  """

  import Ecto.Query, warn: false
  alias BookMD.Accounts.User
  alias BookMD.ID.Encoder
  alias BookMD.Repo

  @doc "Gets a user by email address."
  @spec get_user_by_email(String.t()) :: User.t() | nil
  def get_user_by_email(email) do
    Repo.get_by(User, email_address: email)
  end

  @doc "Gets a user by internal ID (raises if not found)."
  @spec get_user!(integer()) :: User.t()
  def get_user!(id), do: Repo.get!(User, id)

  @doc """
  Lists users with optional type filter, paginated by cursor.
  """
  @spec list_users(keyword()) :: %{
          data: [User.t()],
          next_cursor: String.t() | nil,
          has_more: boolean(),
          limit: integer()
        }
  def list_users(opts \\ []) do
    user_type = Keyword.get(opts, :user_type)
    cursor = Keyword.get(opts, :cursor)
    limit = Keyword.get(opts, :limit, 20) |> min(100)

    query = from(u in User, order_by: [asc: u.id])

    query =
      case user_type do
        nil -> query
        type -> from(u in query, where: u.user_type == ^type)
      end

    query =
      case cursor do
        nil -> query
        cursor ->
          {:ok, cursor_id} = Encoder.decode(:usr, cursor)
          from(u in query, where: u.id > ^cursor_id)
      end

    results = query |> limit(^limit + 1) |> Repo.all()
    has_more = length(results) > limit
    data = if has_more, do: Enum.take(results, limit), else: results

    next_cursor =
      if has_more do
        Encoder.encode(:usr, List.last(data).id)
      end

    %{data: data, next_cursor: next_cursor, has_more: has_more, limit: limit}
  end
end
