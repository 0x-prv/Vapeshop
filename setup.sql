-- I-paste ito sa Supabase > SQL Editor > New query > Run (isang beses lang)

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Iba pa',
  price numeric not null default 0,
  stock integer not null default 0,
  description text default '',
  image text default '',
  active boolean not null default true,
  sell text not null default 'retail',          -- 'retail' (per piraso), 'box' (10 pcs), 'both'
  box_price numeric not null default 0,         -- presyo ng isang box (10 pcs)
  box_stock integer not null default 0,         -- ilang box ang available
  box_flavors text[] not null default '{}',     -- mga flavor sa loob ng box (balanced ang hatian)
  created_at timestamptz not null default now()
);

-- Kung nauna mo nang na-run ang lumang setup.sql, idadagdag nito ang bagong columns
alter table products add column if not exists sell text not null default 'retail';
alter table products add column if not exists box_price numeric not null default 0;
alter table products add column if not exists box_stock integer not null default 0;
alter table products add column if not exists box_flavors text[] not null default '{}';

create table if not exists settings (
  id integer primary key default 1 check (id = 1),
  shop_name text default 'Vape Shop',
  messenger text default '',
  tagline text default '',
  note text default ''
);
insert into settings (id) values (1) on conflict (id) do nothing;

alter table products enable row level security;
alter table settings enable row level security;

-- Lahat (customers) puwedeng tumingin
drop policy if exists "public read products" on products;
create policy "public read products" on products for select using (true);
drop policy if exists "public read settings" on settings;
create policy "public read settings" on settings for select using (true);

-- ===== Sino ang admin =====
-- Ang mga user_id lang na nasa table na ito ang puwedeng magbago ng items at settings.
-- Kahit may makagawa ng account, hindi sila makakapasok sa admin kung wala sila dito.
create table if not exists admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table admins enable row level security;
-- Puwedeng i-check ng naka-login kung admin siya (sarili lang niyang row ang nakikita niya)
drop policy if exists "see own admin row" on admins;
create policy "see own admin row" on admins for select to authenticated using (user_id = auth.uid());

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from admins where user_id = auth.uid()) $$;

-- Admin lang ang puwedeng magdagdag/mag-edit/mag-delete
drop policy if exists "admin write products" on products;
create policy "admin write products" on products for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "admin write settings" on settings;
create policy "admin write settings" on settings for all to authenticated using (is_admin()) with check (is_admin());

-- ===== Gawin kang admin =====
-- Pagkatapos mong gumawa ng user sa Authentication → Users, palitan ang email sa ibaba
-- at i-run ang linyang ito (alisin ang "--" sa unahan):
-- insert into admins (user_id) select id from auth.users where email = 'IKAW@email.com' on conflict do nothing;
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

-- ===== Footer: Terms, Refund Policy, Facebook =====
-- Ligtas i-run ulit. Idinadagdag lang ang columns; walang binubura.
alter table settings add column if not exists terms text not null default '';
alter table settings add column if not exists refund text not null default '';
alter table settings add column if not exists facebook text not null default '';
alter table settings add column if not exists show_terms boolean not null default false;
alter table settings add column if not exists show_refund boolean not null default false;
alter table settings add column if not exists show_facebook boolean not null default false;

-- ===== PUHUNAN AT KITA =====
-- Ligtas i-run ulit. Walang binubura na data.
-- Hiwalay na table ang puhunan para ADMIN LANG ang makakakita (hindi ito nakikita ng buyers).
create table if not exists product_costs (
  product_id uuid primary key references products(id) on delete cascade,
  cost numeric not null default 0,        -- puhunan bawat piraso
  box_cost numeric not null default 0,    -- puhunan bawat box (10 pcs)
  updated_at timestamptz not null default now()
);
alter table product_costs enable row level security;
drop policy if exists "admin all costs" on product_costs;
create policy "admin all costs" on product_costs for all to authenticated using (is_admin()) with check (is_admin());

-- Pagkumpirma ng order: itatala rin ang puhunan noong araw na iyon (para hindi magbago ang kita kahit palitan mo ang puhunan sa susunod).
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

-- ===== TATAK (BRAND) =====
-- Ligtas i-run ulit. Walang binubura na data.
alter table products add column if not exists brand text not null default '';

-- ===== ANNOUNCEMENT (tumatakbong text sa itaas ng shop) =====
-- Ligtas i-run ulit. Idinadagdag lang ang columns; walang binubura.
alter table settings add column if not exists announcement text not null default '';
alter table settings add column if not exists show_announcement boolean not null default false;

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
