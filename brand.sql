-- ===== TATAK (BRAND) =====
-- Ligtas i-run ulit. Walang binubura na data.
alter table products add column if not exists brand text not null default '';

-- Kasama na ang tatak sa pangalan ng item sa order (hal. "BL+CK Black Currant")
create or replace function place_order(p_code text, p_customer jsonb, p_items jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  it jsonb; pr products; q int; m text; price numeric; out_items jsonb := '[]'; tot numeric := 0;
begin
  if p_code !~ '^[A-Z0-9]{4,8}$' then raise exception 'bad code'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 40 then
    raise exception 'bad items';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    q := least(greatest(coalesce((it->>'qty')::int, 0), 0), 999);
    m := case when it->>'mode' = 'b' then 'b' else 'r' end;
    select * into pr from products where id = (it->>'id')::uuid and active;
    if pr.id is null or q = 0 then continue; end if;
    price := case when m = 'b' then pr.box_price else pr.price end;
    out_items := out_items || jsonb_build_object('id', pr.id, 'name', trim(coalesce(pr.brand, '') || ' ' || pr.name), 'mode', m, 'qty', q, 'price', price,
      'flavors', case when m = 'b' then to_jsonb(pr.box_flavors) else '[]'::jsonb end);
    tot := tot + price * q;
  end loop;
  if jsonb_array_length(out_items) = 0 then raise exception 'no valid items'; end if;
  insert into orders (code, customer, items, total) values (
    p_code,
    jsonb_build_object(
      'name', left(coalesce(p_customer->>'name', ''), 100), 'phone', left(coalesce(p_customer->>'phone', ''), 30),
      'mode', left(coalesce(p_customer->>'mode', ''), 20), 'address', left(coalesce(p_customer->>'address', ''), 500),
      'pay', left(coalesce(p_customer->>'pay', ''), 20), 'notes', left(coalesce(p_customer->>'notes', ''), 300)),
    out_items, tot);
  return p_code;
end $$;
revoke all on function place_order(text, jsonb, jsonb) from public;
grant execute on function place_order(text, jsonb, jsonb) to anon, authenticated;
