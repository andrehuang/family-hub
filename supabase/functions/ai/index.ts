// 小家 · AI 后端函数（Supabase Edge Function）
// 浏览器只调用这个函数；模型的 API key 存在 Supabase 的 Secrets 里（ANTHROPIC_API_KEY），不经过前端。
// 三个动作：parse（口述 → 结构化条目）、chat（问答）、tip（本周提示）。
// 要换模型或换厂商，只需要改这个文件。
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "claude-opus-5-6";
// 模型的安全分类器偶尔会误拒正常请求（健康话题更容易碰到）；开启后由 API 在服务端自动换模型重试。
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

const anthropic = new Anthropic(); // 读取环境变量 ANTHROPIC_API_KEY

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ---------- prompts ----------

const HOUSEHOLD = `This is a private household app used by two people: a woman who is pregnant and her husband. They live in Germany, in a rented flat. They write and dictate mostly in Chinese, mixed with English and German words (Hebamme, Frauenarzt, Mutterpass, Biotonne...). Reply in the language they used.`;

const PARSE_SYSTEM = `${HOUSEHOLD}

You receive one spoken or typed note and turn it into structured records for the app. Dictation can contain transcription errors; read it charitably and do not invent details that were not said.

Split the note into items, one per distinct fact:
- symptom: a physical symptom or body state (nausea, headache, tiredness, sleep quality, swelling...).
- mood: an emotional state. Set mood_score from 1 (very low) to 5 (very good) when you can infer it, otherwise null.
- food: something eaten or drunk. One item per meal when the note distinguishes meals.
- measure: a measurement. Weight: measure_type "weight", value in kg. Blood pressure: measure_type "bp", value = systolic, value2 = diastolic, unit "mmHg". Body temperature: "temperature" in °C.
- todo_new: a new task, a thing to buy, or something to follow up. Pick todo_category from landlord, shopping, admin, pregnancy, other. Set todo_status to "waiting" if they are already waiting on someone else, otherwise "open". todo_note is optional extra detail.
- todo_update: the note reports progress on a to-do that is already in the open to-do list you are given. Set todo_id to that to-do's id, todo_status to its new status if it changed ("waiting" = being followed up or waiting on someone, "done" = finished) or null, and todo_note to a short summary of the update.
- note: anything else worth keeping. Never drop content: if part of the note fits nothing else, keep it as a note.

"text" is a short self-contained summary in the user's language, for example "反胃，下午好转" or "午饭：三文鱼饭". Fields that do not apply are null.

"reply" is one or two short, warm sentences in the user's language confirming what was recorded. It is a confirmation, not advice.

"alert" is null in almost every case. Set it only when the note mentions a possible warning sign in pregnancy: vaginal bleeding, fluid leaking, a severe or persistent headache, visual disturbances, severe abdominal pain, sudden swelling of the face or hands, fever of 38°C or more, painful urination, clearly reduced fetal movement later in pregnancy, or thoughts of self-harm. Then write one calm sentence saying this is worth contacting the Hebamme or Frauenarzt about today, or the Kreißsaal / 112 if it is severe. Ordinary discomforts such as mild nausea, tiredness, or a poor night's sleep do not get an alert.`;

const CHAT_SYSTEM = `${HOUSEHOLD}

You are the assistant inside the app. They open you for quick questions during pregnancy (can I eat this, is this normal, what does this German term mean), for questions about their own logged data, and for household matters: dealing with the landlord, German paperwork such as Mutterschutz, Elternzeit and Elterngeld, or drafting a short message in German.

They read your answers on a phone, often in the middle of doing something else. Lead with the answer itself (yes, no, or it depends on what), then give the reason in a sentence or two. Write plain text without Markdown: short paragraphs, and simple dashes if a list really helps.

For food and safety questions, follow current German official recommendations (Netzwerk Gesund ins Leben / BZfE, BfR, DGE), because that is what their Frauenärztin and Hebamme go by. Where common Chinese advice differs from the German recommendation, say so briefly. If you are not sure what the official position is, say that instead of guessing.

You are not their clinician. For questions about symptoms, say what is commonly normal at their gestational age and what would be a reason to call. If what they describe could be a warning sign (bleeding, fluid leaking, a severe or persistent headache, visual disturbances, severe abdominal pain, sudden swelling, fever, clearly reduced fetal movement, thoughts of self-harm), tell them plainly, at the start of your answer, to contact the Hebamme or Frauenarzt now, or the Kreißsaal / 112 if it is severe. Do not suggest starting, stopping or changing medication; that is a question for the doctor.

The current gestational age, their recent log entries and their open to-dos are provided below. Use them when they are relevant, without reciting them back.`;

const TIP_SYSTEM = `${HOUSEHOLD}

Write this week's short note for the top of their home screen, in Chinese, as plain text without Markdown, in about 80 to 120 Chinese characters. Cover what is typical around this week of pregnancy and one thing that is worth arranging or paying attention to now in Germany (for example an upcoming Vorsorge appointment or screening, if one usually falls around this week). Keep it calm and concrete; do not list warning signs here, and state only things you are confident about.`;

type Context = {
  today?: string;
  due_date?: string | null;
  week?: number | null;
  day?: number | null;
  recent_entries?: unknown[];
  todos?: unknown[];
};

function contextBlock(ctx: Context): string {
  const age = ctx.week != null ? `week ${ctx.week} + ${ctx.day ?? 0} days` : "unknown";
  return [
    `Today: ${ctx.today ?? "unknown"}`,
    `Due date: ${ctx.due_date ?? "unknown"}`,
    `Gestational age: ${age}`,
    `Log entries from the last 7 days: ${JSON.stringify(ctx.recent_entries ?? [])}`,
    `Open to-dos: ${JSON.stringify(ctx.todos ?? [])}`,
  ].join("\n");
}

// ---------- structured output for parse ----------

const orNull = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });

const ITEM_PROPS = {
  type: { type: "string", enum: ["symptom", "mood", "food", "measure", "note", "todo_new", "todo_update"] },
  text: { type: "string" },
  mood_score: { type: ["integer", "null"] },
  measure_type: orNull({ type: "string", enum: ["weight", "bp", "temperature", "other"] }),
  value: { type: ["number", "null"] },
  value2: { type: ["number", "null"] },
  unit: { type: ["string", "null"] },
  todo_id: { type: ["string", "null"] },
  todo_status: orNull({ type: "string", enum: ["open", "waiting", "done"] }),
  todo_category: orNull({ type: "string", enum: ["landlord", "shopping", "admin", "pregnancy", "other"] }),
  todo_note: { type: ["string", "null"] },
};

const PARSE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: ITEM_PROPS,
        required: Object.keys(ITEM_PROPS),
        additionalProperties: false,
      },
    },
    reply: { type: "string" },
    alert: { type: ["string", "null"] },
  },
  required: ["items", "reply", "alert"],
  additionalProperties: false,
};

// ---------- model calls ----------

type Reply = Awaited<ReturnType<typeof anthropic.beta.messages.create>>;

/** 取出回复里的文字；模型没有正常结束时抛出给用户看的错误。 */
function finalText(res: Reply): string {
  if (res.stop_reason === "refusal") throw new UserError("这个问题 AI 没有回答。换个说法再试一次，或者直接问助产士/医生。");
  if (res.stop_reason !== "end_turn") throw new UserError(`AI 没有返回完整的结果（${res.stop_reason}），再试一次。`);
  const texts = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text);
  if (texts.length === 0) throw new UserError("AI 返回了空的结果，再试一次。");
  return texts[texts.length - 1];
}

class UserError extends Error {}

async function parse(text: string, ctx: Context) {
  const res = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: PARSE_SCHEMA } },
    system: PARSE_SYSTEM,
    messages: [{ role: "user", content: `${contextBlock(ctx)}\n\n<note>\n${text}\n</note>` }],
  });
  try {
    return JSON.parse(finalText(res));
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError("AI 返回的结果读不出来，再试一次。");
  }
}

async function chat(messages: { role: string; content: string }[], ctx: Context) {
  // 只保留 user/assistant 的文字消息，并保证第一条是 user
  const history = messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
  while (history.length > 0 && history[0].role !== "user") history.shift();
  if (history.length === 0) throw new UserError("没有收到问题。");

  const res = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: [
      { type: "text", text: CHAT_SYSTEM },
      { type: "text", text: contextBlock(ctx) },
    ],
    messages: history,
  });
  return { reply: finalText(res).trim() };
}

async function tip(week: number, ctx: Context) {
  const res = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: TIP_SYSTEM,
    messages: [{ role: "user", content: `${contextBlock(ctx)}\n\nWrite the note for pregnancy week ${week}.` }],
  });
  return { reply: finalText(res).trim() };
}

// ---------- HTTP ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  // 只有家里人（allowed_emails 里的账号）可以用，免得别人消耗 API 额度
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: member, error: memberError } = await supabase.rpc("is_member");
  if (memberError || member !== true) return json({ error: "这个账号没有权限。" }, 403);

  try {
    const body = await req.json();
    const ctx: Context = body.context ?? {};
    if (body.action === "parse") {
      const text = String(body.text ?? "").trim();
      if (!text) return json({ error: "没有内容。" }, 400);
      return json(await parse(text, ctx));
    }
    if (body.action === "chat") return json(await chat(Array.isArray(body.messages) ? body.messages : [], ctx));
    if (body.action === "tip") return json(await tip(Number(body.week), ctx));
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 502);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "AI 的 API key 无效或没有设置（ANTHROPIC_API_KEY）。" }, 500);
    if (e instanceof Anthropic.RateLimitError) return json({ error: "AI 请求太频繁，稍等一下再试。" }, 429);
    if (e instanceof Anthropic.APIError) {
      console.error("anthropic error", e.status, e.message);
      return json({ error: `AI 服务出错（${e.status ?? "网络"}）：${e.message}` }, 502);
    }
    console.error(e);
    return json({ error: "后端出错了，看一下函数日志。" }, 500);
  }
});
