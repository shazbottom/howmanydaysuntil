"use client";

import { useState, useSyncExternalStore } from "react";
import { trackAction } from "../lib/actionAnalytics";

const storageKey = "daysuntil:busy-fridays";
const previewMonths = 3;
const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(storageKey, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(storageKey, refresh);
  };
}

function readStorage() {
  try {
    return window.localStorage.getItem(storageKey) ?? "[]";
  } catch {
    return null;
  }
}

function parseDates(raw: string | null): Set<string> {
  try {
    const values: unknown = JSON.parse(raw ?? "[]");
    if (Array.isArray(values)) {
      return new Set(values.filter(value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)));
    }
  } catch {
    // A damaged saved list can be replaced on the next edit.
  }
  return new Set();
}

export function FridayTracker({ dates, eventName, heading }: { dates: string[]; eventName: string; heading?: string }) {
  const [expanded, setExpanded] = useState(false);
  const [temporary, setTemporary] = useState<Set<string> | null>(null);
  const saved = useSyncExternalStore(subscribe, readStorage, () => "[]");
  if (!dates.length) return null;

  const busy = temporary ?? parseDates(saved);
  const free = dates.filter(date => !busy.has(date)).length;
  const grouped = new Map<string, string[]>();
  for (const day of dates) {
    const month = day.slice(0, 7);
    const days = grouped.get(month);
    if (days) days.push(day);
    else grouped.set(month, [day]);
  }
  const months = [...grouped];

  function update(date?: string) {
    const next = new Set(temporary ?? parseDates(readStorage()));
    if (date) {
      if (next.has(date)) next.delete(date);
      else {
        next.add(date);
        trackAction("friday_mark_busy", { surface: "countdown" });
      }
    } else {
      dates.forEach(day => next.delete(day));
    }
    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...next]));
      setTemporary(null);
      window.dispatchEvent(new Event(storageKey));
    } catch {
      setTemporary(next);
    }
  }

  return (
    <section className="w-full max-w-[31.9rem] rounded-[2rem] bg-[#fdfcf9] px-5 py-6 text-left ring-1 ring-black/6 dark:bg-[#171717] dark:ring-white/10 sm:max-w-[34rem] sm:px-8">
      <h2 className="text-xl font-semibold tracking-tight">{heading ?? `Plan your Fridays until ${eventName}`}</h2>
      <p className="mt-2 text-sm leading-6 text-black/65 dark:text-white/70">
        Select a date to mark it busy. Select it again to free it up.
      </p>
      <div className="my-3 flex flex-wrap items-center justify-between gap-x-2 border-y border-black/8 dark:border-white/10">
        <p role="status" className="font-semibold tabular-nums">
          {free} of {dates.length} {dates.length === 1 ? "Friday" : "Fridays"} free
        </p>
        <button
          type="button"
          disabled={free === dates.length}
          onClick={() => update()}
          className="min-h-11 rounded-lg px-2 text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#169c76] disabled:opacity-45 disabled:no-underline"
        >
          Reset dates
        </button>
      </div>
      {months.slice(0, expanded ? months.length : previewMonths).map(([month, days]) => {
        const label = monthFormat.format(new Date(month + "-01T00:00:00Z"));
        return (
          <div key={month} className="my-4 sm:flex sm:items-center">
            <h3 className="mb-2 text-sm font-semibold sm:mb-0 sm:w-36">{label}</h3>
            <div className="grid grid-cols-5 gap-1.5 sm:flex-1 sm:gap-2">
              {days.map(day => (
                <button
                  key={day}
                  type="button"
                  aria-label={`Busy on Friday, ${Number(day.slice(-2))} ${label}`}
                  aria-pressed={busy.has(day)}
                  onClick={() => update(day)}
                  className="min-h-11 rounded-2xl border border-black/8 bg-[#f3f2ee] text-sm font-semibold tabular-nums hover:border-[#169c76] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#169c76] aria-pressed:bg-[#176f59] aria-pressed:text-white aria-pressed:line-through aria-pressed:decoration-2 dark:border-white/10 dark:bg-[#232625] dark:hover:border-[#4ab494] dark:aria-pressed:bg-[#176f59]"
                >
                  {Number(day.slice(-2))}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      {months.length > previewMonths && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="min-h-11 w-full rounded-2xl border border-black/10 text-sm font-semibold hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-[#169c76] dark:border-white/15 dark:hover:bg-white/5"
        >
          {expanded ? "Show fewer Fridays" : `Show all ${dates.length} Fridays`}
        </button>
      )}
      <p className="mt-3 text-xs leading-5 text-black/65 dark:text-white/70">
        {temporary || saved === null
          ? "Saving is unavailable. Changes last only while this page is open."
          : "Busy dates are saved in this browser across Friday countdowns."}
      </p>
    </section>
  );
}
