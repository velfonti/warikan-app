-- 精算: 確認画面で見た金額と、記録時点の残高が違えば拒否する
-- （相手が直前に支払いを編集した場合などに、見ていない金額で締めてしまうのを防ぐ）
drop function public.settle();

create function public.settle(expected_amount integer, expected_from smallint default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_pair uuid := public.my_pair_id(); v_id uuid; b record;
begin
  if v_pair is null then raise exception 'ペアに参加していません'; end if;
  perform 1 from public.pairs where id = v_pair for update;
  if not exists (select 1 from public.payments where pair_id = v_pair and settlement_id is null) then
    raise exception '精算する支払いがありません';
  end if;
  select * into b from public.pair_balance();
  if b.amount <> settle.expected_amount or b.from_slot is distinct from settle.expected_from then
    raise exception '残高が変わりました。最新の内容を確認して、もう一度精算してください';
  end if;
  insert into public.settlements (pair_id, amount, from_slot, to_slot, created_by)
    values (v_pair, b.amount, b.from_slot, b.to_slot, auth.uid())
    returning id into v_id;
  update public.payments set settlement_id = v_id
    where pair_id = v_pair and settlement_id is null;
  return v_id;
end $$;

revoke execute on function public.settle from public, anon, authenticated;
grant execute on function public.settle to authenticated;
