defmodule BookMDWeb.Router do
  use BookMDWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
    plug BookMDWeb.Plugs.RequestLogger
    plug BookMDWeb.Plugs.IdempotencyKey
  end

  # ── OpenAPI spec ────────────────────────────────────────────────

  scope "/api/v1", BookMDWeb do
    pipe_through :api
    get "/openapi.json", OpenapiController, :show
  end

  # ── Unauthenticated endpoints ──────────────────────────────────

  scope "/api/v1", BookMDWeb do
    pipe_through :api

    post "/organizations", OrganizationController, :create
    post "/users", UserController, :create
    post "/login", AuthController, :login
    get "/users", UserController, :index
  end

  # ── Authenticated endpoints (any user type) ────────────────────

  scope "/api/v1", BookMDWeb do
    pipe_through [:api, BookMDWeb.Plugs.Authenticate]

    post "/logout", AuthController, :logout
    get "/me", MeController, :show
    patch "/me", MeController, :update
    get "/users/:id", UserController, :show
    get "/appointments", AppointmentController, :index
    get "/appointments/:id", AppointmentController, :show
    post "/appointments/:id/confirm", AppointmentController, :confirm
    post "/appointments/:id/undo", AppointmentController, :undo
  end

  # ── Patient endpoints ──────────────────────────────────────────

  scope "/api/v1", BookMDWeb do
    pipe_through [:api, BookMDWeb.Plugs.Authenticate, BookMDWeb.Plugs.Authorize]

    post "/providers/:provider_id/appointments", ProviderController, :create_appointment,
      private: %{allowed_roles: [:patient]}

    get "/providers/:provider_id/availability", ProviderController, :availability,
      private: %{allowed_roles: [:patient, :provider]}

    post "/appointments/:id/cancel", AppointmentController, :cancel,
      private: %{allowed_roles: [:patient]}

    get "/providers/:id", ProviderController, :show,
      private: %{allowed_roles: [:patient, :provider]}
  end

  # ── Provider endpoints ─────────────────────────────────────────

  scope "/api/v1", BookMDWeb do
    pipe_through [:api, BookMDWeb.Plugs.Authenticate, BookMDWeb.Plugs.Authorize]

    post "/appointments/:id/reschedule", AppointmentController, :reschedule,
      private: %{allowed_roles: [:provider]}
  end

  # ── LiveDashboard (dev only) ───────────────────────────────────

  if Application.compile_env(:book_md, :dev_routes) do
    import Phoenix.LiveDashboard.Router

    scope "/dev" do
      pipe_through [:fetch_session, :protect_from_forgery]

      live_dashboard "/dashboard",
        metrics: BookMDWeb.Telemetry
    end
  end
end
