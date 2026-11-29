// Search across tasks, events, notes and habits (Android SearchScreen).
import * as M from "./model.js";
import { S, render } from "./state.js";
import { $, $$, esc, icon, dueLabel, fmtDate } from "./dom.js";
import { taskEditor, eventEditor } from "./editors.js";
import { noteEditor } from "./notes.js";
import { habitEditor } from "./habits.js";

export function renderSearch(root) {
  root.innerHTML = `
    <div class="page-head"><h1>Search</h1></div>
    <label class="field"><span class="sr">Search</span><input type="search" name="q" value="${esc(S.q)}" placeholder="Search tasks, events, notes, habits" autocomplete="off"></label>
    <div data-results></div>`;
  const q = $("input[name=q]", root);
  const out = $("[data-results]", root);
  const run = () => {
    S.q = q.value;
    const n = q.value.trim().toLowerCase();
    const has = (...xs) => xs.some((x) => String(x ?? "").toLowerCase().includes(n));
    if (!n) { out.innerHTML = `<p class="muted">Type to search everything. Use #tag or @project to find tagged tasks.</p>`; return; }
    const tasks = S.doc.tasks.filter((t) => has(t.title, t.note, t.proj, (t.tags ?? []).map((x) => "#" + x).join(" "), (t.sub ?? []).map((x) => x.t).join(" "))).sort((a, b) => a.done - b.done).slice(0, 30);
    const events = S.doc.events.filter((e) => has(e.title, e.note, e.loc)).slice(0, 30);
    const notes = S.doc.notes.filter((x) => has(x.title, x.body, x.items.map((i) => i.t).join(" "))).slice(0, 30);
    const habits = S.doc.habits.filter((h) => has(h.name)).slice(0, 30);
    const sec = (title, list, mk) => list.length ? `<h2 class="sec">${title}</h2><ul class="res-list">${list.map(mk).join("")}</ul>` : "";
    const r = (kind, id, title, sub) => `<li><button class="res" data-${kind}="${id}"><span class="title">${esc(title || "Untitled")}</span>${sub ? `<span class="note">${esc(sub)}</span>` : ""}</button></li>`;
    out.innerHTML = [
      sec("Tasks", tasks, (t) => r("t", t.id, t.title, [dueLabel(t.due), t.proj ? "@" + t.proj : "", (t.tags ?? []).map((x) => "#" + x).join(" "), t.done ? "done" : ""].filter(Boolean).join(" · "))),
      sec("Events", events, (e) => r("e", e.id, e.title, fmtDate(e.start, { weekday: "short", month: "short", day: "numeric" }) + (e.loc ? " · " + e.loc : ""))),
      sec("Notes", notes, (x) => r("n", x.id, x.title || x.body.split("\n")[0] || x.items[0]?.t, x.pin ? "Pinned" : "")),
      sec("Habits", habits, (h) => r("h", h.id, ((h.emoji ?? "") + " " + h.name).trim(), "Streak " + M.habitStreak(h))),
    ].join("") || `<p class="muted">Nothing found for “${esc(q.value)}”</p>`;
    $$("[data-t]", out).forEach((b) => b.addEventListener("click", () => taskEditor(S.doc.tasks.find((x) => x.id === +b.dataset.t))));
    $$("[data-e]", out).forEach((b) => b.addEventListener("click", () => { const e = S.doc.events.find((x) => x.id === +b.dataset.e); if (e) eventEditor(e, { day: e.start, occ: e.start }); }));
    $$("[data-n]", out).forEach((b) => b.addEventListener("click", () => noteEditor(S.doc.notes.find((x) => x.id === +b.dataset.n))));
    $$("[data-h]", out).forEach((b) => b.addEventListener("click", () => habitEditor(S.doc.habits.find((x) => x.id === +b.dataset.h))));
  };
  q.addEventListener("input", run);
  run();
  setTimeout(() => q.focus(), 30);
}
