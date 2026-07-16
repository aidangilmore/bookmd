"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCreateUser } from "@/hooks/useUsers";
import { useCreateOrganization } from "@/hooks/useOrganizations";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  Root as SelectRoot,
  Trigger as SelectTrigger,
  Item as SelectItem,
} from "@/components/ui/Select";
import { Select } from "@base-ui/react/select";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Radio } from "@base-ui/react/radio";
import { Fieldset } from "@base-ui/react/fieldset";
import {
  Root as FieldRoot,
  Label as FieldLabel,
  Error as FieldError,
} from "@/components/ui/Field";

const COMMON_TIMEZONES = Intl.supportedValuesOf?.("timeZone") || [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Australia/Sydney",
];

export function CreateUserForm() {
  const router = useRouter();
  const { login } = useAuth();
  const createUser = useCreateUser();
  const createOrg = useCreateOrganization();

  const [userType, setUserType] = useState<"PATIENT" | "PROVIDER">("PATIENT");
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [orgName, setOrgName] = useState("");
  const [createdEmail, setCreatedEmail] = useState<string | null>(null);

  const orgRequired = userType === "PROVIDER" && !orgName.trim();

  const handleSubmit = async () => {
    if (orgRequired) return;
    let organizationId: string | undefined;

    if (userType === "PROVIDER") {
      const org = await createOrg.mutateAsync({ name: orgName.trim() });
      if (org) organizationId = org.id;
    }

    const user = await createUser.mutateAsync({
      timezone,
      user_type: userType,
      organization_id: organizationId,
    });

    setCreatedEmail(user.email_address);
  };

  const handleLoginAsUser = async () => {
    if (!createdEmail) return;
    try {
      await login(createdEmail);
      router.push("/dashboard");
    } catch {
      // Error handled by auth context
    }
  };

  if (createdEmail) {
    return (
      <div className="mx-auto max-w-md rounded-lg border bg-white dark:bg-gray-950 p-6 shadow-sm dark:shadow-none">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-100">
            <svg
              className="h-6 w-6 text-success-600"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4.5 12.75l6 6 9-13.5"
              />
            </svg>
          </div>
          <h2 className="mt-3 text-lg font-semibold text-gray-900 dark:text-gray-100">
            User created!
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 dark:text-gray-500">
            Email:{" "}
            <span className="font-mono font-medium text-gray-700 dark:text-gray-300 dark:text-gray-600">
              {createdEmail}
            </span>
          </p>
        </div>
        <Button
          variant="primary"
          onClick={handleLoginAsUser}
          className="mt-6 w-full"
        >
          Log in as this user
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-lg border bg-white dark:bg-gray-950 p-6 shadow-sm dark:shadow-none">
      <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
        Create New User
      </h1>

      <div className="mt-4 space-y-4">
        <Fieldset.Root>
          <Fieldset.Legend className="text-sm font-medium text-gray-700 dark:text-gray-300 dark:text-gray-600">
            User Type
          </Fieldset.Legend>
          <RadioGroup
            value={userType}
            onValueChange={(val) =>
              setUserType(val === "PROVIDER" ? "PROVIDER" : "PATIENT")
            }
            className="mt-2 flex gap-4"
          >
            <label
              className="flex items-center gap-2"
              htmlFor="user-type-patient"
            >
              <Radio.Root
                id="user-type-patient"
                value="PATIENT"
                className="flex h-4 w-4 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 data-[checked]:border-primary-600 data-[checked]:bg-primary-600"
              >
                <Radio.Indicator className="h-2 w-2 rounded-full bg-white dark:bg-gray-950" />
              </Radio.Root>
              <span className="text-sm text-gray-700 dark:text-gray-300 dark:text-gray-600">
                Patient
              </span>
            </label>
            <label
              className="flex items-center gap-2"
              htmlFor="user-type-provider"
            >
              <Radio.Root
                id="user-type-provider"
                value="PROVIDER"
                className="flex h-4 w-4 items-center justify-center rounded-full border border-gray-300 dark:border-gray-600 data-[checked]:border-primary-600 data-[checked]:bg-primary-600"
              >
                <Radio.Indicator className="h-2 w-2 rounded-full bg-white dark:bg-gray-950" />
              </Radio.Root>
              <span className="text-sm text-gray-700 dark:text-gray-300 dark:text-gray-600">
                Provider
              </span>
            </label>
          </RadioGroup>
        </Fieldset.Root>

        <FieldRoot>
          <FieldLabel>Timezone</FieldLabel>
          <SelectRoot
            value={timezone}
            onValueChange={(val) => {
              if (typeof val === "string") setTimezone(val);
            }}
          >
            <SelectTrigger className="mt-1" />
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup className="z-50 mt-1 max-h-60 overflow-auto rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 py-1 shadow-lg">
                  <Select.List>
                    {COMMON_TIMEZONES.map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </SelectRoot>
        </FieldRoot>

        {userType === "PROVIDER" && (
          <FieldRoot>
            <FieldLabel>Organization Name</FieldLabel>
            <Input
              type="text"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Acme Medical"
              className="mt-1"
              error={orgRequired}
            />
            {orgRequired && (
              <FieldError>
                Organization name is required for providers.
              </FieldError>
            )}
          </FieldRoot>
        )}

        <Button
          variant="primary"
          onClick={handleSubmit}
          disabled={orgRequired || createUser.isPending || createOrg.isPending}
          className="w-full"
          aria-busy={createUser.isPending || createOrg.isPending}
        >
          {createUser.isPending || createOrg.isPending
            ? "Creating…"
            : "Create User"}
        </Button>

        <Button
          variant="ghost"
          onClick={() => router.push("/login")}
          className="w-full"
        >
          ← Back to login
        </Button>
      </div>
    </div>
  );
}
