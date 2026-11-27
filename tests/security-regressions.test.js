import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { getCustomerId, isAdmin } from "../lib/server/auth.js";

const wheelSource = fs.readFileSync("script.js", "utf8");
const adminSource = fs.readFileSync("admin.js", "utf8");

function extractFunction(source, name) {
  const start = source.indexOf("function " + name + "(");
  assert.ok(start >= 0, "Could not find " + name);
  const lineStart = source.lastIndexOf("\n", start - 1) + 1;
  const indent = source.slice(lineStart, start);
  const closePattern = new RegExp("\\n" + indent.replace(/[.*+?^$|()\\[\\]{}]/g, "\\\\$&") + "}");
  const declaration = source.slice(start);
  const open = declaration.indexOf("{");
  const close = declaration.search(closePattern);
  assert.ok(open >= 0 && close > open, "Could not extract " + name);
  return vm.runInNewContext("(" + declaration.slice(0, close + closePattern.exec(declaration).index + 1) + ")");
}

test("malformed percent-encoded player and admin cookies are treated as unauthenticated", () => {
  process.env.ELPATRON_SESSION_SECRET = "unit-test-session-secret";
  const playerRequest = { headers: { cookie: "other=value; elpatron_player=%" } };
  const adminRequest = { headers: { cookie: "elpatron_admin=%E0%A4%A" } };

  assert.doesNotThrow(() => getCustomerId(playerRequest));
  assert.doesNotThrow(() => isAdmin(adminRequest));
  assert.equal(getCustomerId(playerRequest), null);
  assert.equal(isAdmin(adminRequest), false);
});

test("wheel history normalization tolerates malformed storage and bounds its size", () => {
  const normalize = extractFunction(wheelSource, "normalizeSpinHistory");

  assert.deepEqual(JSON.parse(JSON.stringify(normalize(null))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(normalize({ label: "not-an-array" }))), []);

  const normalized = JSON.parse(JSON.stringify(normalize([
    null,
    "invalid",
    { label: "<img src=x>", icon: "<svg>", isWin: "yes", time: "12:00", code: "#EP-1234" },
    { label: 7, icon: 8, isWin: true, time: null, code: {} },
    ...Array.from({ length: 60 }, (_, i) => ({
      label: "Gift " + i, icon: "🎁", isWin: i % 2 === 0, time: "10:00", code: ""
    }))
  ])));

  assert.equal(normalized.length, 50);
  assert.equal(normalized[0].label, "<img src=x>");
  assert.equal(normalized[0].isWin, false);
  assert.equal(normalized[1].label, "Gift 0");
  assert.equal(normalized[1].isWin, true);
});

test("wheel history text is HTML-escaped before it is inserted into the drawer", () => {
  const escape = extractFunction(wheelSource, "escapeHistoryHtml");
  assert.equal(
    escape('<img src=x onerror="alert(1)"> & it\'s'),
    "&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; it&#39;s"
  );
  for (const field of ["icon", "label", "time", "code"]) {
    assert.ok(wheelSource.includes("escapeHistoryHtml(item." + field + ")"),
      "History rendering must escape " + field);
  }
});

test("CSV export neutralizes formula prefixes after whitespace and control characters", () => {
  const csvValue = extractFunction(adminSource, "csvValue");
  for (const value of [
    "=SUM(1,1)",
    " =SUM(1,1)",
    "\t=SUM(1,1)",
    "\r\n+cmd|' /C calc'!A0",
    "\u0000@SUM(1,1)"
  ]) {
    assert.ok(csvValue(value).startsWith('"\''), "CSV formula was not neutralized: " + JSON.stringify(value));
  }
  assert.equal(csvValue("Mountaga"), '"Mountaga"');
});

test("admin logout only switches to the login screen after a successful server response", () => {
  const start = adminSource.indexOf('document.getElementById("logoutButton")');
  const end = adminSource.indexOf("function csvValue", start);
  assert.ok(start >= 0 && end > start, "Could not find admin logout handler");
  const handler = adminSource.slice(start, end);
  assert.match(handler, /if \(!response\.ok\) throw/);
  assert.match(handler, /catch \(error\)/);
  assert.doesNotMatch(handler, /finally/);
});
