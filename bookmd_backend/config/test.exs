import Config

# Configure your database
#
# The MIX_TEST_PARTITION environment variable can be used
# to provide built-in test partitioning in CI environment.
# Run `mix help test` for more information.
config :book_md, BookMD.Repo,
  database: Path.expand("../book_md_test.db", __DIR__),
  pool_size: 5,
  pool: Ecto.Adapters.SQL.Sandbox,
  journal_mode: :wal,
  foreign_keys: :on

config :book_md,
  start_background_workers: false,
  defer_window_ms: 50,
  session_ttl_s: 3_600,
  fpe_key_file: Path.expand("../priv/fpe/key.test.bin", __DIR__)

# We don't run a server during test. If one is required,
# you can enable the server option below.
config :book_md, BookMDWeb.Endpoint,
  http: [ip: {127, 0, 0, 1}, port: 4002],
  secret_key_base: "Y7XQgWvMPOFozwguzHZqf0LHN81UQbmtYKsqfvQ5/JHEVM4kXEnokL5M5e0Ko5Yo",
  server: false

# Print only warnings and errors during test
config :logger, level: :warning

# Initialize plugs at runtime for faster test compilation
config :phoenix, :plug_init_mode, :runtime

# Sort query params output of verified routes for robust url comparisons
config :phoenix,
  sort_verified_routes_query_params: true
