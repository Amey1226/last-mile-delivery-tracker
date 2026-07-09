"use client";

import type { HistoryRow } from "@/lib/client";
import { dateTime, STATUS_LABEL } from "@/lib/client";

/**
 * The tracking manifest: every immutable history row as a stamped entry.
 * Newest last (reads top-to-bottom like a courier log).
 */
export function Timeline({ history }: { history: HistoryRow[] }) {
  return (
    <ol className="relative ml-2 border-l-2 border-line">
      {history.map((row, i) => {
        const last = i === history.length - 1;
        return (
          <li key={row.id} className="relative pb-5 pl-5 last:pb-0">
            <span
              aria-hidden
              className={`absolute -left-[7px] top-1 block h-3 w-3 rounded-full border-2 ${
                last ? "border-accent bg-accent" : "border-line bg-card"
              }`}
            />
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className={`text-sm font-semibold ${last ? "text-accent-deep" : ""}`}>
                {STATUS_LABEL[row.status]}
              </span>
              <span className="font-mono text-xs text-ink-soft">{dateTime(row.timestamp)}</span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                by {row.actorRole.toLowerCase()}
              </span>
            </div>
            {row.note && <p className="mt-0.5 text-sm text-ink-soft">{row.note}</p>}
          </li>
        );
      })}
    </ol>
  );
}
