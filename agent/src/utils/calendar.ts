export const SLOT_MIN_DATE = "2027-01-12";
export const SLOT_MAX_DATE = "2027-02-06";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const CLOSED_SUNDAYS = ["2027-01-17", "2027-01-24", "2027-01-31"];

/**
 * Extracts YYYY-MM-DD in IST (Asia/Kolkata) from an ISO timestamp.
 */
export function extractIstDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    // Fallback if caller passes plain YYYY-MM-DD
    const match = isoTimestamp.match(/\d{4}-\d{2}-\d{2}/);
    if (match) return match[0];
    throw new Error(`Invalid timestamp: ${isoTimestamp}`);
  }

  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Adds N calendar days to a YYYY-MM-DD string safely in UTC (no DST drift).
 */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function getDayOfWeekIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function getDayName(dateStr: string): string {
  return DAY_NAMES[getDayOfWeekIndex(dateStr)];
}

export function isSunday(dateStr: string): boolean {
  return getDayOfWeekIndex(dateStr) === 0;
}

export function isWithinSlotRange(dateStr: string): boolean {
  return dateStr >= SLOT_MIN_DATE && dateStr <= SLOT_MAX_DATE;
}

export function isBookableDate(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && isWithinSlotRange(dateStr) && !isSunday(dateStr);
}

/**
 * Generates a compact (~110 tokens) calendar table anchored to the thread's `now`
 * so the LLM never does date math in its head.
 */
export function buildCalendarReference(nowIso: string): string {
  const today = extractIstDate(nowIso);
  const tomorrow = addDays(today, 1);
  const dayAfter = addDays(today, 2);

  const upcomingLines: string[] = [];
  for (let offset = 0; offset <= 10; offset++) {
    const d = addDays(today, offset);
    const day = getDayName(d);
    const note =
      offset === 0
        ? " (TODAY / aaj)"
        : offset === 1
          ? " (TOMORROW / kal)"
          : offset === 2
            ? " (DAY AFTER / parso)"
            : "";
    const closed = day === "Sunday" ? " [CLOSED - SUNDAY]" : "";
    upcomingLines.push(`- ${d}: ${day}${note}${closed}`);
  }

  return [
    `Reference now: ${nowIso} (IST date: ${today}, ${getDayName(today)})`,
    `Quick Hinglish map: aaj=${today}, kal=${tomorrow}, parso=${dayAfter}`,
    `Valid booking range: ${SLOT_MIN_DATE} to ${SLOT_MAX_DATE} (Mon-Sat only; closed Sundays: ${CLOSED_SUNDAYS.join(", ")})`,
    `Upcoming calendar:`,
    ...upcomingLines,
  ].join("\n");
}