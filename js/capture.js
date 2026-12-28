// "一句话进，多处落"的入口：说一段话，AI 拆成记录和待办。
import { html, useState } from "../vendor/preact-htm.js";
import { parseCapture } from "./ai.js";
import { applyItems } from "./model.js";
import { invalidate } from "./store.js";

export function Capture() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");

  const submit = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setErr("");
    setResult(null);
    try {
      const r = await parseCapture(t);
      const filed = await applyItems(r.items || []);
      setResult({ filed, reply: r.reply, alert: r.alert });
      setText("");
      invalidate();
    } catch (e) {
      // 出错时文字留在输入框里，不会丢
      setErr(e.message || String(e));
    }
    setBusy(false);
  };

  return html`
    <section class="card capture">
      <textarea
        rows="3"
        placeholder="说说今天：感觉怎么样、吃了什么、家里有什么事…"
        value=${text}
        onInput=${(e) => setText(e.target.value)}
      ></textarea>
      <div class="capture-foot">
        <span class="muted small">点键盘上的麦克风可以直接口述</span>
        <button class="btn" disabled=${busy || !text.trim()} onClick=${submit}>
          ${busy ? "整理中…" : "记录"}
        </button>
      </div>
      ${err && html`<p class="err">没记上：${err}</p>`}
      ${result &&
      html`
        <div class="result">
          ${result.alert && html`<div class="alert">${result.alert}</div>`}
          <p>${result.reply}</p>
          ${result.filed.length > 0 &&
          html`
            <ul class="filed">
              ${result.filed.map((f) => html`<li><span class="tag">${f.tag}</span><span>${f.text}</span></li>`)}
            </ul>
          `}
        </div>
      `}
    </section>
  `;
}
