// 数据层：同一套接口，两种存储。
//   cloud — Supabase（两台手机共享，需登录）
//   demo  — 这台设备的 localStorage（config.js 里没填后端时）
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const cloud = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const sb = cloud ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const key = (t) => `fh:${t}`;
const read = (t, fallback = "[]") => JSON.parse(localStorage.getItem(key(t)) || fallback);
const write = (t, v) => localStorage.setItem(key(t), JSON.stringify(v));

/** 这台设备上的人叫什么，记在每条记录的 author 里。 */
export function me() {
  return localStorage.getItem(key("me")) || "";
}
export function setMe(name) {
  localStorage.setItem(key("me"), name.trim());
}

export async function list(table, { eq = {}, gte = {}, order = "created_at", asc = false, limit } = {}) {
  if (cloud) {
    let q = sb.from(table).select("*");
    for (const [k, v] of Object.entries(eq)) q = q.eq(k, v);
    for (const [k, v] of Object.entries(gte)) q = q.gte(k, v);
    q = q.order(order, { ascending: asc });
    if (limit) q = q.limit(limit);
    const { data, error } = await q;
    if (error) throw error;
    return data;
  }
  const rows = read(table).filter(
    (r) =>
      Object.entries(eq).every(([k, v]) => r[k] === v) &&
      Object.entries(gte).every(([k, v]) => r[k] >= v),
  );
  rows.sort((a, b) => (a[order] < b[order] ? -1 : a[order] > b[order] ? 1 : 0) * (asc ? 1 : -1));
  return limit ? rows.slice(0, limit) : rows;
}

export async function insert(table, rows) {
  const arr = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ author: me(), ...r }));
  if (cloud) {
    const { data, error } = await sb.from(table).insert(arr).select();
    if (error) throw error;
    return data;
  }
  const now = Date.now();
  const created = arr.map((r, i) => ({
    id: crypto.randomUUID(),
    created_at: new Date(now + i).toISOString(),
    ...r,
  }));
  write(table, [...read(table), ...created]);
  return created;
}

export async function update(table, id, patch) {
  if (cloud) {
    const { error } = await sb.from(table).update(patch).eq("id", id);
    if (error) throw error;
    return;
  }
  write(table, read(table).map((r) => (r.id === id ? { ...r, ...patch } : r)));
}

export async function remove(table, id) {
  if (cloud) {
    const { error } = await sb.from(table).delete().eq("id", id);
    if (error) throw error;
    return;
  }
  write(table, read(table).filter((r) => r.id !== id));
}

/** 删除一张表里符合条件的所有行（重新导入日历时用）。 */
export async function removeWhere(table, eq) {
  if (cloud) {
    let q = sb.from(table).delete();
    for (const [k, v] of Object.entries(eq)) q = q.eq(k, v);
    const { error } = await q;
    if (error) throw error;
    return;
  }
  write(table, read(table).filter((r) => !Object.entries(eq).every(([k, v]) => r[k] === v)));
}

/** 清空一张表（清空对话时用）。 */
export async function clear(table) {
  if (cloud) {
    // Supabase 不允许不带条件的 delete，用一个恒真的条件
    const { error } = await sb.from(table).delete().not("id", "is", null);
    if (error) throw error;
    return;
  }
  write(table, []);
}

export async function getSettings() {
  if (cloud) {
    const { data, error } = await sb.from("settings").select("*");
    if (error) throw error;
    return Object.fromEntries(data.map((r) => [r.key, r.value]));
  }
  return read("settings", "{}");
}

export async function setSetting(k, value) {
  if (cloud) {
    const { error } = await sb.from("settings").upsert({ key: k, value });
    if (error) throw error;
    return;
  }
  write("settings", { ...read("settings", "{}"), [k]: value });
}

/** 清空演示数据（只在演示模式下有意义）。 */
export function resetDemo() {
  for (const t of ["entries", "todos", "events", "messages", "settings", "seeded"]) {
    localStorage.removeItem(key(t));
  }
}
export const demoSeeded = () => localStorage.getItem(key("seeded")) === "1";
export const markSeeded = () => localStorage.setItem(key("seeded"), "1");
