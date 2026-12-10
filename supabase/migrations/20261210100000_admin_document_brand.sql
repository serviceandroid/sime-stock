-- Configuration documentaire privée, conservée par entité.
begin;
alter table public.admin_entities
  add column if not exists document_brand jsonb
    check (document_brand is null or (
      jsonb_typeof(document_brand) = 'object'
      and document_brand->>'code' is not null
      and document_brand->>'code' = code
      and octet_length(document_brand::text) <= 1500000
    ));
-- Les politiques owner existantes s'appliquent aussi à cette colonne.
grant update (document_brand) on public.admin_entities to authenticated;
commit;
