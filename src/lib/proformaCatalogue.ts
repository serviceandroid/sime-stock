import { supabase } from './supabase'
import { newLine, readArticleImage, type ProformaLine } from './proforma'
import type { Variant } from './exportCatalogue'

export interface CatalogueArticle { id:string; name:string; image_path:string|null; variants:Variant[] }
export async function searchArticles(search: string, page: number) {
  let query = supabase.from('public_catalogue_products').select('id,name,image_path,variants',{count:'exact'}).order('name').order('id').range((page-1)*20,page*20-1)
  if (search.trim()) query = query.ilike('name','%'+search.trim().replace(/[\\%_]/g,'\\$&')+'%')
  const {data,error,count}=await query
  if(error) throw new Error(error.message)
  return {articles:data as CatalogueArticle[],total:count??0}
}
export function catalogueLine(article: CatalogueArticle, variant?: Variant): ProformaLine {
  const price = variant?.current_price
  return {...newLine(), description:[article.name,variant?.label,variant?.reference].filter(Boolean).join(' · ').slice(0,300),unit:variant?.sales_unit?.slice(0,40)||'unité',unitPrice:typeof price==='number'&&Number.isFinite(price)&&price>=0&&price<=100000000?Math.round(price):0}
}
export async function cataloguePhoto(path: string): Promise<string> {
  const {data,error}=await supabase.storage.from('product-images').download(path)
  if(error||!data) throw new Error('Photo indisponible.')
  // Les JPEG, PNG et WebP du catalogue sont convertis en JPEG localement.
  return readArticleImage(new File([data], 'article', {type:data.type}))
}
