// Holiday campaign planner: pure functions, no DOM. Used by app.js and the tests.

const DAY = 86400000;

/** A date at midnight UTC, so day maths never trips over clock changes. */
export function utc(y, m, d) {
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(date, n) {
  return new Date(date.getTime() + n * DAY);
}

export function daysBetween(a, b) {
  return Math.round((b.getTime() - a.getTime()) / DAY);
}

export function iso(date) {
  return date.toISOString().slice(0, 10);
}

export function parseISO(s) {
  const [y, m, d] = s.split("-").map(Number);
  return utc(y, m, d);
}

/** Thanksgiving is the 4th Thursday of November; Black Friday is the day after. */
export function blackFriday(year) {
  const nov1 = utc(year, 11, 1);
  const firstThu = 1 + ((4 - nov1.getUTCDay() + 7) % 7);
  return utc(year, 11, firstThu + 21 + 1);
}

export function cyberMonday(year) {
  return addDays(blackFriday(year), 3);
}

/** The Christmas a planner opened on `today` is working towards (from Christmas Day, next year's). */
export function targetYear(today) {
  const y = today.getUTCFullYear();
  return today >= utc(y, 12, 25) ? y + 1 : y;
}

/**
 * Weekly retail sales in September, October, November and December compared with a normal
 * week (February to September average), Great Britain, averaged over 2022 to 2025.
 * Source: ONS Retail Sales Index, pounds data (see build/build_curves.py).
 */
export const MONTH_LEVEL = {
  online: [0.967, 1.08, 1.347, 1.248],
  nonfood: [1.002, 1.086, 1.255, 1.379],
};

/**
 * The ONS gives one figure per month, so every week in a month shares that month's level.
 * Its December starts about four weeks before Christmas Eve, so weeks 0 to 3 are December,
 * 4 to 7 November, 8 to 11 October and 12 to 16 September.
 */
const byWeek = ([sep, oct, nov, dec]) => [
  ...Array(4).fill(dec), ...Array(4).fill(nov), ...Array(4).fill(oct), ...Array(5).fill(sep)];

/**
 * Spending weight by week before Christmas (index 0 = the 7 days before 25 Dec).
 * "online" and "nonfood" are measured. "gifts" is an assumption you can edit: a curve that
 * peaks two weeks out, plus a boost in the Black Friday and Cyber Monday weeks.
 */
export const SHAPES = {
  online: byWeek(MONTH_LEVEL.online),
  nonfood: byWeek(MONTH_LEVEL.nonfood),
  gifts: [0.07, 0.13, 0.15, 0.13, 0.11, 0.09, 0.07, 0.06, 0.05, 0.045, 0.04,
          0.035, 0.03, 0.025, 0.02, 0.015, 0.01],
  even: Array(17).fill(1),
};

/** The "gifts" plan spends this much more in the week of Black Friday and the week of Cyber Monday. */
export const BLACK_FRIDAY_BOOST = 1.4;

/**
 * Weekly budget from `start` to Christmas Eve, following a demand shape.
 * Returns [{weekStart, weekEnd, weeksBefore, amount, share}], oldest first.
 * Amounts are whole pounds and add up exactly to `budget`.
 */
export function paceBudget(budget, start, year, shape = "online") {
  const eve = utc(year, 12, 24);
  if (start > eve) return [];
  const weights = SHAPES[shape] || SHAPES.even;
  const weeks = [];
  for (let end = eve; end >= start; end = addDays(end, -7)) {
    const weekStart = addDays(end, -6) < start ? start : addDays(end, -6);
    const weeksBefore = weeks.length;
    const days = daysBetween(weekStart, end) + 1;
    let w = (weights[Math.min(weeksBefore, weights.length - 1)] || 0) * (days / 7);
    if (shape === "gifts") {
      const holds = (d) => d >= weekStart && d <= end;
      if (holds(blackFriday(year)) || holds(cyberMonday(year))) w *= BLACK_FRIDAY_BOOST;
    }
    weeks.push({ weekStart, weekEnd: end, weeksBefore, w });
  }
  weeks.reverse();
  const total = weeks.reduce((s, x) => s + x.w, 0) || 1;
  let allocated = 0;
  const out = weeks.map((x) => {
    const amount = Math.floor((budget * x.w) / total);
    allocated += amount;
    return { weekStart: x.weekStart, weekEnd: x.weekEnd, weeksBefore: x.weeksBefore, amount, share: x.w / total };
  });
  // hand out the leftover pounds one at a time, biggest weeks first, so the total is exact
  const bySize = [...out].sort((a, b) => b.share - a.share);
  for (let i = 0; allocated < budget && bySize.length; i++, allocated++) bySize[i % bySize.length].amount++;
  return out;
}

/** Key retail dates for the season. Last order dates are inputs: carriers change them every year. */
export function keyDates(year, lastOrder = {}) {
  const dates = [
    { date: blackFriday(year), title: "Black Friday", kind: "retail" },
    { date: cyberMonday(year), title: "Cyber Monday", kind: "retail" },
    { date: utc(year, 12, 24), title: "Christmas Eve", kind: "retail" },
    { date: utc(year, 12, 25), title: "Christmas Day", kind: "retail" },
    { date: utc(year, 12, 26), title: "Boxing Day sales", kind: "retail" },
  ];
  if (lastOrder.standard) dates.push({ date: parseISO(lastOrder.standard), title: "Last order date: standard delivery", kind: "deadline" });
  if (lastOrder.express) dates.push({ date: parseISO(lastOrder.express), title: "Last order date: express delivery", kind: "deadline" });
  return dates.sort((a, b) => a.date - b.date);
}

/**
 * Email and social send plan. Each send sits relative to a key date, and sends
 * before `start` are dropped. Subjects are starting points to rewrite in your own voice.
 */
export function sendPlan(year, start, brand = "us", lastOrder = {}) {
  const bf = blackFriday(year);
  const cm = cyberMonday(year);
  const plan = [
    { date: addDays(bf, -14), title: "Gift guide launch", channel: "Email + social", subject: `The ${year} gift guide is here` },
    { date: addDays(bf, -3), title: "Black Friday teaser", channel: "Email", subject: `Black Friday starts Friday: early access for subscribers` },
    { date: bf, title: "Black Friday offer goes live", channel: "Email + paid social", subject: `It's live: Black Friday at ${brand}` },
    { date: addDays(bf, 2), title: "Weekend reminder", channel: "Social", subject: `Still time to save this weekend` },
    { date: cm, title: "Cyber Monday last chance", channel: "Email", subject: `Last chance: Cyber Monday ends at midnight` },
    { date: addDays(cm, 7), title: "Gifts for everyone on your list", channel: "Email", subject: `Gifts sorted in five minutes` },
    { date: utc(year, 12, 15), title: "Bestsellers before they sell out", channel: "Email + social", subject: `Our most-gifted pieces, while stock lasts` },
  ];
  if (lastOrder.standard) {
    const d = parseISO(lastOrder.standard);
    plan.push({ date: addDays(d, -2), title: "Standard delivery deadline reminder", channel: "Email", subject: `Order by ${fmt(d)} for delivery before Christmas` });
  }
  if (lastOrder.express) {
    const d = parseISO(lastOrder.express);
    plan.push({ date: d, title: "Express delivery: final call", channel: "Email + paid social", subject: `Final call: order today with express delivery` });
    plan.push({ date: addDays(d, 1), title: "Too late to post? Send an e-gift card", channel: "Email", subject: `Too late for the post? Send a gift card in seconds` });
  }
  plan.push({ date: utc(year, 12, 24), title: "Merry Christmas from the team", channel: "Email + social", subject: `Merry Christmas from all of us at ${brand}` });
  return plan.filter((p) => p.date >= start).sort((a, b) => a.date - b.date);
}

export function fmt(date) {
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function money(n) {
  return "£" + Math.round(n).toLocaleString("en-GB");
}

function icsEscape(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

/** All-day calendar events in iCalendar format, importable into Google, Outlook and Apple calendars. */
export function toICS(events, stamp = new Date()) {
  const dt = (d) => iso(d).replace(/-/g, "");
  const now = stamp.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//holiday-campaign-planner//EN", "CALSCALE:GREGORIAN"];
  events.forEach((e, i) => {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${dt(e.date)}-${i}@holiday-campaign-planner`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${dt(e.date)}`,
      `DTEND;VALUE=DATE:${dt(addDays(e.date, 1))}`,
      `SUMMARY:${icsEscape(e.title)}`,
    );
    if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(rows, columns) {
  return [columns.join(","), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";
}

/** The weeks that share the highest spend, within a pound of each other. */
export function peakWeeks(weeks) {
  const max = Math.max(...weeks.map((w) => w.amount));
  return weeks.filter((w) => max - w.amount <= 1);
}
