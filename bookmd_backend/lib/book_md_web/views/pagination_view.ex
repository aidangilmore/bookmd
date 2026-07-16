defmodule BookMDWeb.PaginationView do
  @moduledoc """
  Shared pagination envelope for list endpoints.
  """

  @doc """
  Wraps data in the standard paginated response shape.

  ## Example
      iex> PaginationView.wrap(data, %{next_cursor: "usr_xxx", has_more: true, limit: 20})
      %{data: [...], pagination: %{next_cursor: "usr_xxx", has_more: true, limit: 20}}
  """
  def wrap(data, %{next_cursor: cursor, has_more: has_more, limit: limit}) do
    %{
      data: data,
      pagination: %{
        next_cursor: cursor,
        has_more: has_more,
        limit: limit
      }
    }
  end
end
