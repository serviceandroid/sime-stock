-- Reçus administratifs. Ne créent aucun mouvement de caisse ou de stock.
begin;
create table public.admin_receipts(
 id uuid primary key default gen_random_uuid(),
 entity_code text not null references public.admin_entities(code),
 reference text not null check (length(btrim(reference)) between 1 and 60),
 amount bigint not null check (amount between 1 and 999999999),
 snapshot jsonb not null,
 customer text generated always as (snapshot #>> '{draft,customer}') stored,
 document_date text generated always as (snapshot #>> '{draft,date}') stored,
 search_text text generated always as (reference || ' ' || coalesce(snapshot #>> '{draft,customer}','') || ' ' || coalesce(snapshot #>> '{entity,name}','') || ' ' || coalesce(snapshot #>> '{draft,reason}','')) stored,
 status text not null default 'Émis' check (status in ('Émis','Annulé')),
 created_at timestamptz not null default now(),
 created_by uuid not null default auth.uid(),
 cancelled_at timestamptz,
 cancelled_by uuid,
 cancellation_reason text,
 check (jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=3000000),
 check (snapshot #>> '{entity,code}' is not null and snapshot #>> '{entity,code}'=entity_code),
 check (snapshot #>> '{draft,reference}' is not null and snapshot #>> '{draft,reference}'=reference),
 check (snapshot #>> '{draft,amount}' is not null and snapshot #>> '{draft,amount}'=amount::text),
 check (customer is not null and length(btrim(customer)) between 1 and 300),
 check (document_date is not null and document_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
 check ((status='Émis' and cancelled_at is null and cancelled_by is null and cancellation_reason is null)
    or (status='Annulé' and cancelled_at is not null and cancelled_by is not null and cancellation_reason is not null and length(btrim(cancellation_reason)) between 1 and 300))
);
create unique index admin_receipts_reference_unique on public.admin_receipts(upper(btrim(reference)));
create index admin_receipts_recent on public.admin_receipts(created_at desc,id);
alter table public.admin_receipts enable row level security;
revoke all on public.admin_receipts from public,anon,authenticated;
grant select on public.admin_receipts to authenticated;
grant insert(entity_code,reference,amount,snapshot) on public.admin_receipts to authenticated;
grant update(status,cancellation_reason) on public.admin_receipts to authenticated;
create policy admin_receipts_owner_select on public.admin_receipts for select to authenticated using (private.has_role(array['owner']::text[]));
create policy admin_receipts_owner_insert on public.admin_receipts for insert to authenticated with check (private.has_role(array['owner']::text[]) and created_by=(select auth.uid()) and status='Émis');
create policy admin_receipts_owner_cancel on public.admin_receipts for update to authenticated using (private.has_role(array['owner']::text[]) and status='Émis') with check (private.has_role(array['owner']::text[]) and status='Annulé');
create function private.admin_receipt_cancel() returns trigger language plpgsql set search_path='' as $$
begin
 if old.status <> 'Émis' or new.status <> 'Annulé' then raise exception 'Seule l’annulation est autorisée'; end if;
 new.cancelled_at=now();
 new.cancelled_by=auth.uid();
 return new;
end;
$$;
revoke all on function private.admin_receipt_cancel() from public,anon,authenticated;
create trigger admin_receipt_cancel before update on public.admin_receipts for each row execute function private.admin_receipt_cancel();
commit;
