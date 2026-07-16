# This file is responsible for configuring your application
# and its dependencies with the aid of the Config module.
#
# This configuration file is loaded before any dependency and
# is restricted to this project.

# General application configuration
import Config

config :book_md,
  ecto_repos: [BookMD.Repo],
  generators: [timestamp_type: :integer],
  fpe_key_file: "priv/fpe/key.bin",
  session_ttl_s: 86_400,
  defer_window_ms: 15_000,
  retry_max_attempts: 5,
  retry_initial_backoff_ms: 50,
  retry_max_backoff_ms: 500,
  default_min_appointment_duration_s: 300,
  default_max_appointment_duration_s: 86_400

# Configure the endpoint
config :book_md, BookMDWeb.Endpoint,
  url: [host: "localhost"],
  adapter: Bandit.PhoenixAdapter,
  render_errors: [
    formats: [json: BookMDWeb.ErrorJSON],
    layout: false
  ],
  pubsub_server: BookMD.PubSub

# Configure Elixir's Logger
config :logger, :default_formatter,
  format: "$time $metadata[$level] $message\n",
  metadata: [
    :request_id,
    :method,
    :path,
    :status,
    :duration_ms,
    :user_id,
    :user_type,
    :event_type,
    :event_id,
    :appointment_id,
    :actor_type,
    :code,
    :endpoint
  ]

# Use Jason for JSON parsing in Phoenix
config :phoenix, :json_library, Jason

# Import environment specific config. This must remain at the bottom
# of this file so it overrides the configuration defined above.
import_config "#{config_env()}.exs"
