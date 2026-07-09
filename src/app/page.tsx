"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, type Session } from "@/lib/client";
import { homeFor } from "@/components/shell";

// Landing: forward to the role's home, or to login.
export default function Home() {
  const router = useRouter();
  useEffect(() => {
    api<Session>("/api/auth/me")
      .then((s) => router.replace(homeFor(s.role)))
      .catch(() => router.replace("/login"));
  }, [router]);
  return <p className="py-20 text-center text-sm text-ink-soft">Loading…</p>;
}
