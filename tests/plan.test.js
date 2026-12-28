import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "../js/plan.js";

test("Black Friday and Cyber Monday fall on the right days", () => {
  assert.equal(P.iso(P.blackFriday(2024)), "2024-11-29");
  assert.equal(P.iso(P.blackFriday(2025)), "2025-11-28");
  assert.equal(P.iso(P.blackFriday(2026)), "2026-11-27");
  assert.equal(P.iso(P.blackFriday(2018)), "2018-11-23"); // Nov 1 is a Thursday
  assert.equal(P.iso(P.cyberMonday(2026)), "2026-11-30");
});

test("target year rolls over after Christmas", () => {
  assert.equal(P.targetYear(P.utc(2026, 12, 24)), 2026);
  assert.equal(P.targetYear(P.utc(2026, 12, 25)), 2027);
});

test("budget pacing adds up exactly and follows the shape", () => {
  for (const shape of ["online", "nonfood", "gifts", "even"]) {
    const weeks = P.paceBudget(12345, P.utc(2026, 9, 1), 2026, shape);
    assert.equal(weeks.reduce((s, w) => s + w.amount, 0), 12345);
    assert.equal(P.iso(weeks.at(-1).weekEnd), "2026-12-24");
    assert.equal(P.iso(weeks[0].weekStart), "2026-09-01");
  }
  const peak = (shape) => P.peakWeeks(P.paceBudget(10000, P.utc(2026, 9, 1), 2026, shape)).map((w) => w.weeksBefore);
  assert.deepEqual(peak("online"), [7, 6, 5, 4]); // online sales peak in November
  assert.deepEqual(peak("nonfood"), [3, 2, 1, 0]); // non-food shops peak in December
  assert.deepEqual(P.paceBudget(100, P.utc(2026, 12, 25), 2026), []);
});

test("a part week gets a part share", () => {
  const w = P.paceBudget(1000, P.utc(2026, 12, 15), 2026, "even"); // 3 days + 7 days
  assert.equal(w.length, 2);
  assert.ok(Math.abs(w[0].share - 0.3) < 1e-9);
});

test("send plan drops sends before the start and uses the deadlines", () => {
  const lo = { standard: "2026-12-17", express: "2026-12-22" };
  const all = P.sendPlan(2026, P.utc(2026, 10, 1), "Acme", lo);
  assert.ok(all.some((s) => s.subject.includes("Order by Thu 17 Dec")));
  assert.ok(all.every((s, i) => i === 0 || all[i - 1].date <= s.date));
  const late = P.sendPlan(2026, P.utc(2026, 12, 1), "Acme", lo);
  assert.ok(late.every((s) => s.date >= P.utc(2026, 12, 1)));
  assert.ok(late.length < all.length);
});

test("ICS and CSV exports are well formed", () => {
  const ics = P.toICS([{ date: P.utc(2026, 11, 27), title: "Black Friday, go live; now" }], new Date(0));
  assert.match(ics, /DTSTART;VALUE=DATE:20261127/);
  assert.match(ics, /DTEND;VALUE=DATE:20261128/);
  assert.match(ics, /SUMMARY:Black Friday\\, go live\\; now/);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  const csv = P.toCSV([{ a: 'say "hi"', b: "x,y" }], ["a", "b"]);
  assert.equal(csv, 'a,b\n"say ""hi""","x,y"\n');
});

test("gift plans boost whichever week holds Black Friday", () => {
  for (const y of [2026, 2027, 2028]) {
    const w = P.paceBudget(10000, P.utc(y, 9, 1), y, "gifts");
    const i = w.findIndex((x) => x.weekStart <= P.blackFriday(y) && x.weekEnd >= P.blackFriday(y));
    const plain = P.SHAPES.gifts;
    const ratio = w[i].share / w[i - 1].share;
    const base = plain[w[i].weeksBefore] / plain[w[i - 1].weeksBefore];
    assert.ok(ratio > base * 1.3, `${y}: Black Friday week not boosted`);
  }
});
