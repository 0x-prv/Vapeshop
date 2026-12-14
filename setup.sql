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
