-- Lot 1 : isolé du stock V1. À tester hors production.
begin;
create table public.admin_entities (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{2,24}$'),
  name text not null check (length(btrim(name)) between 1 and 160),
  activity text not null default '' check (length(activity) <= 1000),
  header_text text not null default '' check (length(header_text) <= 3000),
  footer_text text not null default '' check (length(footer_text) <= 3000),
  accent_color text not null default '#173f65' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  logo_data text check (logo_data is null or (length(logo_data) <= 700000 and logo_data ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_entities enable row level security;
revoke all on public.admin_entities from public, anon, authenticated;
grant select on public.admin_entities to authenticated;
grant insert (code, name, activity, header_text, footer_text, accent_color, logo_data, is_active) on public.admin_entities to authenticated;
grant update (name, activity, header_text, footer_text, accent_color, logo_data, is_active) on public.admin_entities to authenticated;
create policy admin_entities_owner_read on public.admin_entities for select to authenticated using (private.has_role(array['owner']::text[]));
create policy admin_entities_owner_insert on public.admin_entities for insert to authenticated with check (private.has_role(array['owner']::text[]));
create policy admin_entities_owner_update on public.admin_entities for update to authenticated using (private.has_role(array['owner']::text[])) with check (private.has_role(array['owner']::text[]));
create trigger admin_entities_updated before update on public.admin_entities for each row execute function private.set_updated_at();
insert into public.admin_entities (code, name, activity) values
('SIME','SIME','Nettoyage, entretien, vente de produits et équipements, location'),
('SUTRA','LE SUTRA','Vente de produits et matériels de nettoyage, prestations occasionnelles'),
('JEFFERSON','LES RÉSIDENCES JEFFERSON','Hébergement et location'),
('DOLCE_VITA','DOLCE VITA','Hébergement et location');
commit;
