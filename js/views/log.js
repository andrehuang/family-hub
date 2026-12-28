import { html, useState } from "../../vendor/preact-htm.js";
import { useQuery, invalidate } from "../store.js";
import { list, remove } from "../db.js";
import { today, addDays, fmtDay, relDay, fmtTime, diffDays } from "../util.js";
import { KINDS } from "../model.js";
import { Capture } from "../capture.js";

const FILTERS = [["all", "全部"], ...Object.entries(KINDS)];

function dayLabel(day) {
  const n = diffDays(day, today());
  return n >= -1 && n <= 0 ? `${relDay(day)} · ${fmtDay(day)}` : fmtDay(day);
}

export function Log() {
  const [filter, setFilter] = useState("all");
  const entries = useQuery(() => list("entries", { gte: { day: addDays(today(), -90) } }));
  if (!entries) return html`<div class="loading">加载中…</div>`;
  if (entries.error) return html`<div class="loading">读取失败：${entries.error}</div>`;

  const shown = entries.filter((e) => filter === "all" || e.kind === filter);
  const days = [...new Set(shown.map((e) => e.day))].sort().reverse();

  const del = async (e) => {
    if (!confirm(`删除这条记录？\n${e.text}`)) return;
    await remove("entries", e.id);
    invalidate();
  };

  return html`
    <div class="page-head"><h1>记录</h1></div>
    <${Capture} />
    <div class="chips">
      ${FILTERS.map(
        ([k, label]) => html`<button class=${`chip ${filter === k ? "on" : ""}`} onClick=${() => setFilter(k)}>${label}</button>`,
      )}
    </div>
    ${days.length === 0 && html`<p class="muted" style="text-align:center;padding:30px 0">还没有记录。</p>`}
    ${days.map(
      (day) => html`
        <div class="day-label">${dayLabel(day)}</div>
        <section class="card">
          ${shown
            .filter((e) => e.day === day)
            .map(
              (e) => html`
                <div class="entry">
                  <span class=${`tag k-${e.kind}`}>${KINDS[e.kind] || e.kind}</span>
                  <div class="entry-main">
                    <div>${e.text}</div>
                    <div class="muted small">${fmtTime(e.created_at)}${e.author ? ` · ${e.author}` : ""}</div>
                  </div>
                  <button class="x" aria-label="删除" onClick=${() => del(e)}>×</button>
                </div>
              `,
            )}
        </section>
      `,
    )}
  `;
}
