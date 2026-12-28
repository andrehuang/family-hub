import { html, render, useState, useEffect } from "../vendor/preact-htm.js";
import { cloud, sb, me, setMe, demoSeeded, markSeeded } from "./db.js";
import { invalidate } from "./store.js";
import { seedDemo } from "./seed.js";
import { Today } from "./views/today.js";
import { Log } from "./views/log.js";
import { Todos } from "./views/todos.js";
import { Chat } from "./views/chat.js";
import { Settings } from "./views/settings.js";
import { Login } from "./views/login.js";

const TABS = [
  ["today", "今天", "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"],
  ["log", "记录", "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"],
  ["todos", "家务", "M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h10"],
  ["chat", "问一问", "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"],
  ["settings", "设置", "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4"],
];
const VIEWS = { today: Today, log: Log, todos: Todos, chat: Chat, settings: Settings };

function Nav({ tab, go }) {
  return html`
    <nav class="nav">
      <div class="nav-inner">
        ${TABS.map(
          ([id, label, path]) => html`
            <button class=${tab === id ? "on" : ""} aria-current=${tab === id ? "page" : null} onClick=${() => go(id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path} /></svg>
              <span>${label}</span>
            </button>
          `,
        )}
      </div>
    </nav>
  `;
}

function App() {
  // undefined = 还在确认登录状态；null = 未登录
  const [session, setSession] = useState(cloud ? undefined : { demo: true });
  const [ready, setReady] = useState(cloud);
  const [tab, setTab] = useState(VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "today");

  useEffect(() => {
    if (!cloud) {
      // 演示模式第一次打开时放一些示例数据
      if (demoSeeded()) setReady(true);
      else seedDemo().then(() => { markSeeded(); setReady(true); });
      return;
    }
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    // 第一次登录时，用邮箱前缀当默认名字（可在设置里改）
    if (session && session.user && !me()) setMe(session.user.email.split("@")[0]);
  }, [session]);

  useEffect(() => {
    // 回到前台时重新读取，另一台手机的改动就能看到
    const onVisible = () => document.visibilityState === "visible" && invalidate();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    history.replaceState(null, "", `#${tab}`);
    window.scrollTo(0, 0);
  }, [tab]);

  if (session === undefined || !ready) return html`<div class="loading">加载中…</div>`;
  if (!session) return html`<${Login} />`;

  const View = VIEWS[tab];
  return html`
    <div class="shell">
      ${!cloud && html`<div class="banner">演示模式 · 示例数据只存在这台设备上，AI 还没有连接</div>`}
      <${View} go=${setTab} session=${session} />
    </div>
    <${Nav} tab=${tab} go=${setTab} />
  `;
}

render(html`<${App} />`, document.getElementById("app"));
