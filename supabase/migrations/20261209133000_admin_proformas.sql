-- Lot 4 : historique administratif partagé, indépendant des stocks et des paiements.
begin;
create table public.admin_proformas (
  id uuid primary key,
  entity_code text not null references public.admin_entities(code),
  reference text not null check (length(btrim(reference)) between 1 and 60),
  status text not null check (status in ('Brouillon','Envoyée','En attente','Acceptée','Refusée','Annulée')),
  total bigint not null check (total between 0 and 200000000000),
  snapshot jsonb not null,
  entity_name text generated always as (snapshot #>> '{entity,name}') stored,
  customer text generated always as (snapshot #>> '{draft,customer}') stored,
  document_date text generated always as (snapshot #>> '{draft,date}') stored,
  search_text text generated always as (
    coalesce(snapshot #>> '{entity,name}','') || ' ' ||
    coalesce(snapshot #>> '{draft,customer}','') || ' ' ||
    coalesce(snapshot #>> '{draft,title}','') || ' ' || reference
  ) stored,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 14000000),
  check ((snapshot #>> '{entity,code}') is not null and (snapshot #>> '{entity,code}') = entity_code),
  check ((snapshot #>> '{draft,reference}') is not null and (snapshot #>> '{draft,reference}') = reference),
  check (entity_name is not null and length(btrim(entity_name)) between 1 and 160),
  check (customer is not null and length(btrim(customer)) between 1 and 300),
  check (document_date is not null and document_date ~ '^\d{4}-\d{2}-\d{2}$'),
  check (case when jsonb_typeof(snapshot #> '{draft,lines}') = 'array'
    then jsonb_array_length(snapshot #> '{draft,lines}') between 1 and 100 else false end)
);
create unique index admin_proformas_reference_unique on public.admin_proformas (upper(btrim(reference)));
create index admin_proformas_recent on public.admin_proformas (updated_at desc, id);
alter table public.admin_proformas enable row level security;
revoke all on public.admin_proformas from public, anon, authenticated;
grant select on public.admin_proformas to authenticated;
grant insert (id, entity_code, reference, status, total, snapshot) on public.admin_proformas to authenticated;
grant update (status, total, snapshot) on public.admin_proformas to authenticated;
create policy admin_proformas_owner_read on public.admin_proformas for select to authenticated
  using (private.has_role(array['owner']::text[]));
create policy admin_proformas_owner_insert on public.admin_proformas for insert to authenticated
  with check (private.has_role(array['owner']::text[]) and created_by = (select auth.uid()));
create policy admin_proformas_owner_update on public.admin_proformas for update to authenticated
  using (private.has_role(array['owner']::text[])) with check (private.has_role(array['owner']::text[]));
create trigger admin_proformas_updated before update on public.admin_proformas
  for each row execute function private.set_updated_at();
commit;
