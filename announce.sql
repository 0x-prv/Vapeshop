-- ===== ANNOUNCEMENT (tumatakbong text sa itaas ng shop) =====
-- Ligtas i-run ulit. Idinadagdag lang ang columns; walang binubura.
alter table settings add column if not exists announcement text not null default '';
alter table settings add column if not exists show_announcement boolean not null default false;
