-- 外貨: 金額（amount）は常に円。外貨のときは元の通貨・金額・レートも持つ。
alter table public.payments
  add column currency text not null default 'JPY' check (currency ~ '^[A-Z]{3}$'),
  add column foreign_amount numeric(14, 2) check (foreign_amount > 0),
  add column fx_rate numeric(16, 6) check (fx_rate > 0), -- 1 外貨 = fx_rate 円。円を手で直したときは null
  add constraint payments_foreign_amount check ((currency = 'JPY') = (foreign_amount is null));

grant insert (currency, foreign_amount, fx_rate) on public.payments to authenticated;
grant update (currency, foreign_amount, fx_rate) on public.payments to authenticated;

-- 精算画面から開くアプリ（一人ずつ）。[{ name, store_url, open_url?, icon? }]
alter table public.members
  add column apps jsonb not null default '[]'::jsonb
  constraint members_apps_shape check (
    jsonb_typeof(apps) = 'array' and jsonb_array_length(apps) <= 12 and octet_length(apps::text) <= 8000
  );

grant update (apps) on public.members to authenticated;
