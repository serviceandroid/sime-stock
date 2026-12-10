begin;
-- Pièces privées et append-only ; pas de lien public ni d'écrasement.
create table public.admin_cash_proofs (
 id uuid primary key default gen_random_uuid(),
 movement_id uuid not null references public.admin_cash_moves(id),
 category text not null check(category in ('justificatif','signature_emetteur','signature_receptionnaire','fiche_signee')),
 file_name text not null check(length(btrim(file_name)) between 1 and 180),
 mime_type text not null check(mime_type in ('application/pdf','image/png','image/jpeg')),
 content bytea not null check(octet_length(content) between 1 and 2097152),
 file_size integer generated always as (octet_length(content)) stored,
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now()
);
create index admin_cash_proofs_movement on public.admin_cash_proofs(movement_id,created_at);
alter table public.admin_cash_proofs enable row level security;
revoke all on public.admin_cash_proofs from public,anon,authenticated;
grant select on public.admin_cash_proofs to authenticated;
create policy cash_proofs_owner_read on public.admin_cash_proofs for select to authenticated using(private.has_role(array['owner']::text[]));
create function public.admin_cash_add_proof(p_movement uuid,p_category text,p_name text,p_mime text,p_base64 text)
returns uuid language plpgsql security definer set search_path='' as $$
declare bytes bytea; result_id uuid;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner']::text[]),false) then raise exception 'Accès interdit'; end if;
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
revoke all on function public.admin_cash_add_proof(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.admin_cash_add_proof(uuid,text,text,text,text) to authenticated;
-- Un constat n'est jamais un mouvement financier : les écarts ne changent pas le journal.
create table public.admin_cash_counts (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.admin_cash_accounts(id),
 recorded_balance bigint not null,
 counted_balance bigint not null check(counted_balance between 0 and 1000000000000000),
 difference bigint generated always as (counted_balance-recorded_balance) stored,
 counted_by text not null check(length(btrim(counted_by)) between 1 and 160),
 observation text not null check(length(observation)<=1000),
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 check(counted_balance=recorded_balance or length(btrim(observation))>0)
);
create index admin_cash_counts_account on public.admin_cash_counts(account_id,created_at desc,id);
alter table public.admin_cash_counts enable row level security;
revoke all on public.admin_cash_counts from public,anon,authenticated;
grant select on public.admin_cash_counts to authenticated;
create policy cash_counts_owner_read on public.admin_cash_counts for select to authenticated using(private.has_role(array['owner']::text[]));
create function public.admin_cash_record_count(p_account uuid,p_expected bigint,p_counted bigint,p_counted_by text,p_observation text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actual bigint; result_id uuid;
begin
 if auth.uid() is null or not coalesce(private.has_role(array['owner']::text[]),false) then raise exception 'Accès interdit'; end if;
 perform pg_catalog.pg_advisory_xact_lock(726031300::bigint);
 select balance into actual from public.admin_cash_balances where id=p_account;
 if not found then raise exception 'Caisse introuvable'; end if;
 if actual is distinct from p_expected then raise exception 'Solde modifié entre-temps : actualisez et recomptez'; end if;
 insert into public.admin_cash_counts(account_id,recorded_balance,counted_balance,counted_by,observation)
 values(p_account,actual,p_counted,btrim(p_counted_by),btrim(p_observation)) returning id into result_id;
 return result_id;
end;
$$;
revoke all on function public.admin_cash_record_count(uuid,bigint,bigint,text,text) from public,anon,authenticated;
grant execute on function public.admin_cash_record_count(uuid,bigint,bigint,text,text) to authenticated;
commit;
