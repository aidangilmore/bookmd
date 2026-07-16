defmodule BookMD.ID.Encoder do
  @moduledoc """
  Encodes and decodes internal auto-increment integers to/from external
  Stripe-style prefixed IDs with FPE encryption and Damm check digits.
  """

  @type id_type :: :org | :usr | :appt | :aevt | :uevt

  @prefixes %{
    org: "org",
    usr: "usr",
    appt: "appt",
    aevt: "aevt",
    uevt: "uevt"
  }

  @widths %{
    org: 32,
    usr: 32,
    appt: 64,
    aevt: 64,
    uevt: 64
  }

  @decimal_digits %{
    32 => 10,
    64 => 20
  }

  alias BookMD.ID.FPE

  @doc """
  Encodes an internal integer ID into an external prefixed string.

  ## Examples

      iex> BookMD.ID.Encoder.encode(:usr, 1)
      "usr_48291037475"
  """
  @spec encode(id_type(), non_neg_integer()) :: String.t()
  def encode(type, internal_id) do
    prefix = Map.fetch!(@prefixes, type)
    width = Map.fetch!(@widths, type)
    num_digits = Map.fetch!(@decimal_digits, width)

    encrypted = FPE.encrypt(type, internal_id)
    decimal = Integer.to_string(encrypted) |> String.pad_leading(num_digits, "0")
    check = decimal |> String.to_charlist() |> :damm.checksum() |> Integer.to_string()

    "#{prefix}_#{decimal}#{check}"
  end

  @doc """
  Decodes an external prefixed string into an internal integer ID.

  Returns `{:ok, internal_id}` on success, or `{:error, reason}` on failure.

  ## Examples

      iex> BookMD.ID.Encoder.decode(:usr, "usr_48291037475")
      {:ok, 1}
  """
  @spec decode(id_type(), String.t()) :: {:ok, non_neg_integer()} | {:error, atom()}
  def decode(expected_type, external_id) do
    with {:ok, prefix, payload} <- split_prefix(external_id),
         :ok <- validate_prefix(expected_type, prefix),
         {digits, check_digit} <- split_check(payload),
         :ok <- validate_check(digits, check_digit),
         {:ok, encrypted} <- parse_integer(digits) do
      FPE.decrypt(expected_type, encrypted)
    end
  end

  # Split "org_48291037475" into {"org", "48291037475"}
  defp split_prefix(external_id) do
    case String.split(external_id, "_", parts: 2) do
      [prefix, payload] when payload != "" -> {:ok, prefix, payload}
      _ -> {:error, :invalid_id_format}
    end
  end

  defp validate_prefix(expected_type, prefix) do
    expected_prefix = Map.fetch!(@prefixes, expected_type)

    if prefix == expected_prefix do
      :ok
    else
      {:error, :invalid_id_format}
    end
  end

  # Split "48291037475" into {"4829103747", "5"} (digits, check)
  defp split_check(payload) do
    {String.slice(payload, 0..-2//1), String.slice(payload, -1..-1//1)}
  end

  defp validate_check(digits, check_digit) do
    if :damm.is_valid(String.to_charlist(digits <> check_digit)) do
      :ok
    else
      {:error, :invalid_id_format}
    end
  end

  defp parse_integer(digits) do
    case Integer.parse(digits) do
      {n, ""} -> {:ok, n}
      _ -> {:error, :invalid_id_format}
    end
  end
end
