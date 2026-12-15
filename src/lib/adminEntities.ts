import { supabase } from './supabase'
import type { DocumentBrand } from './documentBrand'

export type EntityDraft = {
  code: string
  name: string
  activity: string
  header_text: string
  footer_text: string
  accent_color: string
  logo_data: string | null
  is_active: boolean
}
export type AdminEntity = EntityDraft & { id: string; document_brand?: DocumentBrand | null }

export function emptyEntity(): EntityDraft {
  return { code: '', name: '', activity: '', header_text: '', footer_text: '', accent_color: '#173f65', logo_data: null, is_active: true }
}

export function validateEntity(draft: EntityDraft): EntityDraft {
  const value = { ...draft, code: draft.code.trim().toUpperCase(), name: draft.name.trim() }
  if (!/^[A-Z0-9_-]{2,24}$/.test(value.code)) throw new Error('Code : 2 à 24 caractères (lettres, chiffres, tiret ou underscore).')
  if (!value.name || value.name.length > 160) throw new Error('Nom obligatoire (160 caractères maximum).')
  if (value.activity.length > 1000 || value.header_text.length > 3000 || value.footer_text.length > 3000) throw new Error('Texte trop long.')
  if (!/^#[0-9a-f]{6}$/i.test(value.accent_color)) throw new Error('Couleur invalide.')
  if (value.logo_data !== null && (value.logo_data.length > 700000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value.logo_data))) throw new Error('Logo invalide.')
  return value
}

export async function listEntities(): Promise<AdminEntity[]> {
  const { data, error } = await supabase.from('admin_entities').select('id,code,name,activity,header_text,footer_text,accent_color,logo_data,is_active,document_brand').order('name')
  if (error) throw new Error(error.message)
  return data as AdminEntity[]
}

export async function saveEntity(id: string | null, draft: EntityDraft): Promise<AdminEntity> {
  const { code, ...fields } = validateEntity(draft)
  const request = id
    ? supabase.from('admin_entities').update(fields).eq('id', id)
    : supabase.from('admin_entities').insert({ code, ...fields })
  const { data, error } = await request.select('id,code,name,activity,header_text,footer_text,accent_color,logo_data,is_active,document_brand').single()
  if (error) throw new Error(error.message)
  return data as AdminEntity
}

export async function saveEntityBrand(entity:EntityDraft, brand:DocumentBrand) {
  const {code,name,logo_data,accent_color,header_text,footer_text}=validateEntity(entity)
  if(brand.code!==code) throw new Error('Identité incompatible avec cette entité.')
  const document_brand={...brand,accent:accent_color,logo:logo_data}
  const {data,error}=await supabase.from('admin_entities')
    .update({name,logo_data,accent_color,header_text,footer_text,document_brand}).eq('code',code).select('code').maybeSingle()
  if(error || !data) throw new Error(error?.message ?? 'Identité inaccessible.')
}

export async function readLogo(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 512000) throw new Error('Choisissez une image PNG ou JPEG de 500 Kio maximum.')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width > 2000 || bitmap.height > 2000) throw new Error('Dimensions maximales : 2 000 × 2 000 pixels.')
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Impossible de préparer le logo.')
    context.drawImage(bitmap, 0, 0)
    const result = canvas.toDataURL(file.type, 0.9)
    if (result.length > 700000) throw new Error('Image trop volumineuse après conversion.')
    return result
  } finally { bitmap.close() }
}
