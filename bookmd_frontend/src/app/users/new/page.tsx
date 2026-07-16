"use client";

import { CreateUserForm } from "@/components/auth/CreateUserForm";

export default function CreateUserPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-950 px-4 py-12">
      <CreateUserForm />
    </div>
  );
}
