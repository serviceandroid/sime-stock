begin;

-- Projection publique : les tables et leurs politiques existantes restent intactes.
create or replace view public.public_catalogue_products
with (security_barrier = true, security_invoker = false) as
select
  p.id, p.name, p.item_type, p.category_id, p.brand_id,
  c.name as category_name, b.name as brand_name,
  p.short_description, p.description, p.technical_details,
  p.usage_instructions, p.safety_notes,
  photo.storage_path as image_path,
  coalesce((
    select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', v.id, 'product_id', v.product_id, 'reference', v.reference,
        'label', v.label, 'sales_unit', v.sales_unit,
        'old_price', v.old_price, 'current_price', v.current_price
      ) order by v.reference, v.id
    )
    from public.product_variants v
    where v.product_id = p.id and v.is_active is true
  ), '[]'::jsonb) as variants
from public.products p
left join public.categories c on c.id = p.category_id
left join public.brands b on b.id = p.brand_id
left join lateral (
  select i.storage_path
  from public.product_images i
  where i.product_id = p.id
  order by i.is_primary desc nulls last, i.id
  limit 1
) photo on true
where p.status = 'active';

create or replace view public.public_catalogue_company
with (security_barrier = true, security_invoker = false) as
select name, description, address, phone_primary, phone_secondary, email, website, logo_path, currency
from public.company_settings
where id = 1;

create or replace view public.public_catalogue_categories
with (security_barrier = true, security_invoker = false) as
select c.id, c.name
from public.categories c
where exists (select 1 from public.products p where p.category_id = c.id and p.status = 'active');

revoke all on public.public_catalogue_products, public.public_catalogue_company,
  public.public_catalogue_categories from public, anon, authenticated;
grant select on public.public_catalogue_products, public.public_catalogue_company,
  public.public_catalogue_categories to anon, authenticated;

-- Téléchargement des seules images référencées dans les projections publiques.
-- Les buckets restent privés. Aucun accès d’écriture anonyme n’est ajouté.
drop policy if exists sime_public_catalogue_download on storage.objects;
create policy sime_public_catalogue_download
on storage.objects for select to anon
using (
  (bucket_id = 'product-images' and exists (
    select 1 from public.public_catalogue_products p where p.image_path = objects.name
  ))
  or (bucket_id = 'company-assets' and exists (
    select 1 from public.public_catalogue_company c where c.logo_path = objects.name
  ))
);

notify pgrst, 'reload schema';
commit;
