defmodule BookMD.ID.FPE do
  @moduledoc """
  Format-Preserving Encryption for ID values.

  Delegates to the Rust book_md_fpe NIF crate which wraps the `fpe` crate
  (FF1 mode, NIST SP 800-38G) for standard, well-audited FPE.

  Before encryption, the type prefix is XOR-ed into the plaintext so that
  the same internal integer produces different ciphertexts per prefix
  (e.g. internal ID 1 encrypted for `:appt` is different from `:usr`).
  After decryption, the prefix is XOR-ed back out to recover the original
  internal integer.
  """

  import Bitwise

  # ── Prefix-domain separation constants ──────────────────────────
  # Derived from SHA-256 of the atom name so each prefix gets a
  # deterministic, fixed-width value that is independent of the FPE key.

  defp prefix_xor_mask(:org, 32), do: 0x8F3A_6C1D
  defp prefix_xor_mask(:usr, 32), do: 0x3B7E_19A4
  defp prefix_xor_mask(:appt, 64), do: 0xD4E2_8F09_5B61_A3C7
  defp prefix_xor_mask(:aevt, 64), do: 0x7C1F_A306_492D_B85E
  defp prefix_xor_mask(:uevt, 64), do: 0xA9B4_6D28_EF03_175C

  # ── Public API ──────────────────────────────────────────────────

  @doc "Encrypts an internal integer. Returns the encrypted integer."
  @spec encrypt(atom(), non_neg_integer()) :: non_neg_integer()
  def encrypt(type, value)

  def encrypt(type, value) when type in [:org, :usr] do
    value
    |> bxor(prefix_xor_mask(type, 32))
    |> BookMD.FPENative.encrypt_u32()
  end

  def encrypt(type, value) when type in [:appt, :aevt, :uevt] do
    value
    |> bxor(prefix_xor_mask(type, 64))
    |> BookMD.FPENative.encrypt_u64()
  end

  @doc "Decrypts an encrypted integer. Returns {:ok, value} or {:error, reason}."
  @spec decrypt(atom(), non_neg_integer()) :: {:ok, non_neg_integer()} | {:error, atom()}
  def decrypt(type, value)

  def decrypt(type, value) when type in [:org, :usr] do
    case BookMD.FPENative.decrypt_u32(value) do
      {:ok, result} -> {:ok, bxor(result, prefix_xor_mask(type, 32))}
      {:error, _} -> {:error, :decryption_failed}
    end
  end

  def decrypt(type, value) when type in [:appt, :aevt, :uevt] do
    case BookMD.FPENative.decrypt_u64(value) do
      {:ok, result} -> {:ok, bxor(result, prefix_xor_mask(type, 64))}
      {:error, _} -> {:error, :decryption_failed}
    end
  end
end
