-- Caisse administrative : journal permanent, sans effet sur la V1 ni sur les reçus.
begin;
create table public.admin_cash_accounts (
 id uuid primary key default gen_random_uuid(),
 entity_code text not null references public.admin_entities(code),
 name text not null check(length(btrim(name)) between 1 and 100),
 validation_threshold bigint check(validation_threshold between 1 and 1000000000000),
 created_at timestamptz not null default now(),
 unique(entity_code,name)
);
create table public.admin_cash_moves (
 id uuid primary key default gen_random_uuid(),
 reference text not null unique check(reference ~ '^CA-[A-Z0-9-]{8,60}$'),
 kind text not null check(kind in ('entry','expense','transfer','loan','advance','refund')),
 source_id uuid references public.admin_cash_accounts(id),
 destination_id uuid references public.admin_cash_accounts(id),
 amount bigint not null check(amount between 1 and 1000000000000),
 movement_date date not null,
 reason text not null check(length(btrim(reason)) between 1 and 500),
 sender text not null check(length(btrim(sender)) between 1 and 160),
 receiver text not null check(length(btrim(receiver)) between 1 and 160),
 evidence text not null check(length(btrim(evidence)) between 1 and 1000),
 parent_id uuid references public.admin_cash_moves(id),
 requires_second_approval boolean not null default false,
 status text not null default 'pending' check(status in ('pending','posted','rejected')),
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 decided_by uuid,
 decided_at timestamptz,
 confirmation text,
 check(source_id is distinct from destination_id),
 check((kind='entry' and source_id is null and destination_id is not null) or
       (kind in ('expense','advance') and source_id is not null and destination_id is null) or
       (kind in ('transfer','loan') and source_id is not null and destination_id is not null) or
       (kind='refund' and destination_id is not null)),
 check((kind='refund')=(parent_id is not null)),
 check((status='pending' and decided_by is null and decided_at is null and confirmation is null) or
       (status<>'pending' and decided_by is not null and decided_at is not null and length(btrim(confirmation)) between 1 and 1000 and confirmation is not null))
);
create index admin_cash_moves_source on public.admin_cash_moves(source_id,status);
create index admin_cash_moves_destination on public.admin_cash_moves(destination_id,status);
create index admin_cash_moves_parent on public.admin_cash_moves(parent_id,status);
create index admin_cash_moves_recent on public.admin_cash_moves(created_at desc,id);
alter table public.admin_cash_accounts enable row level security;
alter table public.admin_cash_moves enable row level security;
revoke all on public.admin_cash_accounts,public.admin_cash_moves from public,anon,authenticated;
grant select on public.admin_cash_accounts,public.admin_cash_moves to authenticated;
grant insert(entity_code,name,validation_threshold),update(validation_threshold) on public.admin_cash_accounts to authenticated;
create policy cash_accounts_owner_read on public.admin_cash_accounts for select to authenticated using(private.has_role(array['owner']::text[]));
create policy cash_accounts_owner_insert on public.admin_cash_accounts for insert to authenticated with check(private.has_role(array['owner']::text[]));
create policy cash_accounts_owner_update on public.admin_cash_accounts for update to authenticated using(private.has_role(array['owner']::text[])) with check(private.has_role(array['owner']::text[]));
create policy cash_moves_owner_read on public.admin_cash_moves for select to authenticated using(private.has_role(array['owner']::text[]));
create view public.admin_cash_balances with (security_invoker=true) as
 select a.id,a.entity_code,a.name,a.validation_threshold,
 coalesce((select sum(m.amount) from public.admin_cash_moves m where m.destination_id=a.id and m.status='posted'),0)::bigint as total_in,
 coalesce((select sum(m.amount) from public.admin_cash_moves m where m.source_id=a.id and m.status='posted'),0)::bigint as total_out,
 (coalesce((select sum(m.amount) from public.admin_cash_moves m where m.destination_id=a.id and m.status='posted'),0)
 -coalesce((select sum(m.amount) from public.admin_cash_moves m where m.source_id=a.id and m.status='posted'),0))::bigint as balance
 from public.admin_cash_accounts a;
create view public.admin_cash_debts with (security_invoker=true) as
 select m.id,m.reference,m.kind,m.source_id,m.destination_id,m.receiver,m.reason,m.movement_date,m.amount,
 coalesce((select sum(r.amount) from public.admin_cash_moves r where r.parent_id=m.id and r.status='posted'),0)::bigint as repaid,
 (m.amount-coalesce((select sum(r.amount) from public.admin_cash_moves r where r.parent_id=m.id and r.status='posted'),0))::bigint as remaining
 from public.admin_cash_moves m where m.kind in ('loan','advance','expense','transfer') and m.status='posted';
revoke all on public.admin_cash_balances,public.admin_cash_debts from public,anon,authenticated;
grant select on public.admin_cash_balances,public.admin_cash_debts to authenticated;
-- Sérialiser la création et la validation : le solde et le restant dû sont contrôlés dans la même transaction.
create function private.admin_cash_threshold_lock() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(726031300::bigint);
 return null;
end;
$$;
revoke all on function private.admin_cash_threshold_lock() from public,anon,authenticated;
create trigger admin_cash_threshold_lock before update on public.admin_cash_accounts for each statement execute function private.admin_cash_threshold_lock();
create function public.admin_cash_submit(p_reference text,p_kind text,p_source uuid,p_destination uuid,p_amount bigint,p_date date,p_reason text,p_sender text,p_receiver text,p_evidence text,p_parent uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid; original public.admin_cash_moves%rowtype; second_required boolean;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner']::text[]),false) then raise exception 'Accès interdit'; end if;
 perform pg_catalog.pg_advisory_xact_lock(726031300::bigint);
 if p_kind='refund' then
  select * into original from public.admin_cash_moves where id=p_parent and status='posted' and kind in ('loan','advance','expense','transfer');
  if not found then raise exception 'Sortie remboursable introuvable'; end if;
  p_source:=original.destination_id; p_destination:=original.source_id;
  if p_amount>original.amount-coalesce((select sum(amount) from public.admin_cash_moves where parent_id=original.id and status in ('pending','posted')),0) then raise exception 'Montant supérieur au restant remboursable'; end if;
 end if;
 if p_kind='loan' and exists(select 1 from public.admin_cash_accounts s join public.admin_cash_accounts d on d.entity_code=s.entity_code where s.id=p_source and d.id=p_destination) then raise exception 'Pour deux caisses de la même entité, utilisez un transfert'; end if;
 if p_date>current_date then raise exception 'Date future interdite'; end if;
 select coalesce(bool_or(validation_threshold is not null and p_amount>=validation_threshold),false) into second_required
 from public.admin_cash_accounts where id in (p_source,p_destination);
 insert into public.admin_cash_moves(reference,kind,source_id,destination_id,amount,movement_date,reason,sender,receiver,evidence,parent_id,requires_second_approval)
 values(p_reference,p_kind,p_source,p_destination,p_amount,p_date,btrim(p_reason),btrim(p_sender),btrim(p_receiver),btrim(p_evidence),p_parent,second_required)
 returning id into result_id;
 return result_id;
end;
$$;
create function public.admin_cash_decide(p_id uuid,p_accept boolean,p_confirmation text)
returns void language plpgsql security definer set search_path='' as $$
declare m public.admin_cash_moves%rowtype; original public.admin_cash_moves%rowtype; available bigint; second_required boolean;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner']::text[]),false) then raise exception 'Accès interdit'; end if;
 if p_accept is null or p_confirmation is null or length(btrim(p_confirmation)) not between 1 and 1000 then raise exception 'Confirmation écrite obligatoire'; end if;
 perform pg_catalog.pg_advisory_xact_lock(726031300::bigint);
 select * into m from public.admin_cash_moves where id=p_id and status='pending' for update;
 if not found then raise exception 'Mouvement déjà traité ou inconnu'; end if;
 if p_accept then
  select coalesce(bool_or(validation_threshold is not null and m.amount>=validation_threshold),false) into second_required
   from public.admin_cash_accounts where id in (m.source_id,m.destination_id);
  if (m.requires_second_approval or second_required) and m.created_by=auth.uid() then raise exception 'Un autre administrateur doit valider ce montant'; end if;
  if m.source_id is not null then
   select coalesce(sum(case when destination_id=m.source_id then amount else -amount end),0)::bigint into available from public.admin_cash_moves
   where status='posted' and (source_id=m.source_id or destination_id=m.source_id);
   if available<m.amount then raise exception 'Solde insuffisant'; end if;
  end if;
  if m.kind='refund' then
   select * into original from public.admin_cash_moves where id=m.parent_id and status='posted' and kind in ('loan','advance','expense','transfer');
   if not found or m.amount>original.amount-coalesce((select sum(amount) from public.admin_cash_moves where parent_id=m.parent_id and status='posted'),0) then raise exception 'Remboursement excessif'; end if;
  end if;
 end if;
 update public.admin_cash_moves set status=case when p_accept then 'posted' else 'rejected' end,
 decided_by=auth.uid(),decided_at=now(),confirmation=btrim(p_confirmation) where id=m.id;
end;
$$;
revoke all on function public.admin_cash_submit(text,text,uuid,uuid,bigint,date,text,text,text,text,uuid),public.admin_cash_decide(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.admin_cash_submit(text,text,uuid,uuid,bigint,date,text,text,text,text,uuid),public.admin_cash_decide(uuid,boolean,text) to authenticated;
commit;
