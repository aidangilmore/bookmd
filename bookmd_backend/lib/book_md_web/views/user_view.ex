defmodule BookMDWeb.UserView do
  @moduledoc """
  JSON rendering for User responses.
  """

  alias BookMD.Accounts.User
  alias BookMD.ID.Encoder

  @doc "Full user representation (for /me and create responses)."
  @spec render(User.t()) :: map()
  def render(user) do
    %{
      id: Encoder.encode(:usr, user.id),
      user_type: format_enum(user.user_type),
      timezone: user.timezone,
      email_address: user.email_address,
      phone_number: user.phone_number,
      first_name: user.first_name,
      last_name: user.last_name,
      date_of_birth: user.date_of_birth,
      organization_id: encode_optional_id(:org, user.organization_id),
      created_at_ns: user.created_at_ns,
      last_login_ns: user.last_login_ns
    }
  end

  @doc "Public profile (no email or phone)."
  @spec render_public(User.t()) :: map()
  def render_public(user) do
    %{
      id: Encoder.encode(:usr, user.id),
      user_type: format_enum(user.user_type),
      timezone: user.timezone,
      first_name: user.first_name,
      last_name: user.last_name,
      organization_id: encode_optional_id(:org, user.organization_id)
    }
  end

  defp format_enum(val), do: val |> Atom.to_string() |> String.upcase()
  defp encode_optional_id(_type, nil), do: nil
  defp encode_optional_id(type, id), do: Encoder.encode(type, id)
end
