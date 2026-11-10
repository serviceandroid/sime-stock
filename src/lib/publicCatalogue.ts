import { publicSupabase } from './supabase'
import type { CatalogueOptions, Company, Lookup, Product, Variant } from './exportCatalogue'

export type PublicProduct = Product & {
  item_type: 'product' | 'equipment'
  category_name: string | null
  brand_name: string | null
  image_path: string | null
  variants: Variant[]
}

export async function getPublicInfo() {
  const [company, categories] = await Promise.all([
    publicSupabase.from('public_catalogue_company').select('*').maybeSingle(),
    publicSupabase.from('public_catalogue_categories').select('id, name').order('name'),
  ])
  if (company.error) throw company.error
  if (categories.error) throw categories.error
  return { company: company.data as Company | null, categories: categories.data as Lookup[] }
}

export async function getPublicProducts(
  page: number,
  size: number,
  search = '',
  category = '',
  signal?: AbortSignal,
) {
  let query = publicSupabase
    .from('public_catalogue_products')
    .select('*', { count: 'exact' })
    .order('name')
    .order('id')
    .range((page - 1) * size, page * size - 1)
  if (search.trim()) {
    query = query.ilike('name', '%' + search.trim().replace(/[\\%_]/g, '\\$&') + '%')
  }
  if (category) query = query.eq('category_id', category)
  if (signal) query = query.abortSignal(signal)
  const { data, count, error } = await query
  if (error) throw error
  return { products: data as PublicProduct[], total: count ?? 0 }
}

export async function downloadPublicCatalogue(company: Company, options: CatalogueOptions) {
  options.onProgress?.('Chargement du catalogue complet…')
  const products: PublicProduct[] = []
  for (let page = 1; ; page++) {
    const result = await getPublicProducts(page, 100)
    products.push(...result.products)
    if (result.products.length < 100 || products.length >= result.total) break
  }
  const { renderCatalogue } = await import('./exportCatalogue')
  const categories = new Map<string, Lookup>()
  const brands = new Map<string, Lookup>()
  for (const p of products) {
    if (p.category_id && p.category_name) {
      categories.set(p.category_id, { id: p.category_id, name: p.category_name })
    }
    if (p.brand_id && p.brand_name) {
      brands.set(p.brand_id, { id: p.brand_id, name: p.brand_name })
    }
  }
  return renderCatalogue(
    {
      company,
      products,
      categories: [...categories.values()],
      brands: [...brands.values()],
      variants: products.flatMap((p) => p.variants),
      images: products.flatMap((p) =>
        p.image_path
          ? [{ id: p.id, product_id: p.id, storage_path: p.image_path, is_primary: true }]
          : [],
      ),
    },
    options,
    publicSupabase,
  )
}
