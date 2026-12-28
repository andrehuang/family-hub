-- 小家 · 数据库结构
-- 在 Supabase 控制台的 SQL Editor 里整段运行一次。
-- 权限模型：只有 allowed_emails 里的邮箱登录后才能读写，其他人即使注册了账号也什么都看不到。

create table if not exists allowed_emails (
  email text primary key
);

create table if not exists entries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  day date not null,
  kind text not null,          -- symptom | mood | food | measure | med | note
  text text not null default '',
  data jsonb,                  -- 测量值、心情分数等结构化内容
  author text
);
create index if not exists entries_day_idx on entries (day);

create table if not exists todos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,
  category text not null default 'other',   -- landlord | shopping | admin | pregnancy | other
  status text not null default 'open',      -- open | waiting | done
  note text not null default '',            -- 进展记录，一行一条
  author text
);

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  day date not null,
  title text not null,
  source text,                 -- trash = 垃圾日历
  author text
);
create index if not exists events_day_idx on events (day);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  role text not null,          -- user | assistant
  content text not null,
  author text
);

create table if not exists settings (
  key text primary key,
  value jsonb
);

-- 当前登录的人是不是家里人
create or replace function is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from allowed_emails where lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;

alter table allowed_emails enable row level security;
alter table entries enable row level security;
alter table todos enable row level security;
alter table events enable row level security;
alter table messages enable row level security;
alter table settings enable row level security;

-- allowed_emails 不给任何前端权限：只能在控制台里改
drop policy if exists "members" on entries;
drop policy if exists "members" on todos;
drop policy if exists "members" on events;
drop policy if exists "members" on messages;
drop policy if exists "members" on settings;

create policy "members" on entries  for all to authenticated using (is_member()) with check (is_member());
create policy "members" on todos    for all to authenticated using (is_member()) with check (is_member());
create policy "members" on events   for all to authenticated using (is_member()) with check (is_member());
create policy "members" on messages for all to authenticated using (is_member()) with check (is_member());
create policy "members" on settings for all to authenticated using (is_member()) with check (is_member());
