import * as P from "./plan.js";

const $ = (id) => document.getElementById(id);
const today = (() => { const n = new Date(); return P.utc(n.getFullYear(), n.getMonth() + 1, n.getDate()); })();
const year = P.targetYear(today);

const SHAPE_NOTES = {
  gifts: "Follows a typical gift-shopper pattern: quiet in October, a boost in the Black Friday and Cyber Monday weeks, and a second peak two weeks before Christmas. This curve is an assumption, not measured data.",
  online: "Follows official sales of online retailers in Great Britain, 2022 to 2025: 35% above a normal week in November, 25% above in December.",
  nonfood: "Follows official sales of non-food shops in Great Britain, 2022 to 2025: 26% above a normal week in November, 38% above in December.",
  even: "The same amount every week (part weeks get a part share).",
};

// sensible defaults for the season being planned
const defaultStart = (() => {
  const sep1 = P.utc(year, 9, 1);
  return today > sep1 ? today : sep1;
})();
$("start").value = P.iso(defaultStart);
$("std").value = `${year}-12-17`;
$("exp").value = `${year}-12-22`;

let state = {};

function read() {
  const start = $("start").value ? P.parseISO($("start").value) : defaultStart;
  const lastOrder = { standard: $("std").value || null, express: $("exp").value || null };
  return {
    brand: $("brand").value.trim() || "us",
    budget: Math.max(0, Math.round(Number($("budget").value) || 0)),
    start, shape: $("shape").value, lastOrder,
  };
}

function render() {
  const o = read();
  const weeks = P.paceBudget(o.budget, o.start, year, o.shape);
  const keys = P.keyDates(year, o.lastOrder).filter((k) => k.date >= o.start);
  const sends = P.sendPlan(year, o.start, o.brand, o.lastOrder);
  state = { o, weeks, keys, sends };

  const peaks = weeks.length ? P.peakWeeks(weeks) : [];
  const daysLeft = P.daysBetween(today, P.utc(year, 12, 25));
  const bfSpend = weeks.filter((w) => w.weekStart <= P.cyberMonday(year) && w.weekEnd >= P.blackFriday(year))
    .reduce((s, w) => s + w.amount, 0);
  $("kpis").innerHTML = [
    ["Days to Christmas", daysLeft >= 0 ? daysLeft : "–", `${P.fmt(P.utc(year, 12, 25))} ${year}`],
    ["Weeks planned", weeks.length, weeks.length ? `from ${P.fmt(o.start)}` : "start is after Christmas Eve"],
    ["Biggest week", peaks.length ? P.money(peaks[0].amount) : "–", peaks.length > 1 ? `${peaks.length} weeks from ${P.fmt(peaks[0].weekStart)}` : peaks.length ? `w/c ${P.fmt(peaks[0].weekStart)}` : ""],
    ["Black Friday weeks", P.money(bfSpend), o.budget ? `${Math.round((bfSpend / o.budget) * 100)}% of budget` : ""],
    ["Sends planned", sends.length, "email and social"],
  ].map(([l, v, n]) => `<div class="kpi"><div class="label">${l}</div><div class="value">${v}</div><div class="note">${n}</div></div>`).join("");

  $("shape-note").textContent = SHAPE_NOTES[o.shape];
  drawChart(weeks, peaks);
  $("budget-table").innerHTML = weeks.length
    ? `<table><thead><tr><th>Week</th><th class="num">Weeks to Christmas</th><th class="num">Budget</th><th class="num">Share</th></tr></thead><tbody>${
      weeks.map((w) => `<tr><td>${P.fmt(w.weekStart)} – ${P.fmt(w.weekEnd)}</td><td class="num">${w.weeksBefore}</td><td class="num">${P.money(w.amount)}</td><td class="num">${(w.share * 100).toFixed(1)}%</td></tr>`).join("")
    }</tbody></table>` : `<p class="empty">Nothing to plan: the start date is after Christmas Eve.</p>`;
  renderCalendar(keys, sends);
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function renderCalendar(keys, sends) {
  const rows = [
    ...keys.map((k) => ({ date: k.date, kind: k.kind, title: k.title, channel: "", subject: "" })),
    ...sends.map((s) => ({ date: s.date, kind: "send", title: s.title, channel: s.channel, subject: s.subject })),
  ].sort((a, b) => a.date - b.date || (a.kind === "send") - (b.kind === "send"));
  if (!rows.length) { $("calendar").innerHTML = `<p class="empty">No dates left before Christmas.</p>`; return; }
  const tag = { retail: "Key date", deadline: "Deadline", send: "Send" };
  $("calendar").innerHTML = `<table><thead><tr><th>Date</th><th>What</th><th>Type</th></tr></thead><tbody>${
    rows.map((r) => `<tr class="${r.kind}"><td style="white-space:nowrap">${P.fmt(r.date)}</td><td>${esc(r.title)}${
      r.subject ? `<div class="subject">${esc(r.channel)} · “${esc(r.subject)}”</div>` : ""}</td><td><span class="tag ${r.kind}">${tag[r.kind]}</span></td></tr>`).join("")
  }</tbody></table>`;
}

function drawChart(weeks, peaks) {
  const box = $("chart");
  box.querySelector("svg")?.remove();
  if (!weeks.length) return;
  const W = 760, H = 260, m = { t: 26, r: 8, b: 30, l: 56 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const max = Math.max(...weeks.map((w) => w.amount), 1);
  const nice = niceMax(max);
  const step = iw / weeks.length, bw = Math.max(4, step - 2);
  const y = (v) => m.t + ih - (v / nice) * ih;
  const ns = "http://www.w3.org/2000/svg";
  let s = `<svg xmlns="${ns}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly budget chart">`;
  for (let i = 0; i <= 4; i++) {
    const v = (nice * i) / 4;
    s += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/>`;
    s += `<text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${P.money(v)}</text>`;
  }
  // Black Friday marker
  const bf = P.blackFriday(year);
  const bi = weeks.findIndex((w) => w.weekStart <= bf && w.weekEnd >= bf);
  if (bi >= 0) {
    const x = m.l + bi * step + step / 2;
    s += `<line class="marker" x1="${x}" x2="${x}" y1="${m.t - 10}" y2="${m.t + ih}"/>`;
    s += `<text class="marker-label" x="${x + 4}" y="${m.t - 12}">Black Friday</text>`;
  }
  weeks.forEach((w, i) => {
    const x = m.l + i * step + (step - bw) / 2;
    const h = Math.max(0, m.t + ih - y(w.amount));
    const r = Math.min(4, bw / 2, h);
    const top = y(w.amount);
    // bar with rounded top corners only, anchored to the baseline
    const d = `M${x},${m.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${m.t + ih} Z`;
    s += `<g data-i="${i}"><rect class="hit" x="${m.l + i * step}" y="${m.t}" width="${step}" height="${ih}"/>`;
    s += `<path d="${d}" fill="${peaks.includes(w) ? "var(--series-2)" : "var(--series-1)"}"/></g>`;
    if (i % Math.ceil(weeks.length / 9) === 0 || i === weeks.length - 1) {
      s += `<text x="${m.l + i * step + step / 2}" y="${H - 10}" text-anchor="middle">${w.weekStart.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</text>`;
    }
  });
  s += `<line class="axis" x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih}" y2="${m.t + ih}"/></svg>`;
  box.insertAdjacentHTML("afterbegin", s);

  const tip = $("tip");
  box.querySelectorAll("g[data-i]").forEach((g) => {
    g.addEventListener("mousemove", (e) => {
      const w = weeks[+g.dataset.i];
      tip.innerHTML = `<strong>${P.fmt(w.weekStart)} – ${P.fmt(w.weekEnd)}</strong><br>${P.money(w.amount)} · ${(w.share * 100).toFixed(1)}% of budget<br>${w.weeksBefore} week${w.weeksBefore === 1 ? "" : "s"} to Christmas`;
      tip.hidden = false;
      const rb = box.getBoundingClientRect();
      let left = e.clientX - rb.left + 14;
      if (left + tip.offsetWidth > rb.width) left = e.clientX - rb.left - tip.offsetWidth - 14;
      tip.style.left = `${left}px`;
      tip.style.top = `${e.clientY - rb.top - 10}px`;
    });
    g.addEventListener("mouseleave", () => { tip.hidden = true; });
  });
}

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  for (const k of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * p >= v) return k * p;
  return 10 * p;
}

function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$("ics").addEventListener("click", () => {
  const { keys, sends } = state;
  const events = [
    ...keys.map((k) => ({ date: k.date, title: k.title })),
    ...sends.map((s) => ({ date: s.date, title: `${s.channel}: ${s.title}`, description: `Suggested subject: ${s.subject}` })),
  ];
  download(`christmas-campaign-${year}.ics`, P.toICS(events), "text/calendar");
});
$("csv").addEventListener("click", () => {
  const rows = state.weeks.map((w) => ({ week_start: P.iso(w.weekStart), week_end: P.iso(w.weekEnd), weeks_to_christmas: w.weeksBefore, budget_gbp: w.amount, share_pct: (w.share * 100).toFixed(1) }));
  download(`christmas-budget-${year}.csv`, P.toCSV(rows, Object.keys(rows[0] || { week_start: 0 })), "text/csv");
});
$("form").addEventListener("input", render);
render();
