// Habits view (Android Planner.kt HabitsScreen): today's check-ins, streaks, 7-day dots and a heat map.
import * as M from "./model.js";
import { S, edit, render } from "./state.js";
import { $, $$, esc, icon, openDialog, toast } from "./dom.js";

const colorOf = (i) => M.COLORS[i]?.[1] ?? "var(--primary)";
const unit = (h, n) => (h.goal > 0 ? "wk" : n === 1 ? "day" : "days");

export function renderHabits(root) {
  const td = M.today();
  const habits = S.doc.habits;
  const due = habits.filter((h) => M.habitScheduled(h, td));
  const doneN = due.filter((h) => h.done.includes(td)).length;
  const sorted = [...habits].sort((a, b) => (M.habitScheduled(b, td) - M.habitScheduled(a, td)) || (a.done.includes(td) - b.done.includes(td)) || a.created - b.created);
  root.innerHTML = `
    <div class="page-head"><h1>Habits</h1></div>
    ${habits.length ? `<section class="card primary-container progress-card">
      <p class="title-m">${!due.length ? "Nothing scheduled today" : doneN === due.length ? "All habits done today 🎉" : `${doneN} of ${due.length} habits today`}</p>
      <div class="bar"><span style="width:${due.length ? Math.round((doneN / due.length) * 100) : 0}%"></span></div></section>` : `
      <div class="empty">${icon("fire", "big")}<h2>Build a streak</h2><p class="muted">Add a daily or weekly habit and check it off</p></div>`}
    <ul class="habit-list">${sorted.map((h) => {
      const on = h.done.includes(td), st = M.habitStreak(h, td), c = colorOf(h.color);
      return `<li class="habit" style="--hc:${c}" data-habit="${h.id}">
        <div class="habit-top">
          <span class="habit-ic" aria-hidden="true">${h.emoji ? esc(h.emoji) : icon("fire")}</span>
          <button class="habit-body" data-open="${h.id}"><span class="title">${esc(h.name)}</span>
            <span class="note">${h.goal > 0 ? `${M.habitWeek(h, td)}/${h.goal} this week` : h.days.length ? h.days.map((d) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d - 1]).join(", ") : "Every day"}${st ? ` · 🔥 ${st} ${unit(h, st)}` : ""}</span></button>
          <button class="habit-check ${on ? "on" : ""}" data-toggle="${h.id}" aria-pressed="${on}" aria-label="${on ? "Uncheck" : "Check in"}: ${esc(h.name)}">${icon("check")}</button>
        </div>
        <div class="habit-days">${[6, 5, 4, 3, 2, 1, 0].map((b) => { const d = td - b; return `<span class="hd ${h.done.includes(d) ? "on" : M.habitScheduled(h, d) ? "" : "off"}" title="${M.toIso(d)}">${h.done.includes(d) ? icon("check") : ""}</span>`; }).join("")}</div>
      </li>`;
    }).join("")}</ul>
    <button class="fab" data-new>${icon("add")}<span>New habit</span></button>`;
  $$("[data-toggle]", root).forEach((b) => b.addEventListener("click", () => edit((doc) => M.toggleHabit(doc, Number(b.dataset.toggle)))));
  $$("[data-open]", root).forEach((b) => b.addEventListener("click", () => habitEditor(S.doc.habits.find((x) => x.id === Number(b.dataset.open)))));
  $("[data-new]", root).addEventListener("click", () => habitEditor(null));
}

function heat(h, td, weeks = 17) {
  const monday = td - (M.isoDow(td) - 1);
  let out = "";
  for (let w = 0; w < weeks; w++) for (let r = 0; r < 7; r++) {
    const d = monday - (weeks - 1 - w) * 7 + r;
    if (d > td) { out += `<i class="hm none"></i>`; continue; }
    out += `<i class="hm ${h.done.includes(d) ? "on" : M.habitScheduled(h, d) ? "" : "off"}" title="${M.toIso(d)}"></i>`;
  }
  return `<div class="heat" style="--hc:${colorOf(h.color)};grid-template-columns:repeat(${weeks},1fr)">${out}</div>`;
}

export function habitEditor(h = null) {
  const td = M.today();
  const e = h ?? { name: "", emoji: "", color: 0, days: [], goal: 0, done: [] };
  const colors = M.COLORS.map(([name, hex], i) => `<label class="swatch" title="${esc(name)}" style="--sw:${hex ?? "var(--primary)"}"><input type="radio" name="color" value="${i}" ${e.color === i ? "checked" : ""}><span></span></label>`).join("");
  const dayBtns = [1, 2, 3, 4, 5, 6, 7].map((d) => `<label title="${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d - 1]}"><input type="checkbox" name="hd" value="${d}" ${e.days.includes(d) ? "checked" : ""}><span>${["M", "T", "W", "T", "F", "S", "S"][d - 1]}</span></label>`).join("");
  const d = openDialog(`
    <form method="dialog" class="editor" novalidate>
      <header><h2>${h ? "Habit" : "New habit"}</h2><button class="icon-btn" value="cancel" aria-label="Close">${icon("close")}</button></header>
      ${h ? `<div class="stats"><div><b>${M.habitStreak(h, td)}</b><span>Streak</span></div><div><b>${M.habitBest(h, td)}</b><span>Best</span></div><div><b>${h.done.length}</b><span>Total</span></div></div>${heat(h, td)}` : ""}
      <div class="row gap"><label class="field" style="width:90px"><span>Icon</span><input name="emoji" value="${esc(e.emoji)}" maxlength="4" autocomplete="off"></label>
        <label class="field grow"><span>Habit</span><input name="nm" value="${esc(e.name)}" maxlength="200" autocomplete="off" required></label></div>
      <fieldset><legend>Colour</legend><div class="swatches">${colors}</div></fieldset>
      <fieldset><legend>Schedule</legend>
        <div class="seg"><label><input type="radio" name="mode" value="daily" ${e.goal ? "" : "checked"}><span>Daily</span></label><label><input type="radio" name="mode" value="weekly" ${e.goal ? "checked" : ""}><span>Weekly goal</span></label></div>
        <div data-daily class="days" style="margin-top:10px">${dayBtns}</div>
        <label class="field" data-weekly style="margin-top:10px"><span>Times per week</span><input type="number" name="goal" min="1" max="7" value="${e.goal || 3}"></label>
        <p class="hint" data-hint></p>
      </fieldset>
      <div class="actions">
        ${h ? `<button type="button" class="btn danger-text" data-delete>${icon("del")} Delete</button>` : ""}
        <span class="grow"></span><button class="btn text" value="cancel">Cancel</button><button class="btn filled" value="save" data-save>${h ? "Save" : "Add habit"}</button>
      </div>
    </form>`, { className: "editor-dialog" });
  const f = $("form", d);
  const sync = () => {
    const weekly = f.mode.value === "weekly";
    $("[data-daily]", f).hidden = weekly; $("[data-weekly]", f).hidden = !weekly;
    $("[data-hint]", f).textContent = weekly ? "" : $$("[name=hd]:checked", f).length ? "Only the days you pick count toward your streak." : "No days picked means every day.";
    $("[data-save]", f).disabled = !f.nm.value.trim();
  };
  f.addEventListener("input", sync); f.addEventListener("change", sync); sync();
  setTimeout(() => { if (!h) f.nm.focus(); }, 50);
  f.addEventListener("submit", (ev) => {
    if (ev.submitter?.value !== "save") return;
    if (!f.nm.value.trim()) { ev.preventDefault(); return; }
    const weekly = f.mode.value === "weekly";
    const fields = { ...(h ?? {}), id: h?.id ?? 0, name: f.nm.value, emoji: f.emoji.value.trim(), color: +(f.color.value || 0),
      goal: weekly ? Math.min(7, Math.max(1, +f.goal.value || 3)) : 0, days: weekly ? [] : $$("[name=hd]:checked", f).map((x) => +x.value) };
    edit((doc) => M.saveHabit(doc, fields));
  });
  $("[data-delete]", f)?.addEventListener("click", () => {
    d.close("delete");
    edit((doc) => M.deleteHabit(doc, h.id));
    toast("Habit deleted", "Undo", () => edit((doc) => M.restoreHabit(doc, h)));
  });
}
