import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBookingQuote,
  findAvailabilityConflict,
  getRentalDayCount,
  parseDateOnly,
  validateBookingDates
} from "../src/services/booking.js";

test("parses real calendar dates and rejects malformed or impossible dates", () => {
  assert.equal(parseDateOnly("2026-02-28").getUTCDate(), 28);
  assert.equal(parseDateOnly("2026-02-30"), null);
  assert.equal(parseDateOnly("2026/02/28"), null);
});

test("counts rental days inclusively and rejects reversed ranges", () => {
  assert.equal(getRentalDayCount("2026-12-01", "2026-12-01"), 1);
  assert.equal(getRentalDayCount("2026-12-01", "2026-12-03"), 3);
  assert.equal(getRentalDayCount("2026-12-03", "2026-12-01"), 0);
});

test("calculates precise inclusive rental quote in cents", () => {
  assert.deepEqual(
    calculateBookingQuote("2026-12-01", "2026-12-03", "12.50", "5.25"),
    {
      numberOfDays: 3,
      rentalAmount: 37.5,
      depositAmount: 5.25,
      totalAmount: 42.75
    }
  );
  assert.equal(calculateBookingQuote("2026-12-01", "2026-12-02", "1.999", "0"), null);
});

test("date validation rejects past and reversed ranges", () => {
  const today = new Date(2026, 10, 15, 12);
  assert.equal(validateBookingDates("2026-11-14", "2026-11-15", today), "The start date cannot be in the past.");
  assert.equal(validateBookingDates("2026-11-16", "2026-11-15", today), "The end date must be on or after the start date.");
  assert.equal(validateBookingDates("2026-11-15", "2026-11-15", today), "");
});

test("finds inclusive overlap only for blocking availability states", () => {
  const periods = [
    { status: "MAINTENANCE", start_date: "2026-12-05", end_date: "2026-12-08" },
    { status: "AVAILABLE", start_date: "2026-12-01", end_date: "2026-12-12" }
  ];
  assert.equal(findAvailabilityConflict("2026-12-08", "2026-12-10", periods), periods[0]);
  assert.equal(findAvailabilityConflict("2026-12-09", "2026-12-10", periods), null);
});
