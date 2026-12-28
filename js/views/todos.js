import { html, useState } from "../../vendor/preact-htm.js";
import { useQuery, invalidate } from "../store.js";
import { list, insert, update, remove } from "../db.js";
import { shortDate } from "../util.js";
import { CATEGORIES, STATUSES } from "../model.js";

function TodoItem({ todo, expanded, onToggle }) {
  const [note, setNote] = useState("");
  const lastNote = todo.note ? todo.note.split("\n").pop() : "";

  const setStatus = async (status) => {
    await update("todos", todo.id, { status });
    invalidate();
  };
  const addNote = async (e) => {
    e.preventDefault();
    const n = note.trim();
    if (!n) return;
    await update("todos", todo.id, { note: [todo.note, `${shortDate()} ${n}`].filter(Boolean).join("\n") });
    setNote("");
    invalidate();
  };
  const del = async () => {
    if (!confirm(`删除「${todo.title}」？`)) return;
    await remove("todos", todo.id);
    invalidate();
  };

  return html`
    <li class=${`todo ${todo.status}`}>
      <div class="todo-head">
        <button
          class="check"
          aria-label=${todo.status === "done" ? "标为未完成" : "标为完成"}
          onClick=${() => setStatus(todo.status === "done" ? "open" : "done")}
        >
          ${todo.status === "done" ? "✓" : ""}
        </button>
        <button class="todo-title" onClick=${onToggle}>
          <span>${todo.title}</span>
          <span class="tag">${CATEGORIES[todo.category] || "其他"}</span>
        </button>
      </div>
      ${!expanded && lastNote && html`<div class="todo-last muted small">${lastNote}</div>`}
      ${expanded &&
      html`
        <div class="todo-body">
          ${todo.note && html`<pre class="notes">${todo.note}</pre>`}
          <form class="inline" onSubmit=${addNote}>
            <input placeholder="加一条进展，比如：房东说周三来修" value=${note} onInput=${(e) => setNote(e.target.value)} />
            <button class="btn small ghost" disabled=${!note.trim()}>加</button>
          </form>
          <div class="seg">
            ${Object.entries(STATUSES).map(
              ([s, label]) => html`<button type="button" class=${todo.status === s ? "on" : ""} onClick=${() => setStatus(s)}>${label}</button>`,
            )}
          </div>
          <div class="todo-foot"><button class="link danger" onClick=${del}>删除</button></div>
        </div>
      `}
    </li>
  `;
}

export function Todos() {
  const todos = useQuery(() => list("todos", { order: "created_at", asc: true }));
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("other");
  const [openId, setOpenId] = useState(null);
  const [showDone, setShowDone] = useState(false);
  if (!todos) return html`<div class="loading">加载中…</div>`;
  if (todos.error) return html`<div class="loading">读取失败：${todos.error}</div>`;

  const add = async (e) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    await insert("todos", { title: t, category, status: "open", note: "" });
    setTitle("");
    invalidate();
  };

  const group = (status) => todos.filter((t) => t.status === status);
  const section = (label, items) =>
    items.length > 0 &&
    html`
      <section class="card">
        <h2>${label} · ${items.length}</h2>
        <ul>
          ${items.map(
            (t) => html`
              <${TodoItem}
                key=${t.id}
                todo=${t}
                expanded=${openId === t.id}
                onToggle=${() => setOpenId(openId === t.id ? null : t.id)}
              />
            `,
          )}
        </ul>
      </section>
    `;
  const done = group("done");

  return html`
    <div class="page-head"><h1>家里的事</h1></div>
    <section class="card">
      <form class="inline" onSubmit=${add}>
        <input placeholder="要办的事、要买的东西…" value=${title} onInput=${(e) => setTitle(e.target.value)} />
        <select aria-label="分类" value=${category} onChange=${(e) => setCategory(e.target.value)}>
          ${Object.entries(CATEGORIES).map(([k, label]) => html`<option value=${k}>${label}</option>`)}
        </select>
        <button class="btn small" disabled=${!title.trim()}>加</button>
      </form>
    </section>
    ${section("跟进中", group("waiting"))} ${section("待办", group("open"))}
    ${todos.length === 0 && html`<p class="muted" style="text-align:center;padding:30px 0">还没有待办。</p>`}
    ${done.length > 0 &&
    html`
      <p style="text-align:center;margin:4px 0 12px">
        <button class="link" onClick=${() => setShowDone(!showDone)}>${showDone ? "收起" : "显示"}已完成的 ${done.length} 件</button>
      </p>
    `}
    ${showDone && section("已完成", done)}
  `;
}
