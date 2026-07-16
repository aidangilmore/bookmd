import { serverFetch } from "@/lib/server-api";
import { SessionExpiredBanner } from "@/components/auth/SessionExpiredBanner";
import { UserSwitcher } from "@/components/auth/UserSwitcher";
import type { User } from "@/generated/types.gen";

export default async function LoginPage() {
  let users: User[] = [];
  try {
    const res = await serverFetch<{ data: User[] }>(
      "/api/v1/users?acknowledge_unsafe=true&limit=100",
    );
    users = res.data;
  } catch {
    // UserSwitcher handles empty state
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 dark:bg-gray-950 px-4 py-12">
      <SessionExpiredBanner />
      <UserSwitcher initialUsers={users} />
    </div>
  );
}
