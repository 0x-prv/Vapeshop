-- ===== Footer: Terms, Refund Policy, Facebook =====
-- Ligtas i-run ulit. Idinadagdag lang ang columns; walang binubura.
alter table settings add column if not exists terms text not null default '';
alter table settings add column if not exists refund text not null default '';
alter table settings add column if not exists facebook text not null default '';
alter table settings add column if not exists show_terms boolean not null default false;
alter table settings add column if not exists show_refund boolean not null default false;
alter table settings add column if not exists show_facebook boolean not null default false;
