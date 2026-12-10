-- Bordereaux administratifs : aucune écriture dans le stock V1.
begin;
create table public.admin_deliveries(
 id uuid primary key default gen_random_uuid(),
 entity_code text not null references public.admin_entities(code),
 reference text not null check(length(btrim(reference)) between 1 and 60),
 snapshot jsonb not null,
 customer text generated always as (snapshot #>> '{draft,customer}') stored,
 document_date text generated always as (snapshot #>> '{draft,date}') stored,
 search_text text generated always as (reference || ' ' || coalesce(snapshot #>> '{entity,name}','') || ' ' || coalesce(snapshot #>> '{draft,customer}','') || ' ' || coalesce(snapshot #>> '{draft,orderReference}','')) stored,
 status text not null default 'Émis' check(status in ('Émis','Livré','Annulé')),
 created_at timestamptz not null default now(),
 created_by uuid not null default auth.uid(),
 delivered_at timestamptz, delivered_by uuid,
 cancelled_at timestamptz, cancelled_by uuid, cancellation_reason text,
 check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=3000000),
 check(snapshot #>> '{entity,code}' is not null and snapshot #>> '{entity,code}'=entity_code),
 check(snapshot #>> '{draft,reference}' is not null and snapshot #>> '{draft,reference}'=reference),
 check(customer is not null and length(btrim(customer)) between 1 and 300),
 check(document_date is not null and document_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 check(case when jsonb_typeof(snapshot #> '{draft,lines}')='array' then jsonb_array_length(snapshot #> '{draft,lines}') between 1 and 100 else false end),
 check((delivered_at is null and delivered_by is null) or (delivered_at is not null and delivered_by is not null)),
 check(status<>'Livré' or delivered_at is not null),
 check((status<>'Annulé' and cancelled_at is null and cancelled_by is null and cancellation_reason is null) or
 (status='Annulé' and cancelled_at is not null and cancelled_by is not null and cancellation_reason is not null and length(btrim(cancellation_reason)) between 1 and 300))
);
create unique index admin_deliveries_reference_unique on public.admin_deliveries(upper(btrim(reference)));
create index admin_deliveries_recent on public.admin_deliveries(created_at desc,id);
alter table public.admin_deliveries enable row level security;
revoke all on public.admin_deliveries from public,anon,authenticated;
grant select on public.admin_deliveries to authenticated;
grant insert(entity_code,reference,snapshot) on public.admin_deliveries to authenticated;
grant update(status,cancellation_reason) on public.admin_deliveries to authenticated;
create policy admin_deliveries_owner_read on public.admin_deliveries for select to authenticated using(private.has_role(array['owner']::text[]));
create policy admin_deliveries_owner_insert on public.admin_deliveries for insert to authenticated with check(private.has_role(array['owner']::text[]) and created_by=(select auth.uid()) and status='Émis');
create policy admin_deliveries_owner_update on public.admin_deliveries for update to authenticated using(private.has_role(array['owner']::text[]) and status in ('Émis','Livré')) with check(private.has_role(array['owner']::text[]) and status in ('Livré','Annulé'));
create function private.admin_delivery_transition() returns trigger language plpgsql set search_path='' as $$
begin
 if old.status='Émis' and new.status='Livré' then
  new.delivered_at=now(); new.delivered_by=auth.uid();
 elsif old.status in ('Émis','Livré') and new.status='Annulé' then
  new.cancelled_at=now(); new.cancelled_by=auth.uid();
 else raise exception 'Transition non autorisée';
 end if;
 return new;
end;
$$;
revoke all on function private.admin_delivery_transition() from public,anon,authenticated;
create trigger admin_delivery_transition before update on public.admin_deliveries for each row execute function private.admin_delivery_transition();
commit;
