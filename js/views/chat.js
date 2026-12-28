import { html, useState, useEffect, useRef } from "../../vendor/preact-htm.js";
import { useQuery, invalidate } from "../store.js";
import { list, insert, clear } from "../db.js";
import { chat } from "../ai.js";

const SUGGESTIONS = [
  "三文鱼刺身现在能吃吗？",
  "Mett 和生火腿可以吃吗？",
  "这周身体一般会有什么变化？",
  "帮我用德语写封邮件，催房东修暖气",
];
const HISTORY = 20; // 每次带给 AI 的最近消息数

export function Chat() {
  // 取最近 80 条，再按时间正序显示
  const raw = useQuery(() => list("messages", { limit: 80 }));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef(null);
  const msgs = Array.isArray(raw) ? [...raw].reverse() : [];

  useEffect(() => {
    if (end.current) end.current.scrollIntoView({ block: "end" });
  }, [msgs.length, busy]);

  if (!raw) return html`<div class="loading">加载中…</div>`;
  if (raw.error) return html`<div class="loading">读取失败：${raw.error}</div>`;

  const send = async (question) => {
    const t = (question ?? text).trim();
    if (!t || busy) return;
    setBusy(true);
    setErr("");
    setText("");
    try {
      await insert("messages", { role: "user", content: t });
      invalidate();
      const history = [...msgs.map((m) => ({ role: m.role, content: m.content })), { role: "user", content: t }];
      const reply = await chat(history.slice(-HISTORY));
      await insert("messages", { role: "assistant", content: reply, author: "AI" });
      invalidate();
    } catch (e) {
      setErr(e.message || String(e));
    }
    setBusy(false);
  };
  const wipe = async () => {
    if (!confirm("清空全部对话？")) return;
    await clear("messages");
    invalidate();
  };
  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return html`
    <div class="page-head">
      <h1>问一问</h1>
      ${msgs.length > 0 && html`<button class="link" onClick=${wipe}>清空</button>`}
    </div>
    <div class="chat">
      ${msgs.length === 0 &&
      html`
        <p class="muted small" style="margin:0 4px 4px">
          它知道你们现在的孕周和最近的记录。回答仅供参考，不能替代助产士和医生。
        </p>
        <div class="suggest">${SUGGESTIONS.map((s) => html`<button onClick=${() => send(s)}>${s}</button>`)}</div>
      `}
      ${msgs.map((m) => html`<div key=${m.id} class=${`bubble ${m.role}`}>${m.content}</div>`)}
      ${busy && html`<div class="bubble assistant pending">正在想…</div>`}
      ${err && html`<p class="err">没发出去：${err}</p>`}
      <div ref=${end}></div>
    </div>
    <div class="composer">
      <form
        onSubmit=${(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea rows="1" placeholder="这个能吃吗？这个正常吗？" value=${text} onInput=${(e) => setText(e.target.value)} onKeyDown=${onKey}></textarea>
        <button class="btn" disabled=${busy || !text.trim()}>发送</button>
      </form>
    </div>
  `;
}
