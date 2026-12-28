import { html, useState } from "../../vendor/preact-htm.js";
import { sb } from "../db.js";

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error) setErr(error.message === "Invalid login credentials" ? "邮箱或密码不对。" : error.message);
    setBusy(false);
  };

  return html`
    <form class="login" onSubmit=${submit}>
      <h1>小家</h1>
      <p class="muted">只有我们两个人能进来。</p>
      <label for="email">邮箱</label>
      <input id="email" type="email" autocomplete="username" required value=${email} onInput=${(e) => setEmail(e.target.value)} />
      <label for="password">密码</label>
      <input id="password" type="password" autocomplete="current-password" required value=${password} onInput=${(e) => setPassword(e.target.value)} />
      ${err && html`<p class="err">${err}</p>`}
      <button class="btn" disabled=${busy}>${busy ? "登录中…" : "登录"}</button>
    </form>
  `;
}
