const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONEY_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const BLOCKING_AVAILABILITY = new Set(["RESERVED", "MAINTENANCE", "UNAVAILABLE"]);

export function parseDateOnly(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function getRentalDayCount(startDate, endDate) {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end || end < start) {
    return 0;
  }
  return Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
}

function toCents(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }
  const normalized = String(value);
  if (!MONEY_PATTERN.test(normalized)) {
    return null;
  }
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function calculateBookingQuote(startDate, endDate, dailyRate, deposit) {
  const numberOfDays = getRentalDayCount(startDate, endDate);
  const dailyRateCents = toCents(dailyRate);
  const depositCents = toCents(deposit);
  if (!numberOfDays || dailyRateCents === null || depositCents === null) {
    return null;
  }
  const rentalCents = dailyRateCents * numberOfDays;
  const totalCents = rentalCents + depositCents;
  if (!Number.isSafeInteger(totalCents)) {
    return null;
  }
  return {
    numberOfDays,
    rentalAmount: rentalCents / 100,
    depositAmount: depositCents / 100,
    totalAmount: totalCents / 100
  };
}

export function findAvailabilityConflict(startDate, endDate, periods) {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end || end < start || !Array.isArray(periods)) {
    return null;
  }
  return periods.find((period) => {
    if (!BLOCKING_AVAILABILITY.has(period?.status)) {
      return false;
    }
    const periodStart = parseDateOnly(String(period.start_date).slice(0, 10));
    const periodEnd = parseDateOnly(String(period.end_date).slice(0, 10));
    return periodStart && periodEnd && start <= periodEnd && end >= periodStart;
  }) || null;
}

export function validateBookingDates(startDate, endDate, today = new Date()) {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  if (!start || !end) {
    return "Choose valid start and end dates.";
  }
  const todayDate = new Date(Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  ));
  if (start < todayDate) {
    return "The start date cannot be in the past.";
  }
  if (end < start) {
    return "The end date must be on or after the start date.";
  }
  return "";
}
