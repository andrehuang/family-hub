import { html, useState } from "../../vendor/preact-htm.js";
import { useQuery, invalidate } from "../store.js";
import { cloud, list, insert, remove, getSettings, setSetting } from "../db.js";
import { today, addDays, diffDays, fmtDay, relDay, pregnancy } from "../util.js";
import { MEDS, BP_HIGH, CATEGORIES, weightEntry, bpEntry } from "../model.js";
import { weekTip } from "../ai.js";
import { Capture } from "../capture.js";

const TRIMESTERS = ["孕早期", "孕中期", "孕晚期"];
const WEIGHT_EVERY = 7; // 天
const BP_EVERY = 3;

function Tip({ week, settings }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const tip = settings[`tip_w${week}`];
  if (tip) return html`<p class="tip">${tip}</p>`;
  if (!cloud) return null;
  const load = async () => {
    setBusy(true);
    setErr("");
    try {
      await setSetting(`tip_w${week}`, await weekTip(week));
      invalidate();
    } catch (e) {
      setErr(e.message || String(e));
    }
    setBusy(false);
  };
  return html`
    <button class="link" disabled=${busy} onClick=${load}>${busy ? "生成中…" : "看看本周提示"}</button>
    ${err && html`<p class="err">${err}</p>`}
  `;
}

function Hero({ settings, go }) {
  const p = pregnancy(settings.due_date);
  if (!p) {
    return html`
      <section class="card">
        <p style="margin-bottom:10px">还没有设置预产期，设置后这里会显示孕周。</p>
        <button class="btn" onClick=${() => go("settings")}>去设置</button>
      </section>
    `;
  }
  return html`
    <section class="hero">
      <div class="hero-top">
        <span class="pill">${TRIMESTERS[p.trimester - 1]}</span>
        <span>${fmtDay(today())}</span>
      </div>
      <div class="hero-week">
        <span class="pre">孕</span>
        <span class="num">${p.week}</span>
        <span class="unit">周</span>
        <span class="plus">+ ${p.day} 天</span>
      </div>
      <div class="bar"><i style=${`width:${(p.pct * 100).toFixed(1)}%`}></i></div>
      <div class="hero-sub">
        预产期 ${fmtDay(settings.due_date, { weekday: false })} · ${p.left >= 0 ? `还有 ${p.left} 天` : `已过 ${-p.left} 天`}
      </div>
      <${Tip} week=${p.week} settings=${settings} />
    </section>
  `;
}

function NumForm({ fields, onSave }) {
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  const ok = fields.every((f) => Number(vals[f.key]) > 0);
  const submit = async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    try {
      await onSave(Object.fromEntries(fields.map((f) => [f.key, Number(vals[f.key])])));
      setVals({});
    } finally {
      setBusy(false);
    }
  };
  return html`
    <form class="numform" onSubmit=${submit}>
      ${fields.map(
        (f) => html`
          <input
            type="number"
            inputmode="decimal"
            step=${f.step || 1}
            placeholder=${f.ph}
            aria-label=${f.label}
            value=${vals[f.key] ?? ""}
            onInput=${(e) => setVals({ ...vals, [f.key]: e.target.value })}
          />
        `,
      )}
      <button class="btn small" disabled=${!ok || busy}>存</button>
    </form>
  `;
}

function Row({ done, due, title, hint, onToggle, children }) {
  const cls = `row ${done ? "done" : due ? "" : "idle"}`;
  return html`
    <div class=${cls}>
      <button class="check" aria-label=${title} disabled=${!onToggle} onClick=${onToggle}>${done ? "✓" : ""}</button>
      <div class="row-main">
        <div class="row-title">${title}</div>
        ${hint && html`<div class="row-hint">${hint}</div>`}
      </div>
      ${children}
    </div>
  `;
}

/** 今天建议做/记的几件事。到期的才提醒，没到期的灰掉并显示上次的值。 */
function Routines({ entries }) {
  const [bpHigh, setBpHigh] = useState(false);
  const t = today();
  const todays = entries.filter((e) => e.day === t);
  const lastOf = (type) => entries.find((e) => e.kind === "measure" && e.data && e.data.type === type);
  const lastW = lastOf("weight");
  const lastBP = lastOf("bp");
  const hasDiary = todays.some((e) => ["symptom", "mood", "food", "note"].includes(e.kind));

  const toggleMed = async (m) => {
    const existing = todays.find((e) => e.kind === "med" && e.data && e.data.key === m.key);
    if (existing) await remove("entries", existing.id);
    else await insert("entries", { day: t, kind: "med", text: m.label, data: { key: m.key } });
    invalidate();
  };
  const saveWeight = async ({ kg }) => {
    await insert("entries", weightEntry(kg));
    invalidate();
  };
  const saveBP = async ({ sys, dia }) => {
    await insert("entries", bpEntry(sys, dia));
    setBpHigh(sys >= BP_HIGH.sys || dia >= BP_HIGH.dia);
    invalidate();
  };

  const wDone = lastW && lastW.day === t;
  const wDue = !lastW || diffDays(t, lastW.day) >= WEIGHT_EVERY;
  const bpDone = lastBP && lastBP.day === t;
  const bpDue = !lastBP || diffDays(t, lastBP.day) >= BP_EVERY;

  return html`
    <section class="card">
      <h2>今天</h2>
      ${MEDS.map((m) => {
        const done = todays.some((e) => e.kind === "med" && e.data && e.data.key === m.key);
        return html`<${Row} done=${done} due=${true} title=${m.label} hint=${done ? "今天吃过了" : "每天一粒"} onToggle=${() => toggleMed(m)} />`;
      })}
      <${Row}
        done=${hasDiary}
        due=${true}
        title="今日记录"
        hint=${hasDiary ? `今天记了 ${todays.filter((e) => e.kind !== "med" && e.kind !== "measure").length} 条` : "在下面说一两句：感觉、吃了什么"}
      />
      <${Row}
        done=${wDone}
        due=${wDue}
        title="体重"
        hint=${lastW ? `上次 ${lastW.data.value} kg · ${relDay(lastW.day)}` : "每周一次，固定时间称"}
      >
        ${wDue && !wDone && html`<${NumForm} fields=${[{ key: "kg", ph: "kg", label: "体重 kg", step: 0.1 }]} onSave=${saveWeight} />`}
      <//>
      <${Row}
        done=${bpDone}
        due=${bpDue}
        title="血压"
        hint=${lastBP ? `上次 ${lastBP.data.value}/${lastBP.data.value2} · ${relDay(lastBP.day)}` : "每周两三次，坐下休息 5 分钟后测"}
      >
        ${bpDue &&
        !bpDone &&
        html`
          <${NumForm}
            fields=${[
              { key: "sys", ph: "高压", label: "收缩压" },
              { key: "dia", ph: "低压", label: "舒张压" },
            ]}
            onSave=${saveBP}
          />
        `}
      <//>
      ${bpHigh &&
      html`
        <div class="callout warn">
          这次读数偏高（达到 ${BP_HIGH.sys}/${BP_HIGH.dia}）。先安静坐几分钟再测一次；如果仍然偏高，今天就联系助产士或医生。
        </div>
      `}
    </section>
  `;
}

function Trash({ events, go }) {
  if (events.length === 0) {
    return html`
      <section class="card">
        <h2>倒垃圾</h2>
        <p class="muted small">
          还没有导入垃圾日历。 <button class="link" onClick=${() => go("settings")}>去导入</button>
        </p>
      </section>
    `;
  }
  const tomorrow = addDays(today(), 1);
  const tonight = events.filter((e) => e.day === tomorrow);
  return html`
    <section class="card">
      <h2>倒垃圾</h2>
      ${tonight.length > 0 && html`<div class="callout">今晚拿出去：${tonight.map((e) => e.title).join("、")}</div>`}
      <ul class="plain">
        ${events.slice(0, 4).map(
          (e) => html`
            <li>
              <span class="when">${relDay(e.day)}</span>
              <span class="grow">${e.title}</span>
              <span class="muted small">${fmtDay(e.day)}</span>
            </li>
          `,
        )}
      </ul>
    </section>
  `;
}

function TopTodos({ todos, go }) {
  const open = todos
    .filter((t) => t.status !== "done")
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "waiting" ? -1 : 1));
  return html`
    <section class="card">
      <h2>
        <span>家里的事</span>
        <button class="link" onClick=${() => go("todos")}>全部 ${open.length} 件</button>
      </h2>
      ${open.length === 0 && html`<p class="muted small">没有未完成的事。</p>`}
      <ul class="plain">
        ${open.slice(0, 4).map(
          (t) => html`
            <li>
              <span class="grow">${t.title}</span>
              ${t.status === "waiting"
                ? html`<span class="tag s-waiting">跟进中</span>`
                : html`<span class="tag">${CATEGORIES[t.category] || "其他"}</span>`}
            </li>
          `,
        )}
      </ul>
    </section>
  `;
}

export function Today({ go }) {
  const data = useQuery(() =>
    Promise.all([
      getSettings(),
      list("entries", { gte: { day: addDays(today(), -45) } }),
      list("todos"),
      list("events", { gte: { day: today() }, order: "day", asc: true, limit: 6 }),
    ]),
  );
  if (!data) return html`<div class="loading">加载中…</div>`;
  if (data.error) return html`<div class="loading">读取失败：${data.error}</div>`;
  const [settings, entries, todos, events] = data;
  return html`
    <${Hero} settings=${settings} go=${go} />
    <${Routines} entries=${entries} />
    <${Capture} />
    <${Trash} events=${events} go=${go} />
    <${TopTodos} todos=${todos} go=${go} />
  `;
}
