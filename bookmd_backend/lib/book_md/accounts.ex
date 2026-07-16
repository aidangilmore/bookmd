defmodule BookMD.Accounts do
  @moduledoc """
  Context module for account write operations: create org, create/update user.
  Read operations are delegated to `BookMD.Accounts.AccountQueries`.
  """

  import Ecto.Query, warn: false
  alias BookMD.Accounts.{Organization, User, UserEvent}
  alias BookMD.Repo
  alias Faker.Phone.EnUs

  # Re-export queries for convenience
  defdelegate get_user_by_email(email), to: BookMD.Accounts.AccountQueries
  defdelegate get_user!(id), to: BookMD.Accounts.AccountQueries
  defdelegate list_users(opts), to: BookMD.Accounts.AccountQueries

  # ── Organizations ──────────────────────────────────────────────

  @doc "Creates an organization."
  @spec create_organization(map()) :: {:ok, Organization.t()} | {:error, Ecto.Changeset.t()}
  def create_organization(attrs) do
    now_ns = System.system_time(:nanosecond)

    %Organization{}
    |> Ecto.Changeset.cast(attrs, [:name])
    |> Ecto.Changeset.validate_required([:name])
    |> Ecto.Changeset.put_change(:created_at_ns, now_ns)
    |> Repo.insert()
  end

  # ── Users ──────────────────────────────────────────────────────

  @doc """
  Creates a user with Faker-generated profile data.
  """
  @spec create_user(map()) :: {:ok, User.t()} | {:error, Ecto.Changeset.t()}
  def create_user(attrs) do
    now_ns = System.system_time(:nanosecond)

    first = Faker.Person.first_name()
    last = Faker.Person.last_name()

    faked = %{
      email_address:
        "#{String.downcase(first)}.#{String.downcase(last)}.#{:rand.uniform(9999)}@#{Faker.Internet.domain_name()}",
      phone_number: EnUs.phone(),
      first_name: first,
      last_name: last,
      date_of_birth: Faker.Date.date_of_birth(18..80) |> Date.to_iso8601()
    }

    Repo.transaction(fn ->
      user =
        case build_user_changeset(faked, attrs, now_ns) |> Repo.insert() do
          {:ok, user} -> user
          {:error, cs} -> Repo.rollback(cs)
        end

      %UserEvent{}
      |> Ecto.Changeset.cast(
        %{
          event_type: :user_created,
          timestamp_ns: now_ns,
          last_login_ns: now_ns,
          user_type: user.user_type,
          organization_id: user.organization_id,
          timezone: user.timezone,
          email_address: user.email_address,
          phone_number: user.phone_number,
          first_name: user.first_name,
          last_name: user.last_name,
          date_of_birth: user.date_of_birth
        },
        [
          :event_type,
          :timestamp_ns,
          :last_login_ns,
          :user_type,
          :organization_id,
          :timezone,
          :email_address,
          :phone_number,
          :first_name,
          :last_name,
          :date_of_birth
        ]
      )
      |> Ecto.Changeset.put_change(:user_id, user.id)
      |> Repo.insert!()

      user
    end)
  end

  @doc "Updates a user. Writes a USER_UPDATED event. No-op if nothing changed."
  @spec update_user(User.t(), map()) :: {:ok, User.t()} | {:error, Ecto.Changeset.t()}
  def update_user(user, attrs) do
    changeset =
      user
      |> Ecto.Changeset.cast(attrs, [:timezone, :first_name, :last_name, :date_of_birth])

    if changeset.changes == %{} do
      {:ok, user}
    else
      do_update_user(user, changeset)
    end
  end

  defp do_update_user(user, changeset) do
    now_ns = System.system_time(:nanosecond)

    Repo.transaction(fn ->
      updated = Repo.update!(changeset)

      %UserEvent{}
      |> Ecto.Changeset.cast(
        %{
          event_type: :user_updated,
          timestamp_ns: now_ns,
          timezone: updated.timezone,
          first_name: updated.first_name,
          last_name: updated.last_name,
          date_of_birth: updated.date_of_birth
        },
        [:event_type, :timestamp_ns, :timezone, :first_name, :last_name, :date_of_birth]
      )
      |> Ecto.Changeset.put_change(:user_id, user.id)
      |> Repo.insert!()

      updated
    end)
  end

  @doc "Records a login event and updates last_login_ns."
  @spec record_login(User.t()) :: :ok
  def record_login(user) do
    now_ns = System.system_time(:nanosecond)

    Repo.transaction(fn ->
      %UserEvent{}
      |> Ecto.Changeset.cast(
        %{
          event_type: :user_logged_in,
          timestamp_ns: now_ns,
          last_login_ns: now_ns
        },
        [:event_type, :timestamp_ns, :last_login_ns]
      )
      |> Ecto.Changeset.put_change(:user_id, user.id)
      |> Repo.insert!()

      from(u in User, where: u.id == ^user.id)
      |> Repo.update_all(set: [last_login_ns: now_ns])
    end)
  end

  # ── Private ────────────────────────────────────────────────────

  defp build_user_changeset(faked, attrs, now_ns) do
    %User{}
    |> Ecto.Changeset.cast(Map.merge(faked, attrs), [
      :user_type,
      :timezone,
      :email_address,
      :phone_number,
      :first_name,
      :last_name,
      :date_of_birth,
      :organization_id
    ])
    |> Ecto.Changeset.validate_required([
      :user_type,
      :timezone,
      :email_address,
      :first_name,
      :last_name,
      :date_of_birth
    ])
    |> Ecto.Changeset.validate_inclusion(:user_type, [:patient, :provider])
    |> validate_organization_required()
    |> Ecto.Changeset.put_change(:created_at_ns, now_ns)
    |> Ecto.Changeset.put_change(:last_login_ns, now_ns)
  end

  defp validate_organization_required(changeset) do
    user_type = Ecto.Changeset.get_field(changeset, :user_type)
    org_id = Ecto.Changeset.get_field(changeset, :organization_id)

    if user_type == :provider && is_nil(org_id) do
      Ecto.Changeset.add_error(changeset, :organization_id, "is required for providers",
        validation: :org_required_for_provider
      )
    else
      changeset
    end
  end
end
