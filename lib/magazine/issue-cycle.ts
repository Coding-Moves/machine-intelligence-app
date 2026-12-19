import { ISSUE_CYCLE_DAYS } from "./publication-readiness.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatIssueDate(value: string | null) {
  return value
    ? new Date(value).toLocaleDateString("en-PK", {
        timeZone: "Asia/Karachi",
        dateStyle: "long",
      })
    : "Not published yet";
}

export function issueCycleDates(windowStart: string, now = Date.now()) {
  const earliest = Date.parse(windowStart) + ISSUE_CYCLE_DAYS * DAY_MS;
  return {
    earliest: new Date(earliest).toISOString(),
    daysRemaining: Math.max(0, Math.ceil((earliest - now) / DAY_MS)),
  };
}
