"use client";

/** Centered card used by login/register — the only pages without the Shell. */
export function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="text-2xl font-semibold tracking-tight">Dispatch</p>
          <p className="eyebrow mt-1">Last-mile delivery tracker</p>
        </div>
        <div className="rounded-lg border border-line bg-card p-6">{children}</div>
      </div>
    </div>
  );
}
