"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Brand } from "../components/Brand";
import { CalendarExportMenu } from "../components/CalendarExportMenu";
import { CalculatorNavButton } from "../components/CalculatorNavButton";
import type { CountdownLinkItem } from "../components/CountdownLinkList";
import { CountdownDisplay } from "../components/CountdownDisplay";
import { CountrySelectorDropdown } from "../components/CountrySelectorDropdown";
import { EventChipList, type EventChip } from "../components/EventChipList";
import { EventInput } from "../components/EventInput";
import { JsonLd } from "../components/JsonLd";
import { MyCountdownsDropdown } from "../components/MyCountdownsDropdown";
import { SeoHubFactsSection } from "../components/SeoHubFactsSection";
import { ThemeToggle } from "../components/ThemeToggle";
import { events } from "../data/events";
import { getCountdown, startOfLocalDay, type CountdownResult } from "../lib/countdown";
import { getCountdownActions } from "../lib/countdownActions";
import { trackAction } from "../lib/actionAnalytics";
import { formatShortDate } from "../lib/dateFormat";
import { resolveEventDate } from "../lib/eventCountdown";
import { getNextEasterDate } from "../lib/easterDate";
import { getNextDecadeDate, getNextMonthDate, getNextYearDate } from "../lib/milestoneDates";
import { parseInput, type ParseResult } from "../lib/parseInput";
import { getSeoLandingPath } from "../lib/seoLandingPages";
import { getSeoHubFacts } from "../lib/seoHubFacts";
import { createOrganizationJsonLd, createWebsiteJsonLd } from "../lib/structuredData";

interface ResolvedCountdownState {
  label: string;
  inputValue: string;
  countdown: CountdownResult;
  selectedSlug: string | null;
}

const QUICK_EVENT_CHIPS: EventChip[] = [
  { slug: "christmas", label: "Christmas" },
  { slug: "halloween", label: "Halloween" },
  { slug: "new-year", label: "New Year" },
  { slug: "valentines-day", label: "Valentine's Day" },
  { slug: "thanksgiving", label: "Thanksgiving" },
  { slug: "black-friday", label: "Black Friday" },
  { slug: "easter", label: "Easter" },
];

const POPULAR_COUNTDOWN_LINKS = [
  { href: "/days-until-christmas", label: "Days until Christmas" },
  { href: "/days-until-halloween", label: "Days until Halloween" },
  { href: "/days-until-new-year", label: "Days until New Year" },
  { href: "/days-until-valentines-day", label: "Days until Valentine's Day" },
  { href: "/days-until-thanksgiving", label: "Days until Thanksgiving" },
  { href: "/days-until-black-friday", label: "Days until Black Friday" },
];

const PLANNING_TOOL_LINKS: CountdownLinkItem[] = [
  { href: "/2026-countdown-calendar", label: "2026 countdown calendar" },
  { href: "/year-planner", label: "Plan the rest of the year" },
  { href: "/fridays-left-this-year", label: "Fridays left this year" },
  { href: "/weekends-left-this-year", label: "Weekends left this year" },
  { href: "/working-days-left-this-year", label: "Working days left this year" },
  { href: "/countdown-widget", label: "Build a countdown widget" },
  { href: "/calendar-days-vs-business-days", label: "Calendar days vs business days" },
  { href: "/how-leap-years-affect-date-calculations", label: "How leap years affect dates" },
];

const CALCULATOR_TOOL_LINKS: CountdownLinkItem[] = [
  { href: "/days-between-dates", label: "Calculate days between two dates" },
  { href: "/business-days-until", label: "Count business days until a date" },
  { href: "/add-or-subtract-date", label: "Add or subtract time from a date" },
  { href: "/days-until-i-retire", label: "Calculate days until retirement" },
];

const MILESTONE_BUTTONS = [
  { label: "Next Month", getTargetDate: getNextMonthDate },
  { label: "Next Year", getTargetDate: getNextYearDate },
  { label: "Next Decade", getTargetDate: getNextDecadeDate },
] as const;

const MAJOR_EVENT_SLUGS = [
  "christmas",
  "halloween",
  "new-year",
  "valentines-day",
  "thanksgiving",
  "easter",
] as const;

const CHRISTMAS_FLYBY_FRAME = "/seasonal/1.svg";
const CHRISTMAS_HEADER_COLOR_CLASS_NAME = "bg-[#E40A2D] dark:bg-[#b20d2c]";
const SITE_URL = "https://daysuntil.is";

function formatCalendarDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

function isSameLocalDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

function getNextWeekdayDate(weekday: number, now: Date): Date {
  const currentWeekday = now.getDay();
  const offset = (weekday - currentWeekday + 7) % 7;

  if (offset === 0) {
    return now;
  }

  const candidate = new Date(now);
  candidate.setDate(now.getDate() + offset);

  return startOfLocalDay(candidate);
}

function resolveParseResultToState(
  parseResult: ParseResult,
  rawInput: string,
  now: Date,
): { state: ResolvedCountdownState | null; error: string | null } {
  if (parseResult.type === "invalid") {
    return {
      state: null,
      error: "Invalid date. Try formats like: 25 Dec 2026, 2026-12-25, or 25/12/2026.",
    };
  }

  if (parseResult.type === "date") {
    const targetDate = isSameLocalDay(parseResult.value.date, now)
      ? now
      : startOfLocalDay(parseResult.value.date);

    if (targetDate < now && !isSameLocalDay(targetDate, now)) {
      return {
        state: null,
        error: "That date has already passed. Enter a future date instead.",
      };
    }

    return {
      state: {
        label: formatShortDate(targetDate, "en-GB"),
        inputValue: formatShortDate(targetDate, "en-GB"),
        countdown: getCountdown(targetDate, now),
        selectedSlug: null,
      },
      error: null,
    };
  }

  if (parseResult.type === "year") {
    const targetDate = new Date(parseResult.value.year, 0, 1);

    if (targetDate < startOfLocalDay(now)) {
      return {
        state: null,
        error: "That year has already started. Enter a future year instead.",
      };
    }

    return {
      state: {
        label: parseResult.value.year.toString(),
        inputValue: rawInput,
        countdown: getCountdown(targetDate, now),
        selectedSlug: null,
      },
      error: null,
    };
  }

  if (parseResult.type === "weekday") {
    const targetDate = getNextWeekdayDate(parseResult.value.weekday, now);

    return {
      state: {
        label: parseResult.value.label,
        inputValue: rawInput,
        countdown: getCountdown(targetDate, now),
        selectedSlug: parseResult.value.label.toLowerCase(),
      },
      error: null,
    };
  }

  const targetDate = resolveEventDate(parseResult.event, now);

  if (!targetDate) {
    return {
      state: null,
      error: "That event is not supported yet.",
    };
  }

  return {
    state: {
      label: parseResult.event.name,
      inputValue: parseResult.event.name,
      countdown: getCountdown(targetDate, now),
      selectedSlug: parseResult.event.slug,
    },
    error: null,
  };
}

function buildStateFromQuery(input: string, now: Date = new Date()): {
  state: ResolvedCountdownState | null;
  error: string | null;
} {
  return resolveParseResultToState(parseInput(input), input, now);
}

function buildStateFromTargetDate(
  label: string,
  targetDate: Date,
  selectedSlug: string | null = null,
  now: Date = new Date(),
): { state: ResolvedCountdownState | null; error: string | null } {
  const normalizedTargetDate = startOfLocalDay(targetDate);

  if (normalizedTargetDate < startOfLocalDay(now)) {
    return {
      state: null,
      error: "That date has already passed. Enter a future date instead.",
    };
  }

  return {
    state: {
      label,
      inputValue: label,
      countdown: getCountdown(normalizedTargetDate, now),
      selectedSlug,
    },
    error: null,
  };
}

function getDefaultHomepageState(now: Date = new Date()): ResolvedCountdownState {
  const christmasEvent = events.find((event) => event.slug === "christmas");

  if (!christmasEvent) {
    throw new Error("Default homepage event is missing.");
  }

  const targetDate = resolveEventDate(christmasEvent, now);

  if (!targetDate) {
    throw new Error("Unable to resolve the default homepage event date.");
  }

  return {
    label: christmasEvent.name,
    inputValue: christmasEvent.name,
    countdown: getCountdown(targetDate, now),
    selectedSlug: christmasEvent.slug,
  };
}

function getNearestMajorEventLink(now: Date): CountdownLinkItem | null {
  const candidates = MAJOR_EVENT_SLUGS.map((slug) => {
    const event = events.find((candidate) => candidate.slug === slug);
    const targetDate = event ? resolveEventDate(event, now) : null;

    if (!event || !targetDate) {
      return null;
    }

      return {
      href: getSeoLandingPath(event.slug),
      label: `Days until ${event.name}`,
      targetDate,
    };
  }).filter(
    (
      candidate,
    ): candidate is {
      href: string;
      label: string;
      targetDate: Date;
    } => candidate !== null,
  );

  candidates.sort((left, right) => left.targetDate.getTime() - right.targetDate.getTime());
  return candidates[0] ?? null;
}

function getComingUpSoonLinks(now: Date): CountdownLinkItem[] {
  const nextYear = getNextYearDate(now);
  const nearestMajorEvent = getNearestMajorEventLink(now);

  const links: CountdownLinkItem[] = [
    { href: "/days-until-weekend", label: "Days until the weekend" },
    {
      href: `/days-until-${nextYear.getFullYear()}`,
      label: `Next year (${nextYear.getFullYear()})`,
    },
  ];

  if (nearestMajorEvent) {
    links.push(nearestMajorEvent);
  }

  return links;
}

function HomepageChipLinks({
  title,
  links,
  emphasis = "standard",
}: {
  title: string;
  links: CountdownLinkItem[];
  emphasis?: "primary" | "standard" | "muted";
}) {
  const sectionClasses =
    emphasis === "primary"
      ? "mt-20 w-full border-t border-black/10 pt-14 text-center dark:border-white/10"
      : emphasis === "muted"
        ? "mt-24 w-full border-t border-black/8 pt-14 text-center dark:border-white/8"
        : "mt-22 w-full border-t border-black/10 pt-14 text-center dark:border-white/10";
  const titleClasses =
    emphasis === "primary"
      ? "text-sm uppercase tracking-[0.24em] text-black/56 dark:text-white/58"
      : emphasis === "muted"
        ? "text-sm uppercase tracking-[0.24em] text-black/38 dark:text-white/40"
        : "text-sm uppercase tracking-[0.24em] text-black/45 dark:text-white/46";
  const chipClasses =
    emphasis === "muted"
      ? "rounded-[0.95rem] border border-black/4 bg-[#f0ede6] px-4 py-2.5 text-[13px] font-medium text-black/60 shadow-[0_1px_2px_rgba(16,24,40,0.035)] transition-[background-color,border-color,color,transform,box-shadow] duration-200 hover:border-black/7 hover:bg-[#e9e5dc] hover:text-black/72 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169c76]/14 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-white/7 dark:bg-[#181a19] dark:text-white/60 dark:shadow-[0_1px_2px_rgba(0,0,0,0.12)] dark:hover:bg-[#1e201f] dark:hover:text-white/76 dark:focus-visible:ring-[#4ab494]/18 dark:focus-visible:ring-offset-[#0d0d0d]"
      : emphasis === "primary"
        ? "rounded-[0.95rem] border border-black/6 bg-[#f2f0ea] px-4 py-2.5 text-[13px] font-medium text-black/72 shadow-[0_1px_2px_rgba(16,24,40,0.045)] transition-[background-color,border-color,color,transform,box-shadow] duration-200 hover:border-black/9 hover:bg-[#ebe8e0] hover:text-black/84 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169c76]/16 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-white/9 dark:bg-[#1b1d1c] dark:text-white/72 dark:shadow-[0_1px_2px_rgba(0,0,0,0.15)] dark:hover:bg-[#212423] dark:hover:text-white/84 dark:focus-visible:ring-[#4ab494]/22 dark:focus-visible:ring-offset-[#0d0d0d]"
        : "rounded-[0.95rem] border border-black/5 bg-[#f1efe9] px-4 py-2.5 text-[13px] font-medium text-black/68 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-[background-color,border-color,color,transform,box-shadow] duration-200 hover:border-black/8 hover:bg-[#ebe8e0] hover:text-black/78 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#169c76]/16 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-white/8 dark:bg-[#1a1c1b] dark:text-white/68 dark:shadow-[0_1px_2px_rgba(0,0,0,0.14)] dark:hover:bg-[#202322] dark:hover:text-white/82 dark:focus-visible:ring-[#4ab494]/22 dark:focus-visible:ring-offset-[#0d0d0d]";

  return (
    <section className={sectionClasses}>
      <h2 className={titleClasses}>{title}</h2>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {links.map((link) => (
          <Link key={link.href} href={link.href} className={chipClasses}>
            {link.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

function HomepageEditorialSection() {
  return (
    <section className="mt-4 mb-8 w-full rounded-[2rem] border border-[#d9d2c3] bg-[linear-gradient(180deg,#fffdf8_0%,#f6f1e6_100%)] px-6 py-7 text-left shadow-[0_12px_30px_rgba(109,94,61,0.08)] dark:border-[#403a33] dark:bg-[linear-gradient(180deg,#1f1c19_0%,#181614_100%)] dark:shadow-[0_12px_30px_rgba(0,0,0,0.2)] sm:px-8">
      <h2 className="text-[clamp(1rem,2.1vw,1.15rem)] font-semibold tracking-[0.08em] text-[#5c5a73] dark:text-[#c8c5e6]">
        What you can do here
      </h2>
      <div className="mt-4 space-y-4 text-sm leading-6 text-black/62 dark:text-white/64 sm:text-base">
        <p>
          Count down to your next trip, holiday, or milestone. See the date, then compare how many
          calendar days and business days remain to prepare.
        </p>
        <p>
          Choose a published holiday calendar for a business-day estimate, copy a calculation link
          to revisit it, or add your target date to your calendar. Employer schedules and personal
          leave can differ.
        </p>
      </div>
    </section>
  );
}

const subscribeToHydration = () => () => {};

export default function Home() {
  // Keep the prerender and first client render identical across dates and time zones.
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const homepageNow = useMemo(() => hydrated ? new Date() : null, [hydrated]);
  const defaultHomepageState = useMemo(
    () => homepageNow ? getDefaultHomepageState(homepageNow) : null,
    [homepageNow],
  );
  const [query, setQuery] = useState("Christmas");
  const [selection, setResolvedState] = useState<ResolvedCountdownState | null>();
  const resolvedState = selection === undefined ? defaultHomepageState : selection;
  const [error, setError] = useState<string | null>(null);
  const comingUpSoonLinks = useMemo(() => homepageNow ? getComingUpSoonLinks(homepageNow) : [], [homepageNow]);
  const showChristmasFlyby = resolvedState?.selectedSlug === "christmas";
  const selectedFactSet = useMemo(
    () => getSeoHubFacts(resolvedState?.selectedSlug ?? ""),
    [resolvedState?.selectedSlug],
  );

  function submitQuery(nextQuery: string) {
    const result = buildStateFromQuery(nextQuery);
    if (result.state) trackAction("calculation", { surface: "home" });

    setQuery(nextQuery);
    setResolvedState(result.state);
    setError(result.error);
  }

  function submitMilestone(label: string, targetDate: Date) {
    const result = buildStateFromTargetDate(label, targetDate);
    if (result.state) trackAction("calculation", { surface: "home" });

    setQuery(label);
    setResolvedState(result.state);
    setError(result.error);
  }

  function submitQuickChip(event: EventChip) {
    if (event.slug === "easter") {
      const result = buildStateFromTargetDate(event.label, getNextEasterDate(), event.slug);
      if (result.state) trackAction("calculation", { surface: "home" });

      setQuery(event.label);
      setResolvedState(result.state);
      setError(result.error);
      return;
    }

    submitQuery(event.label);
  }

  return (
    <main className="min-h-screen bg-background px-4 py-4 text-foreground sm:px-6 sm:py-10">
      <JsonLd data={[createWebsiteJsonLd(), createOrganizationJsonLd()]} />
      <div className="mx-auto flex min-h-screen max-w-4xl flex-col items-center">
        <div className="flex w-full flex-col items-center gap-4 sm:flex-row sm:justify-between">
          <Link
            href="/"
            className="text-sm tracking-[0.24em] text-black/50 transition hover:text-black dark:text-white/72 dark:hover:text-white"
          >
            <Brand variant="horizontal" height={55} className="h-10 w-auto sm:h-[55px]" />
          </Link>
          <div className="flex w-full flex-wrap items-center justify-center gap-2 sm:w-auto sm:justify-end sm:gap-3">
            <CountrySelectorDropdown />
            <CalculatorNavButton />
            <ThemeToggle />
            <MyCountdownsDropdown />
          </div>
        </div>
        <section className="mt-4 flex w-full flex-1 flex-col items-center text-center sm:mt-6">
          <div className="w-full max-w-[46rem]">
            <EventInput
              value={query}
              onValueChange={(value) => {
                setQuery(value);
                setError(null);
              }}
              errorId={error ? "homepage-query-error" : undefined}
              onSubmit={() => submitQuery(query)}
              onDatePick={(nextDate) => {
                setQuery(nextDate);
                submitQuery(nextDate);
              }}
              fieldLabel="Enter a date or event"
              placeholder="Try Christmas, Friday, or 25 Dec 2026"
              variant="preview"
            />
          </div>
          <nav aria-label="Friday planners" className="mt-3 flex flex-wrap items-center justify-center gap-x-4 text-sm font-medium">
            <Link className="py-3 underline underline-offset-4" href="/days-until-friday">Days until Friday</Link>
            <Link className="py-3 underline underline-offset-4" href="/fridays-until-summer">Fridays until summer</Link>
            <Link className="py-3 underline underline-offset-4" href="/fridays-until-christmas">Fridays until Christmas</Link>
          </nav>
          <p role="status" aria-atomic="true" className="sr-only">
            {resolvedState
              ? `${resolvedState.label}: ${resolvedState.countdown.daysRemaining} days remaining.`
              : ""}
          </p>
          {error ? (
            <p id="homepage-query-error" role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </p>
          ) : null}
          <div className="relative mt-6 w-full max-w-[31.9rem] sm:mt-12 sm:max-w-[34rem]">
            {showChristmasFlyby ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-[4.8rem] z-10 h-7 overflow-hidden sm:h-[4.75rem]"
              >
                <div className="daysuntil-christmas-flyby absolute left-0 top-0">
                  <img
                    src={CHRISTMAS_FLYBY_FRAME}
                    alt=""
                    className="h-auto w-[8rem] drop-shadow-[0_1px_1px_rgba(255,255,255,0.18)] dark:invert sm:w-[17.5rem]"
                  />
                </div>
              </div>
            ) : null}
            <CountdownDisplay
              label={resolvedState?.label ?? "Countdown"}
              countdown={resolvedState?.countdown ?? null}
              fullHeightWhenEmpty
              headerColorClassName={
                showChristmasFlyby
                  ? CHRISTMAS_HEADER_COLOR_CLASS_NAME
                  : "bg-[#6495ED] dark:bg-[#4b74be]"
              }
            />
          </div>
          {resolvedState ? (
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Link
                href={getCountdownActions(resolvedState.countdown.targetDate, resolvedState.label).business}
                onClick={() => trackAction("tool_followthrough", { surface: "home", tool: "business-days-until" })}
                className="inline-flex min-h-11 items-center rounded-[0.95rem] bg-[#315da8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#274b88] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#315da8] dark:bg-[#4b74be]"
              >
                Compare business days
              </Link>
              <Link
                href={getCountdownActions(resolvedState.countdown.targetDate, resolvedState.label).save}
                onClick={() => trackAction("tool_followthrough", { surface: "home" })}
                className="inline-flex min-h-11 items-center rounded-[0.95rem] border border-black/6 bg-[#f3f2ee] px-4 py-2.5 text-sm font-medium text-black hover:bg-[#eceae4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#315da8] dark:border-white/10 dark:bg-[#1d1f1e] dark:text-white/88"
              >
                Save this countdown
              </Link>
              <CalendarExportMenu
                event={{
                  title: resolvedState.label,
                  date: formatCalendarDate(resolvedState.countdown.targetDate),
                  description: `Live countdown to ${resolvedState.label}.`,
                  url: resolvedState.selectedSlug
                    ? `${SITE_URL}${getSeoLandingPath(resolvedState.selectedSlug)}`
                    : SITE_URL,
                  fileName:
                    resolvedState.selectedSlug ??
                    `countdown-${formatCalendarDate(resolvedState.countdown.targetDate)}`,
                }}
              />
            </div>
          ) : null}
          <div className="mt-5 flex w-full max-w-[34rem] flex-wrap justify-center gap-2 sm:gap-3">
            {MILESTONE_BUTTONS.map((milestone) => {
              const isSelected = resolvedState?.label === milestone.label;

              return (
                <button
                  key={milestone.label}
                  type="button"
                  onClick={() => {
                    const targetDate = milestone.getTargetDate();
                    submitMilestone(milestone.label, targetDate);
                  }}
                  className={`rounded-[1.05rem] px-4 py-2.5 text-[13px] font-medium transition-[background-color,border-color,color,transform,box-shadow] duration-200 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0d0d0d] sm:px-5 sm:py-3 sm:text-sm ${
                    isSelected
                      ? "border border-[#B0C4DE] bg-[#B0C4DE] text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_2px_rgba(16,24,40,0.04)] hover:bg-[#a7bdd8] focus-visible:ring-[#B0C4DE]/34 dark:border-[#7f96b1] dark:bg-[#7f96b1] dark:text-[#0d1117] dark:hover:bg-[#8ca3be] dark:focus-visible:ring-[#B0C4DE]/30"
                      : "border border-black/6 bg-[#f3f2ee] text-black shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:bg-[#eceae4] focus-visible:ring-[#169c76]/20 dark:border-white/10 dark:bg-[#1d1f1e] dark:text-white/88 dark:shadow-[0_1px_2px_rgba(0,0,0,0.18)] dark:hover:bg-[#232625] dark:focus-visible:ring-[#4ab494]/28"
                  }`}
                >
                  {milestone.label}
                </button>
              );
            })}
          </div>
          <div className="mt-6 w-full max-w-[34rem]">
            <EventChipList
              events={QUICK_EVENT_CHIPS}
              selectedSlug={resolvedState?.selectedSlug ?? null}
              onSelect={submitQuickChip}
              variant="preview"
            />
          </div>
          <HomepageEditorialSection />
          {selectedFactSet ? <SeoHubFactsSection factSet={selectedFactSet} /> : null}
        </section>
        <HomepageChipLinks title="Popular countdowns" links={POPULAR_COUNTDOWN_LINKS} emphasis="primary" />
        <HomepageChipLinks title="Coming up soon" links={comingUpSoonLinks} />
        <HomepageChipLinks title="Useful calculators" links={CALCULATOR_TOOL_LINKS} />
        <HomepageChipLinks title="Planning tools" links={PLANNING_TOOL_LINKS} emphasis="muted" />
      </div>
    </main>
  );
}
