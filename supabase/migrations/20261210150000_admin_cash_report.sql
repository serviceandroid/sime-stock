begin;
-- Rapport de trésorerie en lecture seule : un instantané SQL, sans limite arbitraire
-- de lignes du journal, sans écriture et sans double compte des flux internes.
create function public.admin_cash_report(p_from date,p_to date,p_entity text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare report jsonb;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner']::text[]),false) then raise exception 'Accès interdit'; end if;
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
revoke all on function public.admin_cash_report(date,date,text) from public,anon,authenticated;
grant execute on function public.admin_cash_report(date,date,text) to authenticated;
commit;
