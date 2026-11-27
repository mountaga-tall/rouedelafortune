import test from "node:test";
import assert from "node:assert/strict";
import { parseReceiptOCRText } from "../receipt-ocr.js";

test("extracts a date-based unique ticket, total and date from receipt OCR text", () => {
  const result = parseReceiptOCRText(
    "EL PATRON\nTicket : 20261127-1000112\nDate : 27/11/2026\nTOTAL TTC 5 500 CFA",
    86.4
  );
  assert.equal(result.ticketNumber, "20261127-1000112");
  assert.equal(result.amountCfa, 5500);
  assert.equal(result.date, "2026-11-27");
  assert.equal(result.confidence, 86);
});

test("extracts common French date and amount formats", () => {
  const result = parseReceiptOCRText("N° ticket AB-1234567\nNet à payer : 4.000 FCFA\nDate 2026-12-01", 61);
  assert.equal(result.ticketNumber, "AB-1234567");
  assert.equal(result.amountCfa, 4000);
  assert.equal(result.date, "2026-12-01");
});

test("returns null rather than inventing missing fields", () => {
  const result = parseReceiptOCRText("EL PATRON\nMerci de votre visite", 22);
  assert.equal(result.ticketNumber, null);
  assert.equal(result.amountCfa, null);
  assert.equal(result.date, null);
  assert.equal(result.confidence, 22);
});

test("rejects impossible calendar dates", () => {
  const result = parseReceiptOCRText("Ticket 20261127-1000112\nDate 31/02/2026\nTotal 5 500 CFA");
  assert.equal(result.date, null);
});
