-- 負担を割合（%）ではなく金額で持つ。
-- share_1 = slot 1 が負担する金額（円）。slot 2 の負担は amount - share_1。
-- 既定の負担割合（pairs.default_ratio_1）は使わない（省略時は半分）。

-- ── 支払い: ratio_1 → share_1 ─────────────────────────────
alter table public.payments add column share_1 integer;

update public.payments set share_1 = case
  when payer_slot = 1 then amount - (amount::bigint * (100 - ratio_1) / 100)::integer
  else (amount::bigint * ratio_1 / 100)::integer
end;

alter table public.payments
  alter column share_1 set not null,
  add constraint payments_share_1_range check (share_1 between 0 and amount);

-- ratio_1 に依存する関数を先に消す
drop function public.pair_balance();
drop function public.other_share(integer, smallint, smallint);
drop function public.add_payment_by_token(text, integer, text, text, text, smallint);

alter table public.payments drop column ratio_1;
alter table public.pairs drop column default_ratio_1;

-- 列単位の権限を付け直す
revoke insert, update on public.payments from authenticated;
grant insert (pair_id, paid_on, description, amount, category, payer_slot, share_1)
  on public.payments to authenticated;
grant update (paid_on, description, amount, category, payer_slot, share_1)
  on public.payments to authenticated;
revoke update on public.pairs from authenticated;

-- 半分のときの slot 1 の負担（端数は払った人が持つ）
create or replace function public.half_share_1(p_amount integer, p_payer_slot smallint)
returns integer language sql immutable set search_path = '' as $$
  select case when p_payer_slot = 1 then p_amount - p_amount / 2 else p_amount / 2 end
$$;

-- 未精算分の残高。from_slot が to_slot に amount 円払えば精算完了。
create function public.pair_balance()
returns table (from_slot smallint, to_slot smallint, amount integer)
language sql stable security definer set search_path = '' as $$
  with net as (
    -- n > 0: slot 2 が slot 1 に払う
    select coalesce(sum(case when p.payer_slot = 1
                             then p.amount - p.share_1   -- slot 2 の負担分を slot 1 が立て替えた
                             else -p.share_1 end), 0)::integer as n   -- slot 1 の負担分を slot 2 が立て替えた
    from public.payments p
    where p.pair_id = public.my_pair_id() and p.settlement_id is null
  )
  select case when n > 0 then 2::smallint when n < 0 then 1::smallint end,
         case when n > 0 then 1::smallint when n < 0 then 2::smallint end,
         abs(n)
  from net
$$;

-- iOS ショートカットから呼ぶ。my_share は「自分の分（円）」。省略時は半分。
create function public.add_payment_by_token(
  token       text,
  amount      integer,
  description text default '',
  category    text default '食費',
  payer       text default 'me',
  my_share    integer default null
) returns json language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid; v_pair uuid; v_slot smallint; v_payer smallint; v_share1 integer;
  v_cat text; v_desc text;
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

  if add_payment_by_token.my_share is null then
    v_share1 := public.half_share_1(add_payment_by_token.amount, v_payer);
  elsif add_payment_by_token.my_share not between 0 and add_payment_by_token.amount then
    raise exception '自分の分は 0〜金額 の範囲で指定してください';
  else
    v_share1 := case when v_slot = 1 then add_payment_by_token.my_share
                     else add_payment_by_token.amount - add_payment_by_token.my_share end;
  end if;

  v_desc := left(coalesce(trim(add_payment_by_token.description), ''), 100);

  insert into public.payments (pair_id, description, amount, category, payer_slot, share_1, created_by)
    values (v_pair, v_desc, add_payment_by_token.amount, v_cat, v_payer, v_share1, v_user);

  return json_build_object(
    'ok', true,
    'message', format('✅ %s %s円 を登録しました',
                      coalesce(nullif(v_desc, ''), v_cat),
                      to_char(add_payment_by_token.amount, 'FM999,999,999'))
  );
end $$;

revoke execute on function public.half_share_1, public.pair_balance, public.add_payment_by_token
  from public, anon, authenticated;
grant execute on function public.half_share_1, public.pair_balance to authenticated;
grant execute on function public.add_payment_by_token to anon, authenticated;
