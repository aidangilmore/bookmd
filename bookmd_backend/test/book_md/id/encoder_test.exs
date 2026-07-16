defmodule BookMD.ID.EncoderTest do
  use ExUnit.Case, async: true

  alias BookMD.ID.Encoder

  @prefixes ~w(org usr appt aevt uevt)a

  describe "encode/2 then decode/2 roundtrip" do
    test "all prefixes roundtrip for id 1" do
      for prefix <- @prefixes do
        external = Encoder.encode(prefix, 1)
        assert {:ok, 1} = Encoder.decode(prefix, external)
      end
    end

    test "all prefixes roundtrip for several ids" do
      ids = [0, 1, 42, 256, 65_535, 1_000_000]

      for prefix <- @prefixes, test_id <- ids do
        external = Encoder.encode(prefix, test_id)
        assert {:ok, ^test_id} = Encoder.decode(prefix, external)
      end
    end
  end

  describe "cross-prefix rejection" do
    test "decoding with wrong prefix returns :invalid_id_format" do
      external = Encoder.encode(:usr, 42)

      for wrong_prefix <- @prefixes -- [:usr] do
        assert {:error, :invalid_id_format} = Encoder.decode(wrong_prefix, external)
      end
    end
  end

  describe "tampered check digit" do
    test "altering the last character of a valid id fails decode" do
      external = Encoder.encode(:org, 7)
      # flip the last character
      tampered = flip_last_digit(external)
      assert {:error, :invalid_id_format} = Encoder.decode(:org, tampered)
    end
  end

  describe "cross-prefix ciphertext uniqueness (XOR domain separation)" do
    test "same internal id produces different ciphertexts for different prefixes" do
      ids = [0, 1, 2, 100, 1000]

      for id <- ids do
        externals =
          @prefixes
          |> Enum.map(&Encoder.encode(&1, id))
          |> Enum.map(&strip_prefix_and_check/1)

        # All ciphertext portions must be distinct
        assert MapSet.new(externals) |> MapSet.size() == length(@prefixes),
               "Expected distinct ciphertexts for id #{id}, got: #{inspect(externals)}"
      end
    end
  end

  # ── Helpers ──────────────────────────────────────────────────────

  defp flip_last_digit(str) do
    last = String.last(str)
    flipped = if last == "9", do: "0", else: Integer.to_string(String.to_integer(last) + 1)
    String.slice(str, 0..-2//1) <> flipped
  end

  defp strip_prefix_and_check(external) do
    [_prefix, payload] = String.split(external, "_", parts: 2)
    # Return everything except the final check digit
    String.slice(payload, 0..-2//1)
  end
end
