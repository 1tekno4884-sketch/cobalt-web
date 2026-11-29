// Natural-language quick add: "call mom fri 5pm !high #home @errands" (mirror of QuickAdd in app/.../data/Planner.kt).
import { today, dayOf, ymd, plusMonths, isoDow } from "./model.js";

const DOW = { mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6, sun: 7, sunday: 7 };
const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function monthDay(mon, day, td) {
  const m = MON.indexOf(mon.toLowerCase().slice(0, 3)) + 1;
  if (!m) return null;
  const t = ymd(td);
  let d = dayOf(t.y, m, day);
  if (ymd(d).m !== m) return null;      // 31 feb etc.
  if (d < td) d = dayOf(t.y + 1, m, day);
  return d;
}

/** → {title, due, dueMin, priority, tags, project, repeat, repeatDays, hasMeta} */
export function parseQuick(input, td = today(), nowMin = new Date().getHours() * 60 + new Date().getMinutes()) {
  let s = " " + input.trim() + " ";
  let due = null, min = null, prio = 1, repeat = "None", rdays = [], project = "";
  const tags = [];
  const take = (re, f) => {
    const m = new RegExp("(?<=\\s)(?:" + re + ")(?=\\s|[.,;!?]\\s)", "iu").exec(s);
    if (!m) return false;
    f(m); s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
    return true;
  };
  take("!(high|h|urgent|1|!)", () => { prio = 2; });
  take("!(low|l|3)", () => { prio = 0; });
  take("!(med|medium|normal|2)", () => { prio = 1; });
  while (take("#([\\p{L}\\p{N}_-]+)", (m) => { const t = m[1].toLowerCase(); if (!tags.includes(t)) tags.push(t); })) {}
  take("@([\\p{L}\\p{N}_-]+)", (m) => { project = m[1]; });

  take("(?:every|each)\\s+(day|weekday|week|month|year)|daily|weekly|monthly|yearly|weekdays", (m) => {
    const w = m[0].toLowerCase().trim().replace(/^(every|each)\s+/, "").trim();
    repeat = { day: "Daily", daily: "Daily", weekday: "Weekdays", weekdays: "Weekdays", week: "Weekly", weekly: "Weekly", month: "Monthly", monthly: "Monthly" }[w] ?? "Yearly";
  });
  if (repeat === "None") take("(?:every|each)\\s+((?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*(?:\\s*(?:,|and|&)\\s*(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*)*)", (m) => {
    const ds = new Set([...m[1].matchAll(/[a-z]+/gi)].map((x) => DOW[x[0].toLowerCase()]).filter(Boolean));
    if (ds.size) { repeat = "Custom"; rdays = [...ds].sort((a, b) => a - b); }
  });

  // time
  const _ = take("(?:at\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)", (m) => {
    let h = (+m[1]) % 12; if (m[3].toLowerCase() === "pm") h += 12;
    min = h * 60 + Math.min(59, +(m[2] || 0));
  }) || take("(?:at\\s+)?([01]?\\d|2[0-3]):([0-5]\\d)", (m) => { min = +m[1] * 60 + +m[2]; })
    || take("at\\s+(\\d{1,2})", (m) => { const h = +m[1]; min = (h >= 1 && h <= 6 ? h + 12 : h) * 60; })
    || take("noon", () => { min = 720; }) || take("midnight", () => { min = 0; })
    || take("tonight", () => { min = 1200; due = td; });

  if (due == null) {
    take("today", () => { due = td; }) || take("(?:tomorrow|tmrw|tmr)", () => { due = td + 1; })
      || take("in\\s+(\\d+)\\s*(day|days|d|week|weeks|w|month|months)", (m) => {
        const n = +m[1], u = m[2][0].toLowerCase();
        due = u === "w" ? td + 7 * n : u === "m" ? plusMonths(td, n) : td + n;
      }) || take("next\\s+week", () => { due = td + 7; })
      || take("(?:(?:on|next|this)\\s+)?(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?", (m) => {
        const want = DOW[m[1].toLowerCase()], cur = isoDow(td);
        due = td + ((want - cur + 6) % 7) + 1;
      }) || take("(?:on\\s+)?(\\d{1,2})\\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*", (m) => { due = monthDay(m[2], +m[1], td); })
      || take("(?:on\\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s+(\\d{1,2})", (m) => { due = monthDay(m[1], +m[2], td); });
  }
  if (repeat !== "None" && due == null) {
    due = td;
    if (repeat === "Custom") while (!rdays.includes(isoDow(due))) due++;
    else if (repeat === "Weekdays") while (isoDow(due) > 5) due++;
  }
  if (min != null && due == null) due = min > nowMin ? td : td + 1;
  const title = s.replace(/\s+/g, " ").trim().replace(/[,;]+$/, "").trim();
  const dueMin = due != null ? min : null;
  const hasMeta = due != null || dueMin != null || prio !== 1 || tags.length > 0 || !!project || repeat !== "None";
  return { title, due, dueMin, priority: prio, tags, project, repeat, repeatDays: rdays, hasMeta };
}
