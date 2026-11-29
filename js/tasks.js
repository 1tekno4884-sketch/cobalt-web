// Tasks view: progress, filters, list (Android TasksScreen).
import * as M from "./model.js";
import { S, edit, render } from "./state.js";
import { $$, esc, icon, toast, dueLabel, fmtTime } from "./dom.js";
import { taskEditor } from "./editors.js";

import { parseQuick } from "./quickadd.js";
const FILTERS = ["Active", "Today", "Upcoming", "Overdue", "Priority", "Done"];
const FILTER_LABEL = { Active: "All" };
const matches = (f, t, td) => f === "Active" ? !t.done : f === "Today" ? !t.done && t.due != null && t.due <= td
  : f === "Upcoming" ? !t.done && t.due != null && t.due > td : f === "Overdue" ? !t.done && t.due != null && t.due < td
  : f === "Priority" ? !t.done && t.priority === 2 : t.done;
const REPEAT_LABEL = Object.fromEntries(M.REPEATS);

export function repeatText(t) {
  if (t.repeat !== "Custom") return REPEAT_LABEL[t.repeat];
  const d = t.repeatDays;
  if (!d.length) return "Custom";
  if (d.length === 7) return "Every day";
  if (d.join() === "1,2,3,4,5") return "Weekdays";
  if (d.join() === "6,7") return "Weekends";
  return "Every " + d.map((x) => new Intl.DateTimeFormat(navigator.language, { weekday: "short" }).format(new Date(2024, 0, x))).join(", ");
}

export function taskRow(t, { compact = false } = {}) {
  const due = dueLabel(t.due);
  const overdue = due?.startsWith("Overdue") && !t.done;
  const prio = ["low", "normal", "high"][t.priority] ?? "normal";
  return `<li class="task ${t.done ? "done" : ""}" data-task="${t.id}">
    <button class="check prio-${prio}" data-toggle="${t.id}" aria-label="${t.done ? "Mark not done" : "Complete"}: ${esc(t.title)}" aria-pressed="${t.done}">${icon("check")}</button>
    <button class="task-body" data-open="${t.id}">
      <span class="title">${esc(t.title)}</span>
      ${t.note && !compact ? `<span class="note">${esc(t.note)}</span>` : ""}
      ${due || t.repeat !== "None" || t.tags?.length || t.proj || t.sub?.length ? `<span class="tags">
        ${t.sub?.length ? `<span class="tag secondary">${t.sub.filter((x) => x.d).length}/${t.sub.length}</span>` : ""}
        ${t.proj ? `<span class="tag tertiary">@${esc(t.proj)}</span>` : ""}
        ${(t.tags ?? []).slice(0, 3).map((x) => `<span class="tag secondary">#${esc(x)}</span>`).join("")}
        ${t.repeat !== "None" ? `<span class="tag tertiary">${icon("repeat")}${esc(repeatText(t))}</span>` : ""}
        ${due ? `<span class="tag ${overdue ? "error" : "secondary"}">${icon("calendar")}${esc(due)}${t.dueMin != null ? " · " + esc(fmtTime(t.dueMin)) : ""}</span>` : ""}
      </span>` : ""}
    </button>
    ${t.priority === 2 ? `<span class="bang" aria-label="High priority">!!</span>` : ""}
  </li>`;
}

/** Shared click handling for task rows anywhere (tasks view, calendar lists). */
export function bindTaskRows(root) {
  $$("[data-toggle]", root).forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const id = Number(b.dataset.toggle);
    const li = b.closest(".task");
    li?.classList.toggle("checking");
    setTimeout(() => edit((doc) => M.toggleTask(doc, id)), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 380);
  }));
  $$("[data-open]", root).forEach((b) => b.addEventListener("click", () => {
    const t = S.doc.tasks.find((x) => x.id === Number(b.dataset.open));
    if (t) taskEditor(t);
  }));
}

export function renderTasks(root) {
  const td = M.today();
  const tasks = S.doc.tasks;
  const doneToday = tasks.filter(M.doneToday).length;
  const total = doneToday + tasks.filter((t) => !t.done).length;
  const f = S.taskFilter;
  const open = tasks.filter((t) => !t.done);
  const counts = {};
  for (const t of open) { for (const g of t.tags ?? []) counts["#" + g] = (counts["#" + g] ?? 0) + 1; if (t.proj) counts["@" + t.proj] = (counts["@" + t.proj] ?? 0) + 1; }
  const scopes = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 20);
  if (S.taskScope && !scopes.includes(S.taskScope) && f !== "Done") S.taskScope = null;
  const inScope = (t) => !S.taskScope || (S.taskScope[0] === "#" ? (t.tags ?? []).includes(S.taskScope.slice(1)) : t.proj === S.taskScope.slice(1));
  const shown = tasks.filter((t) => matches(f, t, td) && inScope(t))
    .sort(f === "Done" ? (a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)
      : (a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || (a.dueMin ?? 1500) - (b.dueMin ?? 1500) || b.priority - a.priority || a.createdAt - b.createdAt);
  const pct = total ? Math.round((doneToday / total) * 100) : 0;
  root.innerHTML = `
    <div class="page-head">
      <h1>Tasks</h1>
      ${tasks.some((t) => t.done) ? `<button class="icon-btn" data-clear title="Clear completed" aria-label="Clear completed">${icon("sweep")}</button>` : ""}
    </div>
    <div class="quick"><label class="field"><span class="sr">Quick add</span><input name="quick" placeholder="Quick add: call mom fri 5pm !high #home" autocomplete="off" maxlength="300"></label>
      <div class="chips quick-prev" data-quick-prev></div></div>
    <section class="card primary-container progress-card">
      <p class="title-m">${total === 0 ? "Nothing on your list" : doneToday === total ? "All done — nice work! 🎉" : `${doneToday} of ${total} done today`}</p>
      <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
    </section>
    <div class="chips filters" role="tablist">${FILTERS.map((x) => `<button class="chip ${x === f ? "on" : ""}" role="tab" aria-selected="${x === f}" data-filter="${x}">${x === f ? icon("check") : ""}${FILTER_LABEL[x] ?? x}${["Overdue", "Priority", "Today"].includes(x) && tasks.filter((t) => matches(x, t, td)).length ? " " + tasks.filter((t) => matches(x, t, td)).length : ""}</button>`).join("")}</div>
    ${scopes.length ? `<div class="chips scopes">${scopes.map((k) => `<button class="chip ${k === S.taskScope ? "on" : ""}" data-scope="${esc(k)}">${esc(k)}</button>`).join("")}</div>` : ""}
    ${shown.length ? `<ul class="task-list">${shown.map((t) => taskRow(t)).join("")}</ul>` : `
      <div class="empty">${icon("tasks", "big")}<h2>${f === "Done" ? "Nothing completed yet" : "You're all caught up"}</h2>
      <p class="muted">${f === "Done" ? "Finished tasks will show up here" : "Tap “New task” to add something"}</p></div>`}
    <button class="fab" data-new>${icon("add")}<span>New task</span></button>`;
  $$("[data-filter]", root).forEach((b) => b.addEventListener("click", () => { S.taskFilter = b.dataset.filter; render(); }));
  $$("[data-scope]", root).forEach((b) => b.addEventListener("click", () => { S.taskScope = S.taskScope === b.dataset.scope ? null : b.dataset.scope; render(); }));
  const q = root.querySelector("[name=quick]");
  const prev = root.querySelector("[data-quick-prev]");
  q.value = S.quickText ?? "";
  const showPrev = () => {
    S.quickText = q.value;
    const p = q.value.trim() ? parseQuick(q.value) : null;
    prev.innerHTML = p?.hasMeta ? [p.due != null ? `<span class="tag secondary">${esc(dueLabel(p.due) ?? "")}${p.dueMin != null ? " · " + esc(fmtTime(p.dueMin)) : ""}</span>` : "",
      p.repeat !== "None" ? `<span class="tag tertiary">${icon("repeat")}${esc(repeatText({ repeat: p.repeat, repeatDays: p.repeatDays }))}</span>` : "",
      p.priority !== 1 ? `<span class="tag secondary">${p.priority === 2 ? "High priority" : "Low priority"}</span>` : "",
      p.project ? `<span class="tag tertiary">@${esc(p.project)}</span>` : "", ...p.tags.map((x) => `<span class="tag secondary">#${esc(x)}</span>`)].join("") : "";
  };
  q.addEventListener("input", showPrev);
  q.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const p = parseQuick(q.value);
    if (!p.title) return;
    S.quickText = "";
    edit((doc) => M.addTask(doc, { title: p.title, priority: p.priority, due: p.due, dueMin: p.dueMin, repeat: p.repeat, repeatDays: p.repeatDays, tags: p.tags, proj: p.project }));
    toast(`Added “${p.title}”`);
    setTimeout(() => root.querySelector("[name=quick]")?.focus(), 30);
  });
  showPrev();
  root.querySelector("[data-new]").addEventListener("click", () => taskEditor(null));
  root.querySelector("[data-clear]")?.addEventListener("click", () => {
    const removed = S.doc.tasks.filter((t) => t.done);
    edit((doc) => M.clearCompleted(doc));
    toast(`Cleared ${removed.length} completed`, "Undo", () => edit((doc) => removed.reduce((d, t) => M.restoreTask(d, t), doc)));
  });
  bindTaskRows(root);
}
