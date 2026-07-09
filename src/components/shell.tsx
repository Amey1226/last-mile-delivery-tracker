"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Session } from "@/lib/client";

/** Loads the session; redirects to /login when absent or the role is wrong. */
export function useSession(roles?: Session["role"][]) {
  const [session, setSession] = useState<Session | null>(null);
  const router = useRouter();

  useEffect(() => {
    api<Session>("/api/auth/me")
      .then((s) => {
        if (roles && !roles.includes(s.role)) {
          router.replace(homeFor(s.role));
        } else {
          setSession(s);
        }
      })
      .catch(() => router.replace("/login"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return session;
}

export function homeFor(role: Session["role"]): string {
  return role === "ADMIN" ? "/admin" : role === "AGENT" ? "/agent" : "/orders";
}

const NAV: Record<Session["role"], { href: string; label: string }[]> = {
  CUSTOMER: [
    { href: "/orders", label: "My orders" },
    { href: "/orders/new", label: "New order" },
  ],
  AGENT: [{ href: "/agent", label: "My deliveries" }],
  ADMIN: [
    { href: "/admin", label: "Orders" },
    { href: "/admin/config", label: "Zones & rates" },
    { href: "/admin/new-order", label: "New order" },
  ],
};

export function Shell({ session, children }: { session: Session; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-6 px-4">
          <Link href={homeFor(session.role)} className="flex items-baseline gap-2">
            <span className="text-base font-semibold tracking-tight">Dispatch</span>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
              {session.role}
            </span>
          </Link>
          <nav className="flex gap-1 text-sm">
            {NAV[session.role].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  pathname === item.href
                    ? "bg-accent-soft text-accent-deep"
                    : "text-ink-soft hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-ink-soft sm:inline">{session.name}</span>
            <button
              onClick={logout}
              className="rounded-md border border-line px-3 py-1.5 text-sm text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}
