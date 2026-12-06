-- ショートカットからの記録の決まり（アプリの記録画面には関係しない）
--   ・内容は必須
--   ・自分の分（my_share）を省略したとき: 食費は半分、それ以外は全額を相手の分にする
create or replace function public.add_payment_by_token(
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

  v_desc := left(coalesce(trim(add_payment_by_token.description), ''), 100);
  if v_desc = '' then raise exception '内容を入力してください'; end if;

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
    if v_cat = '食費' then
      v_share1 := public.half_share_1(add_payment_by_token.amount, v_payer);
    else
      -- 全額を相手の分（自分の分 0 円）
      v_share1 := case when v_slot = 1 then 0 else add_payment_by_token.amount end;
    end if;
  elsif add_payment_by_token.my_share not between 0 and add_payment_by_token.amount then
    raise exception '自分の分は 0〜金額 の範囲で指定してください';
  else
    v_share1 := case when v_slot = 1 then add_payment_by_token.my_share
                     else add_payment_by_token.amount - add_payment_by_token.my_share end;
  end if;

  insert into public.payments (pair_id, description, amount, category, payer_slot, share_1, created_by)
    values (v_pair, v_desc, add_payment_by_token.amount, v_cat, v_payer, v_share1, v_user);

  return json_build_object(
    'ok', true,
    'message', format('✅ %s %s円（%s）を登録しました',
                      v_desc,
                      to_char(add_payment_by_token.amount, 'FM999,999,999'),
                      case when add_payment_by_token.my_share is null and v_cat <> '食費' then '相手の分' 
                           when add_payment_by_token.my_share is null then '割り勘'
                           else '自分の分 ' || to_char(add_payment_by_token.my_share, 'FM999,999,999') || '円' end)
  );
end $$;
