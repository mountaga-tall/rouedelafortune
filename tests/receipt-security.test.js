import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTicketNumber, parseReceiptDataUrl } from "../lib/server/receipt.js";

test("ticket numbers normalize to a single unique key", () => {
  assert.deepEqual(normalizeTicketNumber("  ab-123 / 45  "), {
    display: "AB-123 / 45",
    normalized: "AB12345"
  });
  assert.equal(normalizeTicketNumber("00001234").normalized, "00001234");
});

test("invalid or overly long ticket numbers are rejected", () => {
  for (const value of ["", "123", "AB!234", "A".repeat(41), "A-".repeat(30)]) {
    assert.throws(() => normalizeTicketNumber(value));
  }
});

test("only small valid JPEG receipt images are accepted", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9]);
  const parsed = parseReceiptDataUrl("data:image/jpeg;base64," + jpeg.toString("base64"));
  assert.equal(parsed.size, jpeg.length);
  assert.equal(parsed.sha256.length, 64);
  assert.deepEqual(parsed.buffer, jpeg);
  assert.throws(() => parseReceiptDataUrl("data:image/png;base64," + jpeg.toString("base64")));
  assert.throws(() => parseReceiptDataUrl("not-a-data-url"));
});
