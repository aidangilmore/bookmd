defmodule BookMD.AccountsTest do
  use BookMD.DataCase

  alias BookMD.Accounts
  alias BookMD.Accounts.User

  describe "create_organization/1" do
    test "creates an organization with valid attrs" do
      {:ok, org} = Accounts.create_organization(%{name: "Acme"})
      assert org.name == "Acme"
      assert org.id > 0
      assert org.created_at_ns > 0
    end

    test "returns error when name is missing" do
      {:error, changeset} = Accounts.create_organization(%{})
      assert errors_on(changeset).name == ["can't be blank"]
    end
  end

  describe "create_user/1" do
    test "creates a patient with Faker-populated fields" do
      {:ok, user} = Accounts.create_user(%{user_type: :patient, timezone: "UTC"})
      assert user.user_type == :patient
      assert user.email_address =~ "@"
      assert user.first_name != nil
      assert user.last_name != nil
      assert user.date_of_birth != nil
    end

    test "creates a provider with organization" do
      org = create_org!()

      {:ok, user} =
        Accounts.create_user(%{user_type: :provider, timezone: "UTC", organization_id: org.id})

      assert user.user_type == :provider
      assert user.organization_id == org.id
    end

    test "fails when provider is missing organization" do
      {:error, _changeset} = Accounts.create_user(%{user_type: :provider, timezone: "UTC"})
    end

    test "writes a USER_CREATED event" do
      {:ok, user} = Accounts.create_user(%{user_type: :patient, timezone: "UTC"})
      events = BookMD.Repo.all(from(e in BookMD.Accounts.UserEvent, where: e.user_id == ^user.id))
      assert length(events) == 1
      assert hd(events).event_type == :user_created
    end
  end

  describe "update_user/2" do
    test "updates allowed fields" do
      user = create_patient!()
      {:ok, updated} = Accounts.update_user(user, %{first_name: "Jane"})
      assert updated.first_name == "Jane"
    end

    test "writes a USER_UPDATED event" do
      user = create_patient!()
      {:ok, _updated} = Accounts.update_user(user, %{first_name: "Jane"})

      events =
        BookMD.Repo.all(
          from(e in BookMD.Accounts.UserEvent,
            where: e.user_id == ^user.id,
            where: e.event_type == :user_updated
          )
        )

      assert length(events) == 1
    end
  end

  describe "record_login/1" do
    test "updates last_login_ns and writes event" do
      user = create_patient!()
      old_login = user.last_login_ns
      Accounts.record_login(user)

      updated = BookMD.Repo.get!(User, user.id)
      assert updated.last_login_ns >= old_login

      events =
        BookMD.Repo.all(
          from(e in BookMD.Accounts.UserEvent,
            where: e.user_id == ^user.id,
            where: e.event_type == :user_logged_in
          )
        )

      assert length(events) == 1
    end
  end

  describe "get_user_by_email/1" do
    test "finds user by email" do
      user = create_patient!()
      found = Accounts.get_user_by_email(user.email_address)
      assert found.id == user.id
    end

    test "returns nil for unknown email" do
      assert Accounts.get_user_by_email("nonexistent@example.com") == nil
    end
  end
end
