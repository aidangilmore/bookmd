"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/Button";
import { Menu } from "@base-ui/react/menu";
import { cn } from "@/lib/variants";

export function NavShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isPatient = user?.user_type === "PATIENT";
  const isProvider = user?.user_type === "PROVIDER";

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  const navItems = isPatient
    ? [
        { label: "Dashboard", href: "/patient" },
        { label: "Find a Provider", href: "/patient/providers" },
      ]
    : isProvider
      ? [{ label: "Dashboard", href: "/provider" }]
      : [];

  return (
    <div className="min-h-screen">
      {/* Skip to content link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white dark:bg-gray-950 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-700 focus:shadow-lg focus:outline-2 focus:outline-primary-500"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <Link
              href={
                isPatient ? "/patient" : isProvider ? "/provider" : "/login"
              }
              className="text-lg font-bold text-primary-600"
              aria-label="BookMD Home"
            >
              BookMD
            </Link>

            {/* Desktop nav */}
            <nav
              className="hidden items-center gap-1 sm:flex"
              aria-label="Main navigation"
            >
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={pathname === item.href ? "page" : undefined}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    pathname === item.href
                      ? "bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
                      : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            {/* Mobile hamburger menu */}
            {navItems.length > 0 && (
              <div className="sm:hidden">
                <Menu.Root>
                  <Menu.Trigger
                    aria-label="Open navigation menu"
                    className="rounded-md p-1.5 text-gray-600 dark:text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:text-gray-100 dark:hover:text-gray-100"
                  >
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={2}
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                      />
                    </svg>
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup className="z-50 mt-2 min-w-[12rem] rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-950 py-1 shadow-lg">
                        {navItems.map((item) => (
                          <Menu.Item
                            key={item.href}
                            className="cursor-pointer px-4 py-2 text-sm text-gray-700 dark:text-gray-300 dark:text-gray-300 dark:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800 hover:outline-none data-[highlighted]:bg-gray-100"
                            onClick={() => router.push(item.href)}
                          >
                            {item.label}
                          </Menu.Item>
                        ))}
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden flex-col items-end sm:flex">
              <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                {user?.first_name} {user?.last_name}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400 dark:text-gray-500">
                {user?.user_type === "PATIENT" ? "Patient" : "Provider"}
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              Log out
            </Button>
          </div>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-6">
        {children}
      </main>
    </div>
  );
}
