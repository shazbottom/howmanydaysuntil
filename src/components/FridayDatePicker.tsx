"use client";

import { useState, useSyncExternalStore } from "react";
import { FridayTracker } from "./FridayTracker";

const day = 86_400_000;

function isoDate(timestamp: number) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function localDate() {
  const now = new Date();
  return isoDate(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function subscribe(refresh: () => void) {
  const interval = window.setInterval(refresh, 30_000);
  window.addEventListener("focus", refresh);
  return () => {
    window.clearInterval(interval);
    window.removeEventListener("focus", refresh);
  };
}

export function FridayDatePicker({ today: snapshot }: { today: string }) {
  const today = useSyncExternalStore(subscribe, localDate, () => snapshot);
  return <DateRange key={today} today={today} />;
}

function DateRange({ today }: { today: string }) {
  const start = new Date(today + "T00:00:00Z");
  const first = start.getTime() + ((5 - start.getUTCDay() + 7) % 7) * day;
  const defaultEnd = isoDate(first + 35 * day);
  const anniversary = new Date(start);
  anniversary.setUTCFullYear(start.getUTCFullYear() + 1);
  // Clamp February 29 to the last day of February next year.
  if (anniversary.getUTCMonth() !== start.getUTCMonth()) anniversary.setUTCDate(0);
  const max = isoDate(anniversary.getTime());
  const [end, setEnd] = useState(defaultEnd);
  const valid = end.length === 10 && end >= today && end <= max;
  const dates: string[] = [];
  if (valid) {
    const last = Date.parse(end + "T00:00:00Z");
    for (let friday = first; friday <= last; friday += 7 * day) {
      dates.push(isoDate(friday));
    }
  }
  const count = dates.length;
  return (
    <div className="w-full max-w-[31.9rem] space-y-5 text-left sm:max-w-[34rem]">
      <label className="block">
        <span className="text-xl font-semibold tracking-tight">How many Fridays until…</span>
        <input
          type="date"
          min={today}
          max={max}
          defaultValue={defaultEnd}
          onChange={event => setEnd(event.currentTarget.value)}
          className="mt-3 block min-h-12 w-full min-w-0 rounded-2xl border border-black/15 bg-white px-4 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#169c76] dark:border-white/20 dark:bg-[#171717] dark:scheme-dark"
        />
      </label>
      <p role="status" className="text-sm leading-6 text-black/65 dark:text-white/70">
        {!valid
          ? "Choose a date from today through one year from today."
          : count === 0
            ? "No Fridays in this range. Choose a later date."
            : `${count} ${count === 1 ? "Friday" : "Fridays"} from your local date (${today}) through the selected date. Both dates count if they fall on a Friday.`}
      </p>
      <FridayTracker
        dates={dates}
        eventName="Selected date"
        heading={end === defaultEnd ? "Your next six Fridays" : "Plan your Fridays"}
      />
    </div>
  );
}
