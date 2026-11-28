import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTicketNumber } from "../lib/server/receipt.js";

test("ticket numbers normalize case, spaces and punctuation to one unique key", () => {
  const first = normalizeTicketNumber("  ab-123 / 45  ");
  const second = normalizeTicketNumber("AB12345");
  assert.deepEqual(first, {
    display: "AB-123 / 45",
    normalized: "AB12345"
  });
  assert.equal(second.normalized, first.normalized);
});

test("leading zeroes are preserved in ticket numbers", () => {
  assert.equal(normalizeTicketNumber("00001234").normalized, "00001234");
});

test("invalid or overly long ticket numbers are rejected", () => {
  for (const value of ["", "123", "AB!234", "A".repeat(41), "A-".repeat(30)]) {
    assert.throws(() => normalizeTicketNumber(value));
  }
});
