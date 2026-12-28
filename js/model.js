// 领域常量和"把 AI 拆出来的条目落到各处"的逻辑。
import { insert, update, list } from "./db.js";
import { today, shortDate } from "./util.js";

export const KINDS = {
  symptom: "症状",
  mood: "心情",
  food: "饮食",
  measure: "测量",
  med: "用药",
  note: "笔记",
};

export const CATEGORIES = {
  landlord: "房东",
  shopping: "采购",
  admin: "行政",
  pregnancy: "孕期",
  other: "其他",
};

export const STATUSES = { open: "待办", waiting: "跟进中", done: "已完成" };

/** 每天要打卡的补剂。以后要加别的，在这里加一行。 */
export const MEDS = [{ key: "elevit", label: "Elevit" }];

/** 在家血压达到这个值就提示复测并联系助产士/医生（孕期高血压的通用界值）。 */
export const BP_HIGH = { sys: 140, dia: 90 };

export function weightEntry(kg) {
  return { day: today(), kind: "measure", text: `体重 ${kg} kg`, data: { type: "weight", value: kg, unit: "kg" } };
}
export function bpEntry(sys, dia) {
  return {
    day: today(),
    kind: "measure",
    text: `血压 ${sys}/${dia}`,
    data: { type: "bp", value: sys, value2: dia, unit: "mmHg" },
  };
}

function measureText(it) {
  if (it.measure_type === "weight" && it.value != null) return `体重 ${it.value} ${it.unit || "kg"}`;
  if (it.measure_type === "bp" && it.value != null && it.value2 != null) return `血压 ${it.value}/${it.value2}`;
  return it.text;
}

/** 把一次口述解析出的条目写入记录和待办，返回给用户看的"落到了哪里"清单。 */
export async function applyItems(items) {
  const day = today();
  const todos = items.some((i) => i.type === "todo_update") ? await list("todos") : [];
  const filed = [];
  for (const it of items) {
    if (["symptom", "mood", "food", "note"].includes(it.type)) {
      const data = it.type === "mood" && it.mood_score ? { mood_score: it.mood_score } : null;
      await insert("entries", { day, kind: it.type, text: it.text, data });
      filed.push({ tag: KINDS[it.type], text: it.text });
    } else if (it.type === "measure") {
      const text = measureText(it);
      await insert("entries", {
        day,
        kind: "measure",
        text,
        data: { type: it.measure_type || "other", value: it.value, value2: it.value2, unit: it.unit },
      });
      filed.push({ tag: KINDS.measure, text });
    } else if (it.type === "todo_new") {
      await insert("todos", {
        title: it.text,
        category: it.todo_category || "other",
        status: it.todo_status || "open",
        note: it.todo_note ? `${shortDate()} ${it.todo_note}` : "",
      });
      filed.push({ tag: "新待办", text: it.text });
    } else if (it.type === "todo_update") {
      const todo = todos.find((t) => t.id === it.todo_id);
      if (!todo) continue;
      const patch = {};
      if (it.todo_status) patch.status = it.todo_status;
      if (it.todo_note) patch.note = [todo.note, `${shortDate()} ${it.todo_note}`].filter(Boolean).join("\n");
      await update("todos", todo.id, patch);
      const status = it.todo_status ? ` → ${STATUSES[it.todo_status]}` : "";
      filed.push({ tag: "待办更新", text: `${todo.title}${status}` });
    }
  }
  return filed;
}
