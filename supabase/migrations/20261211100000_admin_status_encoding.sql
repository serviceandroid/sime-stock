-- SIME 2.0.1: repair status encoding. ASCII-only SQL with Unicode escapes.
-- No deletion; existing status semantics and timestamps are preserved.
begin;
lock table public.admin_proformas, public.admin_deliveries in access exclusive mode;

-- Abort rather than change an unexpected trigger configuration.
do $$
begin
 if not exists(select 1 from pg_trigger where tgrelid='public.admin_proformas'::regclass and tgname='admin_proformas_updated' and tgenabled='O')
 or not exists(select 1 from pg_trigger where tgrelid='public.admin_deliveries'::regclass and tgname='admin_delivery_transition' and tgenabled='O') then
  raise exception 'Unexpected document trigger configuration';
 end if;
end $$;

alter table public.admin_proformas drop constraint admin_proformas_status_check;
alter table public.admin_deliveries
 drop constraint admin_deliveries_status_check,
 drop constraint admin_deliveries_check3,
 drop constraint admin_deliveries_check4;

-- Disable only the two document triggers during the encoding-only update.
-- The exclusive locks and transaction prevent concurrent updates.
alter table public.admin_proformas disable trigger admin_proformas_updated;
alter table public.admin_deliveries disable trigger admin_delivery_transition;

update public.admin_proformas
set status=case status
 when U&'Envoy\00C3\00A9e' then U&'Envoy\00E9e'
 when U&'Accept\00C3\00A9e' then U&'Accept\00E9e'
 when U&'Refus\00C3\00A9e' then U&'Refus\00E9e'
 when U&'Annul\00C3\00A9e' then U&'Annul\00E9e'
 else status end
where status in (U&'Envoy\00C3\00A9e',U&'Accept\00C3\00A9e',U&'Refus\00C3\00A9e',U&'Annul\00C3\00A9e');

update public.admin_deliveries
set status=case status
 when U&'\00C3\2030mis' then U&'\00C9mis'
 when U&'Livr\00C3\00A9' then U&'Livr\00E9'
 when U&'Annul\00C3\00A9' then U&'Annul\00E9'
 else status end
where status in (U&'\00C3\2030mis',U&'Livr\00C3\00A9',U&'Annul\00C3\00A9');

-- Restore all original constraints with correct Unicode strings.
-- The full-table checks also reject any unexpected historical values.
alter table public.admin_proformas add constraint admin_proformas_status_check
 check(status in ('Brouillon',U&'Envoy\00E9e','En attente',U&'Accept\00E9e',U&'Refus\00E9e',U&'Annul\00E9e'));

alter table public.admin_deliveries alter column status set default U&'\00C9mis';
alter table public.admin_deliveries
 add constraint admin_deliveries_status_check check(status in (U&'\00C9mis',U&'Livr\00E9',U&'Annul\00E9')),
 add constraint admin_deliveries_check3 check(status<>U&'Livr\00E9' or delivered_at is not null),
 add constraint admin_deliveries_check4 check(
  (status<>U&'Annul\00E9' and cancelled_at is null and cancelled_by is null and cancellation_reason is null)
  or (status=U&'Annul\00E9' and cancelled_at is not null and cancelled_by is not null and cancellation_reason is not null and length(btrim(cancellation_reason)) between 1 and 300)
 );

-- Keep both approved active roles, and the original transition restrictions.
alter policy admin_deliveries_owner_insert on public.admin_deliveries to authenticated
 with check(private.has_role(array['owner','manager']::text[]) and created_by=(select auth.uid()) and status=U&'\00C9mis');
alter policy admin_deliveries_owner_update on public.admin_deliveries to authenticated
 using(private.has_role(array['owner','manager']::text[]) and status in (U&'\00C9mis',U&'Livr\00E9'))
 with check(private.has_role(array['owner','manager']::text[]) and status in (U&'Livr\00E9',U&'Annul\00E9'));

create or replace function private.admin_delivery_transition() returns trigger language plpgsql set search_path='' as $$
begin
 if old.status=U&'\00C9mis' and new.status=U&'Livr\00E9' then
  new.delivered_at=now(); new.delivered_by=auth.uid();
 elsif old.status in (U&'\00C9mis',U&'Livr\00E9') and new.status=U&'Annul\00E9' then
  new.cancelled_at=now(); new.cancelled_by=auth.uid();
 else raise exception using message=U&'Transition non autoris\00E9e';
 end if;
 return new;
end;
$$;

revoke all on function private.admin_delivery_transition() from public,anon,authenticated;

alter table public.admin_proformas enable trigger admin_proformas_updated;
alter table public.admin_deliveries enable trigger admin_delivery_transition;

commit;
select 'CORRECTION ENCODAGE REUSSIE' as resultat;
