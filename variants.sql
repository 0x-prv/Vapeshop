-- ===== FLAVORS (isang produkto, maraming flavor, may sariling stock bawat flavor) =====
-- Ligtas i-run ulit. Walang binubura na data.
-- variants = [{"name": "Mango Ice", "stock": 10}, ...]. Ang products.stock ay kabuuan ng lahat ng flavor.
alter table products add column if not exists variants jsonb not null default '[]'::jsonb;

create or replace function place_order(p_code text, p_customer jsonb, p_items jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  flv text; it jsonb; pr products; q int; m text; price numeric; out_items jsonb := '[]'; tot numeric := 0;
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
    -- May pagpipiliang flavor: dapat totoong flavor ng item ang pinili
    flv := null;
    if m = 'r' and jsonb_array_length(coalesce(pr.variants, '[]')) > 0 then
      flv := left(coalesce(it->>'flavor', ''), 60);
      if not exists (select 1 from jsonb_array_elements(pr.variants) v where v->>'name' = flv) then continue; end if;
    end if;
    price := case when m = 'b' then pr.box_price else pr.price end;
    out_items := out_items || jsonb_build_object('id', pr.id,
      'name', trim(coalesce(pr.brand, '') || ' ' || pr.name) || coalesce(' - ' || flv, ''), 'mode', m, 'qty', q, 'price', price,
      'flavor', flv, 'flavors', case when m = 'b' then to_jsonb(pr.box_flavors) else '[]'::jsonb end);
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

create or replace function set_order_status(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare o orders; it jsonb; q int; dir int;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_status not in ('new', 'confirmed', 'cancelled') then raise exception 'bad status'; end if;
  select * into o from orders where id = p_id for update;
  if o.id is null then raise exception 'order not found'; end if;
  if o.status = p_status then return; end if;
  dir := case when p_status = 'confirmed' then -1 when o.status = 'confirmed' then 1 else 0 end;
  if dir <> 0 then
    for it in select * from jsonb_array_elements(o.items) loop
      q := (it->>'qty')::int;
      if it->>'mode' = 'b' then
        update products set box_stock = greatest(0, box_stock + dir * q) where id = (it->>'id')::uuid;
      elsif coalesce(it->>'flavor', '') <> '' then
        -- Bawas/balik sa stock ng mismong flavor, at sa kabuuan
        update products p set
          variants = (select coalesce(jsonb_agg(case when v->>'name' = it->>'flavor'
                        then jsonb_set(v, '{stock}', to_jsonb(greatest(0, coalesce((v->>'stock')::int, 0) + dir * q))) else v end order by idx), '[]'::jsonb)
                      from jsonb_array_elements(p.variants) with ordinality as x(v, idx)),
          stock = greatest(0, stock + dir * q)
        where id = (it->>'id')::uuid;
      else
        update products set stock = greatest(0, stock + dir * q) where id = (it->>'id')::uuid;
      end if;
    end loop;
  end if;
  if p_status = 'confirmed' then
    update orders set items = coalesce((
      select jsonb_agg(e.item || jsonb_build_object('cost',
               case when e.item->>'mode' = 'b' then c.box_cost else c.cost end) order by e.n)
      from jsonb_array_elements(o.items) with ordinality as e(item, n)
      left join product_costs c on c.product_id = (e.item->>'id')::uuid), '[]'::jsonb)
    where id = p_id;
  end if;
  update orders set status = p_status, updated_at = now() where id = p_id;
end $$;
revoke all on function set_order_status(uuid, text) from public;
grant execute on function set_order_status(uuid, text) to authenticated;
