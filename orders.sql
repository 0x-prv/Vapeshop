-- ===== ORDERS =====
-- I-paste ito sa Supabase > SQL Editor > Run. Ligtas i-run ulit.
-- Sa checkout, sine-save ang order bilang "new" (hindi pa ginagalaw ang stock).
-- Kapag pinindot ng admin ang "Kumpirmado", saka babawasan ang stock.

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  code text not null,                          -- maikling code na nasa Messenger message (hal. 7KQ4M)
  status text not null default 'new' check (status in ('new', 'confirmed', 'cancelled')),
  customer jsonb not null default '{}',        -- name, phone, mode, address, pay, notes
  items jsonb not null default '[]',           -- [{id, name, mode, qty, price, flavors}]
  total numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_created_idx on orders (created_at desc);
alter table orders enable row level security;

-- Admin lang ang nakakakita at nakakapagbago ng orders. Walang direktang access ang buyers.
drop policy if exists "admin read orders" on orders;
create policy "admin read orders" on orders for select to authenticated using (is_admin());
drop policy if exists "admin delete orders" on orders;
create policy "admin delete orders" on orders for delete to authenticated using (is_admin());

-- Buyer: mag-save ng order. Ang presyo ay kinukuha sa database, hindi sa browser.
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
    out_items := out_items || jsonb_build_object('id', pr.id, 'name', pr.name, 'mode', m, 'qty', q, 'price', price,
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

-- Admin: palitan ang status. new → confirmed: bawas stock. confirmed → cancelled: ibalik ang stock.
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
      else
        update products set stock = greatest(0, stock + dir * q) where id = (it->>'id')::uuid;
      end if;
    end loop;
  end if;
  update orders set status = p_status, updated_at = now() where id = p_id;
end $$;
revoke all on function set_order_status(uuid, text) from public;
grant execute on function set_order_status(uuid, text) to authenticated;
