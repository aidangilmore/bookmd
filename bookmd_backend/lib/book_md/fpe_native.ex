defmodule BookMD.FPENative do
  @moduledoc """
  NIF module for FPE operations. Wraps the Rust book_md_fpe crate.

  Uses the `fpe` crate (FF1 mode, NIST SP 800-38G) for standard,
  well-audited format-preserving encryption.
  """
  use Rustler,
    otp_app: :book_md,
    crate: :book_md_fpe,
    path: "native/book_md_fpe",
    mode: :release

  # Dummy clauses — required so the compiler knows the function signatures.
  # The actual implementations are provided by the NIF at runtime.

  def encrypt_u32(_value), do: :erlang.nif_error(:nif_not_loaded)
  def decrypt_u32(_value), do: :erlang.nif_error(:nif_not_loaded)
  def encrypt_u64(_value), do: :erlang.nif_error(:nif_not_loaded)
  def decrypt_u64(_value), do: :erlang.nif_error(:nif_not_loaded)
end
