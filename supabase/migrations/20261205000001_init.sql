-- わりかん v2: 初期スキーマ
-- 2人で1つの「ペア」を作り、支払い・精算をペア単位で共有する。
-- メンバーは slot 1 / 2 で表し、負担割合 ratio_1 は「slot 1 が負担する割合（%）」。

create extension if not exists pgcrypto with schema extensions;

-- ── テーブル ─────────────────────────────────────────────
create table public.pairs (
  id              uuid primary key default gen_random_uuid(),
  default_ratio_1 smallint not null default 50 check (default_ratio_1 between 0 and 100),
  invite_code     text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  created_at      timestamptz not null default now()
);

create table public.members (
  pair_id      uuid not null references public.pairs on delete cascade,
  slot         smallint not null check (slot in (1, 2)),
  user_id      uuid not null unique references auth.users on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 20),
  joined_at    timestamptz not null default now(),
  primary key (pair_id, slot)
);

create table public.settlements (
  id         uuid primary key default gen_random_uuid(),
  pair_id    uuid not null references public.pairs on delete cascade,
  settled_at timestamptz not null default now(),
  amount     integer not null check (amount >= 0),
  from_slot  smallint check (from_slot in (1, 2)),
  to_slot    smallint check (to_slot in (1, 2)),
  created_by uuid references auth.users on delete set null
);
create index settlements_pair_idx on public.settlements (pair_id, settled_at desc);

create table public.payments (
  id            uuid primary key default gen_random_uuid(),
  pair_id       uuid not null references public.pairs on delete cascade,
  paid_on       date not null default ((now() at time zone 'Asia/Tokyo')::date),
  description   text not null default '' check (char_length(description) <= 100),
  amount        integer not null check (amount > 0 and amount <= 10000000),
  category      text not null default '食費'
                check (category in ('食費', '消耗品費', '家賃', '光熱費', 'その他')),
  payer_slot    smallint not null check (payer_slot in (1, 2)),
  ratio_1       smallint not null check (ratio_1 between 0 and 100),
  settlement_id uuid references public.settlements on delete set null,
  created_by    uuid default auth.uid() references auth.users on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index payments_pair_open_idx on public.payments (pair_id, settlement_id);
create index payments_pair_date_idx on public.payments (pair_id, paid_on desc);
create index payments_settlement_idx on public.payments (settlement_id);

-- ショートカット用の個人トークン（ハッシュのみ保存）
create table public.api_tokens (
  user_id    uuid primary key references auth.users on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger payments_touch before update on public.payments
  for each row execute function public.touch_updated_at();

-- ── ヘルパー ─────────────────────────────────────────────
create or replace function public.my_pair_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select pair_id from public.members where user_id = auth.uid()
$$;

-- 相手（支払っていない側）の負担額。端数は支払った人が負担する。
create or replace function public.other_share(p_amount integer, p_payer_slot smallint, p_ratio_1 smallint)
returns integer language sql immutable set search_path = '' as $$
  select case when p_payer_slot = 1
              then (p_amount::bigint * (100 - p_ratio_1) / 100)::integer
              else (p_amount::bigint * p_ratio_1 / 100)::integer end
$$;

-- ── RLS ─────────────────────────────────────────────────
alter table public.pairs       enable row level security;
alter table public.members     enable row level security;
alter table public.settlements enable row level security;
alter table public.payments    enable row level security;
alter table public.api_tokens  enable row level security;

create policy pairs_select on public.pairs for select to authenticated
  using (id = (select public.my_pair_id()));
create policy pairs_update on public.pairs for update to authenticated
  using (id = (select public.my_pair_id())) with check (id = (select public.my_pair_id()));

create policy members_select on public.members for select to authenticated
  using (pair_id = (select public.my_pair_id()));
create policy members_update on public.members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy settlements_select on public.settlements for select to authenticated
  using (pair_id = (select public.my_pair_id()));

create policy payments_select on public.payments for select to authenticated
  using (pair_id = (select public.my_pair_id()));
create policy payments_insert on public.payments for insert to authenticated
  with check (pair_id = (select public.my_pair_id()) and settlement_id is null);
create policy payments_update on public.payments for update to authenticated
  using (pair_id = (select public.my_pair_id()) and settlement_id is null)
  with check (pair_id = (select public.my_pair_id()) and settlement_id is null);
create policy payments_delete on public.payments for delete to authenticated
  using (pair_id = (select public.my_pair_id()) and settlement_id is null);
-- api_tokens にはポリシーを作らない（関数経由でのみ扱う）

-- 列単位の権限: 変えてよい列だけ許可する
revoke all on public.pairs, public.members, public.settlements, public.payments, public.api_tokens
  from anon, authenticated;
grant select on public.pairs, public.members, public.settlements, public.payments to authenticated;
grant update (default_ratio_1) on public.pairs to authenticated;
grant update (display_name) on public.members to authenticated;
grant insert (pair_id, paid_on, description, amount, category, payer_slot, ratio_1)
  on public.payments to authenticated;
grant update (paid_on, description, amount, category, payer_slot, ratio_1)
  on public.payments to authenticated;
grant delete on public.payments to authenticated;

-- ── RPC ─────────────────────────────────────────────────
create or replace function public.create_pair(display_name text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pair uuid;
begin
  if auth.uid() is null then raise exception 'ログインが必要です'; end if;
  if exists (select 1 from public.members m where m.user_id = auth.uid()) then
    raise exception 'すでにペアに参加しています';
  end if;
  insert into public.pairs default values returning id into v_pair;
  insert into public.members (pair_id, slot, user_id, display_name)
    values (v_pair, 1, auth.uid(), left(coalesce(create_pair.display_name, ''), 20));
  return v_pair;
end $$;

create or replace function public.join_pair(invite_code text, display_name text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pair uuid; v_slot smallint;
begin
  if auth.uid() is null then raise exception 'ログインが必要です'; end if;
  if exists (select 1 from public.members m where m.user_id = auth.uid()) then
    raise exception 'すでにペアに参加しています';
  end if;
  select p.id into v_pair from public.pairs p where p.invite_code = join_pair.invite_code for update;
  if v_pair is null then raise exception '招待リンクが正しくありません'; end if;
  select s into v_slot from unnest(array[1, 2]::smallint[]) s
    where s not in (select m.slot from public.members m where m.pair_id = v_pair)
    order by s limit 1;
  if v_slot is null then raise exception 'このペアはすでに2人います'; end if;
  insert into public.members (pair_id, slot, user_id, display_name)
    values (v_pair, v_slot, auth.uid(), left(coalesce(join_pair.display_name, ''), 20));
  return v_pair;
end $$;

-- 未精算分の残高。from_slot が to_slot に amount 円払えば精算完了。
create or replace function public.pair_balance()
returns table (from_slot smallint, to_slot smallint, amount integer)
language sql stable security definer set search_path = '' as $$
  with net as (
    select coalesce(sum(case when p.payer_slot = 1
                             then  public.other_share(p.amount, p.payer_slot, p.ratio_1)
                             else -public.other_share(p.amount, p.payer_slot, p.ratio_1) end), 0)::integer as n
    from public.payments p
    where p.pair_id = public.my_pair_id() and p.settlement_id is null
  )
  -- n > 0: slot 2 が slot 1 に払う
  select case when n > 0 then 2::smallint when n < 0 then 1::smallint end,
         case when n > 0 then 1::smallint when n < 0 then 2::smallint end,
         abs(n)
  from net
$$;

create or replace function public.settle()
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pair uuid := public.my_pair_id(); v_id uuid; b record;
begin
  if v_pair is null then raise exception 'ペアに参加していません'; end if;
  perform 1 from public.pairs where id = v_pair for update;
  if not exists (select 1 from public.payments where pair_id = v_pair and settlement_id is null) then
    raise exception '精算する支払いがありません';
  end if;
  select * into b from public.pair_balance();
  insert into public.settlements (pair_id, amount, from_slot, to_slot, created_by)
    values (v_pair, b.amount, b.from_slot, b.to_slot, auth.uid())
    returning id into v_id;
  update public.payments set settlement_id = v_id
    where pair_id = v_pair and settlement_id is null;
  return v_id;
end $$;

create or replace function public.undo_last_settlement()
returns void language plpgsql security definer set search_path = '' as $$
declare v_pair uuid := public.my_pair_id(); v_id uuid;
begin
  if v_pair is null then raise exception 'ペアに参加していません'; end if;
  perform 1 from public.pairs where id = v_pair for update;
  select id into v_id from public.settlements where pair_id = v_pair
    order by settled_at desc limit 1;
  if v_id is null then raise exception '取り消せる精算がありません'; end if;
  update public.payments set settlement_id = null where settlement_id = v_id;
  delete from public.settlements where id = v_id;
end $$;

create or replace function public.regenerate_api_token()
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if auth.uid() is null then raise exception 'ログインが必要です'; end if;
  v_token := 'wk_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.api_tokens (user_id, token_hash)
    values (auth.uid(), encode(extensions.digest(v_token, 'sha256'), 'hex'))
    on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now();
  return v_token;
end $$;

create or replace function public.has_api_token()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.api_tokens where user_id = auth.uid())
$$;

-- iOS ショートカットから呼ぶ。ログイン不要で、個人トークンで本人を確認する。
create or replace function public.add_payment_by_token(
  token       text,
  amount      integer,
  description text default '',
  category    text default '食費',
  payer       text default 'me',
  ratio       smallint default null
) returns json language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid; v_pair uuid; v_slot smallint; v_payer smallint; v_ratio smallint;
  v_default smallint; v_cat text; v_desc text;
begin
  select t.user_id into v_user from public.api_tokens t
    where t.token_hash = encode(extensions.digest(coalesce(add_payment_by_token.token, ''), 'sha256'), 'hex');
  if v_user is null then raise exception 'トークンが正しくありません。アプリの設定画面で確認してください'; end if;

  select m.pair_id, m.slot into v_pair, v_slot from public.members m where m.user_id = v_user;
  if v_pair is null then raise exception 'ペアに参加していません'; end if;

  if add_payment_by_token.amount is null or add_payment_by_token.amount <= 0 then
    raise exception '金額を正しく入力してください';
  end if;

  v_cat := coalesce(nullif(trim(add_payment_by_token.category), ''), '食費');
  if v_cat not in ('食費', '消耗品費', '家賃', '光熱費', 'その他') then
    raise exception 'カテゴリ「%」はありません', v_cat;
  end if;

  v_payer := case lower(coalesce(nullif(trim(add_payment_by_token.payer), ''), 'me'))
               when 'me' then v_slot when '自分' then v_slot
               when 'other' then 3 - v_slot when '相手' then 3 - v_slot
             end;
  if v_payer is null then raise exception '支払った人は me か other で指定してください'; end if;

  -- ratio は「自分の負担割合（%）」。省略時はペアの既定値。
  select p.default_ratio_1 into v_default from public.pairs p where p.id = v_pair;
  if add_payment_by_token.ratio is null then
    v_ratio := v_default;
  elsif add_payment_by_token.ratio not between 0 and 100 then
    raise exception '負担割合は 0〜100 で指定してください';
  else
    v_ratio := case when v_slot = 1 then add_payment_by_token.ratio else 100 - add_payment_by_token.ratio end;
  end if;

  v_desc := left(coalesce(trim(add_payment_by_token.description), ''), 100);

  insert into public.payments (pair_id, description, amount, category, payer_slot, ratio_1, created_by)
    values (v_pair, v_desc, add_payment_by_token.amount, v_cat, v_payer, v_ratio, v_user);

  return json_build_object(
    'ok', true,
    'message', format('✅ %s %s円 を登録しました',
                      coalesce(nullif(v_desc, ''), v_cat),
                      to_char(add_payment_by_token.amount, 'FM999,999,999'))
  );
end $$;

revoke execute on function public.create_pair, public.join_pair, public.pair_balance, public.settle,
  public.undo_last_settlement, public.regenerate_api_token, public.has_api_token,
  public.add_payment_by_token, public.my_pair_id, public.other_share, public.touch_updated_at
  from public, anon, authenticated;
grant execute on function public.create_pair, public.join_pair, public.pair_balance, public.settle,
  public.undo_last_settlement, public.regenerate_api_token, public.has_api_token,
  public.my_pair_id, public.other_share
  to authenticated;
grant execute on function public.add_payment_by_token to anon, authenticated;

-- ── Realtime ────────────────────────────────────────────
alter publication supabase_realtime add table public.payments, public.settlements, public.members, public.pairs;
