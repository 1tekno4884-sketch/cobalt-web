// Notes view (Android Planner.kt NotesScreen): pinned notes first, free text and checklists.
import * as M from "./model.js";
import { S, edit } from "./state.js";
import { $, $$, esc, icon, openDialog, toast } from "./dom.js";

const colorOf = (i) => M.COLORS[i]?.[1];

function card(n) {
  const c = colorOf(n.color);
  return `<button class="note-card" data-note="${n.id}" style="${c ? `--nc:${c}` : ""}">
    ${n.title ? `<span class="title">${esc(n.title)}</span>` : ""}
    ${n.body ? `<span class="body">${esc(n.body)}</span>` : ""}
    ${n.items.slice(0, 5).map((x) => `<span class="ck ${x.d ? "d" : ""}"><i></i>${esc(x.t)}</span>`).join("")}
    ${n.items.length > 5 ? `<span class="muted small">+${n.items.length - 5} more</span>` : ""}
    ${n.items.length ? `<span class="small prog">${n.items.filter((x) => x.d).length}/${n.items.length} done</span>` : ""}
  </button>`;
}

export function renderNotes(root) {
  const notes = [...S.doc.notes].sort((a, b) => b.u - a.u);
  const pinned = notes.filter((n) => n.pin), other = notes.filter((n) => !n.pin);
  root.innerHTML = `
    <div class="page-head"><h1>Notes</h1></div>
    ${!notes.length ? `<div class="empty">${icon("note", "big")}<h2>Jot something down</h2><p class="muted">Notes and checklists, pinned where you need them</p></div>` : ""}
    ${pinned.length ? `<h2 class="sec">${icon("pin")} Pinned</h2><div class="notes-grid">${pinned.map(card).join("")}</div>` : ""}
    ${pinned.length && other.length ? `<h2 class="sec muted">Others</h2>` : ""}
    ${other.length ? `<div class="notes-grid">${other.map(card).join("")}</div>` : ""}
    <button class="fab" data-new>${icon("add")}<span>New note</span></button>`;
  $$("[data-note]", root).forEach((b) => b.addEventListener("click", () => noteEditor(S.doc.notes.find((x) => x.id === Number(b.dataset.note)))));
  $("[data-new]", root).addEventListener("click", () => noteEditor(null));
}

const row = (x) => `<div class="sub-row"><input type="checkbox" ${x.d ? "checked" : ""} aria-label="Done"><input type="text" value="${esc(x.t)}" maxlength="500" placeholder="List item" autocomplete="off"><button type="button" class="icon-btn" data-rm-sub aria-label="Remove item">${icon("close")}</button></div>`;

export function noteEditor(n = null) {
  const e = n ?? { title: "", body: "", items: [], pin: false, color: 0 };
  const colors = M.COLORS.map(([name, hex], i) => `<label class="swatch" title="${esc(name)}" style="--sw:${hex ?? "var(--primary)"}"><input type="radio" name="color" value="${i}" ${e.color === i ? "checked" : ""}><span></span></label>`).join("");
  let deleted = false;
  const d = openDialog(`
    <form method="dialog" class="editor" novalidate>
      <header><h2>${n ? "Note" : "New note"}</h2>
        <label class="icon-btn pin-toggle" title="Pin"><input type="checkbox" name="pin" ${e.pin ? "checked" : ""} aria-label="Pin note">${icon("pin")}</label>
        <button class="icon-btn" value="save" aria-label="Close">${icon("close")}</button></header>
      <label class="field"><span>Title</span><input name="ttl" value="${esc(e.title)}" maxlength="300" autocomplete="off"></label>
      <label class="field"><span>Note</span><textarea name="body" rows="4" maxlength="20000">${esc(e.body)}</textarea></label>
      <fieldset><legend>Checklist</legend><div data-items>${e.items.map(row).join("")}</div>
        <button type="button" class="btn text" data-add>${icon("add")} Add item</button></fieldset>
      <fieldset><legend>Colour</legend><div class="swatches">${colors}</div></fieldset>
      <div class="actions">${n ? `<button type="button" class="btn danger-text" data-delete>${icon("del")} Delete</button>` : ""}<span class="grow"></span><button class="btn filled" value="save">Done</button></div>
    </form>`, { className: "editor-dialog", onClose: () => commit() });
  const f = $("form", d);
  const items = () => $$(".sub-row", f).map((r) => ({ t: $("input[type=text]", r).value.trim(), d: $("input[type=checkbox]", r).checked })).filter((x) => x.t);
  // Notes autosave: whatever closes the dialog keeps what was typed (an empty new note is dropped).
  function commit() {
    if (deleted) return;
    const next = { ...(n ?? {}), id: n?.id ?? 0, title: f.ttl.value.trim(), body: f.body.value.trim(), items: items(), pin: f.pin.checked, color: +(f.color.value || 0) };
    const empty = !next.title && !next.body && !next.items.length;
    if (empty) { if (n) edit((doc) => M.deleteNote(doc, n.id)); return; }
    if (n && JSON.stringify([n.title, n.body, n.items, n.pin, n.color]) === JSON.stringify([next.title, next.body, next.items, next.pin, next.color])) return;
    edit((doc) => M.saveNote(doc, next));
  }
  $("[data-add]", f).addEventListener("click", () => { $("[data-items]", f).insertAdjacentHTML("beforeend", row({ t: "", d: false })); $$("[data-items] input[type=text]", f).at(-1).focus(); });
  f.addEventListener("click", (ev) => { const r = ev.target.closest("[data-rm-sub]"); if (r) r.closest(".sub-row").remove(); });
  f.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.matches(".sub-row input[type=text]")) { ev.preventDefault(); $("[data-add]", f).click(); }
  });
  $("[data-delete]", f)?.addEventListener("click", () => {
    deleted = true; d.close("delete");
    edit((doc) => M.deleteNote(doc, n.id));
    toast("Note deleted", "Undo", () => edit((doc) => M.restoreNote(doc, n)));
  });
  setTimeout(() => { if (!n) f.ttl.focus(); }, 50);
}
