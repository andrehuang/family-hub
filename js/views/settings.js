import { html, useState } from "../../vendor/preact-htm.js";
import { useQuery, invalidate } from "../store.js";
import { cloud, sb, me, setMe, getSettings, setSetting, insert, removeWhere, resetDemo } from "../db.js";
import { today, parseICS, pregnancy } from "../util.js";

function TrashImport() {
  const [msg, setMsg] = useState("");
  const onFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setMsg("导入中…");
    try {
      const upcoming = parseICS(await file.text()).filter((ev) => ev.day >= today());
      if (upcoming.length === 0) {
        setMsg("这个文件里没有找到今天之后的收运日。");
        return;
      }
      // 重新导入时整体替换，避免重复
      await removeWhere("events", { source: "trash" });
      await insert("events", upcoming.map((ev) => ({ day: ev.day, title: ev.title, source: "trash" })));
      invalidate();
      setMsg(`导入了 ${upcoming.length} 个收运日。`);
    } catch (err) {
      setMsg(`导入失败：${err.message || err}`);
    }
    e.target.value = "";
  };
  return html`
    <section class="card">
      <h2>垃圾日历</h2>
      <p class="small muted" style="margin-bottom:10px">
        在你们市的 Abfallkalender 网站或 app 里导出 .ics 文件，然后在这里选它。再次导入会替换旧的。
      </p>
      <input type="file" accept=".ics,text/calendar" onChange=${onFile} />
      ${msg && html`<p class="small" style="margin-top:8px">${msg}</p>`}
    </section>
  `;
}

export function Settings({ session }) {
  const settings = useQuery(getSettings);
  const [name, setName] = useState(me());
  if (!settings) return html`<div class="loading">加载中…</div>`;
  if (settings.error) return html`<div class="loading">读取失败：${settings.error}</div>`;
  const p = pregnancy(settings.due_date);

  const saveDue = async (e) => {
    await setSetting("due_date", e.target.value || null);
    invalidate();
  };
  const reset = () => {
    if (!confirm("清空这台设备上的演示数据？")) return;
    resetDemo();
    location.reload();
  };

  return html`
    <div class="page-head"><h1>设置</h1></div>
    <section class="card">
      <h2>基本信息</h2>
      <label for="me">我是（显示在每条记录旁边）</label>
      <input id="me" value=${name} placeholder="名字" onInput=${(e) => { setName(e.target.value); setMe(e.target.value); }} />
      <label for="due">预产期</label>
      <input id="due" type="date" value=${settings.due_date || ""} onChange=${saveDue} />
      ${p && html`<p class="small muted" style="margin-top:8px">今天是孕 ${p.week} 周 + ${p.day} 天。</p>`}
    </section>
    <${TrashImport} />
    <section class="card">
      <h2>数据</h2>
      ${cloud
        ? html`
            <p class="small" style="margin-bottom:10px">已连接后端，两台手机共享数据。登录账号：${session && session.user ? session.user.email : ""}</p>
            <button class="btn ghost" onClick=${() => sb.auth.signOut()}>退出登录</button>
          `
        : html`
            <p class="small" style="margin-bottom:10px">
              演示模式：数据只存在这台设备的浏览器里，AI 不可用。按 README 里的步骤连接后端后，这里会变成共享的真实数据。
            </p>
            <button class="btn ghost" onClick=${reset}>清空演示数据</button>
          `}
    </section>
  `;
}
