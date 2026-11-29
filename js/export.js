// Export (JSON backup, tasks CSV, calendar ICS). Mirrors Android data/Export.kt.
import * as M from "./model.js";

const csv = (v) => (/[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const pad = (n) => String(n).padStart(2, "0");
const d8 = (day) => M.toIso(day).replaceAll("-", "");
const dt = (day, min) => d8(day + Math.floor(min / 1440)) + `T${pad(Math.floor(min / 60) % 24)}${pad(min % 60)}00`;
const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r/g, "").replace(/\n/g, "\\n");

export function tasksCsv(doc) {
  const rows = ["title,done,due,time,priority,repeat,project,tags,subtasks,notes"];
  for (const t of [...doc.tasks].sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity))) {
    rows.push([t.title, t.done ? "yes" : "no", t.due != null ? M.toIso(t.due) : "", t.dueMin != null ? M.minToHHMM(t.dueMin) : "", ["low", "normal", "high"][t.priority] ?? "normal",
      t.repeat, t.proj ?? "", (t.tags ?? []).join(" "), (t.sub ?? []).map((x) => (x.d ? "[x] " : "[ ] ") + x.t).join("; "), t.note].map(csv).join(","));
  }
  return rows.join("\r\n") + "\r\n";
}

export function ics(doc) {
  const out = [];
  const line = (s) => { while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); } out.push(s); };
  const BY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
  line("BEGIN:VCALENDAR"); line("VERSION:2.0"); line("PRODID:-//Cobalt//Cobalt web//EN"); line("CALSCALE:GREGORIAN");
  for (const e of doc.events) {
    line("BEGIN:VEVENT"); line(`UID:e${e.id}@cobalt.app`); line(`SUMMARY:${esc(e.title)}`);
    if (e.allDay) { line(`DTSTART;VALUE=DATE:${d8(e.start)}`); line(`DTEND;VALUE=DATE:${d8(e.end + 1)}`); }
    else if (e.kind === "reminder") { line(`DTSTART:${dt(e.start, e.sMin)}`); line(`DTEND:${dt(e.start, e.sMin)}`); }
    else { line(`DTSTART:${dt(e.start, e.sMin)}`); line(`DTEND:${dt(e.end, e.eMin <= e.sMin && e.end === e.start ? e.sMin : e.eMin)}`); }
    if (e.note) line(`DESCRIPTION:${esc(e.note)}`);
    if (e.loc) line(`LOCATION:${esc(e.loc)}`);
    const rule = { None: null, Daily: "FREQ=DAILY", Weekdays: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", Weekly: "FREQ=WEEKLY", Biweekly: "FREQ=WEEKLY;INTERVAL=2", Monthly: "FREQ=MONTHLY", Yearly: "FREQ=YEARLY",
      Custom: "FREQ=WEEKLY;BYDAY=" + (e.repeatDays.length ? e.repeatDays : [M.isoDow(e.start)]).map((d) => BY[d - 1]).join(",") }[e.repeat];
    if (rule) line("RRULE:" + rule + (e.until != null ? `;UNTIL=${d8(e.until)}` : ""));
    for (const k of e.skip) line(e.allDay ? `EXDATE;VALUE=DATE:${d8(k)}` : `EXDATE:${dt(k, e.sMin)}`);
    for (const m of e.remind) { line("BEGIN:VALARM"); line("ACTION:DISPLAY"); line(`DESCRIPTION:${esc(e.title)}`); line(`TRIGGER:-PT${m}M`); line("END:VALARM"); }
    line("END:VEVENT");
  }
  for (const t of doc.tasks) {
    line("BEGIN:VTODO"); line(`UID:t${t.id}@cobalt.app`); line(`SUMMARY:${esc(t.title)}`);
    if (t.due != null) line(t.dueMin != null ? `DUE:${dt(t.due, t.dueMin)}` : `DUE;VALUE=DATE:${d8(t.due)}`);
    if (t.note) line(`DESCRIPTION:${esc(t.note)}`);
    if (t.tags?.length) line(`CATEGORIES:${t.tags.map(esc).join(",")}`);
    line(`PRIORITY:${[9, 5, 1][t.priority] ?? 5}`); line(`STATUS:${t.done ? "COMPLETED" : "NEEDS-ACTION"}`); line("END:VTODO");
  }
  line("END:VCALENDAR");
  return out.join("\r\n") + "\r\n";
}

/** Same document as the Android backup (Repo.exportJson), so either app can restore it. */
export const backupJson = (doc) => JSON.stringify({ app: "cobalt", format: 1, exportedAt: Date.now(), tasks: doc.tasks.map(toWireTask), events: doc.events, habits: doc.habits, notes: doc.notes }, null, 2);
const toWireTask = (t) => t;

export function download(kind, doc) {
  const day = M.toIso(M.today());
  const [name, type, text] = kind === "csv" ? [`cobalt-tasks-${day}.csv`, "text/csv", tasksCsv(doc)] : kind === "ics" ? [`cobalt-${day}.ics`, "text/calendar", ics(doc)] : [`cobalt-backup-${day}.json`, "application/json", backupJson(doc)];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
