// 日期一律用本地时区的 'YYYY-MM-DD' 字符串，避免 UTC 换算把"今天"算错。
const pad = (n) => String(n).padStart(2, "0");
const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function iso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function today() {
  return iso(new Date());
}
export function parseDay(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s, n) {
  const d = parseDay(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}
/** a 减 b，单位：天 */
export function diffDays(a, b) {
  return Math.round((parseDay(a) - parseDay(b)) / 864e5);
}
export function fmtDay(s, { weekday = true } = {}) {
  const d = parseDay(s);
  return `${d.getMonth() + 1}月${d.getDate()}日` + (weekday ? ` ${WEEKDAYS[d.getDay()]}` : "");
}
export function relDay(s) {
  const n = diffDays(s, today());
  if (n === 0) return "今天";
  if (n === 1) return "明天";
  if (n === 2) return "后天";
  if (n === -1) return "昨天";
  if (n < 0) return `${-n} 天前`;
  if (n < 30) return `${n} 天后`;
  return fmtDay(s, { weekday: false });
}
export function fmtTime(ts) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function shortDate(s = today()) {
  const d = parseDay(s);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 孕周按预产期倒推：预产期 = 末次月经 + 280 天。"13 周 + 1 天"表示已满 13 周又 1 天。 */
export function pregnancy(due, on = today()) {
  if (!due) return null;
  const days = diffDays(on, addDays(due, -280));
  const week = Math.floor(days / 7);
  return {
    days,
    week,
    day: ((days % 7) + 7) % 7,
    left: diffDays(due, on),
    pct: Math.max(0, Math.min(1, days / 280)),
    trimester: week < 14 ? 1 : week < 28 ? 2 : 3,
  };
}

/** 解析 .ics 日历，只取每个事件的日期和标题（垃圾日历都是逐条列出的全天事件）。 */
export function parseICS(text) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const out = [];
  let cur = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT") {
      if (cur && cur.day && cur.title) out.push(cur);
      cur = null;
    } else if (cur) {
      const i = line.indexOf(":");
      if (i < 0) continue;
      const name = line.slice(0, i).split(";")[0].toUpperCase();
      const val = line.slice(i + 1);
      if (name === "DTSTART") {
        const m = val.match(/^(\d{4})(\d{2})(\d{2})/);
        if (m) cur.day = `${m[1]}-${m[2]}-${m[3]}`;
      } else if (name === "SUMMARY") {
        cur.title = val.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
      }
    }
  }
  return out;
}
