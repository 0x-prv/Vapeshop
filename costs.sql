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
