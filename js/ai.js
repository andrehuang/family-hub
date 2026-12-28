// 前端到 AI 的唯一出口。真正的模型调用在后端函数 supabase/functions/ai 里，密钥不经过浏览器。
import { cloud, sb, list, getSettings } from "./db.js";
import { today, addDays, pregnancy } from "./util.js";

/** 每次调用都带上的背景：孕周、最近 7 天的记录、未完成的待办。 */
export async function buildContext() {
  const [settings, entries, todos] = await Promise.all([
    getSettings(),
    list("entries", { gte: { day: addDays(today(), -7) }, order: "created_at", asc: true }),
    list("todos"),
  ]);
  const p = pregnancy(settings.due_date);
  return {
    today: today(),
    due_date: settings.due_date || null,
    week: p ? p.week : null,
    day: p ? p.day : null,
    recent_entries: entries.map((e) => ({ day: e.day, kind: e.kind, text: e.text })),
    todos: todos
      .filter((t) => t.status !== "done")
      .map((t) => ({ id: t.id, title: t.title, status: t.status, category: t.category, note: t.note || "" })),
  };
}

async function call(body) {
  const { data, error } = await sb.functions.invoke("ai", { body });
  if (error) {
    let message = error.message;
    try {
      const detail = await error.context.json();
      if (detail && detail.error) message = detail.error;
    } catch {
      // 响应不是 JSON，就用默认的错误信息
    }
    throw new Error(message);
  }
  return data;
}

const DEMO_NOTE = "演示模式：AI 还没有连接。";

/** 一段口述 → { items, reply, alert } */
export async function parseCapture(text) {
  if (!cloud) {
    return {
      items: [{ type: "note", text }],
      reply: `${DEMO_NOTE}这段话先原样存成一条笔记；连接之后会自动拆成症状、饮食、待办等。`,
      alert: null,
    };
  }
  return call({ action: "parse", text, context: await buildContext() });
}

/** messages: [{ role: 'user' | 'assistant', content }] → 回复文本 */
export async function chat(messages) {
  if (!cloud) return `${DEMO_NOTE}连接之后，这里可以直接问"这个能吃吗""这个正常吗"，它会结合你们的孕周和记录来回答。`;
  const r = await call({ action: "chat", messages, context: await buildContext() });
  return r.reply;
}

/** 本周提示（按孕周生成一次，存进 settings）。 */
export async function weekTip(week) {
  const r = await call({ action: "tip", week, context: await buildContext() });
  return r.reply;
}
