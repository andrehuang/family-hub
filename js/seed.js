// 演示模式的示例数据，只为了让页面有东西可看。连接真实后端后不会用到。
import { insert, setSetting, setMe, me } from "./db.js";
import { today, addDays } from "./util.js";

export async function seedDemo() {
  const t = today();
  if (!me()) setMe("示例");
  // 示例预产期按"今天"推算，让演示页面始终停在孕 13 周左右；真实日期在设置里填，只存在数据库里
  await setSetting("due_date", addDays(t, 188));
  await setSetting(
    "tip_w13",
    "（示例）连接 AI 后，这里每周会根据孕周和你们最近的记录写一小段提示：这周身体可能的变化、可以留意什么、有什么该提前安排。",
  );
  await insert("entries", [
    { day: addDays(t, -8), kind: "measure", text: "体重 61.8 kg", data: { type: "weight", value: 61.8, unit: "kg" } },
    { day: addDays(t, -1), kind: "measure", text: "血压 112/72", data: { type: "bp", value: 112, value2: 72, unit: "mmHg" } },
    { day: addDays(t, -1), kind: "symptom", text: "早上有点反胃，下午好转", data: null },
    { day: addDays(t, -1), kind: "food", text: "晚饭：番茄牛腩、米饭、西兰花", data: null },
    { day: addDays(t, -1), kind: "mood", text: "心情不错，就是容易累", data: { mood_score: 4 } },
    { day: t, kind: "med", text: "Elevit", data: { key: "elevit" } },
    { day: t, kind: "food", text: "早饭：燕麦、酸奶、一根香蕉", data: null },
  ]);
  await insert("todos", [
    {
      title: "暖气坏了，等房东安排维修",
      category: "landlord",
      status: "waiting",
      note: "12/20 给房东发了邮件\n12/23 房东回复说节后找人来看",
    },
    { title: "问房东能不能加一个垃圾桶", category: "landlord", status: "open", note: "" },
    { title: "买上臂式血压计", category: "shopping", status: "open", note: "" },
    { title: "问助产士：分娩医院什么时候登记", category: "pregnancy", status: "open", note: "" },
  ]);
  await insert("events", [
    { day: addDays(t, 1), title: "Biotonne", source: "trash" },
    { day: addDays(t, 3), title: "Gelber Sack", source: "trash" },
    { day: addDays(t, 8), title: "Restmüll", source: "trash" },
    { day: addDays(t, 10), title: "Papiertonne", source: "trash" },
  ]);
}
