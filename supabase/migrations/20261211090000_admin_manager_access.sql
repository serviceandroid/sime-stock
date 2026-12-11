-- V2.0.1 : accès opérationnel aux gestionnaires actifs ; paramètres et validations sensibles owner.

begin;

alter policy admin_entities_owner_read on public.admin_entities to authenticated using (private.has_role(array['owner','manager']::text[]));

alter policy admin_receipts_owner_select on public.admin_receipts to authenticated using (private.has_role(array['owner','manager']::text[]));

alter policy admin_receipts_owner_insert on public.admin_receipts to authenticated with check (private.has_role(array['owner','manager']::text[]) and created_by=(select auth.uid()) and status='Émis');

alter policy admin_receipts_owner_cancel on public.admin_receipts to authenticated using (private.has_role(array['owner','manager']::text[]) and status='Émis') with check (private.has_role(array['owner','manager']::text[]) and status='Annulé');

alter policy admin_deliveries_owner_read on public.admin_deliveries to authenticated using(private.has_role(array['owner','manager']::text[]));

alter policy admin_deliveries_owner_insert on public.admin_deliveries to authenticated with check(private.has_role(array['owner','manager']::text[]) and created_by=(select auth.uid()) and status='Émis');

alter policy admin_deliveries_owner_update on public.admin_deliveries to authenticated using(private.has_role(array['owner','manager']::text[]) and status in ('Émis','Livré')) with check(private.has_role(array['owner','manager']::text[]) and status in ('Livré','Annulé'));

alter policy cash_accounts_owner_read on public.admin_cash_accounts to authenticated using(private.has_role(array['owner','manager']::text[]));

alter policy cash_moves_owner_read on public.admin_cash_moves to authenticated using(private.has_role(array['owner','manager']::text[]));

alter policy cash_proofs_owner_read on public.admin_cash_proofs to authenticated using(private.has_role(array['owner','manager']::text[]));

alter policy cash_counts_owner_read on public.admin_cash_counts to authenticated using(private.has_role(array['owner','manager']::text[]));

alter policy admin_proformas_owner_read on public.admin_proformas to authenticated
  using (private.has_role(array['owner','manager']::text[]));

alter policy admin_proformas_owner_insert on public.admin_proformas to authenticated
  with check (private.has_role(array['owner','manager']::text[]) and created_by = (select auth.uid()));

alter policy admin_proformas_owner_update on public.admin_proformas to authenticated
  using (private.has_role(array['owner','manager']::text[])) with check (private.has_role(array['owner','manager']::text[]));

create or replace function public.admin_cash_submit(p_reference text,p_kind text,p_source uuid,p_destination uuid,p_amount bigint,p_date date,p_reason text,p_sender text,p_receiver text,p_evidence text,p_parent uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid; original public.admin_cash_moves%rowtype; second_required boolean;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner','manager']::text[]),false) then raise exception 'Accès interdit'; end if;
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

create or replace function public.admin_cash_decide(p_id uuid,p_accept boolean,p_confirmation text)
returns void language plpgsql security definer set search_path='' as $$
declare m public.admin_cash_moves%rowtype; original public.admin_cash_moves%rowtype; available bigint; second_required boolean;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner','manager']::text[]),false) then raise exception 'Accès interdit'; end if;
 if p_accept is null or p_confirmation is null or length(btrim(p_confirmation)) not between 1 and 1000 then raise exception 'Confirmation écrite obligatoire'; end if;
 perform pg_catalog.pg_advisory_xact_lock(726031300::bigint);
 select * into m from public.admin_cash_moves where id=p_id and status='pending' for update;
 if not found then raise exception 'Mouvement déjà traité ou inconnu'; end if;
 select coalesce(bool_or(validation_threshold is not null and m.amount>=validation_threshold),false) into second_required
   from public.admin_cash_accounts where id in (m.source_id,m.destination_id);
 if (m.requires_second_approval or second_required) and not private.has_role(array['owner']::text[]) then
  raise exception 'Validation réservée à un administrateur principal';
 end if;
 if p_accept then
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

create or replace function public.admin_cash_add_proof(p_movement uuid,p_category text,p_name text,p_mime text,p_base64 text)
returns uuid language plpgsql security definer set search_path='' as $$
declare bytes bytea; result_id uuid;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner','manager']::text[]),false) then raise exception 'Accès interdit'; end if;
 if p_base64 is null or length(p_base64)>2796204 then raise exception 'Pièce de 2 Mio maximum'; end if;
 bytes:=decode(p_base64,'base64');
 if octet_length(bytes) not between 1 and 2097152 then raise exception 'Pièce de 2 Mio maximum'; end if;
 if not coalesce((p_mime='application/pdf' and substring(bytes from 1 for 5)=decode('255044462d','hex')) or
 (p_mime='image/png' and substring(bytes from 1 for 8)=decode('89504e470d0a1a0a','hex')) or
 (p_mime='image/jpeg' and substring(bytes from 1 for 3)=decode('ffd8ff','hex')),false) then raise exception 'Format de pièce invalide'; end if;
 perform 1 from public.admin_cash_moves where id=p_movement for update;
 if not found then raise exception 'Mouvement introuvable'; end if;
 if (select count(*) from public.admin_cash_proofs where movement_id=p_movement)>=10 then raise exception 'Maximum dix pièces par mouvement'; end if;
 insert into public.admin_cash_proofs(movement_id,category,file_name,mime_type,content)
 values(p_movement,p_category,btrim(p_name),p_mime,bytes) returning id into result_id;
 return result_id;
end;
$$;

create or replace function public.admin_cash_record_count(p_account uuid,p_expected bigint,p_counted bigint,p_counted_by text,p_observation text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actual bigint; result_id uuid;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner','manager']::text[]),false) then raise exception 'Accès interdit'; end if;
 perform pg_catalog.pg_advisory_xact_lock(726031300::bigint);
 select balance into actual from public.admin_cash_balances where id=p_account;
 if not found then raise exception 'Caisse introuvable'; end if;
 if actual is distinct from p_expected then raise exception 'Solde modifié entre-temps : actualisez et recomptez'; end if;
 insert into public.admin_cash_counts(account_id,recorded_balance,counted_balance,counted_by,observation)
 values(p_account,actual,p_counted,btrim(p_counted_by),btrim(p_observation)) returning id into result_id;
 return result_id;
end;
$$;

create or replace function public.admin_cash_report(p_from date,p_to date,p_entity text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare report jsonb;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner','manager']::text[]),false) then raise exception 'Accès interdit'; end if;
 if p_from is null or p_to is null or p_from>p_to or p_to-p_from>365 or p_to>current_date then raise exception 'Période invalide (366 jours maximum, sans date future)'; end if;
 if p_entity is not null and not exists(select 1 from public.admin_entities where code=p_entity) then raise exception 'Entité inconnue'; end if;
 with scopes as (
  select null::text as code,'Toutes les entités'::text as name
  union all select code,name from public.admin_entities
 ), moves as (
  select m.id,m.kind,m.amount,m.movement_date,m.status,m.parent_id,s.entity_code as src,d.entity_code as dst
  from public.admin_cash_moves m
  left join public.admin_cash_accounts s on s.id=m.source_id
  left join public.admin_cash_accounts d on d.id=m.destination_id
 ), scoped as (
  select sc.code,m.*,
   (m.src is not null and (sc.code is null or m.src=sc.code)) as debit,
   (m.dst is not null and (sc.code is null or m.dst=sc.code)) as credit
  from scopes sc cross join moves m
  where sc.code is null or sc.code in (m.src,m.dst)
 ), flow as (
  select code,
   coalesce(sum(case when credit then amount else 0 end-case when debit then amount else 0 end) filter(where status='posted' and movement_date<p_from),0) as opening,
   coalesce(sum(amount) filter(where status='posted' and movement_date between p_from and p_to and credit and not debit),0) as inflow,
   coalesce(sum(amount) filter(where status='posted' and movement_date between p_from and p_to and debit and not credit),0) as outflow,
   coalesce(sum(case when credit then amount else 0 end-case when debit then amount else 0 end) filter(where status='posted'),0) as current_balance,
   coalesce(sum(amount) filter(where status='posted' and movement_date between p_from and p_to and debit and kind='expense'),0) as expenses,
   coalesce(sum(amount) filter(where status='posted' and movement_date between p_from and p_to and credit and kind='refund' and exists(select 1 from moves o where o.id=scoped.parent_id and o.kind='expense')),0) as expense_refunds,
   coalesce(sum(amount) filter(where status='posted' and movement_date between p_from and p_to and debit and kind='loan'),0) as loans_issued,
   coalesce(sum(amount) filter(where status='posted' and movement_date between p_from and p_to and debit and kind='advance'),0) as advances_issued,
   coalesce(sum(amount) filter(where status='posted' and movement_date between p_from and p_to and credit and kind='refund' and exists(select 1 from moves o where o.id=scoped.parent_id and o.kind in ('loan','advance'))),0) as loan_refunds,
   count(*) filter(where status='pending' and movement_date between p_from and p_to) as pending_count
  from scoped group by code
 ), debts as (
  select m.src,m.dst,m.amount-coalesce((select sum(r.amount) from moves r where r.parent_id=m.id and r.status='posted' and r.movement_date<=p_to),0) as remaining
  from moves m where m.kind in ('loan','advance') and m.status='posted' and m.movement_date<=p_to
 ), debt_scopes as (
  select sc.code,
   coalesce(sum(d.remaining) filter(where d.src is not null and (sc.code is null or d.src=sc.code)),0) as receivable,
   coalesce(sum(d.remaining) filter(where d.dst is not null and (sc.code is null or d.dst=sc.code)),0) as payable
  from scopes sc left join debts d on sc.code is null or sc.code in (d.src,d.dst) group by sc.code
 ), summaries as (
  select sc.code,sc.name,coalesce(f.opening,0) as opening,coalesce(f.inflow,0) as inflow,coalesce(f.outflow,0) as outflow,
   coalesce(f.opening+f.inflow-f.outflow,0) as closing,coalesce(f.current_balance,0) as current_balance,
   coalesce(f.expenses,0) as expenses,coalesce(f.expense_refunds,0) as expense_refunds,
   coalesce(f.loans_issued,0) as loans_issued,coalesce(f.advances_issued,0) as advances_issued,coalesce(f.loan_refunds,0) as loan_refunds,
   coalesce(ds.receivable,0) as receivable,coalesce(ds.payable,0) as payable,coalesce(f.pending_count,0) as pending_count
  from scopes sc left join flow f on f.code is not distinct from sc.code left join debt_scopes ds on ds.code is not distinct from sc.code
 ), daily as (
  select g.day::date as day,coalesce(sum(s.amount) filter(where s.credit and not s.debit),0) as inflow,
   coalesce(sum(s.amount) filter(where s.debit and not s.credit),0) as outflow
  from generate_series(p_from::timestamp,p_to::timestamp,'1 day'::interval) g(day)
  left join scoped s on s.code is not distinct from p_entity and s.status='posted' and s.movement_date=g.day::date
  group by g.day
 ), trend as (
  select day,inflow,outflow,(select opening from summaries where code is not distinct from p_entity)+sum(inflow-outflow) over(order by day) as balance from daily
 ), checks as (
  select a.id as account_id,a.entity_code,a.name as account_name,b.balance as current_balance,c.id as count_id,c.created_at,c.recorded_balance,c.counted_balance,c.difference,c.counted_by,c.observation
  from public.admin_cash_accounts a join public.admin_cash_balances b on b.id=a.id
  left join lateral(select id,created_at,recorded_balance,counted_balance,difference,counted_by,observation from public.admin_cash_counts where account_id=a.id order by created_at desc,id desc limit 1)c on true
  where p_entity is null or a.entity_code=p_entity
 )
 select jsonb_build_object('from',p_from,'to',p_to,'entity',p_entity,'generated_at',statement_timestamp(),
  'summary',(select to_jsonb(s) from summaries s where code is not distinct from p_entity),
  'entities',coalesce((select jsonb_agg(to_jsonb(s) order by s.name,s.code) from summaries s where code is not null and (p_entity is null or code=p_entity)),'[]'::jsonb),
  'trend',coalesce((select jsonb_agg(to_jsonb(t) order by day) from trend t),'[]'::jsonb),
  'checks',coalesce((select jsonb_agg(to_jsonb(c) order by entity_code,account_name,account_id) from checks c),'[]'::jsonb))
 into report;
 return report;
end;
$$;

-- Correction ciblée du texte mal encodé, sans écraser les personnalisations.

update public.admin_entities set activity=replace(activity,'Ã©quipements','équipements') where code='SIME' and strpos(activity,'Ã©quipements')>0;

commit;
